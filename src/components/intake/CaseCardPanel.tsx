"use client";

import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Edit3,
  HelpCircle,
  Loader2,
  MessageSquarePlus,
  Mic,
  Plus,
  Quote,
  ShieldCheck,
  Sparkles,
  X,
} from "lucide-react";
import {
  CompletenessSummary,
  ConflictRecord,
  FIELD_SPECS,
  FieldCompletenessStatus,
  FieldKey,
  FieldTier,
  FollowupQuestion,
} from "@/core";
import {
  EvidenceStatus,
  FactDto,
  IntakeLanguage,
  SegmentLanguageCode,
  SpeakerRole,
  getDefaultSegmentLanguage,
} from "@/types/intake";
import { FeedbackState, StatusBanner } from "@/components/shared/StatusBanner";

interface CaseCardPanelProps {
  caseLanguage: IntakeLanguage;
  consented: boolean;
  readOnly: boolean;
  facts: FactDto[];
  completeness: CompletenessSummary;
  conflicts: ConflictRecord[];
  followups: FollowupQuestion[];
  isReadyForReview: boolean;
  wasReopened: boolean;
  onHighlightSegment: (segmentId: string) => void;
  onAskFollowup: (payload: {
    speaker: SpeakerRole;
    languageCode: SegmentLanguageCode;
    text: string;
  }) => Promise<void>;
  onSaveFollowupAnswerAndAnalyze: (payload: {
    speaker: SpeakerRole;
    languageCode: SegmentLanguageCode;
    text: string;
  }) => Promise<void>;
  onFocusVoiceForFollowup: (followup: {
    label: string;
    question: string;
  }) => void;
  onEditFact: (payload: {
    factId: string;
    fieldKey?: FieldKey;
    displayValue: string;
  }) => Promise<void>;
  onVerifyFact: (payload: { factId: string; basis: string }) => Promise<void>;
  onResolveConflict: (payload: {
    conflictId: string;
    chosenFactId?: string | null;
    resolvedValue: string;
    reason: string;
  }) => Promise<void>;
  onOpenApproval?: () => void;
}

const EVIDENCE_TEXT: Record<EvidenceStatus, string> = {
  Verified: "text-[var(--accent-primary)]",
  Claimed: "text-[var(--status-info)]",
  Unclear: "text-[var(--status-warning)]",
  Conflicting: "text-[var(--status-conflict)]",
};

const FIELD_STATUS_TEXT: Record<FieldCompletenessStatus, string> = {
  Complete: "text-[var(--accent-primary)]",
  Missing: "text-[var(--status-warning)]",
  Unclear: "text-[var(--status-warning)]",
  "Needs confirmation": "text-[var(--status-info)]",
  Conflicting: "text-[var(--status-conflict)]",
};

