"use client";

import React from "react";
import { motion } from "framer-motion";
import {
  CheckCircle2,
  ChevronRight,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  X,
} from "lucide-react";

export interface LiveDemoStepMeta {
  index: number;
  title: string;
  description: string;
  targetArea: "consent" | "transcript" | "conflict" | "followup" | "verify" | "approve";
}

export const LIVE_DEMO_STEPS: LiveDemoStepMeta[] = [
  {
    index: 0,
    title: "1. Consent Gate",
    description:
      "Recording stays locked until the caller gives consent. Press Next or Auto-Play to start the live call.",
    targetArea: "consent",
  },
  {
    index: 1,
    title: "2. Live Telugu-English Capture",
    description:
      "Streaming caller speech into original Telugu script + EN translation while Case Card fields populate live.",
    targetArea: "transcript",
  },
  {
    index: 2,
    title: "3. Conflict & Noise Detection",
    description:
      "Caller mentions ₹12,000 vs ₹15,000 and an unclear August date. Both amounts stay preserved; noisy words show dotted underlines.",
    targetArea: "conflict",
  },
  {
    index: 3,
    title: "4. Ask Next Follow-up",
    description:
      "Caseworker taps the top Telugu prompt; caller supplies contractor phone (98661 44509), Oct 10 payment, ₹40,000 owed, and witness Suresh.",
    targetArea: "followup",
  },
  {
    index: 4,
    title: "5. Resolve & Verify with Basis",
    description:
      "Human caseworker resolves the wage contradiction to ₹15,000/month and verifies it with an explicit basis.",
    targetArea: "verify",
  },
  {
    index: 5,
    title: "6. Ready for Approval & Export",
    description:
      "Required fields & conflicts are clear. Click Approve in the header to lock the record and unlock PDF/JSON export.",
    targetArea: "approve",
  },
];

interface LiveDemoGuideProps {
  currentStep: number;
  isAutoPlaying: boolean;
  isStreamingLine: boolean;
  onToggleAutoPlay: () => void;
  onNextStep: () => void;
  onRestart: () => void;
  onExit: () => void;
}

export function LiveDemoGuide({
  currentStep,
  isAutoPlaying,
  isStreamingLine,
  onToggleAutoPlay,
  onNextStep,
  onRestart,
  onExit,
}: LiveDemoGuideProps) {
  const step = LIVE_DEMO_STEPS[currentStep] || LIVE_DEMO_STEPS[0];
  const isFinished = currentStep >= LIVE_DEMO_STEPS.length - 1 && !isStreamingLine;

  return (
    <motion.div
      initial={{ opacity: 0, y: -6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.18, ease: "easeOut" }}
      className="no-print border-b border-[#DCE7E3] bg-gradient-to-r from-[#E8F3F0] via-[#F4F8F6] to-[#F1EEFB] px-5 py-2.5 dark:border-[#2B3D38] dark:from-[#152B25] dark:via-[#1C2321] dark:to-[#231E30] sm:px-7"
    >
      <div className="flex flex-col justify-between gap-2.5 lg:flex-row lg:items-center">
        <div className="flex min-w-0 items-start gap-2.5">
          <div className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#0F5C4D] text-white">
            {isFinished ? (
              <CheckCircle2 className="h-3.5 w-3.5" />
            ) : (
              <Sparkles className="h-3.5 w-3.5" />
            )}
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[12.5px] font-semibold text-[#0F5C4D] dark:text-[#66CEB7]">
                Guided Live Call Demo · {step.title}
              </span>
              {isStreamingLine && (
                <span className="inline-flex items-center gap-1 rounded-full bg-[#0F5C4D] px-2 py-0.5 text-[10px] font-medium text-white">
                  <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#8CD4C2]" />
                  Live audio streaming
                </span>
              )}
            </div>
            <p className="mt-0.5 text-[12px] text-[#354742] dark:text-[#B5C6C0]">{step.description}</p>
          </div>
        </div>

        {/* Step Progress Dots + Controls */}
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <div className="hidden items-center gap-1 pr-1 sm:flex" aria-hidden="true">
            {LIVE_DEMO_STEPS.map((s) => (
              <span
                key={s.index}
                className={`h-1.5 rounded-full transition-all duration-200 ${
                  s.index === currentStep
                    ? "w-5 bg-[#0F5C4D] dark:bg-[#48B89F]"
                    : s.index < currentStep
                    ? "w-2 bg-[#0F5C4D]/50 dark:bg-[#48B89F]/50"
                    : "w-2 bg-[#C8D6D1] dark:bg-[#3A4743]"
                }`}
              />
            ))}
          </div>

          <button
            type="button"
            onClick={onToggleAutoPlay}
            disabled={isFinished}
            className="inline-flex items-center gap-1 rounded-full border border-[#C6DDD5] bg-white px-3 py-1 text-[11.5px] font-medium text-[#0F5C4D] transition-colors duration-150 hover:bg-[#E8F3F0] disabled:opacity-45 dark:border-[#365049] dark:bg-[#232323] dark:text-[#66CEB7] dark:hover:bg-[#1B332C]"
          >
            {isAutoPlaying ? (
              <>
                <Pause className="h-3 w-3" />
                Pause
              </>
            ) : (
              <>
                <Play className="h-3 w-3" />
                Auto-Play
              </>
            )}
          </button>

          {!isFinished && (
            <button
              type="button"
              onClick={onNextStep}
              disabled={isStreamingLine}
              className="inline-flex items-center gap-1 rounded-full bg-[#1A1A1A] px-3 py-1 text-[11.5px] font-medium text-white transition-opacity duration-150 hover:opacity-90 disabled:opacity-45 dark:bg-[#F3F2EE] dark:text-[#141414]"
            >
              Next Step
              <ChevronRight className="h-3 w-3" />
            </button>
          )}

          <button
            type="button"
            onClick={onRestart}
            title="Restart live demo from Step 1"
            className="inline-flex items-center gap-1 rounded-full border border-[#DCD7CC] bg-white px-2.5 py-1 text-[11.5px] font-medium text-[#4A463F] hover:bg-[#FAF9F6] dark:border-[#353535] dark:bg-[#232323] dark:text-[#D5D4CE] dark:hover:bg-[#2C2C2C]"
          >
            <RotateCcw className="h-3 w-3" />
            Restart
          </button>

          <button
            type="button"
            onClick={onExit}
            aria-label="Exit guided demo"
            className="rounded-full p-1 text-[#57544D] hover:bg-white/80 hover:text-[#1A1A1A] dark:text-[#A1A09A] dark:hover:bg-[#2C2C2C] dark:hover:text-[#F3F2EE]"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </motion.div>
  );
}
