"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  CheckCircle2,
  Cpu,
  Download,
  Languages,
  Loader2,
  Mic,
  MicOff,
  Sparkles,
  Volume2,
} from "lucide-react";
import {
  LanguageCode,
  SpeechEngineMode,
  SpeechEngineSettings,
} from "@/core/types";
import { isWebSpeechSupported } from "@/lib/stt/adapter";
import {
  loadSpeechSettings,
  preloadWhisperModel,
  saveSpeechSettings,
  transcribeAndTranslateAudio,
} from "@/lib/stt/engine";

interface MicLanguagesViewProps {
  selectedLanguage: LanguageCode;
  onSelectLanguage: (lang: LanguageCode) => void;
  onBackToWorkspace: () => void;
}

const LANGUAGE_CARDS: Array<{
  code: LanguageCode;
  title: string;
  native: string;
}> = [
  {
    code: "te-en",
    title: "Telugu + English (Tenglish)",
    native: "తెలుగు · te-IN",
  },
  {
    code: "hi-en",
    title: "Hindi + English (Hinglish)",
    native: "हिन्दी · hi-IN",
  },
  {
    code: "ta-en",
    title: "Tamil + English (Tanglish)",
    native: "தமிழ் · ta-IN",
  },
  {
    code: "en",
    title: "Indian English",
    native: "English · en-IN",
  },
  {
    code: "auto",
    title: "Auto / Mixed Indic",
    native: "Auto-detect speech",
  },
];

const ENGINE_OPTIONS: Array<{
  id: SpeechEngineMode;
  title: string;
  badge: string;
  description: string;
  requiresKey?: boolean;
}> = [
  {
    id: "local-whisper",
    title: "Offline Local Whisper",
    badge: "Free · Zero API Key",
    description:
      "Runs directly on your device (Website & .exe). Downloads once (~75 MB) and translates Hindi/Telugu/Tamil to English.",
  },
  {
    id: "groq",
    title: "Groq Cloud (whisper-large-v3)",
    badge: "Free Tier Key · Fastest",
    description:
      "Highest accuracy for Indian accents + <1s English translation. Free key at console.groq.com (no card required).",
    requiresKey: true,
  },
  {
    id: "gemini",
    title: "Gemini 2.5 Flash Audio",
    badge: "Free Tier Key · Best Code-Mix",
    description:
      "Best for Hinglish/Tenglish mixed sentences in one pass. Free key at aistudio.google.com.",
    requiresKey: true,
  },
  {
    id: "sarvam",
    title: "Sarvam Saaras v2",
    badge: "Free Credits · Indic Specialist",
    description:
      "Purpose-built for Indian regional accents & code-mixed speech-to-English translation (dashboard.sarvam.ai).",
    requiresKey: true,
  },
  {
    id: "browser-web-speech",
    title: "Browser Web Speech API",
    badge: "Chrome/Edge Web Only",
    description:
      "Instant live captions in Chrome/Edge web app without downloads. Does not run inside standalone .exe.",
  },
];

