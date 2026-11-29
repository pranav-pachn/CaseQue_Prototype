import { LanguageCode } from "@/core/types";

export interface SpeechAdapterConfig {
  provider: "browser-web-speech" | "sarvam-saaras-stub";
  browserLang: "hi-IN" | "te-IN" | "ta-IN" | "en-IN";
  languageLabel: string;
}

export function resolveSpeechConfig(language: LanguageCode): SpeechAdapterConfig {
  // No SARVAM_API_KEY in frontend prototype; gracefully route to browser Web Speech API
  switch (language) {
    case "hi-en":
      return {
        provider: "browser-web-speech",
        browserLang: "hi-IN",
        languageLabel: "हिन्दी + EN",
      };
    case "te-en":
      return {
        provider: "browser-web-speech",
        browserLang: "te-IN",
        languageLabel: "తెలుగు + EN",
      };
    case "ta-en":
      return {
        provider: "browser-web-speech",
        browserLang: "ta-IN",
        languageLabel: "தமிழ் + EN",
      };
    case "en":
    case "auto":
    default:
      return {
        provider: "browser-web-speech",
        browserLang: "en-IN",
        languageLabel: "EN / Mixed",
      };
  }
}

export function isWebSpeechSupported(): boolean {
  if (typeof window === "undefined") return false;
  const w = window as unknown as Record<string, unknown>;
  return Boolean(w.SpeechRecognition || w.webkitSpeechRecognition);
}
