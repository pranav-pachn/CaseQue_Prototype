"use client";

import { LanguageCode, SpeechEngineSettings } from "@/core/types";
import { resolveSpeechConfig } from "@/lib/stt/adapter";

const SETTINGS_KEY = "casecue_speech_settings_v1";

export const DEFAULT_SPEECH_SETTINGS: SpeechEngineSettings = {
  // Default to local-whisper on Electron desktop (since Google Web Speech doesn't work in Electron),
  // and allow seamless switching between Local Whisper, Browser Web Speech, Groq, Gemini, and Sarvam.
  engine: "local-whisper",
  whisperModel: "Xenova/whisper-base",
  autoTranslateToEnglish: true,
  groqApiKey: "",
  geminiApiKey: "",
  sarvamApiKey: "",
};

export function loadSpeechSettings(): SpeechEngineSettings {
  if (typeof window === "undefined") return DEFAULT_SPEECH_SETTINGS;
  try {
    const raw = window.localStorage.getItem(SETTINGS_KEY);
    if (!raw) {
      // Auto-pick browser-web-speech only if not in Electron and Web Speech exists;
      // otherwise local-whisper works everywhere with zero key!
      const isDesktop = Boolean(window.casecueDesktop?.isDesktop);
      return {
        ...DEFAULT_SPEECH_SETTINGS,
        engine: isDesktop ? "local-whisper" : "local-whisper",
      };
    }
    return { ...DEFAULT_SPEECH_SETTINGS, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_SPEECH_SETTINGS;
  }
}

export function saveSpeechSettings(settings: SpeechEngineSettings): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // ignore storage errors
  }
}

function mapWhisperLang(language: LanguageCode): string | undefined {
  switch (language) {
    case "hi-en":
      return "hindi";
    case "te-en":
      return "telugu";
    case "ta-en":
      return "tamil";
    case "en":
      return "english";
    default:
      return undefined;
  }
}

function mapIsoLang(language: LanguageCode): string | undefined {
  switch (language) {
    case "hi-en":
      return "hi";
    case "te-en":
      return "te";
    case "ta-en":
      return "ta";
    case "en":
      return "en";
    default:
      return undefined;
  }
}

// Singleton local Whisper pipeline cache
// eslint-disable-next-line @typescript-eslint/no-explicit-any
let cachedPipeline: { modelId: string; asr: any } | null = null;

export async function preloadWhisperModel(
  modelId: SpeechEngineSettings["whisperModel"],
  onProgress?: (statusText: string, pct?: number) => void
) {
  if (cachedPipeline && cachedPipeline.modelId === modelId) {
    return cachedPipeline.asr;
  }

  onProgress?.(`Loading ${modelId.replace("Xenova/", "")} (first run caches locally)...`, 5);
  const transformers = await import("@huggingface/transformers");
  if (transformers.env) {
    transformers.env.allowLocalModels = false;
  }

  const asr = await transformers.pipeline("automatic-speech-recognition", modelId, {
    dtype: "q8",
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    progress_callback: (info: any) => {
      if (info?.status === "progress" && typeof info.progress === "number") {
        onProgress?.(
          `Downloading ${modelId.replace("Xenova/", "")} (${Math.round(info.progress)}%)...`,
          Math.round(info.progress)
        );
      } else if (info?.status === "ready") {
        onProgress?.("Local Whisper model ready offline.", 100);
      }
    },
  });

  cachedPipeline = { modelId, asr };
  return asr;
}

/**
 * Decodes a recorded audio Blob (webm/ogg/wav) into 16kHz mono Float32Array PCM
 * required by Whisper / Transformers.js.
 */
export async function decodeAudioTo16kPcm(blob: Blob): Promise<Float32Array> {
  const arrayBuffer = await blob.arrayBuffer();
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext })
      .webkitAudioContext;
  const audioCtx = new AudioCtx({ sampleRate: 16000 });
  try {
    const decoded = await audioCtx.decodeAudioData(arrayBuffer.slice(0));
    if (decoded.sampleRate === 16000 && decoded.numberOfChannels === 1) {
      return decoded.getChannelData(0);
    }
    const offline = new OfflineAudioContext(
      1,
      Math.ceil(decoded.duration * 16000),
      16000
    );
    const src = offline.createBufferSource();
    src.buffer = decoded;
    src.connect(offline.destination);
    src.start(0);
    const rendered = await offline.startRendering();
    return rendered.getChannelData(0);
  } finally {
    await audioCtx.close().catch(() => {});
  }
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const res = String(reader.result || "");
      const idx = res.indexOf(",");
      resolve(idx >= 0 ? res.slice(idx + 1) : res);
    };
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

