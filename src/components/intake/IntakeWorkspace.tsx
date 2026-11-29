"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  CheckCircle2,
  Edit3,
  FileCheck2,
  Lock,
  Radio,
  RefreshCw,
  ShieldCheck,
  Unlock,
} from "lucide-react";
import {
  CaseRecord,
  CompletenessSummary,
  ConflictRecord,
  FieldKey,
  FollowupQuestion,
  LanguageCode,
} from "@/core/types";
import { buildCalmCopilotStatus } from "@/core/analysis";
import { resolveSpeechConfig } from "@/lib/stt/adapter";
import { useSpeechRecognition } from "@/hooks/use-speech-recognition";
import { TranscriptPanel } from "@/components/transcript/TranscriptPanel";
import { CaseCardPanel } from "@/components/case-card/CaseCardPanel";
import { FloatingMicBar } from "@/components/intake/FloatingMicBar";
import { LiveDemoGuide } from "@/components/intake/LiveDemoGuide";

interface IntakeWorkspaceProps {
  caseRecord: CaseRecord;
  completeness: CompletenessSummary;
  followups: FollowupQuestion[];
  sidebarCollapsed?: boolean;
  liveDemoActive?: boolean;
  liveDemoStep?: number;
  liveDemoAutoPlay?: boolean;
  demoStreaming?: boolean;
  demoInterimText?: string;
  demoAudioLevels?: number[];
  onToggleDemoAutoPlay?: () => void;
  onNextDemoStep?: () => void;
  onRestartDemo?: () => void;
  onExitDemo?: () => void;
  onBackToQueue: () => void;
  onUpdateTitle: (title: string) => void;
  onToggleConsent: (consented: boolean) => void;
  onChangeLanguage: (language: LanguageCode) => void;
  onAddSegment: (payload: {
    speaker: "caller" | "caseworker";
    text: string;
    englishTranslation?: string;
    confidence?: number;
    unclearTokens?: string[];
    languageCode?: "hi-IN" | "te-IN" | "ta-IN" | "en-IN";
    languageLabel?: string;
  }) => void;
  onEditSegment: (segmentId: string, newText: string) => void;
  onReanalyze: () => void;
  onSimulateNextLine: () => void;
  onSimulateNoisyLine: () => void;
  onMarkFollowupAsked: (q: FollowupQuestion) => void;
  onEditFact: (
    fieldKey: FieldKey,
    factId: string | null,
    newValue: string
  ) => void;
  onVerifyFact: (factId: string, basis: string) => void;
  onResolveConflict: (
    conflict: ConflictRecord,
    chosenFactId: string | null,
    resolvedValue: string,
    reason: string
  ) => void;
  onOpenApproval: () => void;
  onReopenCase: () => void;
  onOpenExport: () => void;
  onOpenMicTest: () => void;
}

