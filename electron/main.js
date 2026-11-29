const { app, BrowserWindow, dialog, ipcMain, session } = require("electron");
const http = require("http");
const fs = require("fs");
const path = require("path");

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".webp": "image/webp",
  ".woff2": "font/woff2",
  ".woff": "font/woff",
  ".ttf": "font/ttf",
  ".ico": "image/x-icon",
};

const FIXED_PORT = 39418;
let staticServer = null;
let mainWindow = null;

function loadEnvKey(varName) {
  if (process.env[varName]) return process.env[varName];
  const candidates = [
    path.join(process.cwd(), ".env"),
    path.join(path.dirname(app.getPath("exe")), ".env"),
    path.join(__dirname, "..", "..", ".env"),
  ];
  for (const envPath of candidates) {
    try {
      if (!fs.existsSync(envPath)) continue;
      for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
        const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.+)\s*$/);
        if (m && m[1] === varName) {
          return m[2].replace(/^['"]|['"]$/g, "").trim();
        }
      }
    } catch {
      // ignore
    }
  }
  return "";
}

function logBoot(msg) {
  try {
    const logPath = path.join(app.getPath("userData"), "boot.log");
    fs.appendFileSync(logPath, `[${new Date().toISOString()}] ${msg}\n`);
  } catch {
    // ignore
  }
}

function startStaticServer(outDir) {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      const reqPath = (req.url || "/").split("?")[0];
      let safePath = decodeURIComponent(reqPath);
      if (safePath === "/") safePath = "/index.html";

      let filePath = path.join(outDir, safePath);
      if (!filePath.startsWith(outDir)) {
        res.writeHead(403);
        res.end("Forbidden");
        return;
      }

      if (fs.existsSync(filePath) && fs.statSync(filePath).isDirectory()) {
        filePath = path.join(filePath, "index.html");
      }

      if (!fs.existsSync(filePath)) {
        // Fallback to SPA root index.html
        filePath = path.join(outDir, "index.html");
      }

      const ext = path.extname(filePath).toLowerCase();
      const contentType = MIME_TYPES[ext] || "application/octet-stream";

      fs.readFile(filePath, (err, content) => {
        if (err) {
          res.writeHead(500);
          res.end("Failed to load resource");
          return;
        }
        res.writeHead(200, { "Content-Type": contentType });
        res.end(content);
      });
    });

    server.on("error", (err) => {
      if (err.code === "EADDRINUSE") {
        server.listen(0, "127.0.0.1", () => {
          resolve(server);
        });
      } else {
        reject(err);
      }
    });

    server.listen(FIXED_PORT, "127.0.0.1", () => {
      resolve(server);
    });
  });
}

async function createWindow() {
  const isDev = Boolean(process.env.CASEQUE_DEV_URL);
  let targetUrl = process.env.CASEQUE_DEV_URL || "";

  if (!isDev) {
    const outDir = path.join(__dirname, "..", "out");
    logBoot(`Starting static server for outDir=${outDir} exists=${fs.existsSync(outDir)}`);
    staticServer = await startStaticServer(outDir);
    const addr = staticServer.address();
    targetUrl = `http://127.0.0.1:${addr.port}`;
    logBoot(`Static server listening at ${targetUrl}`);
  }

  // Allow microphone permission inside the trusted local desktop window
  session.defaultSession.setPermissionRequestHandler(
    (_webContents, permission, callback) => {
      if (permission === "media" || permission === "audioCapture") {
        callback(true);
        return;
      }
      callback(false);
    }
  );

  mainWindow = new BrowserWindow({
    width: 1360,
    height: 860,
    minWidth: 940,
    minHeight: 660,
    frame: false,
    icon: path.join(__dirname, "icon.png"),
    backgroundColor: "#F6F4EE",
    autoHideMenuBar: true,
    title: "CaseCue — Voice-First Case Intake Copilot",
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  await mainWindow.loadURL(targetUrl);
  logBoot(`Window loaded URL ${targetUrl}`);
}

ipcMain.on("casecue:win-minimize", () => {
  mainWindow?.minimize();
});

ipcMain.on("casecue:win-maximize", () => {
  if (!mainWindow) return;
  if (mainWindow.isMaximized()) {
    mainWindow.unmaximize();
  } else {
    mainWindow.maximize();
  }
});

ipcMain.on("casecue:win-close", () => {
  mainWindow?.close();
});

ipcMain.handle("casecue:export-pdf", async (_event, suggestedFilename) => {
  if (!mainWindow) return { saved: false, error: "Window not available" };
  try {
    const pdfBuffer = await mainWindow.webContents.printToPDF({
      printBackground: true,
      pageSize: "A4",
      margins: { top: 0.4, bottom: 0.4, left: 0.4, right: 0.4 },
    });

    const { canceled, filePath } = await dialog.showSaveDialog(mainWindow, {
      title: "Save Approved CaseCue Intake Record (PDF)",
      defaultPath: suggestedFilename || "casecue-intake-record.pdf",
      filters: [{ name: "PDF Document", extensions: ["pdf"] }],
    });

    if (canceled || !filePath) {
      return { saved: false, canceled: true };
    }

    fs.writeFileSync(filePath, pdfBuffer);
    return { saved: true, filePath };
  } catch (err) {
    return { saved: false, error: String(err) };
  }
});

ipcMain.handle("casecue:has-sarvam-env", () => {
  return Boolean(loadEnvKey("SARVAM_API_KEY"));
});

ipcMain.handle("casecue:sarvam-stt", async (_event, payload) => {
  const key = (payload?.apiKey || "").trim() || loadEnvKey("SARVAM_API_KEY");
  if (!key) {
    throw new Error("Missing SARVAM_API_KEY. Set it in .env or Languages & Mic.");
  }

  const audioBuffer = Buffer.from(payload.audioBytes);
  const blob = new Blob([audioBuffer], {
    type: payload.mimeType || "audio/webm",
  });

  const callSarvam = async (mode) => {
    const form = new FormData();
    form.append("file", blob, "speech.webm");
    form.append("model", "saaras:v3");
    form.append("mode", mode);
    if (payload.languageCode && payload.languageCode !== "auto") {
      form.append("language_code", payload.languageCode);
    }

    const res = await fetch("https://api.sarvam.ai/speech-to-text", {
      method: "POST",
      headers: { "api-subscription-key": key },
      body: form,
    });
    if (!res.ok) {
      const txt = await res.text();
      throw new Error(`Sarvam ${mode} error (${res.status}): ${txt.slice(0, 160)}`);
    }
    return res.json();
  };

  const transcribeRes = await callSarvam("transcribe");
  const transcript = (transcribeRes?.transcript || "").trim();

  let englishTranslation;
  if (payload.translateToEnglish && transcript && payload.languageCode !== "en-IN") {
    try {
      const translateRes = await callSarvam("translate");
      const t = (translateRes?.transcript || "").trim();
      if (t && t.toLowerCase() !== transcript.toLowerCase()) {
        englishTranslation = t;
      }
    } catch {
      // keep original transcript if translate call fails
    }
  }

  return {
    transcript,
    englishTranslation,
    detectedLanguageCode: transcribeRes?.language_code,
  };
});

app.whenReady().then(() => {
  logBoot("app.whenReady fired");
  createWindow().catch((err) => {
    logBoot(`createWindow error: ${err && err.stack ? err.stack : String(err)}`);
    console.error("Failed to start CaseCue desktop window:", err);
    app.quit();
  });

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on("window-all-closed", () => {
  if (staticServer) {
    staticServer.close();
    staticServer = null;
  }
  if (process.platform !== "darwin") {
    app.quit();
  }
});