export function CaseCardPanel({
  caseLanguage,
  consented,
  readOnly,
  facts,
  completeness,
  conflicts,
  followups,
  isReadyForReview,
  wasReopened,
  onHighlightSegment,
  onAskFollowup,
  onSaveFollowupAnswerAndAnalyze,
  onFocusVoiceForFollowup,
  onEditFact,
  onVerifyFact,
  onResolveConflict,
  onOpenApproval,
}: CaseCardPanelProps) {
  const [actionStatus, setActionStatus] = useState<FeedbackState>({
    kind: "idle",
  });
  const [followupLang, setFollowupLang] = useState<
    "english" | "hindi" | "telugu" | "tamil"
  >("english");
  const [askingId, setAskingId] = useState<string | null>(null);
  const [answeringOpen, setAnsweringOpen] = useState(false);
  const [answerDraft, setAnswerDraft] = useState("");
  const [savingAnswer, setSavingAnswer] = useState(false);

  const [expandedTiers, setExpandedTiers] = useState<Record<FieldTier, boolean>>({
    required: true,
    important: false,
    optional: false,
  });

  const [editingField, setEditingField] = useState<{
    fieldKey: FieldKey;
    factId: string;
  } | null>(null);
  const [editValue, setEditValue] = useState("");
  const [savingEdit, setSavingEdit] = useState(false);

  const [verifyingFactId, setVerifyingFactId] = useState<string | null>(null);
  const [verifyBasis, setVerifyBasis] = useState("");
  const [savingVerify, setSavingVerify] = useState(false);

  const [conflictDrafts, setConflictDrafts] = useState<
    Record<
      string,
      {
        chosenFactId: string | null;
        resolvedValue: string;
        reason: string;
      }
    >
  >({});
  const [resolvingConflictId, setResolvingConflictId] = useState<string | null>(
    null
  );

  const activeFactsByField = useMemo(() => {
    const map = new Map<FieldKey, FactDto[]>();
    for (const fact of facts) {
      if (!fact.active) continue;
      const key = fact.fieldKey as FieldKey;
      const arr = map.get(key) ?? [];
      arr.push(fact);
      map.set(key, arr);
    }
    return map;
  }, [facts]);

  const unclearFieldItems = useMemo(
    () =>
      FIELD_SPECS.filter((spec) => {
        const st = completeness.fieldStatuses[spec.key];
        return st === "Unclear" || st === "Needs confirmation";
      }),
    [completeness]
  );

  const verificationStats = useMemo(() => {
    const active = facts.filter((f) => f.active);
    return {
      total: active.length,
      verified: active.filter((f) => f.evidenceStatus === "Verified").length,
      claimed: active.filter((f) => f.evidenceStatus === "Claimed").length,
      unclear: active.filter((f) => f.evidenceStatus === "Unclear").length,
      conflicting: active.filter((f) => f.evidenceStatus === "Conflicting")
        .length,
    };
  }, [facts]);

  const startFieldEdit = (
    fieldKey: FieldKey,
    fact: FactDto | null,
    tier?: FieldTier
  ) => {
    if (readOnly) return;
    if (tier) {
      setExpandedTiers((prev) => ({ ...prev, [tier]: true }));
    }
    setVerifyingFactId(null);
    setEditingField({ fieldKey, factId: fact?.id ?? "new" });
    setEditValue(fact?.displayValue ?? "");
  };

  const handleSaveFieldEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingField || !editValue.trim() || savingEdit) return;
    setSavingEdit(true);
    setActionStatus({ kind: "loading", message: "Saving fact..." });
    try {
      await onEditFact({
        factId: editingField.factId,
        fieldKey:
          editingField.factId === "new" ? editingField.fieldKey : undefined,
        displayValue: editValue.trim(),
      });
      setEditingField(null);
      setActionStatus({ kind: "success", message: "Case fact saved." });
    } catch (err) {
      setActionStatus({
        kind: "error",
        message: err instanceof Error ? err.message : "Failed to save fact.",
      });
    } finally {
      setSavingEdit(false);
    }
  };

  const handleSaveVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!verifyingFactId || verifyBasis.trim().length < 3 || savingVerify)
      return;
    setSavingVerify(true);
    setActionStatus({ kind: "loading", message: "Recording verification..." });
    try {
      await onVerifyFact({
        factId: verifyingFactId,
        basis: verifyBasis.trim(),
      });
      setVerifyingFactId(null);
      setVerifyBasis("");
      setActionStatus({
        kind: "success",
        message: "Fact verified with recorded basis.",
      });
    } catch (err) {
      setActionStatus({
        kind: "error",
        message: err instanceof Error ? err.message : "Failed to verify fact.",
      });
    } finally {
      setSavingVerify(false);
    }
  };

  const handleResolve = async (conflict: ConflictRecord) => {
    const draft = conflictDrafts[conflict.id] ?? {
      chosenFactId: conflict.assertions[0]?.id ?? null,
      resolvedValue: conflict.assertions[0]?.displayValue ?? "",
      reason: "",
    };
    if (!draft.resolvedValue.trim() || draft.reason.trim().length < 3) {
      setActionStatus({
        kind: "error",
        message:
          "Select or enter a resolved value and provide a written reason (3+ chars).",
      });
      return;
    }

    setResolvingConflictId(conflict.id);
    setActionStatus({ kind: "loading", message: "Resolving conflict..." });
    try {
      await onResolveConflict({
        conflictId: conflict.id,
        chosenFactId: draft.chosenFactId,
        resolvedValue: draft.resolvedValue.trim(),
        reason: draft.reason.trim(),
      });
      setActionStatus({
        kind: "success",
        message: `Resolved ${conflict.fieldLabel} conflict.`,
      });
    } catch (err) {
      setActionStatus({
        kind: "error",
        message:
          err instanceof Error ? err.message : "Failed to resolve conflict.",
      });
    } finally {
      setResolvingConflictId(null);
    }
  };

  const getLangCode = (): SegmentLanguageCode => {
    if (followupLang === "hindi") return "hi-IN";
    if (followupLang === "telugu") return "te-IN";
    if (followupLang === "tamil") return "ta-IN";
    return getDefaultSegmentLanguage(caseLanguage);
  };

  const handleAsk = async (q: FollowupQuestion) => {
    if (!consented || readOnly || askingId) return;
    setAskingId(q.id);
    setActionStatus({
      kind: "loading",
      message: "Logging follow-up question to transcript...",
    });
    const langCode: SegmentLanguageCode =
      followupLang === "hindi"
        ? "hi-IN"
        : followupLang === "telugu"
        ? "te-IN"
        : followupLang === "tamil"
        ? "ta-IN"
        : "en-IN";
    try {
      await onAskFollowup({
        speaker: "caseworker",
        languageCode: langCode,
        text: q[followupLang],
      });
      setActionStatus({
        kind: "success",
        message: "Follow-up prompt logged as caseworker statement.",
      });
    } catch (err) {
      setActionStatus({
        kind: "error",
        message:
          err instanceof Error
            ? err.message
            : "Failed to add follow-up prompt.",
      });
    } finally {
      setAskingId(null);
    }
  };

  const handleSaveFollowupAnswer = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = answerDraft.trim();
    if (!trimmed || !consented || readOnly || savingAnswer) return;
    setSavingAnswer(true);
    setActionStatus({
      kind: "loading",
      message: "Saving answer & re-running extraction...",
    });
    try {
      await onSaveFollowupAnswerAndAnalyze({
        speaker: "caller",
        languageCode: getLangCode(),
        text: trimmed,
      });
      setAnswerDraft("");
      setAnsweringOpen(false);
      setActionStatus({
        kind: "success",
        message:
          "Answer saved to transcript and facts, completeness, and follow-ups updated.",
      });
    } catch (err) {
      setActionStatus({
        kind: "error",
        message:
          err instanceof Error
            ? err.message
            : "Failed to save follow-up answer.",
      });
    } finally {
      setSavingAnswer(false);
    }
  };

  const primaryFollowup = followups[0] ?? null;
  const secondaryFollowups = followups.slice(1);
  const unresolvedConflicts = conflicts.filter((c) => !c.resolved);

  const tierSections: Array<{
    tier: FieldTier;
    title: string;
    complete: number;
    total: number;
  }> = [
    {
      tier: "required",
      title: "Required Information",
      complete: completeness.requiredComplete,
      total: completeness.requiredTotal,
    },
    {
      tier: "important",
      title: "Important Information",
      complete: completeness.importantComplete,
      total: completeness.importantTotal,
    },
    {
      tier: "optional",
      title: "Optional Details",
      complete: completeness.optionalComplete,
      total: completeness.optionalTotal,
    },
  ];

  return (
    <section
      aria-label="Case intelligence panel"
      className="flex flex-col divide-y divide-[var(--border-default)]"
    >
      {/* 1. Completion Summary */}
      <div className="px-5 py-5 sm:px-6">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="type-section-title text-[var(--text-primary)]">
            Case Checklist
          </h2>
          <span className="type-case-number text-[var(--text-muted)]">
            Weighted: {completeness.weightedScore}%
          </span>
        </div>

        <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[14px]">
          <span className="tabular-nums font-semibold text-[var(--accent-primary)]">
            Required: {completeness.requiredComplete}/{completeness.requiredTotal}
          </span>
          <span className="text-[var(--text-muted)]">·</span>
          <span className="tabular-nums font-medium text-[var(--text-secondary)]">
            Important: {completeness.importantComplete}/{completeness.importantTotal}
          </span>
        </div>

        <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-secondary)]">
          <div
            className="h-full rounded-full bg-[var(--accent-primary)] transition-all duration-200"
            style={{ width: `${completeness.weightedScore}%` }}
          />
        </div>

        {(completeness.missingChips.length > 0 || unclearFieldItems.length > 0) && (
          <div className="mt-4 space-y-3 border-t border-[var(--border-subtle)] pt-3.5">
            {completeness.missingChips.length > 0 && (
              <div className="space-y-2">
                {completeness.missingChips.some((c) => c.tier === "required") && (
                  <div>
                    <div className="type-field-label text-[var(--status-warning)]">
                      Missing required
                    </div>
                    <ul className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-[13.5px]">
                      {completeness.missingChips
                        .filter((c) => c.tier === "required")
                        .map((chip) => (
                          <li key={chip.fieldKey}>
                            {readOnly ? (
                              <span className="text-[var(--text-primary)]">
                                {chip.label.replace(/\s+missing$/i, "")}
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() =>
                                  startFieldEdit(chip.fieldKey, null, chip.tier)
                                }
                                className="inline-flex items-center gap-1 font-medium text-[var(--status-warning)] underline-offset-2 hover:underline"
                              >
                                <Plus className="h-3.5 w-3.5" />
                                {chip.label.replace(/\s+missing$/i, "")}
                              </button>
                            )}
                          </li>
                        ))}
                    </ul>
                  </div>
                )}

                {completeness.missingChips.some((c) => c.tier === "important") && (
                  <div>
                    <div className="type-field-label text-[var(--text-secondary)]">
                      Missing important (
                      {
                        completeness.missingChips.filter(
                          (c) => c.tier === "important"
                        ).length
                      }
                      )
                    </div>
                    <ul className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-[13px]">
                      {completeness.missingChips
                        .filter((c) => c.tier === "important")
                        .map((chip) => (
                          <li key={chip.fieldKey}>
                            {readOnly ? (
                              <span className="text-[var(--text-secondary)]">
                                {chip.label.replace(/\s+missing$/i, "")}
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() =>
                                  startFieldEdit(chip.fieldKey, null, chip.tier)
                                }
                                className="inline-flex items-center gap-0.5 text-[var(--text-secondary)] underline-offset-2 hover:text-[var(--text-primary)] hover:underline"
                              >
                                <Plus className="h-3 w-3" />
                                {chip.label.replace(/\s+missing$/i, "")}
                              </button>
                            )}
                          </li>
                        ))}
                    </ul>
                  </div>
                )}
              </div>
            )}

            {unclearFieldItems.length > 0 && (
              <div className="text-[13px] text-[var(--text-secondary)]">
                <span className="font-medium text-[var(--status-info)]">
                  Unclear or unconfirmed ({unclearFieldItems.length}):
                </span>{" "}
                {unclearFieldItems.map((spec) => spec.label).join(", ")}
              </div>
            )}
          </div>
        )}

        {completeness.blockerReasons.length > 0 && (
          <p className="mt-3 text-[13px] font-medium text-[var(--status-warning)]">
            Blockers: {completeness.blockerReasons.join(" · ")}
          </p>
        )}

        {actionStatus.kind !== "idle" && (
          <div className="mt-3">
            <StatusBanner
              status={actionStatus}
              onDismiss={() => setActionStatus({ kind: "idle" })}
            />
          </div>
        )}
      </div>

      {/* 2. Prominent Suggested Next Question */}
      {primaryFollowup && !readOnly && (
        <div className="px-5 py-5 sm:px-6">
          <div className="rounded-r-lg border-l-2 border-[var(--accent-primary)] bg-[var(--accent-primary-soft)]/50 py-3.5 pr-3.5 pl-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-[13.5px] font-semibold text-[var(--accent-primary)]">
                <HelpCircle className="h-4 w-4" />
                Suggested next question · P{primaryFollowup.priorityRank}
              </div>

              <select
                aria-label="Follow-up prompt language"
                value={followupLang}
                onChange={(e) =>
                  setFollowupLang(
                    e.target.value as "english" | "hindi" | "telugu" | "tamil"
                  )
                }
                className="rounded-md border border-[var(--border-default)] bg-[var(--bg-surface)] px-2.5 py-1 text-[12.5px] font-medium text-[var(--text-primary)]"
              >
                <option value="english">English</option>
                <option value="hindi">हिन्दी</option>
                <option value="telugu">తెలుగు</option>
                <option value="tamil">தமிழ்</option>
              </select>
            </div>

            <p className="type-meta mt-1 text-[var(--text-secondary)]">
              Why needed: {primaryFollowup.reasonLabel}
            </p>

            <p className="font-indic mt-2 text-[16px] font-medium text-[var(--text-primary)]">
              &ldquo;{primaryFollowup[followupLang]}&rdquo;
            </p>

            <div className="mt-3.5 flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={!consented}
                onClick={() =>
                  onFocusVoiceForFollowup({
                    label: primaryFollowup.reasonLabel,
                    question: primaryFollowup[followupLang],
                  })
                }
                className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent-primary)] px-3.5 py-1.5 text-[13.5px] font-medium text-white transition-colors duration-150 hover:bg-[var(--accent-primary-hover)] disabled:opacity-45"
              >
                <Mic className="h-3.5 w-3.5" />
                Answer via Voice
              </button>

              <button
                type="button"
                disabled={!consented}
                onClick={() => setAnsweringOpen((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] px-3.5 py-1.5 text-[13.5px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] disabled:opacity-45"
              >
                <Sparkles className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
                {answeringOpen ? "Close Reply" : "Type Answer & Re-analyze"}
              </button>

              <button
                type="button"
                disabled={!consented || askingId === primaryFollowup.id}
                onClick={() => void handleAsk(primaryFollowup)}
                className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[13px] font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)] disabled:opacity-45"
              >
                <MessageSquarePlus className="h-3.5 w-3.5" />
                Log Prompt
              </button>
            </div>

            {answeringOpen && (
              <form
                onSubmit={handleSaveFollowupAnswer}
                className="mt-3 space-y-2 rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] p-3"
              >
                <textarea
                  aria-label="Follow-up answer"
                  value={answerDraft}
                  disabled={savingAnswer}
                  onChange={(e) => setAnswerDraft(e.target.value)}
                  rows={2}
                  placeholder="Enter worker's answer to update transcript, facts & completeness..."
                  className="font-indic w-full rounded-md border border-[var(--border-default)] bg-[var(--bg-recessed)] p-2.5 text-[15px] text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:bg-[var(--bg-surface)] focus:outline-none"
                />
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    disabled={savingAnswer}
                    onClick={() => setAnsweringOpen(false)}
                    className="rounded-md border border-[var(--border-default)] px-3 py-1 text-[13px] font-medium text-[var(--text-secondary)]"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={savingAnswer || !answerDraft.trim()}
                    className="inline-flex items-center gap-1 rounded-md bg-[var(--accent-primary)] px-3.5 py-1 text-[13px] font-medium text-white hover:bg-[var(--accent-primary-hover)] disabled:opacity-50"
                  >
                    {savingAnswer ? (
                      <Loader2 className="h-3 w-3 animate-spin" />
                    ) : (
                      <Check className="h-3 w-3" />
                    )}
                    Save Answer & Update Facts
                  </button>
                </div>
              </form>
            )}

            {secondaryFollowups.length > 0 && (
              <div className="mt-3.5 border-t border-[var(--accent-primary-border)]/60 pt-2.5">
                <div className="type-meta font-medium text-[var(--text-muted)]">
                  Also pending ({secondaryFollowups.length})
                </div>
                <div className="mt-1.5 space-y-1.5">
                  {secondaryFollowups.map((q) => (
                    <div
                      key={q.id}
                      className="flex items-center justify-between gap-2 text-[13.5px]"
                    >
                      <span className="font-indic truncate text-[var(--text-secondary)]">
                        <strong className="mr-1.5 text-[12px] font-semibold text-[var(--accent-primary)]">
                          P{q.priorityRank}
                        </strong>
                        {q[followupLang]}
                      </span>
                      <button
                        type="button"
                        disabled={!consented || askingId === q.id}
                        onClick={() => void handleAsk(q)}
                        className="shrink-0 text-[12.5px] font-medium text-[var(--accent-primary)] hover:underline disabled:opacity-45"
                      >
                        Ask
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* 3. Unresolved Conflicts */}
      {unresolvedConflicts.length > 0 && (
        <div className="px-5 py-5 sm:px-6">
          <div className="rounded-lg border border-[var(--status-conflict-border)] bg-[var(--status-conflict-soft)] p-4">
            <h3 className="type-section-title flex items-center gap-2 text-[var(--status-conflict)]">
              <AlertTriangle className="h-4 w-4" />
              Unresolved Conflicts ({unresolvedConflicts.length})
            </h3>
            <p className="type-meta mt-0.5 text-[var(--text-secondary)]">
              Compare both statements and record the confirmed value with a written reason.
            </p>

            <div className="mt-3 space-y-3">
              {unresolvedConflicts.map((conflict) => {
                const draft = conflictDrafts[conflict.id] ?? {
                  chosenFactId: conflict.assertions[0]?.id ?? null,
                  resolvedValue: conflict.assertions[0]?.displayValue ?? "",
                  reason: "",
                };
                const isResolving = resolvingConflictId === conflict.id;

                return (
                  <div
                    key={conflict.id}
                    className="rounded-lg border border-[var(--status-conflict-border)] bg-[var(--bg-surface)] p-3.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[15px] font-semibold text-[var(--text-primary)]">
                        {conflict.fieldLabel}
                      </span>
                      <span className="text-[12.5px] font-medium text-[var(--status-conflict)]">
                        {conflict.assertions.length} differing statements
                      </span>
                    </div>

                    <div className="mt-2.5 space-y-2">
                      {conflict.assertions.map((assertion) => {
                        const selected = draft.chosenFactId === assertion.id;
                        return (
                          <div
                            key={assertion.id}
                            className={`rounded-md border p-3 transition-colors ${
                              selected
                                ? "border-[var(--accent-primary)] bg-[var(--accent-primary-soft)]/50"
                                : "border-[var(--border-default)] bg-[var(--bg-recessed)]"
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <label className="flex cursor-pointer items-center gap-2 text-[14.5px] font-semibold text-[var(--text-primary)]">
                                <input
                                  type="radio"
                                  name={`conflict-${conflict.id}`}
                                  disabled={readOnly || isResolving}
                                  checked={selected}
                                  onChange={() =>
                                    setConflictDrafts((prev) => ({
                                      ...prev,
                                      [conflict.id]: {
                                        ...draft,
                                        chosenFactId: assertion.id,
                                        resolvedValue: assertion.displayValue,
                                      },
                                    }))
                                  }
                                />
                                <span>{assertion.displayValue}</span>
                              </label>
                              <span className="text-[12px] text-[var(--text-muted)]">
                                {assertion.origin}
                              </span>
                            </div>

                            {assertion.sourceQuote && (
                              <button
                                type="button"
                                onClick={() =>
                                  assertion.sourceSegmentId &&
                                  onHighlightSegment(assertion.sourceSegmentId)
                                }
                                className="mt-1.5 inline-flex items-center gap-1.5 text-left text-[13px] text-[var(--text-secondary)] underline-offset-2 hover:text-[var(--accent-primary)] hover:underline"
                              >
                                <Quote className="h-3.5 w-3.5 shrink-0" />
                                &ldquo;{assertion.sourceQuote}&rdquo;
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>

                    {!readOnly && (
                      <div className="mt-3 space-y-2 border-t border-[var(--border-subtle)] pt-3">
                        <input
                          type="text"
                          aria-label={`Resolved value for ${conflict.fieldLabel}`}
                          value={draft.resolvedValue}
                          disabled={isResolving}
                          onChange={(e) =>
                            setConflictDrafts((prev) => ({
                              ...prev,
                              [conflict.id]: {
                                ...draft,
                                resolvedValue: e.target.value,
                              },
                            }))
                          }
                          placeholder="Confirmed value"
                          className="w-full rounded-md border border-[var(--border-default)] bg-[var(--bg-recessed)] px-3 py-1.5 text-[14px] text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:bg-[var(--bg-surface)] focus:outline-none"
                        />
                        <div className="flex flex-col gap-2 sm:flex-row">
                          <input
                            type="text"
                            aria-label={`Resolution reason for ${conflict.fieldLabel}`}
                            value={draft.reason}
                            disabled={isResolving}
                            onChange={(e) =>
                              setConflictDrafts((prev) => ({
                                ...prev,
                                [conflict.id]: {
                                  ...draft,
                                  reason: e.target.value,
                                },
                              }))
                            }
                            placeholder="Resolution reason (required)"
                            className="flex-1 rounded-md border border-[var(--border-default)] bg-[var(--bg-recessed)] px-3 py-1.5 text-[13.5px] text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:bg-[var(--bg-surface)] focus:outline-none"
                          />
                          <button
                            type="button"
                            disabled={isResolving}
                            onClick={() => void handleResolve(conflict)}
                            className="inline-flex shrink-0 items-center justify-center gap-1 rounded-md bg-[var(--accent-primary)] px-3.5 py-1.5 text-[13.5px] font-medium text-white hover:bg-[var(--accent-primary-hover)] disabled:opacity-50"
                          >
                            {isResolving ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <Check className="h-3.5 w-3.5" />
                            )}
                            Resolve Conflict
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* 4, 5, 6. Collapsible Field Groups */}
      <div className="divide-y divide-[var(--border-default)]">
        {tierSections.map((section) => {
          const specs = FIELD_SPECS.filter((s) => s.tier === section.tier);
          const expanded = expandedTiers[section.tier];

          return (
            <div key={section.tier}>
              <button
                type="button"
                aria-expanded={expanded}
                onClick={() =>
                  setExpandedTiers((prev) => ({
                    ...prev,
                    [section.tier]: !prev[section.tier],
                  }))
                }
                className="flex w-full items-center justify-between gap-2 px-5 py-3.5 text-left transition-colors duration-150 hover:bg-[var(--bg-subtle)]/70 sm:px-6"
              >
                <div className="flex items-center gap-2">
                  {expanded ? (
                    <ChevronDown className="h-4 w-4 text-[var(--text-muted)]" />
                  ) : (
                    <ChevronRight className="h-4 w-4 text-[var(--text-muted)]" />
                  )}
                  <span className="type-section-title text-[var(--text-primary)]">
                    {section.title}
                  </span>
                </div>

                <span
                  className={`tabular-nums text-[12.5px] font-medium ${
                    section.complete === section.total && section.total > 0
                      ? "text-[var(--accent-primary)]"
                      : "text-[var(--text-muted)]"
                  }`}
                >
                  {section.complete}/{section.total} complete
                </span>
              </button>

              {expanded && (
                <div className="divide-y divide-[var(--border-subtle)] border-t border-[var(--border-subtle)] bg-[var(--bg-surface)]">
                  {specs.map((spec) => {
                    const fieldFacts = activeFactsByField.get(spec.key) ?? [];
                    const primaryFact = fieldFacts[0] ?? null;
                    const status = completeness.fieldStatuses[spec.key];
                    const isEditingThis = editingField?.fieldKey === spec.key;

                    return (
                      <div
                        key={spec.key}
                        className="group px-5 py-3.5 sm:px-6"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="type-field-label text-[var(--text-secondary)]">
                                {spec.label}
                              </span>
                              <span
                                className={`text-[12px] font-medium ${FIELD_STATUS_TEXT[status]}`}
                              >
                                · {status}
                              </span>
                              {primaryFact && (
                                <span
                                  className={`text-[12px] font-medium ${
                                    EVIDENCE_TEXT[primaryFact.evidenceStatus]
                                  }`}
                                >
                                  · {primaryFact.evidenceStatus}
                                </span>
                              )}
                            </div>

                            {isEditingThis ? (
                              <form
                                onSubmit={handleSaveFieldEdit}
                                className="mt-2 flex flex-wrap items-center gap-1.5"
                              >
                                <input
                                  type="text"
                                  autoFocus
                                  aria-label={`Edit ${spec.label}`}
                                  value={editValue}
                                  disabled={savingEdit}
                                  onChange={(e) => setEditValue(e.target.value)}
                                  placeholder={`Enter ${spec.label.toLowerCase()}...`}
                                  className="flex-1 rounded-md border border-[var(--accent-primary)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-[14px] text-[var(--text-primary)] focus:outline-none"
                                />
                                <button
                                  type="submit"
                                  disabled={savingEdit || !editValue.trim()}
                                  className="inline-flex items-center gap-1 rounded-md bg-[var(--accent-primary)] px-3 py-1.5 text-[13px] font-medium text-white disabled:opacity-50"
                                >
                                  <Check className="h-3 w-3" />
                                  Save
                                </button>
                                <button
                                  type="button"
                                  disabled={savingEdit}
                                  onClick={() => setEditingField(null)}
                                  className="rounded-md border border-[var(--border-default)] p-1.5 text-[var(--text-secondary)]"
                                >
                                  <X className="h-3.5 w-3.5" />
                                </button>
                              </form>
                            ) : primaryFact ? (
                              <div className="mt-1 space-y-1">
                                <p className="type-field-value text-[var(--text-primary)]">
                                  {fieldFacts.length > 1
                                    ? fieldFacts
                                        .map((f) => f.displayValue)
                                        .join(" / ")
                                    : primaryFact.displayValue}
                                </p>

                                {primaryFact.sourceQuote && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      primaryFact.sourceSegmentId &&
                                      onHighlightSegment(
                                        primaryFact.sourceSegmentId
                                      )
                                    }
                                    className="inline-flex items-center gap-1.5 text-left text-[13px] text-[var(--text-muted)] underline-offset-2 hover:text-[var(--accent-primary)] hover:underline"
                                  >
                                    <Quote className="h-3 w-3 shrink-0" />
                                    &ldquo;{primaryFact.sourceQuote}&rdquo;
                                  </button>
                                )}

                                {primaryFact.verificationBasis && (
                                  <p className="flex items-center gap-1.5 text-[13px] font-medium text-[var(--accent-primary)]">
                                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                                    Basis: {primaryFact.verificationBasis}
                                  </p>
                                )}
                              </div>
                            ) : (
                              <p className="mt-1 text-[14px] italic text-[var(--text-muted)]">
                                Not captured yet
                              </p>
                            )}
                          </div>

                          {!readOnly && !isEditingThis && (
                            <div className="flex shrink-0 items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() =>
                                  startFieldEdit(spec.key, primaryFact)
                                }
                                aria-label={`${
                                  primaryFact ? "Edit" : "Add"
                                } ${spec.label}`}
                                className="inline-flex items-center gap-1 rounded-md border border-[var(--border-default)] bg-[var(--bg-surface)] px-2.5 py-1 text-[12.5px] font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
                              >
                                {primaryFact ? (
                                  <>
                                    <Edit3 className="h-3 w-3" />
                                    Edit
                                  </>
                                ) : (
                                  <>
                                    <Plus className="h-3 w-3" />
                                    Add
                                  </>
                                )}
                              </button>

                              {primaryFact &&
                                primaryFact.evidenceStatus !== "Verified" &&
                                primaryFact.evidenceStatus !==
                                  "Conflicting" && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingField(null);
                                      setVerifyingFactId(primaryFact.id);
                                      setVerifyBasis("");
                                    }}
                                    aria-label={`Verify ${spec.label}`}
                                    className="inline-flex items-center gap-1 rounded-md border border-[var(--accent-primary-border)] bg-[var(--accent-primary-soft)] px-2.5 py-1 text-[12.5px] font-medium text-[var(--accent-primary)] hover:opacity-90"
                                  >
                                    <ShieldCheck className="h-3 w-3" />
                                    Verify
                                  </button>
                                )}
                            </div>
                          )}
                        </div>

                        {verifyingFactId === primaryFact?.id &&
                          primaryFact &&
                          !readOnly && (
                            <form
                              onSubmit={handleSaveVerify}
                              className="mt-2.5 flex flex-wrap items-center gap-1.5 rounded-lg border border-[var(--accent-primary-border)] bg-[var(--bg-recessed)] p-2.5"
                            >
                              <input
                                type="text"
                                autoFocus
                                aria-label={`Verification basis for ${spec.label}`}
                                value={verifyBasis}
                                disabled={savingVerify}
                                onChange={(e) => setVerifyBasis(e.target.value)}
                                placeholder="Record verification basis (e.g., Caller confirmed verbally)"
                                className="flex-1 rounded-md border border-[var(--border-default)] bg-[var(--bg-surface)] px-2.5 py-1 text-[12.5px] text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
                              />
                              <button
                                type="submit"
                                disabled={
                                  savingVerify || verifyBasis.trim().length < 3
                                }
                                className="inline-flex items-center gap-1 rounded-md bg-[var(--accent-primary)] px-2.5 py-1 text-[12px] font-medium text-white disabled:opacity-50"
                              >
                                <Check className="h-3 w-3" />
                                Confirm Verified
                              </button>
                              <button
                                type="button"
                                disabled={savingVerify}
                                onClick={() => setVerifyingFactId(null)}
                                className="rounded-md p-1 text-[var(--text-muted)]"
                              >
                                <X className="h-3.5 w-3.5" />
                              </button>
                            </form>
                          )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* 7. Review & Verification Summary */}
      <div className="px-5 py-5 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-[13.5px] font-semibold text-[var(--text-primary)]">
            Verification Summary
          </h3>
          {!readOnly && onOpenApproval && (
            <button
              type="button"
              onClick={onOpenApproval}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[12px] font-medium transition-colors duration-150 ${
                isReadyForReview
                  ? "bg-[var(--accent-primary)] text-white hover:bg-[var(--accent-primary-hover)]"
                  : "border border-[var(--border-default)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
              }`}
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              {isReadyForReview ? "Ready — Sign Off" : "Review / Override"}
            </button>
          )}
        </div>

        <p className="mt-1 text-[12.5px] text-[var(--text-secondary)]">
          Extracted items remain <strong className="font-medium">Claimed</strong> until verified with a documented basis.
          {wasReopened && !readOnly
            ? " This record was reopened and must be re-approved before export."
            : ""}
        </p>

        <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[12.5px] font-medium">
          <span className="text-[var(--accent-primary)]">
            Verified: {verificationStats.verified}
          </span>
          <span className="text-[var(--status-info)]">
            Claimed: {verificationStats.claimed}
          </span>
          {verificationStats.unclear > 0 && (
            <span className="text-[var(--status-warning)]">
              Unclear: {verificationStats.unclear}
            </span>
          )}
          {verificationStats.conflicting > 0 && (
            <span className="text-[var(--status-conflict)]">
              Conflicting: {verificationStats.conflicting}
            </span>
          )}
        </div>
      </div>
    </section>
  );
}
