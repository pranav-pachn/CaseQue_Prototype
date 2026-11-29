const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("casecueDesktop", {
  isDesktop: true,
  exportPdf: (suggestedFilename) =>
    ipcRenderer.invoke("casecue:export-pdf", suggestedFilename),
  hasSarvamEnv: () => ipcRenderer.invoke("casecue:has-sarvam-env"),
  sarvamStt: (payload) => ipcRenderer.invoke("casecue:sarvam-stt", payload),
  minimizeWindow: () => ipcRenderer.send("casecue:win-minimize"),
  maximizeWindow: () => ipcRenderer.send("casecue:win-maximize"),
  closeWindow: () => ipcRenderer.send("casecue:win-close"),
});