export function IntakeWorkspace({
  caseRecord,
  completeness,
  followups,
  sidebarCollapsed = false,
  liveDemoActive = false,
  liveDemoStep = 0,
  liveDemoAutoPlay = false,
  demoStreaming = false,
  demoInterimText = "",
  demoAudioLevels,
  onToggleDemoAutoPlay,
  onNextDemoStep,
  onRestartDemo,
  onExitDemo,
  onBackToQueue,
  onUpdateTitle,
  onToggleConsent,
  onChangeLanguage,
  onAddSegment,
  onEditSegment,
  onReanalyze,
  onSimulateNextLine,
  onSimulateNoisyLine,
  onMarkFollowupAsked,
  onEditFact,
  onVerifyFact,
  onResolveConflict,
  onOpenApproval,
  onReopenCase,
  onOpenExport,
  onOpenMicTest,
}: IntakeWorkspaceProps) {
  const [highlightedSegmentId, setHighlightedSegmentId] = useState<
    string | null
  >(null);
  const [noiseAlert, setNoiseAlert] = useState(false);
  const [editingTitle, setEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState(caseRecord.title);

  useEffect(() => {
    setTitleDraft(caseRecord.title);
    setEditingTitle(false);
  }, [caseRecord.id, caseRecord.title]);

  const isLocked = caseRecord.status === "approved";

  const handleFinalSpeech = useCallback(
    (payload: {
      text: string;
      englishTranslation?: string;
      confidence: number;
      languageCode: "hi-IN" | "te-IN" | "ta-IN" | "en-IN";
      languageLabel: string;
    }) => {
      setNoiseAlert(payload.confidence < 0.6);
      onAddSegment({
        speaker: "caller",
        text: payload.text,
        englishTranslation: payload.englishTranslation,
        confidence: payload.confidence,
        languageCode: payload.languageCode,
        languageLabel: payload.languageLabel,
      });
    },
    [onAddSegment]
  );

  const handleNoiseOrSilence = useCallback(() => {
    setNoiseAlert(true);
  }, []);

  const speech = useSpeechRecognition({
    language: caseRecord.language,
    consentGranted: caseRecord.consent.consented && !isLocked,
    onFinalSegment: handleFinalSpeech,
    onNoiseOrSilence: handleNoiseOrSilence,
  });

  // Auto-clear noise alert after 6 seconds
  useEffect(() => {
    if (!noiseAlert) return;
    const t = setTimeout(() => setNoiseAlert(false), 6000);
    return () => clearTimeout(t);
  }, [noiseAlert]);

  // Hold Space shortcut (only when not typing inside an input/textarea)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code !== "Space" || e.repeat) return;
      const tag = (document.activeElement?.tagName || "").toUpperCase();
      if (
        tag === "INPUT" ||
        tag === "TEXTAREA" ||
        tag === "SELECT" ||
        tag === "BUTTON"
      ) {
        return;
      }
      if (!caseRecord.consent.consented || isLocked) return;
      e.preventDefault();
      speech.toggle();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [caseRecord.consent.consented, isLocked, speech]);

  const hasLowConfSegment = caseRecord.segments.some((s) => s.confidence < 0.6);
  const statusMsg = buildCalmCopilotStatus(
    caseRecord,
    completeness,
    speech.isListening || demoStreaming,
    noiseAlert || (hasLowConfSegment && caseRecord.segments[caseRecord.segments.length - 1]?.confidence < 0.6)
  );

  const toneStyles: Record<typeof statusMsg.tone, string> = {
    calm: "border-[#ECE9E2] bg-[#FAF9F6] text-[#4A463F] dark:border-[#2E2E2E] dark:bg-[#232323] dark:text-[#D5D4CE]",
    listening: "border-[#B8DCD2] bg-[#E8F3F0] text-[#0F5C4D] dark:border-[#2E5D50] dark:bg-[#16312A] dark:text-[#66CEB7]",
    warning: "border-[#E9C98E] bg-[#FCF7EC] text-[#8A5200] dark:border-[#5C441E] dark:bg-[#2C2214] dark:text-[#F5B74C]",
    conflict: "border-[#F3C5C2] bg-[#FDEBEB] text-[#96281E] dark:border-[#5C2926] dark:bg-[#321B1A] dark:text-[#F28B82]",
    success: "border-[#B8DCD2] bg-[#E8F3F0] text-[#0F5C4D] dark:border-[#2E5D50] dark:bg-[#16312A] dark:text-[#66CEB7]",
  };

  return (
    <div className="flex h-full flex-col">
      {/* Top Case Header + Consent Gate */}
      <header className="border-b border-[#ECE9E2] bg-white px-5 py-3.5 dark:border-[#2B2B2B] dark:bg-[#1D1D1D] sm:px-7">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={onBackToQueue}
              aria-label="Back to case queue"
              className="rounded-full border border-[#ECE9E2] bg-[#FAF9F6] p-1.5 text-[#6B6B6B] transition-colors duration-150 hover:bg-[#EAE6DC] hover:text-[#1A1A1A] dark:border-[#333333] dark:bg-[#252525] dark:text-[#A1A09A] dark:hover:bg-[#303030] dark:hover:text-[#F3F2EE]"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="tabular-nums text-[12px] font-semibold text-[#6B6B6B] dark:text-[#A1A09A]">
                  {caseRecord.caseNumber}
                </span>
                {isLocked ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#E8F3F0] px-2.5 py-0.5 text-[11px] font-medium text-[#0F5C4D] dark:bg-[#16312A] dark:text-[#66CEB7]">
                    <Lock className="h-3 w-3" />
                    Approved (Read-only)
                  </span>
                ) : (
                  <span className="rounded-full bg-[#F1EEFB] px-2.5 py-0.5 text-[11px] font-medium text-[#5B469E] dark:bg-[#2A233E] dark:text-[#B9A7FF]">
                    {caseRecord.status === "reviewing" ? "Reviewing" : "Draft"}
                  </span>
                )}
                <span className="rounded-full bg-[#F3F0E8] px-2 py-0.5 text-[11px] text-[#6B6B6B] dark:bg-[#282828] dark:text-[#A1A09A]">
                  AI-off · Rule mode
                </span>
              </div>
              {editingTitle && !isLocked ? (
                <div className="mt-1 flex items-center gap-1.5">
                  <input
                    type="text"
                    autoFocus
                    value={titleDraft}
                    onChange={(e) => setTitleDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && titleDraft.trim()) {
                        onUpdateTitle(titleDraft.trim());
                        setEditingTitle(false);
                      } else if (e.key === "Escape") {
                        setTitleDraft(caseRecord.title);
                        setEditingTitle(false);
                      }
                    }}
                    className="w-64 rounded-lg border border-[#0F5C4D] bg-white px-2 py-0.5 text-[15px] font-semibold text-[#1A1A1A] focus:outline-none dark:bg-[#232323] dark:text-[#F3F2EE] sm:w-80"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (titleDraft.trim()) onUpdateTitle(titleDraft.trim());
                      setEditingTitle(false);
                    }}
                    className="rounded-lg bg-[#0F5C4D] p-1 text-white"
                    aria-label="Save case title"
                  >
                    <Check className="h-3.5 w-3.5" />
                  </button>
                </div>
              ) : (
                <div className="mt-0.5 flex items-center gap-1.5">
                  <h1 className="truncate text-[16px] font-semibold text-[#1A1A1A] dark:text-[#F3F2EE]">
                    {caseRecord.title}
                  </h1>
                  {!isLocked && (
                    <button
                      type="button"
                      onClick={() => setEditingTitle(true)}
                      aria-label="Rename case"
                      className="rounded p-1 text-[#8F8B82] hover:bg-[#F3F0E8] hover:text-[#1A1A1A] dark:hover:bg-[#2C2C2C] dark:hover:text-[#F3F2EE]"
                    >
                      <Edit3 className="h-3 w-3" />
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Language Switcher */}
            <select
              aria-label="Intake language"
              value={caseRecord.language}
              disabled={isLocked}
              onChange={(e) => onChangeLanguage(e.target.value as LanguageCode)}
              className="rounded-full border border-[#ECE9E2] bg-[#FAF9F6] px-3 py-1.5 text-[12.5px] font-medium text-[#1A1A1A] focus:border-[#0F5C4D] focus:outline-none disabled:opacity-60 dark:border-[#343434] dark:bg-[#252525] dark:text-[#F3F2EE]"
            >
              <option value="auto">Auto / Mixed</option>
              <option value="te-en">Telugu + English</option>
              <option value="hi-en">Hindi + English</option>
              <option value="ta-en">Tamil + English</option>
              <option value="en">English (IN)</option>
            </select>

            {!isLocked && (
              <button
                type="button"
                onClick={onReanalyze}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#ECE9E2] bg-white px-3 py-1.5 text-[12.5px] font-medium text-[#1A1A1A] transition-colors duration-150 hover:bg-[#FAF9F6] dark:border-[#343434] dark:bg-[#252525] dark:text-[#F3F2EE] dark:hover:bg-[#2D2D2D]"
                title="Re-run deterministic extraction on transcript"
              >
                <RefreshCw className="h-3.5 w-3.5 text-[#6B6B6B] dark:text-[#A1A09A]" />
                Extract
              </button>
            )}

            <button
              type="button"
              onClick={onOpenExport}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#ECE9E2] bg-white px-3.5 py-1.5 text-[12.5px] font-medium text-[#1A1A1A] transition-colors duration-150 hover:bg-[#FAF9F6] dark:border-[#343434] dark:bg-[#252525] dark:text-[#F3F2EE] dark:hover:bg-[#2D2D2D]"
            >
              <FileCheck2 className="h-3.5 w-3.5 text-[#6B6B6B] dark:text-[#A1A09A]" />
              Export
            </button>

            {isLocked ? (
              <button
                type="button"
                onClick={onReopenCase}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#DCD7CC] bg-[#FAF9F6] px-4 py-1.5 text-[12.5px] font-medium text-[#1A1A1A] hover:bg-[#EAE6DC] dark:border-[#343434] dark:bg-[#252525] dark:text-[#F3F2EE] dark:hover:bg-[#303030]"
              >
                <Unlock className="h-3.5 w-3.5" />
                Reopen
              </button>
            ) : (
              <button
                type="button"
                onClick={onOpenApproval}
                className={`inline-flex items-center gap-1.5 rounded-full bg-[#1A1A1A] px-4 py-1.5 text-[12.5px] font-medium text-white shadow-xs transition-all duration-150 hover:opacity-90 dark:bg-[#F3F2EE] dark:text-[#141414] ${
                  liveDemoActive && liveDemoStep === 5
                    ? "ring-2 ring-[#0F5C4D] ring-offset-2 dark:ring-[#48B89F] dark:ring-offset-[#1D1D1D]"
                    : ""
                }`}
              >
                <ShieldCheck className="h-3.5 w-3.5 text-[#8CD4C2] dark:text-[#0F5C4D]" />
                Approve
              </button>
            )}
          </div>
        </div>

        {/* Consent Gate & Calm Copilot Feedback Strip */}
        <div className="mt-3 flex flex-col gap-2.5 lg:flex-row lg:items-center lg:justify-between">
          {/* Consent Toggle (Wispr Flow switch styling) */}
          <div
            className={`flex items-center justify-between gap-3 rounded-xl border px-3.5 py-2 transition-all duration-150 ${
              caseRecord.consent.consented
                ? "border-[#DCE7E3] bg-[#E8F3F0]/55 dark:border-[#2E5D50] dark:bg-[#16312A]/80"
                : "border-[#E9C98E] bg-[#FCF7EC] dark:border-[#5C441E] dark:bg-[#2C2214]"
            } ${
              liveDemoActive && liveDemoStep === 0 && !caseRecord.consent.consented
                ? "ring-2 ring-[#0F5C4D] ring-offset-1 dark:ring-[#48B89F] dark:ring-offset-[#1D1D1D]"
                : ""
            }`}
          >
            <div className="flex items-center gap-2">
              {caseRecord.consent.consented ? (
                <CheckCircle2 className="h-4 w-4 shrink-0 text-[#0F5C4D] dark:text-[#48B89F]" />
              ) : (
                <AlertTriangle className="h-4 w-4 shrink-0 text-[#8A5200] dark:text-[#F5B74C]" />
              )}
              <div>
                <span className="text-[12.5px] font-medium text-[#1A1A1A] dark:text-[#F3F2EE]">
                  Caller has consented to recording
                </span>
                <span className="ml-2 hidden text-[11px] text-[#6B6B6B] dark:text-[#A1A09A] sm:inline">
                  {caseRecord.consent.consented && caseRecord.consent.consentedAt
                    ? `Logged at ${new Date(
                        caseRecord.consent.consentedAt
                      ).toLocaleTimeString("en-IN", {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}`
                    : "Mic stays disabled until toggled on"}
                </span>
              </div>
            </div>

            <button
              type="button"
              role="switch"
              aria-checked={caseRecord.consent.consented}
              disabled={isLocked}
              onClick={() => onToggleConsent(!caseRecord.consent.consented)}
              className={`relative h-6 w-11 shrink-0 rounded-full p-0.5 transition-colors duration-150 disabled:opacity-60 ${
                caseRecord.consent.consented ? "bg-[#0F5C4D]" : "bg-[#C9C4B8] dark:bg-[#464646]"
              }`}
            >
              <span
                className={`block h-5 w-5 rounded-full bg-white shadow-xs transition-transform duration-150 ${
                  caseRecord.consent.consented ? "translate-x-5" : "translate-x-0"
                }`}
              />
            </button>
          </div>

          {/* Calm Non-Judgmental Copilot Message */}
          <div
            className={`flex items-center gap-2 rounded-xl border px-3.5 py-2 text-[12.5px] font-medium transition-colors duration-150 ${
              toneStyles[statusMsg.tone]
            }`}
          >
            {statusMsg.tone === "listening" && (
              <Radio className="h-3.5 w-3.5 shrink-0 animate-pulse" />
            )}
            <span>{statusMsg.text}</span>
          </div>
        </div>
      </header>

      {liveDemoActive &&
        onToggleDemoAutoPlay &&
        onNextDemoStep &&
        onRestartDemo &&
        onExitDemo && (
          <LiveDemoGuide
            currentStep={liveDemoStep}
            isAutoPlaying={liveDemoAutoPlay}
            isStreamingLine={demoStreaming}
            onToggleAutoPlay={onToggleDemoAutoPlay}
            onNextStep={onNextDemoStep}
            onRestart={onRestartDemo}
            onExit={onExitDemo}
          />
        )}

      {/* Main Split Workspace: Transcript (Left) + Case Card (Right) */}
      <div className="grid min-h-0 flex-1 grid-cols-1 gap-4 overflow-hidden bg-[#FAF9F6] p-4 pb-24 dark:bg-[#181818] sm:p-6 sm:pb-20 lg:grid-cols-12">
        <div className="min-h-[380px] lg:col-span-5 lg:h-full lg:overflow-hidden">
          <TranscriptPanel
            caseRecord={caseRecord}
            highlightedSegmentId={highlightedSegmentId}
            interimText={demoInterimText || speech.interimText}
            onAddSegment={(p) => {
              const cfg = resolveSpeechConfig(caseRecord.language);
              onAddSegment({
                ...p,
                languageCode: cfg.browserLang,
                languageLabel: cfg.languageLabel,
              });
            }}
            onEditSegment={onEditSegment}
            onSimulateNextLine={() => {
              setNoiseAlert(false);
              onSimulateNextLine();
            }}
            onSimulateNoisyLine={() => {
              setNoiseAlert(true);
              onSimulateNoisyLine();
            }}
          />
        </div>

        <div className="min-h-[420px] lg:col-span-7 lg:h-full lg:overflow-hidden">
          <CaseCardPanel
            caseRecord={caseRecord}
            completeness={completeness}
            followups={followups}
            onHighlightSegment={setHighlightedSegmentId}
            onMarkFollowupAsked={onMarkFollowupAsked}
            onEditFact={onEditFact}
            onVerifyFact={onVerifyFact}
            onResolveConflict={onResolveConflict}
          />
        </div>
      </div>

      {/* Centered Floating Wispr Flow Mic Pill */}
      <FloatingMicBar
        isListening={speech.isListening || demoStreaming}
        isProcessing={speech.isProcessing}
        consentGranted={caseRecord.consent.consented}
        isLocked={isLocked}
        language={caseRecord.language}
        audioLevels={
          demoStreaming && demoAudioLevels ? demoAudioLevels : speech.audioLevels
        }
        interimText={demoInterimText || speech.interimText}
        statusText={speech.statusText}
        errorMessage={speech.errorMessage}
        sidebarCollapsed={sidebarCollapsed}
        onToggleMic={speech.toggle}
        onOpenMicTest={onOpenMicTest}
      />
    </div>
  );
}
