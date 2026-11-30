"use client";

import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowUpRight,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Edit3,
  Loader2,
  Plus,
  Quote,
  ShieldCheck,
  X,
} from "lucide-react";
import {
  CASE_DETAIL_CATEGORIES,
  CaseDetailCategoryId,
  CompletenessSummary,
  ConflictRecord,
  FIELD_SPEC_MAP,
  FIELD_SPECS,
  FieldCompletenessStatus,
  FieldKey,
} from "@/core";
import {
  AuditEventDto,
  EvidenceStatus,
  FactDto,
} from "@/types/intake";
import { FeedbackState, StatusBanner } from "@/components/shared/StatusBanner";
import { AuditTrailPanel } from "@/components/intake/AuditTrailPanel";

interface CaseDetailsTabProps {
  readOnly: boolean;
  facts: FactDto[];
  completeness: CompletenessSummary;
  conflicts: ConflictRecord[];
  auditEvents: AuditEventDto[];
  onJumpToSegment: (segmentId: string) => void;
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

export function CaseDetailsTab({
  readOnly,
  facts,
  completeness,
  conflicts,
  auditEvents,
  onJumpToSegment,
  onEditFact,
  onVerifyFact,
  onResolveConflict,
}: CaseDetailsTabProps) {
  const [actionStatus, setActionStatus] = useState<FeedbackState>({
    kind: "idle",
  });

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

  const initialExpanded = useMemo(() => {
    const result: Record<CaseDetailCategoryId, boolean> = {
      worker: false,
      employment: false,
      wages: false,
      complaint_evidence: false,
    };

    for (const cat of CASE_DETAIL_CATEGORIES) {
      const hasUrgent = cat.fieldKeys.some((key) => {
        const st = completeness.fieldStatuses[key];
        const spec = FIELD_SPEC_MAP[key];
        return (
          st === "Conflicting" ||
          st === "Unclear" ||
          st === "Needs confirmation" ||
          (st === "Missing" && spec.tier === "required")
        );
      });
      const hasVerified = cat.fieldKeys.some((key) =>
        (activeFactsByField.get(key) ?? []).some(
          (f) => f.evidenceStatus === "Verified"
        )
      );
      const hasCaptured = cat.fieldKeys.some(
        (key) => (activeFactsByField.get(key)?.length ?? 0) > 0
      );
      if (hasUrgent || hasVerified || (cat.id === "wages" && hasCaptured)) {
        result[cat.id] = true;
      }
    }

    // Ensure at least Worker Details is expanded when everything is clean/complete (e.g. approved cases)
    if (!Object.values(result).some(Boolean)) {
      result.worker = true;
      result.wages = true;
    }

    return result;
    // Initialize defaults once on mount / case change
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const [expandedGroups, setExpandedGroups] =
    useState<Record<CaseDetailCategoryId, boolean>>(initialExpanded);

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

  const unresolvedConflicts = conflicts.filter((c) => !c.resolved);
  const activeFacts = facts.filter((f) => f.active);
  const verifiedCount = activeFacts.filter(
    (f) => f.evidenceStatus === "Verified"
  ).length;
  const claimedCount = activeFacts.filter(
    (f) => f.evidenceStatus === "Claimed"
  ).length;
  const unclearFields = FIELD_SPECS.filter((spec) => {
    const st = completeness.fieldStatuses[spec.key];
    return st === "Unclear" || st === "Needs confirmation";
  });

  const startFieldEdit = (
    fieldKey: FieldKey,
    fact: FactDto | null,
    categoryId?: CaseDetailCategoryId
  ) => {
    if (readOnly) return;
    if (categoryId) {
      setExpandedGroups((prev) => ({ ...prev, [categoryId]: true }));
    }
    setVerifyingFactId(null);
    setEditingField({ fieldKey, factId: fact?.id ?? "new" });
    setEditValue(fact?.displayValue ?? "");
  };

  const handleSaveFieldEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingField || !editValue.trim() || savingEdit) return;
    setSavingEdit(true);
    setActionStatus({ kind: "loading", message: "Saving case detail..." });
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

  const allExpanded = CASE_DETAIL_CATEGORIES.every((c) => expandedGroups[c.id]);

  return (
    <div className="mx-auto w-full max-w-5xl space-y-6 px-5 py-6 sm:px-7">
      {/* Top Overview Bar */}
      <div className="flex flex-col gap-3 border-b border-[var(--border-default)] pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="type-section-title text-[var(--text-primary)]">
            Structured Case Details
          </h2>
          <p className="type-meta mt-0.5 text-[var(--text-secondary)]">
            Required fields: {completeness.requiredComplete}/
            {completeness.requiredTotal} · Important:{" "}
            {completeness.importantComplete}/{completeness.importantTotal} ·
            Verified: {verifiedCount} · Claimed: {claimedCount}
            {unclearFields.length > 0
              ? ` · Unclear: ${unclearFields.length}`
              : ""}
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            const nextState = !allExpanded;
            setExpandedGroups({
              worker: nextState,
              employment: nextState,
              wages: nextState,
              complaint_evidence: nextState,
            });
          }}
          className="self-start rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] px-3 py-1.5 text-[13px] font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] sm:self-auto"
        >
          {allExpanded ? "Collapse all sections" : "Expand all sections"}
        </button>
      </div>

      {actionStatus.kind !== "idle" && (
        <StatusBanner
          status={actionStatus}
          onDismiss={() => setActionStatus({ kind: "idle" })}
        />
      )}

      {/* Conflicts Section */}
      <section id="conflicts-section" aria-label="Conflicts review">
        {unresolvedConflicts.length > 0 ? (
          <div className="rounded-xl border border-[var(--status-conflict-border)] bg-[var(--status-conflict-soft)]/50 p-5">
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-[var(--status-conflict)]" />
              <h3 className="text-[16px] font-semibold text-[var(--status-conflict)]">
                Unresolved Conflicts ({unresolvedConflicts.length})
              </h3>
            </div>
            <p className="type-meta mt-1 text-[var(--text-secondary)]">
              Compare competing statements, select or enter the confirmed value, and record a written reason. Competing history stays preserved in the audit log.
            </p>

            <div className="mt-4 space-y-4">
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
                    className="rounded-lg border border-[var(--status-conflict-border)] bg-[var(--bg-surface)] p-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[15px] font-semibold text-[var(--text-primary)]">
                        {conflict.fieldLabel}
                      </span>
                      <span className="text-[12.5px] font-medium text-[var(--status-conflict)]">
                        {conflict.assertions.length} differing statements
                      </span>
                    </div>

                    <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
                      {conflict.assertions.map((assertion) => {
                        const selected = draft.chosenFactId === assertion.id;
                        return (
                          <div
                            key={assertion.id}
                            className={`rounded-md border p-3 transition-colors ${
                              selected
                                ? "border-[var(--accent-primary)] bg-[var(--accent-primary-soft)]/45"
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
                                  onJumpToSegment(assertion.sourceSegmentId)
                                }
                                className="mt-1.5 inline-flex items-center gap-1.5 text-left text-[13px] text-[var(--text-secondary)] underline-offset-2 hover:text-[var(--accent-primary)] hover:underline"
                              >
                                <Quote className="h-3.5 w-3.5 shrink-0" />
                                <span>&ldquo;{assertion.sourceQuote}&rdquo;</span>
                                {assertion.sourceSegmentId && (
                                  <ArrowUpRight className="h-3 w-3 shrink-0" />
                                )}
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
                            className="inline-flex shrink-0 items-center justify-center gap-1 rounded-md bg-[var(--accent-primary)] px-4 py-1.5 text-[13.5px] font-medium text-white hover:bg-[var(--accent-primary-hover)] disabled:opacity-50"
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
        ) : (
          <div className="flex items-center justify-between gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-recessed)]/70 px-4 py-2.5 text-[13px] text-[var(--text-secondary)]">
            <span className="inline-flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-[var(--accent-primary)]" />
              No unresolved conflicts across extracted claims.
            </span>
          </div>
        )}
      </section>

      {/* 4 Expandable Field Category Sections */}
      <div className="divide-y divide-[var(--border-default)] overflow-hidden rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)]">
        {CASE_DETAIL_CATEGORIES.map((category) => {
          const expanded = expandedGroups[category.id];
          const specs = category.fieldKeys.map((key) => FIELD_SPEC_MAP[key]);
          const completeCount = specs.filter(
            (spec) => completeness.fieldStatuses[spec.key] === "Complete"
          ).length;
          const hasConflict = specs.some(
            (spec) => completeness.fieldStatuses[spec.key] === "Conflicting"
          );
          const hasUnclear = specs.some((spec) => {
            const st = completeness.fieldStatuses[spec.key];
            return st === "Unclear" || st === "Needs confirmation";
          });
          const missingRequiredCount = specs.filter(
            (spec) =>
              spec.tier === "required" &&
              completeness.fieldStatuses[spec.key] === "Missing"
          ).length;

          return (
            <section key={category.id} aria-label={category.title}>
              <button
                type="button"
                aria-expanded={expanded}
                onClick={() =>
                  setExpandedGroups((prev) => ({
                    ...prev,
                    [category.id]: !prev[category.id],
                  }))
                }
                className="flex w-full items-center justify-between gap-3 px-5 py-4 text-left transition-colors duration-150 hover:bg-[var(--bg-recessed)]/75 sm:px-6"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  {expanded ? (
                    <ChevronDown className="h-4 w-4 shrink-0 text-[var(--text-muted)]" />
                  ) : (
                    <ChevronRight className="h-4 w-4 shrink-0 text-[var(--text-muted)]" />
                  )}
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-baseline gap-2">
                      <span className="type-section-title text-[var(--text-primary)]">
                        {category.title}
                      </span>
                      <span className="tabular-nums text-[13.5px] font-medium text-[var(--text-secondary)]">
                        · {completeCount}/{specs.length} complete
                      </span>
                    </div>
                    <p className="type-meta mt-0.5 text-[var(--text-muted)]">
                      {category.description}
                    </p>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-2 text-[12.5px] font-medium">
                  {hasConflict && (
                    <span className="text-[var(--status-conflict)]">
                      Conflict
                    </span>
                  )}
                  {!hasConflict && missingRequiredCount > 0 && (
                    <span className="text-[var(--status-warning)]">
                      {missingRequiredCount} required missing
                    </span>
                  )}
                  {!hasConflict && missingRequiredCount === 0 && hasUnclear && (
                    <span className="text-[var(--status-warning)]">
                      Needs review
                    </span>
                  )}
                  {!hasConflict &&
                    missingRequiredCount === 0 &&
                    !hasUnclear &&
                    completeCount === specs.length && (
                      <span className="text-[var(--accent-primary)]">
                        Complete
                      </span>
                    )}
                </div>
              </button>

              {expanded && (
                <div className="divide-y divide-[var(--border-subtle)] border-t border-[var(--border-subtle)] bg-[var(--bg-surface)]">
                  {specs.map((spec) => {
                    const fieldFacts = activeFactsByField.get(spec.key) ?? [];
                    const primaryFact = fieldFacts[0] ?? null;
                    const status = completeness.fieldStatuses[spec.key];
                    const isEditingThis = editingField?.fieldKey === spec.key;

                    return (
                      <div key={spec.key} className="px-5 py-4 sm:px-6">
                        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="type-field-label text-[var(--text-secondary)]">
                                {spec.label}
                              </span>
                              {spec.tier === "required" && (
                                <span className="text-[11.5px] text-[var(--text-muted)]">
                                  (Required)
                                </span>
                              )}
                              <span
                                className={`text-[12.5px] font-medium ${FIELD_STATUS_TEXT[status]}`}
                              >
                                · {status}
                              </span>
                              {primaryFact &&
                                primaryFact.evidenceStatus !== status && (
                                <span
                                  className={`text-[12.5px] font-medium ${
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
                                className="mt-2.5 flex flex-wrap items-center gap-2"
                              >
                                <input
                                  type="text"
                                  autoFocus
                                  aria-label={`Edit ${spec.label}`}
                                  value={editValue}
                                  disabled={savingEdit}
                                  onChange={(e) => setEditValue(e.target.value)}
                                  placeholder={`Enter ${spec.label.toLowerCase()}...`}
                                  className="min-w-[220px] flex-1 rounded-md border border-[var(--accent-primary)] bg-[var(--bg-surface)] px-3 py-1.5 text-[14.5px] text-[var(--text-primary)] focus:outline-none"
                                />
                                <button
                                  type="submit"
                                  disabled={savingEdit || !editValue.trim()}
                                  className="inline-flex items-center gap-1 rounded-md bg-[var(--accent-primary)] px-3.5 py-1.5 text-[13px] font-medium text-white disabled:opacity-50"
                                >
                                  <Check className="h-3.5 w-3.5" />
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
                              <div className="mt-1.5 space-y-1.5">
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
                                      onJumpToSegment(
                                        primaryFact.sourceSegmentId
                                      )
                                    }
                                    className="inline-flex items-center gap-1.5 text-left text-[13px] text-[var(--text-muted)] underline-offset-2 hover:text-[var(--accent-primary)] hover:underline"
                                  >
                                    <Quote className="h-3 w-3 shrink-0" />
                                    <span>&ldquo;{primaryFact.sourceQuote}&rdquo;</span>
                                    {primaryFact.sourceSegmentId && (
                                      <ArrowUpRight className="h-3 w-3 shrink-0" />
                                    )}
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
                                  startFieldEdit(
                                    spec.key,
                                    primaryFact,
                                    category.id
                                  )
                                }
                                aria-label={`${
                                  primaryFact ? "Edit" : "Add"
                                } ${spec.label}`}
                                className="inline-flex items-center gap-1 rounded-md border border-[var(--border-default)] bg-[var(--bg-surface)] px-3 py-1.5 text-[13px] font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
                              >
                                {primaryFact ? (
                                  <>
                                    <Edit3 className="h-3.5 w-3.5" />
                                    Edit
                                  </>
                                ) : (
                                  <>
                                    <Plus className="h-3.5 w-3.5" />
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
                                    className="inline-flex items-center gap-1 rounded-md border border-[var(--accent-primary-border)] bg-[var(--accent-primary-soft)] px-3 py-1.5 text-[13px] font-medium text-[var(--accent-primary)] hover:opacity-90"
                                  >
                                    <ShieldCheck className="h-3.5 w-3.5" />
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
                              className="mt-3 flex flex-wrap items-center gap-2 rounded-lg border border-[var(--accent-primary-border)] bg-[var(--bg-recessed)] p-3"
                            >
                              <input
                                type="text"
                                autoFocus
                                aria-label={`Verification basis for ${spec.label}`}
                                value={verifyBasis}
                                disabled={savingVerify}
                                onChange={(e) => setVerifyBasis(e.target.value)}
                                placeholder="Record verification basis (e.g., Caller confirmed verbally)"
                                className="min-w-[220px] flex-1 rounded-md border border-[var(--border-default)] bg-[var(--bg-surface)] px-3 py-1.5 text-[13.5px] text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
                              />
                              <button
                                type="submit"
                                disabled={
                                  savingVerify || verifyBasis.trim().length < 3
                                }
                                className="inline-flex items-center gap-1 rounded-md bg-[var(--accent-primary)] px-3.5 py-1.5 text-[13px] font-medium text-white disabled:opacity-50"
                              >
                                <Check className="h-3.5 w-3.5" />
                                Confirm Verified
                              </button>
                              <button
                                type="button"
                                disabled={savingVerify}
                                onClick={() => setVerifyingFactId(null)}
                                className="rounded-md p-1.5 text-[var(--text-muted)]"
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
            </section>
          );
        })}
      </div>

      {/* Audit History */}
      <div className="overflow-hidden rounded-xl border border-[var(--border-default)]">
        <AuditTrailPanel events={auditEvents} />
      </div>
    </div>
  );
}