export interface TranscribeAndTranslateResult {
  text: string;
  englishTranslation?: string;
  confidence: number;
  languageCode: "hi-IN" | "te-IN" | "ta-IN" | "en-IN";
  languageLabel: string;
  engineUsed: string;
}

export async function transcribeAndTranslateAudio(
  audioBlob: Blob,
  language: LanguageCode,
  settings: SpeechEngineSettings,
  onProgress?: (statusText: string, pct?: number) => void
): Promise<TranscribeAndTranslateResult> {
  const cfg = resolveSpeechConfig(language);

  // 1. Groq Free Tier (whisper-large-v3)
  if (settings.engine === "groq") {
    if (!settings.groqApiKey.trim()) {
      throw new Error("Add your free Groq API key in Languages & Mic, or switch to Local Whisper.");
    }
    onProgress?.("Transcribing via Groq whisper-large-v3...");
    const form = new FormData();
    form.append("file", audioBlob, "speech.webm");
    form.append("model", "whisper-large-v3");
    const iso = mapIsoLang(language);
    if (iso) form.append("language", iso);

    const res = await fetch("https://api.groq.com/openai/v1/audio/transcriptions", {
      method: "POST",
      headers: { Authorization: `Bearer ${settings.groqApiKey.trim()}` },
      body: form,
    });
    if (!res.ok) {
      const errTxt = await res.text();
      throw new Error(`Groq transcription failed (${res.status}): ${errTxt.slice(0, 140)}`);
    }
    const data = (await res.json()) as { text?: string };
    const transcript = (data.text || "").trim();

    let englishTranslation: string | undefined;
    if (settings.autoTranslateToEnglish && language !== "en" && transcript) {
      onProgress?.("Translating speech to English via Groq...");
      const tForm = new FormData();
      tForm.append("file", audioBlob, "speech.webm");
      tForm.append("model", "whisper-large-v3");
      const tRes = await fetch("https://api.groq.com/openai/v1/audio/translations", {
        method: "POST",
        headers: { Authorization: `Bearer ${settings.groqApiKey.trim()}` },
        body: tForm,
      });
      if (tRes.ok) {
        const tData = (await tRes.json()) as { text?: string };
        const tText = (tData.text || "").trim();
        if (tText && tText.toLowerCase() !== transcript.toLowerCase()) {
          englishTranslation = tText;
        }
      }
    }

    return {
      text: transcript,
      englishTranslation,
      confidence: 0.93,
      languageCode: cfg.browserLang,
      languageLabel: cfg.languageLabel,
      engineUsed: "Groq whisper-large-v3",
    };
  }

  // 2. Gemini 2.5 Flash Free Tier
  if (settings.engine === "gemini") {
    if (!settings.geminiApiKey.trim()) {
      throw new Error("Add your free Gemini API key in Languages & Mic, or switch to Local Whisper.");
    }
    onProgress?.("Transcribing & translating via Gemini 2.5 Flash...");
    const b64 = await blobToBase64(audioBlob);
    const mimeType = audioBlob.type || "audio/webm";
    const prompt = `Listen to this helpline audio (${cfg.languageLabel}). Return ONLY valid JSON with keys: {"transcript":"exact words in original script (Hindi/Telugu/Tamil/English)","englishTranslation":"natural English translation of the speech (empty string if already English)"}.`;

    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(
        settings.geminiApiKey.trim()
      )}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [
            {
              parts: [
                { text: prompt },
                { inline_data: { mime_type: mimeType, data: b64 } },
              ],
            },
          ],
          generationConfig: { responseMimeType: "application/json" },
        }),
      }
    );
    if (!res.ok) {
      const errTxt = await res.text();
      throw new Error(`Gemini error (${res.status}): ${errTxt.slice(0, 140)}`);
    }
    const json = await res.json();
    const rawText = json?.candidates?.[0]?.content?.parts?.[0]?.text || "{}";
    const parsed = JSON.parse(rawText) as {
      transcript?: string;
      englishTranslation?: string;
    };

    return {
      text: (parsed.transcript || "").trim(),
      englishTranslation: (parsed.englishTranslation || "").trim() || undefined,
      confidence: 0.92,
      languageCode: cfg.browserLang,
      languageLabel: cfg.languageLabel,
      engineUsed: "Gemini 2.5 Flash",
    };
  }

  // 3. Sarvam Saaras v3 (Indic Speech-to-Text + English Translate)
  if (settings.engine === "sarvam") {
    onProgress?.("Transcribing & translating via Sarvam Saaras v3...");
    const uiKey = settings.sarvamApiKey.trim();

    if (typeof window !== "undefined" && window.casecueDesktop?.sarvamStt) {
      const buf = await audioBlob.arrayBuffer();
      const res = await window.casecueDesktop.sarvamStt({
        audioBytes: Array.from(new Uint8Array(buf)),
        mimeType: audioBlob.type || "audio/webm",
        languageCode: language === "auto" ? "auto" : cfg.browserLang,
        apiKey: uiKey,
        translateToEnglish: settings.autoTranslateToEnglish,
      });

      return {
        text: res.transcript,
        englishTranslation: res.englishTranslation,
        confidence: 0.93,
        languageCode: cfg.browserLang,
        languageLabel: cfg.languageLabel,
        engineUsed: "Sarvam Saaras v3",
      };
    }

    if (!uiKey) {
      throw new Error("Add your Sarvam API key in Languages & Mic, or switch to Local Whisper.");
    }

    const callSarvamRest = async (mode: "transcribe" | "translate") => {
      const form = new FormData();
      form.append("file", audioBlob, "speech.webm");
      form.append("model", "saaras:v3");
      form.append("mode", mode);
      if (language !== "auto") {
        form.append("language_code", cfg.browserLang);
      }
      const res = await fetch("https://api.sarvam.ai/speech-to-text", {
        method: "POST",
        headers: { "api-subscription-key": uiKey },
        body: form,
      });
      if (!res.ok) {
        const errTxt = await res.text();
        throw new Error(`Sarvam error (${res.status}): ${errTxt.slice(0, 140)}`);
      }
      return (await res.json()) as { transcript?: string; language_code?: string };
    };

    const transcribeData = await callSarvamRest("transcribe");
    const transcript = (transcribeData.transcript || "").trim();
    let englishTranslation: string | undefined;

    if (settings.autoTranslateToEnglish && language !== "en" && transcript) {
      try {
        const translateData = await callSarvamRest("translate");
        const t = (translateData.transcript || "").trim();
        if (t && t.toLowerCase() !== transcript.toLowerCase()) {
          englishTranslation = t;
        }
      } catch {
        // keep original transcript
      }
    }

    return {
      text: transcript,
      englishTranslation,
      confidence: 0.93,
      languageCode: cfg.browserLang,
      languageLabel: cfg.languageLabel,
      engineUsed: "Sarvam Saaras v3",
    };
  }

  // 4. Default: Free Offline Local Whisper (@huggingface/transformers) — zero API key!
  const asr = await preloadWhisperModel(settings.whisperModel, onProgress);
  onProgress?.("Decoding audio & transcribing locally...");
  const pcm = await decodeAudioTo16kPcm(audioBlob);

  const whisperLang = mapWhisperLang(language);
  const transcribeOut = await asr(pcm, {
    task: "transcribe",
    ...(whisperLang ? { language: whisperLang } : {}),
  });
  const text = String(transcribeOut?.text || "").trim();

  let englishTranslation: string | undefined;
  if (settings.autoTranslateToEnglish && language !== "en" && text) {
    onProgress?.("Translating to English locally...");
    const translateOut = await asr(pcm, {
      task: "translate",
      ...(whisperLang ? { language: whisperLang } : {}),
    });
    const tText = String(translateOut?.text || "").trim();
    if (tText && tText.toLowerCase() !== text.toLowerCase()) {
      englishTranslation = tText;
    }
  }

  return {
    text,
    englishTranslation,
    confidence: 0.88,
    languageCode: cfg.browserLang,
    languageLabel: cfg.languageLabel,
    engineUsed: `Local ${settings.whisperModel.replace("Xenova/", "")}`,
  };
}
