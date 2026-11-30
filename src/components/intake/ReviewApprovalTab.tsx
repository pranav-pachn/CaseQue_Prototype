"use client";

import React, { useEffect, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  FileCheck2,
  Loader2,
  Lock,
  ShieldCheck,
  Unlock,
} from "lucide-react";
import {
  CompletenessSummary,
  ConflictRecord,
  FIELD_SPECS,
  evaluateApprovalEligibility,
} from "@/core";
import { CaseDetailDto } from "@/types/intake";
import { AuditTrailPanel } from "@/components/intake/AuditTrailPanel";

interface ReviewApprovalTabProps {
  caseRecord: CaseDetailDto;
  completeness: CompletenessSummary;
  conflicts: ConflictRecord[];
  wasReopened: boolean;
  reopening: boolean;
  onOpenDetails: (scrollToConflicts?: boolean) => void;
  onOpenIntake: () => void;
  onOpenExport: () => void;
  onReopenCase: () => Promise<void>;
  onApproveCase: (payload: {
    approverName: string;
    confirmed: true;
    overrideReason?: string;
  }) => Promise<void>;
}

export function ReviewApprovalTab({
  caseRecord,
  completeness,
  conflicts,
  wasReopened,
  reopening,
  onOpenDetails,
  onOpenIntake,
  onOpenExport,
  onReopenCase,
  onApproveCase,
}: ReviewApprovalTabProps) {
  const isReadOnly = caseRecord.status === "approved";

  const [approverName, setApproverName] = useState(caseRecord.caseworkerName);
  const [overrideReason, setOverrideReason] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [transcriptReviewed, setTranscriptReviewed] = useState(false);
  const [verificationReviewed, setVerificationReviewed] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  useEffect(() => {
    setApproverName(caseRecord.caseworkerName);
  }, [caseRecord.id, caseRecord.caseworkerName]);

  const activeFacts = caseRecord.facts.filter((f) => f.active);
  const verifiedCount = activeFacts.filter(
    (f) => f.evidenceStatus === "Verified"
  ).length;
  const claimedCount = activeFacts.filter(
    (f) => f.evidenceStatus === "Claimed"
  ).length;
  const unclearCount = activeFacts.filter(
    (f) => f.evidenceStatus === "Unclear"
  ).length;
  const conflictingCount = activeFacts.filter(
    (f) => f.evidenceStatus === "Conflicting"
  ).length;

  const unresolvedConflicts = conflicts.filter((c) => !c.resolved);
  const unresolvedRequired = unresolvedConflicts.filter(
    (c) => c.tier === "required"
  );
  const missingRequired = completeness.missingChips.filter(
    (c) => c.tier === "required"
  );
  const missingImportant = completeness.missingChips.filter(
    (c) => c.tier === "important"
  );
  const unclearRequired = FIELD_SPECS.filter((spec) => {
    const st = completeness.fieldStatuses[spec.key];
    return (
      spec.tier === "required" &&
      (st === "Unclear" || st === "Needs confirmation")
    );
  });

  const eligibility = evaluateApprovalEligibility({
    consented: caseRecord.consented,
    completeness,
    conflicts,
    approverName,
    overrideReason,
    confirmed,
  });

  const handleSubmitApproval = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!eligibility.eligible || !confirmed || submitting) return;
    setSubmitting(true);
    setErrorMessage(null);
    setSuccessMessage(null);
    try {
      await onApproveCase({
        approverName: approverName.trim(),
        confirmed: true,
        overrideReason: eligibility.requiresOverride
          ? overrideReason.trim()
          : undefined,
      });
      setConfirmed(false);
      setOverrideReason("");
      setSuccessMessage(
        "Case approved and locked as read-only. Export is now enabled."
      );
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Failed to approve case."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto w-full max-w-5xl space-y-6 px-5 py-6 sm:px-7">
      {/* Header Strip */}
      <div className="flex flex-col gap-2 border-b border-[var(--border-default)] pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="type-section-title text-[var(--text-primary)]">
            Final Review & Approval
          </h2>
          <p className="type-meta mt-0.5 text-[var(--text-secondary)]">
            Verify intake completeness, review verification basis and unresolved items, and sign off to lock the record for export.
          </p>
        </div>
        {wasReopened && !isReadOnly && (
          <span className="inline-flex items-center gap-1.5 self-start rounded-md border border-[var(--status-warning-border)] bg-[var(--status-warning-soft)] px-3 py-1 text-[12.5px] font-medium text-[var(--status-warning)]">
            Reopened — re-approval required
          </span>
        )}
      </div>

      {/* 1. Review Summary Grid */}
      <section
        aria-label="Review summary"
        className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-5"
      >
        <h3 className="text-[15px] font-semibold text-[var(--text-primary)]">
          Review Summary
        </h3>

        <dl className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-recessed)] px-3.5 py-2.5">
            <dt className="type-meta text-[var(--text-muted)]">Required Fields</dt>
            <dd className="tabular-nums mt-0.5 text-[18px] font-semibold text-[var(--text-primary)]">
              {completeness.requiredComplete}/{completeness.requiredTotal}
            </dd>
          </div>
          <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-recessed)] px-3.5 py-2.5">
            <dt className="type-meta text-[var(--text-muted)]">Important Fields</dt>
            <dd className="tabular-nums mt-0.5 text-[18px] font-semibold text-[var(--text-primary)]">
              {completeness.importantComplete}/{completeness.importantTotal}
            </dd>
          </div>
          <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-recessed)] px-3.5 py-2.5">
            <dt className="type-meta text-[var(--text-muted)]">
              Weighted Completeness
            </dt>
            <dd className="tabular-nums mt-0.5 text-[18px] font-semibold text-[var(--accent-primary)]">
              {completeness.weightedScore}%
            </dd>
          </div>
          <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-recessed)] px-3.5 py-2.5">
            <dt className="type-meta text-[var(--text-muted)]">
              Unresolved Conflicts
            </dt>
            <dd
              className={`tabular-nums mt-0.5 text-[18px] font-semibold ${
                unresolvedConflicts.length > 0
                  ? "text-[var(--status-conflict)]"
                  : "text-[var(--text-primary)]"
              }`}
            >
              {unresolvedConflicts.length}
            </dd>
          </div>
        </dl>

        {/* Verification Summary + Remaining Gaps */}
        <div className="mt-4 grid gap-4 border-t border-[var(--border-subtle)] pt-4 sm:grid-cols-2">
          <div>
            <p className="type-field-label text-[var(--text-primary)]">
              Verification Summary
            </p>
            <p className="mt-1 text-[13px] text-[var(--text-secondary)]">
              Claims remain <strong className="font-medium">Claimed</strong> until checked with a documented basis.
            </p>
            <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[13.5px] font-medium">
              <span className="text-[var(--accent-primary)]">
                Verified: {verifiedCount}
              </span>
              <span className="text-[var(--status-info)]">
                Claimed: {claimedCount}
              </span>
              <span className="text-[var(--status-warning)]">
                Unclear: {unclearCount}
              </span>
              <span className="text-[var(--status-conflict)]">
                Conflicting: {conflictingCount}
              </span>
            </div>
          </div>

          <div>
            <p className="type-field-label text-[var(--text-primary)]">
              Remaining Gaps & Warnings
            </p>
            {missingRequired.length === 0 &&
            unclearRequired.length === 0 &&
            unresolvedConflicts.length === 0 &&
            missingImportant.length === 0 ? (
              <p className="mt-1 flex items-center gap-1.5 text-[13px] text-[var(--accent-primary)]">
                <CheckCircle2 className="h-4 w-4" />
                No missing or conflicting intake details.
              </p>
            ) : (
              <div className="mt-1 space-y-1 text-[13px] text-[var(--text-secondary)]">
                {unresolvedConflicts.length > 0 && (
                  <p className="text-[var(--status-conflict)]">
                    Unresolved conflicts:{" "}
                    {unresolvedConflicts.map((c) => c.fieldLabel).join(", ")}
                  </p>
                )}
                {missingRequired.length > 0 && (
                  <p className="text-[var(--status-warning)]">
                    Missing required:{" "}
                    {missingRequired
                      .map((c) => c.label.replace(/\s+missing$/i, ""))
                      .join(", ")}
                  </p>
                )}
                {unclearRequired.length > 0 && (
                  <p className="text-[var(--status-warning)]">
                    Unclear required:{" "}
                    {unclearRequired.map((s) => s.label).join(", ")}
                  </p>
                )}
                {missingImportant.length > 0 && (
                  <p>
                    Missing important ({missingImportant.length}):{" "}
                    {missingImportant
                      .map((c) => c.label.replace(/\s+missing$/i, ""))
                      .join(", ")}
                  </p>
                )}
                {!isReadOnly && (
                  <button
                    type="button"
                    onClick={() => onOpenDetails(unresolvedConflicts.length > 0)}
                    className="mt-1 inline-flex items-center gap-1 text-[13px] font-medium text-[var(--accent-primary)] hover:underline"
                  >
                    Update in Case Details
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* 2. Approval Checklist */}
      <section
        aria-label="Approval checklist"
        className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-5"
      >
        <h3 className="text-[15px] font-semibold text-[var(--text-primary)]">
          Approval Checklist
        </h3>
        <ul className="mt-3 divide-y divide-[var(--border-subtle)] text-[13.5px]">
          <li className="flex items-center justify-between gap-3 py-2.5">
            <span className="text-[var(--text-primary)]">
              1. Verbal caller consent recorded
            </span>
            {caseRecord.consented ? (
              <span className="inline-flex items-center gap-1 font-medium text-[var(--accent-primary)]">
                <CheckCircle2 className="h-4 w-4" />
                Recorded
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 font-medium text-[var(--status-danger)]">
                <AlertTriangle className="h-4 w-4" />
                Missing (Required)
              </span>
            )}
          </li>

          <li className="flex items-center justify-between gap-3 py-2.5">
            <span className="text-[var(--text-primary)]">
              2. Required information reviewed
            </span>
            {missingRequired.length === 0 && unclearRequired.length === 0 ? (
              <span className="inline-flex items-center gap-1 font-medium text-[var(--accent-primary)]">
                <CheckCircle2 className="h-4 w-4" />
                Complete ({completeness.requiredComplete}/
                {completeness.requiredTotal})
              </span>
            ) : (
              <span className="font-medium text-[var(--status-warning)]">
                Incomplete — override reason required
              </span>
            )}
          </li>

          <li className="flex items-center justify-between gap-3 py-2.5">
            <span className="text-[var(--text-primary)]">
              3. Required conflicts resolved or handled by permitted override
            </span>
            {unresolvedRequired.length === 0 ? (
              <span className="inline-flex items-center gap-1 font-medium text-[var(--accent-primary)]">
                <CheckCircle2 className="h-4 w-4" />
                Clear
              </span>
            ) : (
              <span className="font-medium text-[var(--status-conflict)]">
                {unresolvedRequired.length} open — override reason required
              </span>
            )}
          </li>

          <li className="flex items-center justify-between gap-3 py-2.5">
            <label className="flex cursor-pointer items-center gap-2.5 text-[var(--text-primary)]">
              <input
                type="checkbox"
                disabled={isReadOnly}
                checked={isReadOnly ? true : transcriptReviewed}
                onChange={(e) => setTranscriptReviewed(e.target.checked)}
                className="accent-[var(--accent-primary)]"
              />
              <span>
                4. Original-language transcript & speaker attribution reviewed ({caseRecord.segments.length} segments)
              </span>
            </label>
            {!isReadOnly && (
              <button
                type="button"
                onClick={onOpenIntake}
                className="text-[12.5px] font-medium text-[var(--accent-primary)] hover:underline"
              >
                View transcript
              </button>
            )}
          </li>

          <li className="flex items-center justify-between gap-3 py-2.5">
            <label className="flex cursor-pointer items-center gap-2.5 text-[var(--text-primary)]">
              <input
                type="checkbox"
                disabled={isReadOnly}
                checked={isReadOnly ? true : verificationReviewed}
                onChange={(e) => setVerificationReviewed(e.target.checked)}
                className="accent-[var(--accent-primary)]"
              />
              <span>
                5. Verification bases & Claimed vs Verified distinctions reviewed ({verifiedCount} verified)
              </span>
            </label>
            {!isReadOnly && (
              <button
                type="button"
                onClick={() => onOpenDetails(false)}
                className="text-[12.5px] font-medium text-[var(--accent-primary)] hover:underline"
              >
                Inspect details
              </button>
            )}
          </li>
        </ul>
      </section>

      {/* 3. Approval / Read-Only State & Export */}
      <section
        aria-label="Case approval and export"
        className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-5"
      >
        <div className="mb-4 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-recessed)] px-4 py-3 text-[13px] text-[var(--text-secondary)]">
          Approving confirms that this intake record has been reviewed and locks it for export. CaseCue documents worker-reported statements and caseworker notes —{" "}
          <strong className="font-medium text-[var(--text-primary)]">
            approval does not determine legal validity or establish all claims as verified fact
          </strong>
          .
        </div>

        {successMessage && (
          <div
            role="status"
            className="mb-4 rounded-lg border border-[var(--accent-primary-border)] bg-[var(--accent-primary-soft)] px-3.5 py-2.5 text-[13px] font-medium text-[var(--accent-primary)]"
          >
            {successMessage}
          </div>
        )}

        {isReadOnly ? (
          <div className="space-y-4">
            <div className="rounded-lg border border-[var(--accent-primary-border)] bg-[var(--accent-primary-soft)] p-4">
              <div className="flex items-center gap-2 text-[14.5px] font-semibold text-[var(--accent-primary)]">
                <Lock className="h-4 w-4" />
                Record Approved & Locked (Read-only)
              </div>
              <p className="mt-1 text-[13px] text-[var(--text-secondary)]">
                Approved by{" "}
                <strong className="font-medium text-[var(--text-primary)]">
                  {caseRecord.approvedBy}
                </strong>
                {caseRecord.approvedAt
                  ? ` on ${new Date(caseRecord.approvedAt).toLocaleString(
                      "en-IN",
                      { dateStyle: "medium", timeStyle: "short" }
                    )}`
                  : ""}
                .
              </p>
              {caseRecord.approvalOverrideReason && (
                <div className="mt-2.5 rounded-md border border-[var(--status-warning-border)] bg-[var(--status-warning-soft)] px-3 py-2 text-[13px]">
                  <p className="font-semibold text-[var(--status-warning)]">
                    Approved with exception
                  </p>
                  <p className="mt-0.5 text-[var(--text-primary)]">
                    Override reason: {caseRecord.approvalOverrideReason}
                  </p>
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={onOpenExport}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent-primary)] px-4 py-2 text-[14px] font-medium text-white transition-colors duration-150 hover:bg-[var(--accent-primary-hover)]"
              >
                <FileCheck2 className="h-4 w-4" />
                Export JSON / Print PDF Report
              </button>

              <button
                type="button"
                disabled={reopening}
                onClick={() => void onReopenCase()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] px-4 py-2 text-[14px] font-medium text-[var(--text-primary)] transition-colors duration-150 hover:bg-[var(--bg-subtle)] disabled:opacity-50"
              >
                {reopening ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Unlock className="h-4 w-4" />
                )}
                {reopening ? "Reopening..." : "Reopen for Editing"}
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmitApproval} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="review-approver-name-input"
                  className="block text-[13px] font-medium text-[var(--text-primary)]"
                >
                  Approver Name
                </label>
                <input
                  id="review-approver-name-input"
                  type="text"
                  value={approverName}
                  disabled={submitting}
                  onChange={(e) => setApproverName(e.target.value)}
                  placeholder="Full name of approving caseworker/supervisor"
                  className="mt-1.5 w-full rounded-lg border border-[var(--border-default)] bg-[var(--bg-recessed)] px-3 py-2 text-[14px] text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:bg-[var(--bg-surface)] focus:outline-none"
                />
              </div>
            </div>

            {eligibility.requiresOverride && (
              <div className="rounded-lg border border-[var(--status-warning-border)] bg-[var(--status-warning-soft)] p-3.5">
                <label
                  htmlFor="review-override-reason-input"
                  className="block text-[13px] font-semibold text-[var(--status-warning)]"
                >
                  Override Reason Required (Exception Approval)
                </label>
                <p className="mt-0.5 text-[12.5px] text-[var(--text-secondary)]">
                  Required fields remain incomplete or unresolved conflicts exist. Document why you are approving this intake record with an exception:
                </p>
                <textarea
                  id="review-override-reason-input"
                  rows={2}
                  value={overrideReason}
                  disabled={submitting}
                  onChange={(e) => setOverrideReason(e.target.value)}
                  placeholder="e.g., Caller disconnected before providing contractor details; urgent referral needed."
                  className="mt-2 w-full rounded-md border border-[var(--status-warning-border)] bg-[var(--bg-surface)] px-3 py-2 text-[13.5px] text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
                />
              </div>
            )}

            <label className="flex cursor-pointer items-start gap-2.5 text-[13.5px] text-[var(--text-primary)]">
              <input
                type="checkbox"
                checked={confirmed}
                disabled={submitting}
                onChange={(e) => setConfirmed(e.target.checked)}
                className="mt-1 accent-[var(--accent-primary)]"
              />
              <span>
                I confirm that I have reviewed this intake record, verified or noted claims accurately, understand the remaining warnings, and want to lock it as read-only.
              </span>
            </label>

            {errorMessage && (
              <div
                role="alert"
                className="rounded-lg border border-[var(--status-danger-border)] bg-[var(--status-danger-soft)] px-3 py-2 text-[13px] font-medium text-[var(--status-danger)]"
              >
                {errorMessage}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <button
                type="button"
                onClick={onOpenExport}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] px-3.5 py-2 text-[13.5px] font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
              >
                <FileCheck2 className="h-4 w-4" />
                Export (Requires Approval)
              </button>

              <button
                type="submit"
                disabled={!eligibility.eligible || submitting}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent-primary)] px-4 py-2 text-[14px] font-medium text-white transition-colors duration-150 hover:bg-[var(--accent-primary-hover)] disabled:cursor-not-allowed disabled:opacity-45"
              >
                {submitting ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <ShieldCheck className="h-4 w-4" />
                )}
                {submitting ? "Approving..." : "Confirm & Approve"}
              </button>
            </div>
          </form>
        )}
      </section>

      {/* Audit History */}
      <div className="overflow-hidden rounded-xl border border-[var(--border-default)]">
        <AuditTrailPanel events={caseRecord.auditEvents} />
      </div>
    </div>
  );
}
