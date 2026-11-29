"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { LanguageCode } from "@/core/types";
import { isWebSpeechSupported, resolveSpeechConfig } from "@/lib/stt/adapter";
import {
  loadSpeechSettings,
  transcribeAndTranslateAudio,
} from "@/lib/stt/engine";

interface UseSpeechRecognitionOptions {
  language: LanguageCode;
  consentGranted: boolean;
  onFinalSegment: (payload: {
    text: string;
    englishTranslation?: string;
    confidence: number;
    languageCode: "hi-IN" | "te-IN" | "ta-IN" | "en-IN";
    languageLabel: string;
  }) => void;
  onNoiseOrSilence?: () => void;
}

export function useSpeechRecognition({
  language,
  consentGranted,
  onFinalSegment,
  onNoiseOrSilence,
}: UseSpeechRecognitionOptions) {
  const [isListening, setIsListening] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [interimText, setInterimText] = useState("");
  const [statusText, setStatusText] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [audioLevels, setAudioLevels] = useState<number[]>([
    0.18, 0.25, 0.35, 0.22, 0.4, 0.28, 0.2, 0.32, 0.24, 0.18,
  ]);
  const [supported, setSupported] = useState(true);

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const recognitionRef = useRef<any>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);
  const silenceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const animFrameRef = useRef<number | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const listeningRef = useRef(false);

  useEffect(() => {
    setSupported(isWebSpeechSupported());
  }, []);

  const clearTimersAndAudio = useCallback(() => {
    if (silenceTimerRef.current) {
      clearTimeout(silenceTimerRef.current);
      silenceTimerRef.current = null;
    }
    if (animFrameRef.current) {
      cancelAnimationFrame(animFrameRef.current);
      animFrameRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    setAudioLevels([0.15, 0.22, 0.3, 0.2, 0.35, 0.24, 0.18, 0.26, 0.2, 0.15]);
  }, []);

  const resetSilenceTimer = useCallback(() => {
    if (silenceTimerRef.current) clearTimeout(silenceTimerRef.current);
    silenceTimerRef.current = setTimeout(() => {
      if (listeningRef.current && onNoiseOrSilence) {
        onNoiseOrSilence();
      }
    }, 6500);
  }, [onNoiseOrSilence]);

  const stop = useCallback(() => {
    listeningRef.current = false;
    setIsListening(false);
    setInterimText("");

    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore stop errors
      }
      recognitionRef.current = null;
    }

    if (
      mediaRecorderRef.current &&
      mediaRecorderRef.current.state !== "inactive"
    ) {
      try {
        mediaRecorderRef.current.stop();
      } catch {
        clearTimersAndAudio();
      }
      return;
    }

    clearTimersAndAudio();
  }, [clearTimersAndAudio]);

  const startWaveformMonitor = useCallback((stream: MediaStream) => {
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      const ctx = new AudioCtx();
      audioCtxRef.current = ctx;
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 32;
      source.connect(analyser);
      const data = new Uint8Array(analyser.frequencyBinCount);

      const tick = () => {
        if (!listeningRef.current) return;
        analyser.getByteFrequencyData(data);
        const bars = Array.from({ length: 10 }, (_, idx) => {
          const v = data[idx % data.length] || 0;
          return Math.max(0.14, Math.min(1, v / 170));
        });
        setAudioLevels(bars);
        animFrameRef.current = requestAnimationFrame(tick);
      };
      animFrameRef.current = requestAnimationFrame(tick);
    } catch {
      // ignore analyser errors
    }
  }, []);

  const start = useCallback(async () => {
    if (!consentGranted) {
      setErrorMessage(
        "Record caller consent first before starting live mic capture."
      );
      return;
    }
    if (isProcessing) return;

    setErrorMessage(null);
    setStatusText(null);
    const settings = loadSpeechSettings();
    const cfg = resolveSpeechConfig(language);

    // Path A: Browser Web Speech API (Chrome/Edge live streaming)
    if (settings.engine === "browser-web-speech") {
      if (!isWebSpeechSupported()) {
        setSupported(false);
        setErrorMessage(
          "Web Speech API isn't available here (e.g., inside .exe). Switch engine to Local Whisper or Groq/Gemini in Languages & Mic."
        );
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        streamRef.current = stream;
        startWaveformMonitor(stream);
      } catch {
        // continue with Web Speech even if analyser fails
      }

      const w = window as unknown as {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        SpeechRecognition?: any;
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        webkitSpeechRecognition?: any;
      };
      const SpeechRec = w.SpeechRecognition || w.webkitSpeechRecognition;
      if (!SpeechRec) return;

      const rec = new SpeechRec();
      rec.lang = cfg.browserLang;
      rec.continuous = true;
      rec.interimResults = true;

      listeningRef.current = true;
      setIsListening(true);
      resetSilenceTimer();

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      rec.onresult = (event: any) => {
        resetSilenceTimer();
        let interim = "";
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const res = event.results[i];
          const transcript = (res[0]?.transcript || "").trim();
          const confidence =
            typeof res[0]?.confidence === "number" && res[0].confidence > 0
              ? res[0].confidence
              : 0.85;

          if (res.isFinal && transcript) {
            onFinalSegment({
              text: transcript,
              confidence,
              languageCode: cfg.browserLang,
              languageLabel: cfg.languageLabel,
            });
            setInterimText("");
          } else if (transcript) {
            interim += (interim ? " " : "") + transcript;
          }
        }
        if (interim) setInterimText(interim);
      };

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      rec.onerror = (event: any) => {
        if (event?.error === "not-allowed") {
          setErrorMessage(
            "Microphone permission denied. Allow mic access in OS/browser settings."
          );
          stop();
        } else if (event?.error === "network") {
          setErrorMessage(
            "Browser Web Speech network error (expected in Electron .exe). Switch to Local Whisper or Groq/Gemini in Languages & Mic."
          );
          stop();
        } else if (event?.error === "no-speech") {
          onNoiseOrSilence?.();
        } else {
          setErrorMessage(
            "Speech capture paused — switch to Local Whisper for offline/desktop transcription."
          );
        }
      };

      rec.onend = () => {
        if (listeningRef.current) {
          try {
            rec.start();
          } catch {
            stop();
          }
        }
      };

      recognitionRef.current = rec;
      try {
        rec.start();
      } catch {
        setErrorMessage(
          "Unable to start Web Speech API. Switch to Local Whisper in Languages & Mic."
        );
        stop();
      }
      return;
    }

    // Path B: Universal MediaRecorder -> Local Whisper / Groq / Gemini / Sarvam (works on Website + Electron .exe!)
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      recordedChunksRef.current = [];
      listeningRef.current = true;
      setIsListening(true);
      startWaveformMonitor(stream);

      const mimeType = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
        ? "audio/webm;codecs=opus"
        : MediaRecorder.isTypeSupported("audio/webm")
        ? "audio/webm"
        : "";
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          recordedChunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = async () => {
        clearTimersAndAudio();
        const chunks = recordedChunksRef.current;
        recordedChunksRef.current = [];
        mediaRecorderRef.current = null;

        if (chunks.length === 0) return;
        const audioBlob = new Blob(chunks, {
          type: mimeType || "audio/webm",
        });

        if (audioBlob.size < 1200) {
          setErrorMessage("Recording too short — speak for at least 1 second.");
          return;
        }

        setIsProcessing(true);
        setStatusText("Processing speech & translation...");
        try {
          const result = await transcribeAndTranslateAudio(
            audioBlob,
            language,
            settings,
            (msg) => setStatusText(msg)
          );

          if (!result.text) {
            onNoiseOrSilence?.();
            setErrorMessage(
              "No clear speech detected in recording. Ask the caller to repeat or try again."
            );
          } else {
            onFinalSegment({
              text: result.text,
              englishTranslation: result.englishTranslation,
              confidence: result.confidence,
              languageCode: result.languageCode,
              languageLabel: result.languageLabel,
            });
          }
        } catch (err) {
          setErrorMessage(
            err instanceof Error
              ? err.message
              : "Transcription failed. Check Languages & Mic settings."
          );
        } finally {
          setIsProcessing(false);
          setStatusText(null);
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start(250);
    } catch {
      clearTimersAndAudio();
      setIsListening(false);
      listeningRef.current = false;
      setErrorMessage(
        "Microphone access denied or no microphone detected on this device."
      );
    }
  }, [
    clearTimersAndAudio,
    consentGranted,
    isProcessing,
    language,
    onFinalSegment,
    onNoiseOrSilence,
    resetSilenceTimer,
    startWaveformMonitor,
    stop,
  ]);

  useEffect(() => {
    return () => {
      listeningRef.current = false;
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch {
          // ignore
        }
      }
      if (
        mediaRecorderRef.current &&
        mediaRecorderRef.current.state !== "inactive"
      ) {
        try {
          mediaRecorderRef.current.stop();
        } catch {
          // ignore
        }
      }
      clearTimersAndAudio();
    };
  }, [clearTimersAndAudio]);

  return {
    isListening,
    isProcessing,
    interimText,
    statusText,
    audioLevels,
    errorMessage,
    supported,
    start,
    stop,
    toggle: () => (isListening ? stop() : start()),
  };
}
