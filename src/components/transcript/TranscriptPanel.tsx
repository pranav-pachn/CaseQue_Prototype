"use client";

import React, { useEffect, useState } from "react";
import { motion } from "framer-motion";
import {
  AlertCircle,
  Check,
  Edit3,
  Play,
  Plus,
  Send,
  Volume2,
  X,
} from "lucide-react";
import { CaseRecord, TranscriptSegment } from "@/core/types";

interface TranscriptPanelProps {
  caseRecord: CaseRecord;
  highlightedSegmentId: string | null;
  interimText: string;
  onAddSegment: (payload: {
    speaker: "caller" | "caseworker";
    text: string;
    confidence?: number;
    unclearTokens?: string[];
  }) => void;
  onEditSegment: (segmentId: string, newText: string) => void;
  onSimulateNextLine: () => void;
  onSimulateNoisyLine: () => void;
}

function renderTextWithUnclearTokens(
  text: string,
  confidence: number,
  unclearTokens?: string[]
) {
  if (confidence >= 0.6 && (!unclearTokens || unclearTokens.length === 0)) {
    return <span>{text}</span>;
  }

  if (unclearTokens && unclearTokens.length > 0) {
    let parts: Array<{ str: string; unclear: boolean }> = [
      { str: text, unclear: false },
    ];
    for (const token of unclearTokens) {
      const nextParts: Array<{ str: string; unclear: boolean }> = [];
      for (const p of parts) {
        if (p.unclear || !p.str.includes(token)) {
          nextParts.push(p);
          continue;
        }
        const splitIdx = p.str.indexOf(token);
        const before = p.str.slice(0, splitIdx);
        const after = p.str.slice(splitIdx + token.length);
        if (before) nextParts.push({ str: before, unclear: false });
        nextParts.push({ str: token, unclear: true });
        if (after) nextParts.push({ str: after, unclear: false });
      }
      parts = nextParts;
    }

    return (
      <>
        {parts.map((p, idx) =>
          p.unclear ? (
            <span
              key={idx}
              className="unclear-word"
              title="Low audio confidence (< 0.6) — confirm with caller"
            >
              {p.str}
            </span>
          ) : (
            <span key={idx}>{p.str}</span>
          )
        )}
      </>
    );
  }

  // Whole segment low confidence
  return (
    <span
      className="unclear-word"
      title="Low audio confidence (< 0.6) — confirm with caller"
    >
      {text}
    </span>
  );
}

