"use client";

import React, { useState } from "react";
import { motion } from "framer-motion";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Edit2,
  HelpCircle,
  MessageSquareQuote,
  ShieldCheck,
  X,
} from "lucide-react";
import {
  CaseFact,
  CaseRecord,
  CompletenessSummary,
  ConflictRecord,
  FieldKey,
  FollowupQuestion,
} from "@/core/types";
import { FIELD_GROUPS, FIELD_SPECS } from "@/core/fields";

interface CaseCardPanelProps {
  caseRecord: CaseRecord;
  completeness: CompletenessSummary;
  followups: FollowupQuestion[];
  onHighlightSegment: (segmentId: string | null) => void;
  onMarkFollowupAsked: (question: FollowupQuestion) => void;
  onEditFact: (fieldKey: FieldKey, factId: string | null, newValue: string) => void;
  onVerifyFact: (factId: string, basis: string) => void;
  onResolveConflict: (
    conflict: ConflictRecord,
    chosenFactId: string | null,
    resolvedValue: string,
    reason: string
  ) => void;
}

const VERIFICATION_BASIS_PRESETS = [
  "Caller confirmed verbally",
  "WhatsApp screenshot checked",
  "UPI / bank receipt verified",
  "Attendance card / muster slip seen",
];

function StatusPill({
  status,
}: {
  status: CaseFact["evidenceStatus"] | "Missing" | "Needs confirmation";
}) {
  switch (status) {
    case "Verified":
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-[#E8F3F0] px-2 py-0.5 text-[10.5px] font-medium text-[#0F5C4D] dark:bg-[#16312A] dark:text-[#66CEB7]">
          <ShieldCheck className="h-3 w-3" />
          Verified
        </span>
      );
    case "Claimed":
      return (
        <span className="rounded-full bg-[#F1EEFB] px-2 py-0.5 text-[10.5px] font-medium text-[#5B469E] dark:bg-[#2A233E] dark:text-[#B9A7FF]">
          Claimed
        </span>
      );
    case "Unclear":
    case "Needs confirmation":
      return (
        <span className="rounded-full bg-[#F6E3C3] px-2 py-0.5 text-[10.5px] font-medium text-[#8A5200] dark:bg-[#3A2B15] dark:text-[#F5B74C]">
          {status}
        </span>
      );
    case "Conflicting":
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-[#FDEBEB] px-2 py-0.5 text-[10.5px] font-medium text-[#B42318] dark:bg-[#3A1E1E] dark:text-[#F28B82]">
          <AlertTriangle className="h-3 w-3" />
          Conflicting
        </span>
      );
    default:
      return (
        <span className="rounded-full bg-[#F3F0E8] px-2 py-0.5 text-[10.5px] font-medium text-[#6B6B6B] dark:bg-[#2C2C2C] dark:text-[#A1A09A]">
          Missing
        </span>
      );
  }
}