export function MicLanguagesView({
  selectedLanguage,
  onSelectLanguage,
  onBackToWorkspace,
}: MicLanguagesViewProps) {
  const [settings, setSettings] = useState<SpeechEngineSettings>(() =>
    loadSpeechSettings()
  );
  const [testingMic, setTestingMic] = useState(false);
  const [translatingTest, setTranslatingTest] = useState(false);
  const [micLevel, setMicLevel] = useState(0);
  const [micStatus, setMicStatus] = useState<string>(
    "Click 'Record & Translate Test' to verify your mic and live translation."
  );
  const [testResult, setTestResult] = useState<{
    text: string;
    englishTranslation?: string;
    engineUsed: string;
  } | null>(null);
  const [preloadStatus, setPreloadStatus] = useState<string | null>(null);
  const [preloading, setPreloading] = useState(false);
  const [speechApiOk, setSpeechApiOk] = useState<boolean>(true);
  const [hasSarvamEnv, setHasSarvamEnv] = useState<boolean>(false);

  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const rafRef = useRef<number | null>(null);
  const ctxRef = useRef<AudioContext | null>(null);

  useEffect(() => {
    setSpeechApiOk(isWebSpeechSupported());
    window.casecueDesktop?.hasSarvamEnv?.().then((ok) => setHasSarvamEnv(Boolean(ok))).catch(() => {});
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      if (recorderRef.current && recorderRef.current.state !== "inactive") {
        try {
          recorderRef.current.stop();
        } catch {
          // ignore
        }
      }
      streamRef.current?.getTracks().forEach((t) => t.stop());
      ctxRef.current?.close().catch(() => {});
    };
  }, []);

  const updateSettings = (patch: Partial<SpeechEngineSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      saveSpeechSettings(next);
      return next;
    });
  };

  const handlePreloadWhisper = async () => {
    setPreloading(true);
    setPreloadStatus("Initializing Whisper model...");
    try {
      await preloadWhisperModel(settings.whisperModel, (txt) =>
        setPreloadStatus(txt)
      );
      setPreloadStatus("Local Whisper model downloaded & cached offline.");
    } catch (err) {
      setPreloadStatus(
        err instanceof Error ? err.message : "Failed to load Whisper model."
      );
    } finally {
      setPreloading(false);
    }
  };

  const stopTest = () => {
    setTestingMic(false);
    setMicLevel(0);
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    if (recorderRef.current && recorderRef.current.state !== "inactive") {
      recorderRef.current.stop();
    } else {
      streamRef.current?.getTracks().forEach((t) => t.stop());
      ctxRef.current?.close().catch(() => {});
    }
  };

  const startTest = async () => {
    setTestResult(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      chunksRef.current = [];

      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      const ctx = new AudioCtx();
      ctxRef.current = ctx;
      const src = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 64;
      src.connect(analyser);
      const buf = new Uint8Array(analyser.frequencyBinCount);

      const mimeType = MediaRecorder.isTypeSupported("audio/webm")
        ? "audio/webm"
        : "";
      const rec = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);

      rec.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunksRef.current.push(ev.data);
      };

      rec.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        ctx.close().catch(() => {});
        const blob = new Blob(chunksRef.current, {
          type: mimeType || "audio/webm",
        });
        if (blob.size < 1000) {
          setMicStatus("Recording too short — try speaking for 2–3 seconds.");
          return;
        }
        setTranslatingTest(true);
        setMicStatus("Transcribing & translating your test audio...");
        try {
          const testSettings: SpeechEngineSettings =
            settings.engine === "browser-web-speech"
              ? { ...settings, engine: "local-whisper" }
              : settings;
          const res = await transcribeAndTranslateAudio(
            blob,
            selectedLanguage,
            testSettings,
            (msg) => setMicStatus(msg)
          );
          setTestResult({
            text: res.text || "(No speech recognized)",
            englishTranslation: res.englishTranslation,
            engineUsed: res.engineUsed,
          });
          setMicStatus(`Test complete via ${res.engineUsed}.`);
        } catch (err) {
          setMicStatus(
            err instanceof Error ? err.message : "Test transcription failed."
          );
        } finally {
          setTranslatingTest(false);
        }
      };

      recorderRef.current = rec;
      rec.start(250);
      setTestingMic(true);
      setMicStatus(
        "Recording... Speak in Hindi, Telugu, Tamil, or English, then click Stop & Translate."
      );

      const loop = () => {
        analyser.getByteFrequencyData(buf);
        const avg = buf.reduce((a, b) => a + b, 0) / buf.length;
        setMicLevel(Math.min(100, Math.round((avg / 128) * 100)));
        rafRef.current = requestAnimationFrame(loop);
      };
      rafRef.current = requestAnimationFrame(loop);
    } catch {
      setMicStatus(
        "Microphone permission blocked or no hardware mic detected."
      );
      setTestingMic(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl px-6 py-7 sm:px-9">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-[24px] font-semibold tracking-tight text-[#1A1A1A] dark:text-[#F3F2EE]">
            Languages &amp;{" "}
            <span className="font-editorial text-[29px] font-normal italic">
              Microphone
            </span>
          </h1>
          <p className="mt-1 text-[13px] text-[#6B6B6B] dark:text-[#A1A09A]">
            Choose your free speech-to-text &amp; translation engine and test live microphone input.
          </p>
        </div>

        <button
          type="button"
          onClick={onBackToWorkspace}
          className="rounded-full bg-[#1A1A1A] px-4 py-2 text-[12.5px] font-medium text-white hover:opacity-90 dark:bg-[#F3F2EE] dark:text-[#141414]"
        >
          Return to Workspace
        </button>
      </div>

      {/* 1. Free Speech & Translation Engine Picker */}
      <div className="mt-6 rounded-2xl border border-[#ECE9E2] bg-white p-5 dark:border-[#2E2E2E] dark:bg-[#222222]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Cpu className="h-4 w-4 text-[#0F5C4D] dark:text-[#48B89F]" />
            <h2 className="text-[14.5px] font-semibold text-[#1A1A1A] dark:text-[#F3F2EE]">
              Speech &amp; Translation Model
            </h2>
          </div>

          <label className="flex cursor-pointer items-center gap-2 text-[12.5px] font-medium text-[#1A1A1A] dark:text-[#F3F2EE]">
            <input
              type="checkbox"
              checked={settings.autoTranslateToEnglish}
              onChange={(e) =>
                updateSettings({ autoTranslateToEnglish: e.target.checked })
              }
              className="h-4 w-4 accent-[#0F5C4D]"
            />
            Auto-translate Indic speech to English
          </label>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          {ENGINE_OPTIONS.map((opt) => {
            const active = settings.engine === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => updateSettings({ engine: opt.id })}
                className={`rounded-xl border p-3.5 text-left transition-all duration-150 ${
                  active
                    ? "border-[#0F5C4D] bg-[#E8F3F0]/45 ring-1 ring-[#0F5C4D]/20 dark:border-[#48B89F] dark:bg-[#16312A]/70 dark:ring-[#48B89F]/30"
                    : "border-[#ECE9E2] bg-[#FAF9F6] hover:bg-white dark:border-[#323232] dark:bg-[#272727] dark:hover:bg-[#2D2D2D]"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[13.5px] font-semibold text-[#1A1A1A] dark:text-[#F3F2EE]">
                    {opt.title}
                  </span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10.5px] font-medium ${
                      active
                        ? "bg-[#0F5C4D] text-white"
                        : "bg-[#EAE6DC] text-[#4A463F] dark:bg-[#353535] dark:text-[#D0CFC8]"
                    }`}
                  >
                    {opt.badge}
                  </span>
                </div>
                <p className="mt-1.5 text-[12px] leading-relaxed text-[#6B6B6B] dark:text-[#A1A09A]">
                  {opt.description}
                </p>
              </button>
            );
          })}
        </div>

        {/* Engine-specific config */}
        {settings.engine === "local-whisper" && (
          <div className="mt-4 flex flex-col justify-between gap-3 rounded-xl border border-[#DCE7E3] bg-[#FAF9F6] p-3.5 dark:border-[#2E463F] dark:bg-[#272727] sm:flex-row sm:items-center">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[12.5px] font-medium text-[#1A1A1A] dark:text-[#F3F2EE]">
                Whisper size:
              </span>
              {(
                [
                  { id: "Xenova/whisper-tiny", label: "Tiny (~40 MB · Fast)" },
                  { id: "Xenova/whisper-base", label: "Base (~75 MB · Balanced)" },
                  { id: "Xenova/whisper-small", label: "Small (~240 MB · Best Indic)" },
                ] as const
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => updateSettings({ whisperModel: m.id })}
                  className={`rounded-full px-2.5 py-1 text-[11.5px] font-medium ${
                    settings.whisperModel === m.id
                      ? "bg-[#1A1A1A] text-white dark:bg-[#F3F2EE] dark:text-[#141414]"
                      : "bg-white text-[#4A463F] ring-1 ring-[#ECE9E2] dark:bg-[#1E1E1E] dark:text-[#A1A09A] dark:ring-[#383838]"
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              disabled={preloading}
              onClick={handlePreloadWhisper}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[#0F5C4D] px-3.5 py-1.5 text-[12px] font-medium text-white hover:opacity-90 disabled:opacity-50"
            >
              {preloading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Download className="h-3.5 w-3.5" />
              )}
              {preloading ? "Downloading..." : "Download & Cache Now"}
            </button>
          </div>
        )}

        {preloadStatus && settings.engine === "local-whisper" && (
          <p className="mt-2 text-[12px] font-medium text-[#0F5C4D] dark:text-[#48B89F]">
            {preloadStatus}
          </p>
        )}

        {settings.engine === "groq" && (
          <div className="mt-4 rounded-xl border border-[#ECE9E2] bg-[#FAF9F6] p-3.5 dark:border-[#333333] dark:bg-[#272727]">
            <label className="block text-[12px] font-semibold text-[#1A1A1A] dark:text-[#F3F2EE]">
              Free Groq API Key (stored only in local storage)
            </label>
            <input
              type="password"
              value={settings.groqApiKey}
              onChange={(e) => updateSettings({ groqApiKey: e.target.value })}
              placeholder="gsk_..."
              className="mt-1.5 w-full rounded-lg border border-[#DCD7CC] bg-white px-3 py-1.5 text-[13px] focus:border-[#0F5C4D] focus:outline-none dark:border-[#3C3C3C] dark:bg-[#1B1B1B] dark:text-[#F3F2EE]"
            />
          </div>
        )}

        {settings.engine === "gemini" && (
          <div className="mt-4 rounded-xl border border-[#ECE9E2] bg-[#FAF9F6] p-3.5 dark:border-[#333333] dark:bg-[#272727]">
            <label className="block text-[12px] font-semibold text-[#1A1A1A] dark:text-[#F3F2EE]">
              Free Gemini API Key (aistudio.google.com — stored locally)
            </label>
            <input
              type="password"
              value={settings.geminiApiKey}
              onChange={(e) => updateSettings({ geminiApiKey: e.target.value })}
              placeholder="AIza..."
              className="mt-1.5 w-full rounded-lg border border-[#DCD7CC] bg-white px-3 py-1.5 text-[13px] focus:border-[#0F5C4D] focus:outline-none dark:border-[#3C3C3C] dark:bg-[#1B1B1B] dark:text-[#F3F2EE]"
            />
          </div>
        )}

        {settings.engine === "sarvam" && (
          <div className="mt-4 rounded-xl border border-[#ECE9E2] bg-[#FAF9F6] p-3.5 dark:border-[#333333] dark:bg-[#272727]">
            <div className="flex items-center justify-between gap-2">
              <label className="block text-[12px] font-semibold text-[#1A1A1A] dark:text-[#F3F2EE]">
                Sarvam AI Key (dashboard.sarvam.ai — stored locally)
              </label>
              {hasSarvamEnv && (
                <span className="rounded-full bg-[#E8F3F0] px-2 py-0.5 text-[10.5px] font-medium text-[#0F5C4D] dark:bg-[#16312A] dark:text-[#66CEB7]">
                  Active from .env
                </span>
              )}
            </div>
            <input
              type="password"
              value={settings.sarvamApiKey}
              onChange={(e) => updateSettings({ sarvamApiKey: e.target.value })}
              placeholder={
                hasSarvamEnv
                  ? "Using SARVAM_API_KEY from .env (or paste another key to override)"
                  : "sk_..."
              }
              className="mt-1.5 w-full rounded-lg border border-[#DCD7CC] bg-white px-3 py-1.5 text-[13px] focus:border-[#0F5C4D] focus:outline-none dark:border-[#3C3C3C] dark:bg-[#1B1B1B] dark:text-[#F3F2EE]"
            />
          </div>
        )}
      </div>

      {/* 2. Language Grid */}
      <div className="mt-5 rounded-2xl border border-[#ECE9E2] bg-white p-5 dark:border-[#2E2E2E] dark:bg-[#222222]">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Languages className="h-4 w-4 text-[#5B469E] dark:text-[#B9A7FF]" />
            <h2 className="text-[14.5px] font-semibold text-[#1A1A1A] dark:text-[#F3F2EE]">
              Active Intake Language
            </h2>
          </div>
          <span
            className={`rounded-full px-2.5 py-1 text-[11px] font-medium ${
              speechApiOk
                ? "bg-[#E8F3F0] text-[#0F5C4D] dark:bg-[#16312A] dark:text-[#66CEB7]"
                : "bg-[#F1EEFB] text-[#5B469E] dark:bg-[#2A233E] dark:text-[#B9A7FF]"
            }`}
          >
            {speechApiOk
              ? "Mic + Web Speech Ready"
              : "Desktop Mic (Use Local Whisper / Cloud Key)"}
          </span>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2 md:grid-cols-3">
          {LANGUAGE_CARDS.map((item) => {
            const active = selectedLanguage === item.code;
            return (
              <button
                key={item.code}
                type="button"
                onClick={() => onSelectLanguage(item.code)}
                className={`rounded-xl border p-3.5 text-left transition-all duration-150 ${
                  active
                    ? "border-[#5B469E] bg-[#F1EEFB]/60 ring-1 ring-[#5B469E]/25 dark:border-[#9E8CE8] dark:bg-[#2A233E]/80 dark:ring-[#9E8CE8]/30"
                    : "border-[#ECE9E2] bg-[#FAF9F6] hover:bg-white dark:border-[#323232] dark:bg-[#272727] dark:hover:bg-[#2D2D2D]"
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-[13.5px] font-medium text-[#1A1A1A] dark:text-[#F3F2EE]">
                    {item.title}
                  </span>
                  {active && (
                    <CheckCircle2 className="h-4 w-4 text-[#5B469E] dark:text-[#B9A7FF]" />
                  )}
                </div>
                <div className="font-indic mt-1 text-[12px] text-[#6B6B6B] dark:text-[#A1A09A]">
                  {item.native}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* 3. Live Mic Record & Translate Test Card */}
      <div className="mt-5 rounded-2xl border border-[#ECE9E2] bg-white p-5 dark:border-[#2E2E2E] dark:bg-[#222222]">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <h2 className="text-[14.5px] font-semibold text-[#1A1A1A] dark:text-[#F3F2EE]">
              Live Mic &amp; Translation Test
            </h2>
            <p className="mt-0.5 text-[12.5px] text-[#6B6B6B] dark:text-[#A1A09A]">{micStatus}</p>
          </div>
          <button
            type="button"
            disabled={translatingTest}
            onClick={testingMic ? stopTest : startTest}
            className={`inline-flex shrink-0 items-center gap-2 rounded-full px-4 py-2 text-[12.5px] font-medium transition-colors duration-150 disabled:opacity-50 ${
              testingMic
                ? "bg-[#B42318] text-white"
                : "bg-[#1A1A1A] text-white hover:opacity-90 dark:bg-[#F3F2EE] dark:text-[#141414]"
            }`}
          >
            {translatingTest ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Translating...
              </>
            ) : testingMic ? (
              <>
                <MicOff className="h-3.5 w-3.5" />
                Stop &amp; Translate
              </>
            ) : (
              <>
                <Mic className="h-3.5 w-3.5" />
                Record &amp; Translate Test
              </>
            )}
          </button>
        </div>

        <div className="mt-4 flex items-center gap-3">
          <Volume2 className="h-4 w-4 text-[#6B6B6B] dark:text-[#A1A09A]" />
          <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-[#F3F0E8] dark:bg-[#2E2E2E]">
            <div
              className="h-full rounded-full bg-[#0F5C4D] transition-all duration-100 dark:bg-[#48B89F]"
              style={{ width: `${micLevel}%` }}
            />
          </div>
          <span className="tabular-nums w-10 text-right text-[12px] font-medium text-[#6B6B6B] dark:text-[#A1A09A]">
            {micLevel}%
          </span>
        </div>

        {testResult && (
          <div className="mt-4 space-y-1.5 rounded-xl border border-[#DCE7E3] bg-[#FAF9F6] p-3.5 dark:border-[#2E5D50] dark:bg-[#192824]">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-[#0F5C4D] dark:text-[#48B89F]">
              <Sparkles className="h-3.5 w-3.5" />
              Output ({testResult.engineUsed})
            </div>
            <p className="font-indic text-[13.5px] text-[#1A1A1A] dark:text-[#F3F2EE]">
              {testResult.text}
            </p>
            {testResult.englishTranslation && (
              <p className="border-t border-[#ECE9E2] pt-1.5 text-[12.5px] text-[#4A463F] dark:border-[#2E463F] dark:text-[#C5D5D0]">
                <strong className="text-[#1A1A1A] dark:text-[#F3F2EE]">EN Translation:</strong>{" "}
                {testResult.englishTranslation}
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