export function TranscriptPanel({
  caseRecord,
  highlightedSegmentId,
  interimText,
  onAddSegment,
  onEditSegment,
  onSimulateNextLine,
  onSimulateNoisyLine,
}: TranscriptPanelProps) {
  const [draftText, setDraftText] = useState("");
  const [speaker, setSpeaker] = useState<"caller" | "caseworker">("caller");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editValue, setEditValue] = useState("");

  useEffect(() => {
    if (!highlightedSegmentId) return;
    const el = document.getElementById(`segment-${highlightedSegmentId}`);
    el?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [highlightedSegmentId]);

  const isLocked = caseRecord.status === "approved";
  const hasSimQueue =
    Array.isArray(caseRecord.simulatedQueue) &&
    caseRecord.simulatedQueue.length > 0;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draftText.trim() || isLocked) return;
    onAddSegment({
      speaker,
      text: draftText.trim(),
      confidence: 0.92,
    });
    setDraftText("");
  };

  const startEdit = (seg: TranscriptSegment) => {
    if (isLocked) return;
    setEditingId(seg.id);
    setEditValue(seg.text);
  };

  const saveEdit = (segId: string) => {
    if (editValue.trim()) {
      onEditSegment(segId, editValue.trim());
    }
    setEditingId(null);
  };

  return (
    <section
      aria-label="Live Transcript"
      className="flex h-full flex-col rounded-2xl border border-[#ECE9E2] bg-white dark:border-[#2E2E2E] dark:bg-[#1F1F1F]"
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#ECE9E2] px-4 py-3 dark:border-[#2E2E2E]">
        <div>
          <h2 className="text-[14px] font-semibold text-[#1A1A1A] dark:text-[#F3F2EE]">
            Live Transcript
          </h2>
          <p className="text-[11.5px] text-[#6B6B6B] dark:text-[#A1A09A]">
            Original script preserved · Click any line to refine wording
          </p>
        </div>

        {!isLocked && (
          <div className="flex items-center gap-1.5">
            {hasSimQueue && (
              <button
                type="button"
                onClick={onSimulateNextLine}
                disabled={!caseRecord.consent.consented}
                title={
                  caseRecord.consent.consented
                    ? "Simulate next incoming caller speech line"
                    : "Record consent first"
                }
                className="inline-flex items-center gap-1 rounded-full bg-[#E8F3F0] px-2.5 py-1 text-[11.5px] font-medium text-[#0F5C4D] transition-colors duration-150 hover:bg-[#D7ECE6] disabled:cursor-not-allowed disabled:opacity-45 dark:bg-[#16312A] dark:text-[#66CEB7] dark:hover:bg-[#1D3E36]"
              >
                <Play className="h-3 w-3" />
                Next Caller Line ({caseRecord.simulatedQueue?.length})
              </button>
            )}
            <button
              type="button"
              onClick={onSimulateNoisyLine}
              disabled={!caseRecord.consent.consented}
              title="Simulate a noisy low-confidence (< 0.6) segment"
              className="inline-flex items-center gap-1 rounded-full border border-[#ECE9E2] bg-[#FAF9F6] px-2.5 py-1 text-[11.5px] font-medium text-[#6B6B6B] transition-colors duration-150 hover:bg-[#F3F0E8] hover:text-[#1A1A1A] disabled:cursor-not-allowed disabled:opacity-45 dark:border-[#333333] dark:bg-[#262626] dark:text-[#A1A09A] dark:hover:bg-[#2E2E2E] dark:hover:text-[#F3F2EE]"
            >
              <Volume2 className="h-3 w-3" />
              Test Noise
            </button>
          </div>
        )}
      </div>

      {/* Segment Stream */}
      <div className="flex-1 space-y-2.5 overflow-y-auto p-4">
        {caseRecord.segments.length === 0 && !interimText ? (
          <div className="flex h-56 flex-col items-center justify-center rounded-xl border border-dashed border-[#DCD7CC] bg-[#FAF9F6] px-5 text-center dark:border-[#383838] dark:bg-[#242424]">
            <p className="font-editorial text-[21px] text-[#1A1A1A] dark:text-[#F3F2EE]">
              Ready when the caller{" "}
              <span className="italic text-[#0F5C4D] dark:text-[#48B89F]">consents</span>.
            </p>
            <p className="mt-1 max-w-sm text-[12.5px] text-[#6B6B6B] dark:text-[#A1A09A]">
              Turn on the consent toggle above, then tap the floating mic pill or type
              the conversation below in Hindi, Telugu, Tamil, or English.
            </p>
            {!isLocked && (
              <button
                type="button"
                disabled={!caseRecord.consent.consented}
                onClick={() =>
                  onAddSegment({
                    speaker: "caller",
                    text: "मेरा नाम Raju Verma है, मैं Okhla Phase 2, Delhi में factory helper हूँ। Contractor Anil Yadav ने pandrah hazaar bola tha, sirf ₹5,000 mila hai. Number 98114 55209.",
                    confidence: 0.91,
                  })
                }
                className="mt-3.5 inline-flex items-center gap-1.5 rounded-full border border-[#DCD7CC] bg-white px-3.5 py-1.5 text-[12px] font-medium text-[#1A1A1A] transition-colors duration-150 hover:bg-[#EAE6DC] disabled:cursor-not-allowed disabled:opacity-45 dark:border-[#3A3A3A] dark:bg-[#2C2C2C] dark:text-[#F3F2EE] dark:hover:bg-[#343434]"
              >
                <Play className="h-3 w-3 text-[#0F5C4D] dark:text-[#48B89F]" />
                Insert sample Hinglish call line
              </button>
            )}
          </div>
        ) : (
          caseRecord.segments.map((seg) => {
            const isHighlighted = highlightedSegmentId === seg.id;
            const isLowConf = seg.confidence < 0.6;
            const isEditing = editingId === seg.id;

            return (
              <motion.div
                key={seg.id}
                id={`segment-${seg.id}`}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.18, ease: "easeOut" }}
                className={`group rounded-xl border p-3 transition-colors duration-150 ${
                  isHighlighted
                    ? "border-[#0F5C4D] bg-[#E8F3F0]/60 shadow-xs dark:border-[#48B89F] dark:bg-[#16312A]/80"
                    : isLowConf
                    ? "border-[#E9C98E] bg-[#FCF7EC] dark:border-[#5C441E] dark:bg-[#2B2214]"
                    : seg.speaker === "caseworker"
                    ? "border-[#E4DFD3] bg-[#F4F1EA]/85 dark:border-[#343434] dark:bg-[#2A2926]"
                    : "border-[#ECE9E2] bg-white hover:bg-[#FAF9F6] dark:border-[#2E2E2E] dark:bg-[#252525] dark:hover:bg-[#2A2A2A]"
                }`}
              >
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className={`rounded-md px-1.5 py-0.5 text-[10.5px] font-semibold uppercase tracking-wide ${
                        seg.speaker === "caller"
                          ? "bg-[#1A1A1A] text-white dark:bg-[#F3F2EE] dark:text-[#141414]"
                          : "bg-[#EAE6DC] text-[#4A463F] dark:bg-[#383838] dark:text-[#D5D4CE]"
                      }`}
                    >
                      {seg.speaker}
                    </span>
                    <span className="rounded-md bg-white px-1.5 py-0.5 text-[10.5px] font-medium text-[#6B6B6B] ring-1 ring-[#ECE9E2] dark:bg-[#1D1D1D] dark:text-[#A1A09A] dark:ring-[#363636]">
                      {seg.languageLabel}
                    </span>
                    {isLowConf && (
                      <span className="inline-flex items-center gap-1 rounded-md bg-[#F6E3C3] px-1.5 py-0.5 text-[10.5px] font-medium text-[#8A5200]">
                        <AlertCircle className="h-2.5 w-2.5" />
                        Low clarity ({Math.round(seg.confidence * 100)}%)
                      </span>
                    )}
                    {seg.edited && (
                      <span className="text-[10.5px] text-[#6B6B6B]">
                        · edited
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5">
                    <span className="tabular-nums text-[10.5px] text-[#8F8B82]">
                      {new Date(seg.createdAt).toLocaleTimeString("en-IN", {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </span>
                    {!isLocked && !isEditing && (
                      <button
                        type="button"
                        onClick={() => startEdit(seg)}
                        aria-label="Edit transcript line"
                        className="rounded-md p-1 text-[#8F8B82] opacity-0 transition-opacity duration-150 group-hover:opacity-100 hover:bg-[#EAE6DC] hover:text-[#1A1A1A] focus:opacity-100"
                      >
                        <Edit3 className="h-3 w-3" />
                      </button>
                    )}
                  </div>
                </div>

                {isEditing ? (
                  <div className="space-y-2">
                    <textarea
                      value={editValue}
                      onChange={(e) => setEditValue(e.target.value)}
                      rows={2}
                      className="font-indic w-full rounded-lg border border-[#0F5C4D] bg-white p-2 text-[13.5px] leading-relaxed text-[#1A1A1A] focus:outline-none"
                    />
                    <div className="flex items-center justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        className="inline-flex items-center gap-1 rounded-lg border border-[#ECE9E2] bg-white px-2.5 py-1 text-[11.5px] font-medium text-[#6B6B6B]"
                      >
                        <X className="h-3 w-3" />
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={() => saveEdit(seg.id)}
                        className="inline-flex items-center gap-1 rounded-lg bg-[#0F5C4D] px-2.5 py-1 text-[11.5px] font-medium text-white"
                      >
                        <Check className="h-3 w-3" />
                        Save &amp; Re-extract
                      </button>
                    </div>
                  </div>
                ) : (
                  <div>
                    <p className="font-indic text-[13.5px] leading-relaxed text-[#1A1A1A] dark:text-[#F3F2EE]">
                      {renderTextWithUnclearTokens(
                        seg.text,
                        seg.confidence,
                        seg.unclearTokens
                      )}
                    </p>
                    {seg.englishTranslation && (
                      <p className="mt-1.5 border-t border-[#ECE9E2]/80 pt-1.5 text-[12px] leading-relaxed text-[#57544D] dark:border-[#363636] dark:text-[#B5B4AE]">
                        <span className="mr-1.5 rounded bg-[#EAE6DC] px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-[#4A463F] dark:bg-[#343434] dark:text-[#D5D4CE]">
                          EN
                        </span>
                        {seg.englishTranslation}
                      </p>
                    )}
                  </div>
                )}
              </motion.div>
            );
          })
        )}

        {interimText && (
          <div className="rounded-xl border border-dashed border-[#0F5C4D]/40 bg-[#E8F3F0]/40 p-3 dark:border-[#48B89F]/40 dark:bg-[#16312A]/50">
            <div className="mb-1 text-[10.5px] font-semibold uppercase tracking-wide text-[#0F5C4D] dark:text-[#48B89F]">
              Listening (interim)
            </div>
            <p className="font-indic text-[13.5px] italic text-[#4A463F] dark:text-[#D5D4CE]">
              {interimText}
            </p>
          </div>
        )}
      </div>

      {/* Manual Transcript Fallback / Quick Entry */}
      <form
        onSubmit={handleSubmit}
        className="border-t border-[#ECE9E2] bg-[#FAF9F6] p-3 dark:border-[#2E2E2E] dark:bg-[#232323]"
      >
        <div className="mb-2 flex items-center justify-between">
          <div className="inline-flex rounded-lg border border-[#ECE9E2] bg-white p-0.5 dark:border-[#343434] dark:bg-[#1B1B1B]">
            {(["caller", "caseworker"] as const).map((role) => (
              <button
                key={role}
                type="button"
                disabled={isLocked}
                onClick={() => setSpeaker(role)}
                className={`rounded-md px-2.5 py-0.5 text-[11px] font-medium capitalize transition-colors duration-150 ${
                  speaker === role
                    ? "bg-[#1A1A1A] text-white dark:bg-[#F3F2EE] dark:text-[#141414]"
                    : "text-[#6B6B6B] hover:text-[#1A1A1A] dark:text-[#A1A09A] dark:hover:text-[#F3F2EE]"
                }`}
              >
                {role}
              </button>
            ))}
          </div>
          <span className="text-[11px] text-[#6B6B6B] dark:text-[#A1A09A]">
            Manual fallback always available
          </span>
        </div>

        <div className="flex items-end gap-2">
          <textarea
            value={draftText}
            onChange={(e) => setDraftText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                handleSubmit(e);
              }
            }}
            disabled={isLocked || !caseRecord.consent.consented}
            rows={2}
            placeholder={
              isLocked
                ? "Approved cases are read-only. Reopen to add notes."
                : !caseRecord.consent.consented
                ? "Toggle caller consent above to start documenting..."
                : "Type or paste Hindi, Telugu, Tamil, or English line (e.g., Contractor number 98480 11223, pandrah hazaar bola tha)..."
            }
            className="font-indic flex-1 resize-none rounded-xl border border-[#ECE9E2] bg-white px-3 py-2 text-[13px] text-[#1A1A1A] placeholder:text-[#8F8B82] focus:border-[#0F5C4D] focus:outline-none disabled:bg-[#F3F0E8] dark:border-[#343434] dark:bg-[#1B1B1B] dark:text-[#F3F2EE] dark:disabled:bg-[#2A2A2A]"
          />
          <button
            type="submit"
            disabled={isLocked || !caseRecord.consent.consented || !draftText.trim()}
            className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl bg-[#1A1A1A] px-3.5 text-[12.5px] font-medium text-white transition-opacity duration-150 hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40 dark:bg-[#F3F2EE] dark:text-[#141414]"
          >
            <Plus className="h-3.5 w-3.5" />
            Add
            <Send className="hidden h-3 w-3 sm:inline" />
          </button>
        </div>
      </form>
    </section>
  );
}