export function CaseCardPanel({
  caseRecord,
  completeness,
  followups,
  onHighlightSegment,
  onMarkFollowupAsked,
  onEditFact,
  onVerifyFact,
  onResolveConflict,
}: CaseCardPanelProps) {
  const [editingField, setEditingField] = useState<FieldKey | null>(null);
  const [editDraft, setEditDraft] = useState("");
  const [verifyingFactId, setVerifyingFactId] = useState<string | null>(null);
  const [basisInput, setBasisInput] = useState(VERIFICATION_BASIS_PRESETS[0]);
  const [resolvingConflictId, setResolvingConflictId] = useState<string | null>(
    null
  );
  const [customResolveVal, setCustomResolveVal] = useState("");
  const [resolveReason, setResolveReason] = useState("");
  const [cardFilter, setCardFilter] = useState<"all" | "attention" | "verified">("all");
  const [selectedLangScript, setSelectedLangScript] = useState<
    "hi" | "te" | "ta"
  >(
    caseRecord.language === "hi-en"
      ? "hi"
      : caseRecord.language === "ta-en"
      ? "ta"
      : "te"
  );

  const isLocked = caseRecord.status === "approved";
  const openConflicts = caseRecord.conflicts.filter((c) => !c.resolved);

  const beginEditField = (fieldKey: FieldKey, currentVal: string) => {
    if (isLocked) return;
    setVerifyingFactId(null);
    setEditingField(fieldKey);
    setEditDraft(currentVal);
  };

  const submitEditField = (fieldKey: FieldKey, factId: string | null) => {
    if (editDraft.trim()) {
      onEditFact(fieldKey, factId, editDraft.trim());
    }
    setEditingField(null);
  };

  return (
    <section
      aria-label="Structured Case Card"
      className="flex h-full flex-col space-y-4 overflow-y-auto pr-0.5 pb-24"
    >
      {/* 1. Completeness & Gap Chips */}
      <div className="rounded-2xl border border-[#ECE9E2] bg-white p-4 dark:border-[#2E2E2E] dark:bg-[#1F1F1F]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-[14px] font-semibold text-[#1A1A1A] dark:text-[#F3F2EE]">
              Case Completeness
            </h2>
            <p className="text-[11.5px] text-[#6B6B6B] dark:text-[#A1A09A]">
              Documentation coverage only — never judges validity or legal merit
            </p>
          </div>
          <div className="text-right">
            <span className="tabular-nums text-[20px] font-semibold text-[#1A1A1A] dark:text-[#F3F2EE]">
              {completeness.weightedScore}%
            </span>
          </div>
        </div>

        {/* Tier Breakdown (prevents weighted score from hiding missing required fields) */}
        <div className="mt-3 grid grid-cols-3 gap-2 rounded-xl bg-[#FAF9F6] p-2.5 text-center dark:bg-[#252525]">
          <div>
            <div className="text-[10.5px] font-medium uppercase tracking-wide text-[#6B6B6B] dark:text-[#A1A09A]">
              Required (×3)
            </div>
            <div className="tabular-nums mt-0.5 text-[13.5px] font-semibold text-[#1A1A1A] dark:text-[#F3F2EE]">
              {completeness.requiredComplete}/{completeness.requiredTotal}
            </div>
          </div>
          <div className="border-x border-[#ECE9E2] dark:border-[#333333]">
            <div className="text-[10.5px] font-medium uppercase tracking-wide text-[#6B6B6B] dark:text-[#A1A09A]">
              Important (×2)
            </div>
            <div className="tabular-nums mt-0.5 text-[13.5px] font-semibold text-[#1A1A1A] dark:text-[#F3F2EE]">
              {completeness.importantComplete}/{completeness.importantTotal}
            </div>
          </div>
          <div>
            <div className="text-[10.5px] font-medium uppercase tracking-wide text-[#6B6B6B] dark:text-[#A1A09A]">
              Optional (×1)
            </div>
            <div className="tabular-nums mt-0.5 text-[13.5px] font-semibold text-[#1A1A1A] dark:text-[#F3F2EE]">
              {completeness.optionalComplete}/{completeness.optionalTotal}
            </div>
          </div>
        </div>

        {/* Missing / Unclear Amber Chips */}
        {completeness.missingChips.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {completeness.missingChips.slice(0, 6).map((chip) => (
              <button
                key={chip.fieldKey}
                type="button"
                disabled={isLocked}
                onClick={() => beginEditField(chip.fieldKey, "")}
                className="inline-flex items-center gap-1 rounded-full bg-[#F6E3C3] px-2.5 py-1 text-[11.5px] font-medium text-[#8A5200] transition-opacity duration-150 hover:opacity-85 disabled:cursor-default dark:bg-[#3A2B15] dark:text-[#F5B74C]"
              >
                <span>{chip.label}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* 2. Conflict Cards (Preserved contradictions, never silently overwritten) */}
      {openConflicts.length > 0 && (
        <div className="space-y-3">
          {openConflicts.map((conflict) => {
            const isResolving = resolvingConflictId === conflict.id;
            return (
              <div
                key={conflict.id}
                className="rounded-2xl border border-[#F3C5C2] bg-[#FDEBEB]/70 p-4 dark:border-[#5C2926] dark:bg-[#321B1A]/75"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <AlertTriangle className="h-4 w-4 shrink-0 text-[#B42318] dark:text-[#F28B82]" />
                    <div>
                      <h3 className="text-[13.5px] font-semibold text-[#7A1810] dark:text-[#F6ACA6]">
                        Contradiction on {conflict.fieldLabel}
                      </h3>
                      <p className="text-[11.5px] text-[#96281E] dark:text-[#E59B95]">
                        Both reported values are preserved. Confirm with caller before approval.
                      </p>
                    </div>
                  </div>
                </div>

                <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {conflict.assertions.map((assertion) => (
                    <div
                      key={assertion.id}
                      onMouseEnter={() =>
                        onHighlightSegment(assertion.sourceSegmentId)
                      }
                      onMouseLeave={() => onHighlightSegment(null)}
                      className="flex flex-col justify-between rounded-xl border border-[#F3C5C2] bg-white p-3 dark:border-[#4D2624] dark:bg-[#1F1F1F]"
                    >
                      <div>
                        <div className="text-[13.5px] font-semibold text-[#1A1A1A] dark:text-[#F3F2EE]">
                          {assertion.displayValue}
                        </div>
                        {assertion.sourceQuote && (
                          <p className="font-indic mt-1 text-[11.5px] leading-snug text-[#6B6B6B] dark:text-[#A1A09A]">
                            “{assertion.sourceQuote}”
                          </p>
                        )}
                      </div>

                      {!isLocked && (
                        <button
                          type="button"
                          onClick={() =>
                            onResolveConflict(
                              conflict,
                              assertion.id,
                              assertion.displayValue,
                              `Selected caller statement: ${assertion.displayValue}`
                            )
                          }
                          className="mt-2.5 w-full rounded-lg border border-[#ECE9E2] bg-[#FAF9F6] px-2.5 py-1.5 text-[11.5px] font-medium text-[#1A1A1A] transition-colors duration-150 hover:bg-[#1A1A1A] hover:text-white dark:border-[#343434] dark:bg-[#282828] dark:text-[#F3F2EE] dark:hover:bg-[#F3F2EE] dark:hover:text-[#141414]"
                        >
                          Use {assertion.displayValue}
                        </button>
                      )}
                    </div>
                  ))}
                </div>

                {!isLocked && (
                  <div className="mt-2.5">
                    {!isResolving ? (
                      <button
                        type="button"
                        onClick={() => {
                          setResolvingConflictId(conflict.id);
                          setCustomResolveVal(
                            conflict.assertions[0]?.displayValue || ""
                          );
                          setResolveReason("");
                        }}
                        className="text-[11.5px] font-medium text-[#7A1810] underline underline-offset-2"
                      >
                        Enter custom resolved value + reason
                      </button>
                    ) : (
                      <div className="mt-2 space-y-2 rounded-xl border border-[#F3C5C2] bg-white p-3">
                        <input
                          type="text"
                          value={customResolveVal}
                          onChange={(e) => setCustomResolveVal(e.target.value)}
                          placeholder="Resolved value (e.g., ₹15,000 / month)"
                          className="w-full rounded-lg border border-[#ECE9E2] px-2.5 py-1.5 text-[12.5px] focus:border-[#0F5C4D] focus:outline-none"
                        />
                        <input
                          type="text"
                          value={resolveReason}
                          onChange={(e) => setResolveReason(e.target.value)}
                          placeholder="Resolution reason (e.g., Caller clarified ₹12k was contractor's later offer)"
                          className="w-full rounded-lg border border-[#ECE9E2] px-2.5 py-1.5 text-[12px] focus:border-[#0F5C4D] focus:outline-none"
                        />
                        <div className="flex justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => setResolvingConflictId(null)}
                            className="rounded-lg border border-[#ECE9E2] px-2.5 py-1 text-[11.5px] text-[#6B6B6B]"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            disabled={!customResolveVal.trim() || !resolveReason.trim()}
                            onClick={() => {
                              onResolveConflict(
                                conflict,
                                null,
                                customResolveVal.trim(),
                                resolveReason.trim()
                              );
                              setResolvingConflictId(null);
                            }}
                            className="rounded-lg bg-[#1A1A1A] px-3 py-1 text-[11.5px] font-medium text-white disabled:opacity-40"
                          >
                            Resolve conflict
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* 3. Ask Next — Prioritized Follow-ups (max 3) */}
      {!isLocked && followups.length > 0 && (
        <div className="rounded-2xl border border-[#ECE9E2] bg-white p-4 dark:border-[#2E2E2E] dark:bg-[#1F1F1F]">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <HelpCircle className="h-4 w-4 text-[#0F5C4D] dark:text-[#48B89F]" />
              <h3 className="text-[13.5px] font-semibold text-[#1A1A1A] dark:text-[#F3F2EE]">
                Ask Next
              </h3>
              <span className="text-[11.5px] text-[#6B6B6B] dark:text-[#A1A09A]">
                · Top {followups.length} prioritized
              </span>
            </div>

            <div className="inline-flex rounded-lg border border-[#ECE9E2] bg-[#FAF9F6] p-0.5 text-[11px] dark:border-[#343434] dark:bg-[#252525]">
              {(
                [
                  { id: "te", label: "తెలుగు" },
                  { id: "hi", label: "हिन्दी" },
                  { id: "ta", label: "தமிழ்" },
                ] as const
              ).map((lang) => (
                <button
                  key={lang.id}
                  type="button"
                  onClick={() => setSelectedLangScript(lang.id)}
                  className={`rounded-md px-2 py-0.5 font-medium transition-colors duration-150 ${
                    selectedLangScript === lang.id
                      ? "bg-white text-[#1A1A1A] shadow-2xs dark:bg-[#333333] dark:text-[#F3F2EE]"
                      : "text-[#6B6B6B] dark:text-[#A1A09A]"
                  }`}
                >
                  {lang.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            {followups.map((q) => {
              const translated =
                selectedLangScript === "hi"
                  ? q.hindi
                  : selectedLangScript === "ta"
                  ? q.tamil
                  : q.telugu;
              return (
                <div
                  key={q.id}
                  className="flex flex-col justify-between gap-2.5 rounded-xl border border-[#ECE9E2] bg-[#FAF9F6] p-3 dark:border-[#333333] dark:bg-[#252525] sm:flex-row sm:items-center"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[10.5px] font-semibold uppercase tracking-wide text-[#8A5200] dark:text-[#F5B74C]">
                        {q.reasonLabel}
                      </span>
                      <span className="text-[10.5px] text-[#8F8B82]">
                        · {q.templateLabel}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[13px] font-medium text-[#1A1A1A] dark:text-[#F3F2EE]">
                      {q.english}
                    </p>
                    <p className="font-indic mt-0.5 text-[12.5px] text-[#4A463F] dark:text-[#C5C4BE]">
                      {translated}
                    </p>
                  </div>

                  <button
                    type="button"
                    disabled={q.asked}
                    onClick={() => onMarkFollowupAsked(q)}
                    className={`inline-flex shrink-0 items-center gap-1 rounded-full px-3 py-1.5 text-[12px] font-medium transition-colors duration-150 ${
                      q.asked
                        ? "bg-[#E8F3F0] text-[#0F5C4D] dark:bg-[#16312A] dark:text-[#66CEB7]"
                        : "border border-[#DCD7CC] bg-white text-[#1A1A1A] hover:bg-[#1A1A1A] hover:text-white dark:border-[#3C3C3C] dark:bg-[#2D2D2D] dark:text-[#F3F2EE] dark:hover:bg-[#F3F2EE] dark:hover:text-[#141414]"
                    }`}
                  >
                    <Check className="h-3.5 w-3.5" />
                    {q.asked ? "Asked" : "Asked"}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* 4. Structured Case Card (All 18 Fields Grouped) */}
      <div className="rounded-2xl border border-[#ECE9E2] bg-white dark:border-[#2E2E2E] dark:bg-[#1F1F1F]">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#ECE9E2] px-4 py-3 dark:border-[#2E2E2E]">
          <div>
            <h3 className="text-[14px] font-semibold text-[#1A1A1A] dark:text-[#F3F2EE]">
              Structured Case Card
            </h3>
            <p className="text-[11.5px] text-[#6B6B6B] dark:text-[#A1A09A]">
              Claims remain &ldquo;Claimed&rdquo; until a caseworker verifies with an explicit basis.
            </p>
          </div>

          <div className="inline-flex rounded-lg border border-[#ECE9E2] bg-[#FAF9F6] p-0.5 text-[11px] dark:border-[#343434] dark:bg-[#252525]">
            {(
              [
                { id: "all", label: "All 18" },
                { id: "attention", label: "Needs attention" },
                { id: "verified", label: "Verified" },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setCardFilter(tab.id)}
                className={`rounded-md px-2.5 py-1 font-medium transition-colors duration-150 ${
                  cardFilter === tab.id
                    ? "bg-white text-[#1A1A1A] shadow-2xs dark:bg-[#333333] dark:text-[#F3F2EE]"
                    : "text-[#6B6B6B] hover:text-[#1A1A1A] dark:text-[#A1A09A] dark:hover:text-[#F3F2EE]"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="divide-y divide-[#ECE9E2] dark:divide-[#2E2E2E]">
          {cardFilter === "verified" &&
            !caseRecord.facts.some(
              (f) => f.active && f.evidenceStatus === "Verified"
            ) && (
              <div className="px-4 py-8 text-center text-[12.5px] text-[#6B6B6B]">
                No fields verified yet. Click <strong>Verify with basis</strong> on any claimed detail to log confirmation.
              </div>
            )}
          {cardFilter === "attention" &&
            FIELD_SPECS.every(
              (s) => completeness.fieldStatuses[s.key] === "Complete"
            ) && (
              <div className="px-4 py-8 text-center text-[12.5px] text-[#0F5C4D]">
                All 18 fields are documented with no missing or conflicting items.
              </div>
            )}
          {FIELD_GROUPS.map((group) => {
            const specs = FIELD_SPECS.filter((s) => {
              if (s.group !== group.id) return false;
              const fieldFacts = caseRecord.facts.filter(
                (f) => f.active && f.fieldKey === s.key
              );
              const compStatus = completeness.fieldStatuses[s.key];
              if (cardFilter === "attention") {
                return compStatus !== "Complete";
              }
              if (cardFilter === "verified") {
                return fieldFacts.some((f) => f.evidenceStatus === "Verified");
              }
              return true;
            });
            if (specs.length === 0) return null;
            return (
              <div key={group.id} className="p-4">
                <h4 className="mb-2.5 text-[11.5px] font-semibold uppercase tracking-wider text-[#6B6B6B]">
                  {group.title}
                </h4>

                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {specs.map((spec) => {
                    const fieldFacts = caseRecord.facts.filter(
                      (f) => f.active && f.fieldKey === spec.key
                    );
                    const primaryFact = fieldFacts[0] || null;
                    const compStatus = completeness.fieldStatuses[spec.key];
                    const isEditing = editingField === spec.key;
                    const isFullWidth =
                      spec.key === "complaint_description" ||
                      spec.key === "timeline_events" ||
                      fieldFacts.length > 1 ||
                      isEditing;

                    return (
                      <motion.div
                        key={spec.key}
                        initial={primaryFact ? { opacity: 0.78, scale: 0.99 } : false}
                        animate={{ opacity: 1, scale: 1 }}
                        transition={{ duration: 0.2, ease: "easeOut" }}
                        onMouseEnter={() =>
                          primaryFact?.sourceSegmentId &&
                          onHighlightSegment(primaryFact.sourceSegmentId)
                        }
                        onMouseLeave={() => onHighlightSegment(null)}
                        className={`rounded-xl border border-[#ECE9E2] bg-[#FAF9F6]/70 p-3 transition-colors duration-150 hover:bg-[#FAF9F6] dark:border-[#303030] dark:bg-[#252525] dark:hover:bg-[#2A2A2A] ${
                          isFullWidth ? "sm:col-span-2" : ""
                        }`}
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="flex items-center gap-1.5">
                            <span className="text-[12.5px] font-medium text-[#1A1A1A] dark:text-[#F3F2EE]">
                              {spec.label}
                            </span>
                            {spec.tier === "required" && (
                              <span
                                title="Required field (weight 3)"
                                className="rounded bg-[#EAE6DC] px-1.5 py-0.5 text-[9.5px] font-semibold uppercase text-[#4A463F] dark:bg-[#353535] dark:text-[#D0CFC8]"
                              >
                                Req
                              </span>
                            )}
                          </div>

                          <div className="flex items-center gap-1.5">
                            <StatusPill
                              status={
                                primaryFact
                                  ? primaryFact.evidenceStatus
                                  : compStatus === "Missing"
                                  ? "Missing"
                                  : "Needs confirmation"
                              }
                            />
                            {!isLocked && !isEditing && (
                              <button
                                type="button"
                                onClick={() =>
                                  beginEditField(
                                    spec.key,
                                    primaryFact?.displayValue || ""
                                  )
                                }
                                className="rounded-md p-1 text-[#6B6B6B] transition-colors duration-150 hover:bg-[#EAE6DC] hover:text-[#1A1A1A]"
                                title="Edit field"
                              >
                                <Edit2 className="h-3 w-3" />
                              </button>
                            )}
                          </div>
                        </div>

                        {isEditing ? (
                          <div className="mt-2 space-y-2">
                            <input
                              type="text"
                              autoFocus
                              value={editDraft}
                              onChange={(e) => setEditDraft(e.target.value)}
                              placeholder={spec.placeholder}
                              onKeyDown={(e) => {
                                if (e.key === "Enter") {
                                  submitEditField(
                                    spec.key,
                                    primaryFact?.id || null
                                  );
                                }
                              }}
                              className="w-full rounded-lg border border-[#0F5C4D] bg-white px-2.5 py-1.5 text-[13px] text-[#1A1A1A] focus:outline-none"
                            />
                            <div className="flex justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => setEditingField(null)}
                                className="inline-flex items-center gap-1 rounded-lg border border-[#ECE9E2] bg-white px-2.5 py-1 text-[11.5px] text-[#6B6B6B]"
                              >
                                <X className="h-3 w-3" />
                                Cancel
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  submitEditField(
                                    spec.key,
                                    primaryFact?.id || null
                                  )
                                }
                                className="inline-flex items-center gap-1 rounded-lg bg-[#1A1A1A] px-2.5 py-1 text-[11.5px] font-medium text-white"
                              >
                                <Check className="h-3 w-3" />
                                Save
                              </button>
                            </div>
                          </div>
                        ) : fieldFacts.length === 0 ? (
                          <p className="mt-1 text-[12px] italic text-[#8F8B82]">
                            {spec.placeholder}
                          </p>
                        ) : (
                          <div className="mt-1.5 space-y-2">
                            {fieldFacts.map((fact) => {
                              const isVerifying = verifyingFactId === fact.id;
                              return (
                                <div key={fact.id} className="space-y-1">
                                  {spec.key === "timeline_events" &&
                                  fact.displayValue.includes("→") ? (
                                    <div className="space-y-1.5 py-0.5">
                                      <div className="flex flex-wrap items-center gap-1.5">
                                        {fact.displayValue
                                          .split("→")
                                          .map((stepTxt, idx, arr) => (
                                            <React.Fragment key={idx}>
                                              <span className="inline-flex items-center gap-1.5 rounded-lg border border-[#ECE9E2] bg-white px-2.5 py-1 text-[12px] font-medium text-[#1A1A1A] dark:border-[#383838] dark:bg-[#1D1D1D] dark:text-[#F3F2EE]">
                                                <span className="h-1.5 w-1.5 rounded-full bg-[#0F5C4D] dark:bg-[#48B89F]" />
                                                {stepTxt.trim()}
                                              </span>
                                              {idx < arr.length - 1 && (
                                                <span className="text-[11px] text-[#8F8B82]">
                                                  →
                                                </span>
                                              )}
                                            </React.Fragment>
                                          ))}
                                      </div>
                                      <span className="block text-[10.5px] text-[#8F8B82]">
                                        via {fact.origin}
                                      </span>
                                    </div>
                                  ) : (
                                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                                      <span className="text-[13.5px] font-semibold text-[#1A1A1A] dark:text-[#F3F2EE]">
                                        {fact.displayValue}
                                      </span>
                                      <span className="text-[10.5px] text-[#8F8B82]">
                                        via {fact.origin}
                                      </span>
                                    </div>
                                  )}

                                  {fact.sourceQuote && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        onHighlightSegment(fact.sourceSegmentId)
                                      }
                                      className="flex items-start gap-1.5 text-left text-[11.5px] text-[#6B6B6B] hover:text-[#0F5C4D]"
                                    >
                                      <MessageSquareQuote className="mt-0.5 h-3 w-3 shrink-0" />
                                      <span className="font-indic line-clamp-2">
                                        “{fact.sourceQuote}”
                                      </span>
                                    </button>
                                  )}

                                  {fact.evidenceStatus === "Verified" &&
                                    fact.verificationBasis && (
                                      <div className="inline-flex items-center gap-1 rounded-md bg-[#E8F3F0] px-2 py-0.5 text-[11px] text-[#0F5C4D]">
                                        <CheckCircle2 className="h-3 w-3" />
                                        Basis: {fact.verificationBasis}
                                      </div>
                                    )}

                                  {!isLocked &&
                                    fact.evidenceStatus !== "Verified" &&
                                    fact.evidenceStatus !== "Conflicting" && (
                                      <div className="pt-0.5">
                                        {!isVerifying ? (
                                          <button
                                            type="button"
                                            onClick={() => {
                                              setVerifyingFactId(fact.id);
                                              setBasisInput(
                                                VERIFICATION_BASIS_PRESETS[0]
                                              );
                                            }}
                                            className="inline-flex items-center gap-1 text-[11.5px] font-medium text-[#0F5C4D] hover:underline"
                                          >
                                            <ShieldCheck className="h-3 w-3" />
                                            Verify with basis
                                          </button>
                                        ) : (
                                          <div className="mt-1.5 space-y-1.5 rounded-lg border border-[#DCE7E3] bg-white p-2.5">
                                            <div className="flex flex-wrap gap-1">
                                              {VERIFICATION_BASIS_PRESETS.map(
                                                (preset) => (
                                                  <button
                                                    key={preset}
                                                    type="button"
                                                    onClick={() =>
                                                      setBasisInput(preset)
                                                    }
                                                    className={`rounded-full px-2 py-0.5 text-[10.5px] ${
                                                      basisInput === preset
                                                        ? "bg-[#0F5C4D] text-white"
                                                        : "bg-[#F3F0E8] text-[#4A463F]"
                                                    }`}
                                                  >
                                                    {preset}
                                                  </button>
                                                )
                                              )}
                                            </div>
                                            <input
                                              type="text"
                                              value={basisInput}
                                              onChange={(e) =>
                                                setBasisInput(e.target.value)
                                              }
                                              placeholder="Verification basis (required)..."
                                              className="w-full rounded-md border border-[#ECE9E2] px-2 py-1 text-[12px] focus:border-[#0F5C4D] focus:outline-none"
                                            />
                                            <div className="flex justify-end gap-1.5">
                                              <button
                                                type="button"
                                                onClick={() =>
                                                  setVerifyingFactId(null)
                                                }
                                                className="rounded-md px-2 py-0.5 text-[11px] text-[#6B6B6B]"
                                              >
                                                Cancel
                                              </button>
                                              <button
                                                type="button"
                                                disabled={!basisInput.trim()}
                                                onClick={() => {
                                                  onVerifyFact(
                                                    fact.id,
                                                    basisInput.trim()
                                                  );
                                                  setVerifyingFactId(null);
                                                }}
                                                className="rounded-md bg-[#0F5C4D] px-2.5 py-0.5 text-[11px] font-medium text-white disabled:opacity-40"
                                              >
                                                Confirm Verified
                                              </button>
                                            </div>
                                          </div>
                                        )}
                                      </div>
                                    )}
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </motion.div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
