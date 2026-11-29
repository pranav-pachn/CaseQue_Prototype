"use client";

import React, { useState } from "react";
import { Loader2, Mic, MicOff, Settings2, ShieldAlert } from "lucide-react";
import { LanguageCode } from "@/core/types";

interface FloatingMicBarProps {
  isListening: boolean;
  isProcessing?: boolean;
  consentGranted: boolean;
  isLocked: boolean;
  language: LanguageCode;
  audioLevels: number[];
  interimText: string;
  statusText?: string | null;
  errorMessage: string | null;
  sidebarCollapsed?: boolean;
  onToggleMic: () => void;
  onOpenMicTest: () => void;
}

const LANG_DISPLAY: Record<LanguageCode, string> = {
  auto: "Mixed Indic",
  "te-en": "తెలుగు + EN",
  "hi-en": "हिन्दी + EN",
  "ta-en": "தமிழ் + EN",
  en: "English (IN)",
};

export function FloatingMicBar({
  isListening,
  isProcessing = false,
  consentGranted,
  isLocked,
  language,
  audioLevels,
  interimText,
  statusText,
  errorMessage,
  sidebarCollapsed = false,
  onToggleMic,
  onOpenMicTest,
}: FloatingMicBarProps) {
  const [showHint, setShowHint] = useState(false);
  const disabled = !consentGranted || isLocked || isProcessing;

  return (
    <div
      className={`no-print pointer-events-none fixed inset-x-0 bottom-3.5 z-30 flex flex-col items-center px-4 ${
        sidebarCollapsed ? "" : "lg:pl-56"
      }`}
    >
      {/* Interim Live Caption / Progress Bubble */}
      {(interimText ||
        statusText ||
        errorMessage ||
        (showHint && !consentGranted)) && (
        <div className="pointer-events-auto mb-2 max-w-md rounded-2xl border border-[#ECE9E2] bg-white/95 px-4 py-2 text-center shadow-md backdrop-blur-sm dark:border-[#343434] dark:bg-[#232323]/95">
          {errorMessage ? (
            <p className="text-[12px] font-medium text-[#8A5200] dark:text-[#F5B74C]">
              {errorMessage}
            </p>
          ) : statusText ? (
            <p className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[#0F5C4D] dark:text-[#48B89F]">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              {statusText}
            </p>
          ) : !consentGranted ? (
            <p className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[#8A5200] dark:text-[#F5B74C]">
              <ShieldAlert className="h-3.5 w-3.5" />
              Record caller consent first to unlock the microphone.
            </p>
          ) : (
            <p className="font-indic text-[12.5px] text-[#1A1A1A] dark:text-[#F3F2EE]">
              {interimText}
            </p>
          )}
        </div>
      )}

      {/* Wispr Flow-style Floating Pill */}
      <div
        onMouseEnter={() => !consentGranted && setShowHint(true)}
        onMouseLeave={() => setShowHint(false)}
        className={`pointer-events-auto flex items-center gap-2.5 rounded-full border px-2 py-1.5 shadow-[0_8px_28px_rgba(26,26,26,0.12)] transition-all duration-150 ${
          isListening
            ? "border-[#0F5C4D] bg-[#1A1A1A] text-white"
            : "border-[#DFDBD0] bg-white/95 text-[#1A1A1A] backdrop-blur-md dark:border-[#363636] dark:bg-[#242424]/95 dark:text-[#F3F2EE]"
        }`}
      >
        {/* Mic Trigger */}
        <button
          type="button"
          onClick={onToggleMic}
          disabled={disabled}
          aria-label={isListening ? "Stop and transcribe" : "Start voice capture"}
          className={`flex h-8.5 items-center gap-2 rounded-full px-3.5 text-[12.5px] font-medium transition-all duration-150 ${
            disabled
              ? "cursor-not-allowed bg-[#F3F0E8] text-[#9A958B] dark:bg-[#2D2D2D] dark:text-[#787772]"
              : isListening
              ? "bg-[#0F5C4D] text-white hover:bg-[#0D4E41]"
              : "bg-[#1A1A1A] text-white hover:opacity-90 dark:bg-[#F3F2EE] dark:text-[#141414]"
          }`}
        >
          {isProcessing ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin text-[#0F5C4D]" />
          ) : disabled ? (
            <MicOff className="h-3.5 w-3.5" />
          ) : (
            <Mic
              className={`h-3.5 w-3.5 ${isListening ? "animate-pulse" : ""}`}
            />
          )}
          <span>
            {isLocked
              ? "Locked"
              : !consentGranted
              ? "Consent needed"
              : isProcessing
              ? "Translating..."
              : isListening
              ? "Stop & Translate"
              : "Speak"}
          </span>
          {!disabled && !isListening && !isProcessing && (
            <kbd className="hidden rounded bg-white/15 px-1.5 py-0.5 text-[10px] font-medium text-white/85 sm:inline">
              Space
            </kbd>
          )}
        </button>

        {/* Soft Waveform Visualizer (Wispr Flow style) */}
        <div
          className="flex h-6 items-center gap-[3px] px-1"
          aria-hidden="true"
        >
          {audioLevels.map((lvl, idx) => {
            const heightPx = isListening
              ? Math.max(5, Math.round(lvl * 22))
              : [6, 10, 14, 9, 16, 11, 7, 13, 9, 6][idx % 10];
            return (
              <span
                key={idx}
                className={`w-[2.5px] rounded-full transition-all duration-100 ${
                  isListening
                    ? "bg-[#8CD4C2]"
                    : disabled
                    ? "bg-[#DCD7CC]"
                    : "bg-[#6B6B6B]/55"
                }`}
                style={{ height: `${heightPx}px` }}
              />
            );
          })}
        </div>

        {/* Language Tag & Quick Mic Test */}
        <div className="hidden items-center gap-1.5 border-l border-current/15 pl-2.5 sm:flex">
          <span
            className={`text-[11.5px] font-medium ${
              isListening ? "text-white/80" : "text-[#6B6B6B]"
            }`}
          >
            {LANG_DISPLAY[language]}
          </span>
          <button
            type="button"
            onClick={onOpenMicTest}
            title="Open mic & translation settings"
            className={`rounded-full p-1.5 transition-colors duration-150 ${
              isListening
                ? "text-white/75 hover:bg-white/10 hover:text-white"
                : "text-[#6B6B6B] hover:bg-[#F3F0E8] hover:text-[#1A1A1A]"
            }`}
          >
            <Settings2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}
