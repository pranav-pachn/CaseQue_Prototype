"use client";

import React, { useEffect, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Loader2,
  ShieldCheck,
  X,
} from "lucide-react";
import {
  CompletenessSummary,
  ConflictRecord,
  evaluateApprovalEligibility,
} from "@/core";

interface ApprovalDialogProps {
  open: boolean;
  caseNumber: string;
  defaultApproverName: string;
  consented: boolean;
  completeness: CompletenessSummary;
  conflicts: ConflictRecord[];
  onClose: () => void;
  onConfirmApprove: (payload: {
    approverName: string;
    confirmed: true;
    overrideReason?: string;
  }) => Promise<void>;
}

export function ApprovalDialog({
  open,
  caseNumber,
  defaultApproverName,
  consented,
  completeness,
  conflicts,
  onClose,
  onConfirmApprove,
}: ApprovalDialogProps) {
  const [approverName, setApproverName] = useState(defaultApproverName);
  const [overrideReason, setOverrideReason] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setApproverName(defaultApproverName);
    setOverrideReason("");
    setConfirmed(false);
    setErrorMessage(null);
  }, [open, defaultApproverName]);

  useEffect(() => {
    if (!open) return;
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !submitting) onClose();
    };
    window.addEventListener("keydown", onEsc);
    return () => window.removeEventListener("keydown", onEsc);
  }, [open, submitting, onClose]);

  if (!open) return null;

  const eligibility = evaluateApprovalEligibility({
    consented,
    completeness,
    conflicts,
    approverName,
    overrideReason,
    confirmed,
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!eligibility.eligible || !confirmed || submitting) return;
    setSubmitting(true);
    setErrorMessage(null);
    try {
      await onConfirmApprove({
        approverName: approverName.trim(),
        confirmed: true,
        overrideReason: eligibility.requiresOverride
          ? overrideReason.trim()
          : undefined,
      });
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Failed to approve case."
      );
    } finally {
      setSubmitting(false);
    }
  };

  const unresolvedRequired = conflicts.filter(
    (c) => !c.resolved && c.tier === "required"
  ).length;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="approve-dialog-title"
    >
      <div className="w-full max-w-lg rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2
              id="approve-dialog-title"
              className="flex items-center gap-2 text-[18px] font-semibold text-[var(--text-primary)]"
            >
              <ShieldCheck className="h-5 w-5 text-[var(--accent-primary)]" />
              Approve Intake Record ({caseNumber})
            </h2>
            <p className="mt-1 text-[13px] text-[var(--text-secondary)]">
              Approving locks this intake record as read-only and unlocks JSON and printable export. CaseCue documents worker claims and does not determine legal validity.
            </p>
          </div>

          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            aria-label="Close approval dialog"
            className="rounded-md p-1 text-[var(--text-muted)] transition-colors duration-150 hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Review Gate Checklist */}
        <div className="mt-4 divide-y divide-[var(--border-subtle)] rounded-lg border border-[var(--border-default)] bg-[var(--bg-recessed)] px-4 text-[13px]">
          <div className="flex items-center justify-between py-2.5">
            <span className="text-[var(--text-secondary)]">
              Caller consent recorded
            </span>
            {consented ? (
              <span className="inline-flex items-center gap-1 font-semibold text-[var(--accent-primary)]">
                <CheckCircle2 className="h-3.5 w-3.5" />
                Yes
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 font-semibold text-[var(--status-danger)]">
                <AlertTriangle className="h-3.5 w-3.5" />
                Missing (Required)
              </span>
            )}
          </div>

          <div className="flex items-center justify-between py-2.5">
            <span className="text-[var(--text-secondary)]">
              Required fields complete
            </span>
            <span className="tabular-nums font-semibold text-[var(--text-primary)]">
              {completeness.requiredComplete} / {completeness.requiredTotal}
            </span>
          </div>

          <div className="flex items-center justify-between py-2.5">
            <span className="text-[var(--text-secondary)]">
              Unresolved required conflicts
            </span>
            <span
              className={`tabular-nums font-semibold ${
                unresolvedRequired > 0
                  ? "text-[var(--status-conflict)]"
                  : "text-[var(--text-primary)]"
              }`}
            >
              {unresolvedRequired}
            </span>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div>
            <label
              htmlFor="approver-name-input"
              className="block text-[13px] font-medium text-[var(--text-primary)]"
            >
              Approver Name
            </label>
            <input
              id="approver-name-input"
              type="text"
              value={approverName}
              disabled={submitting}
              onChange={(e) => setApproverName(e.target.value)}
              placeholder="Full name of approving caseworker/supervisor"
              className="mt-1.5 w-full rounded-lg border border-[var(--border-default)] bg-[var(--bg-recessed)] px-3 py-2 text-[13.5px] text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:bg-[var(--bg-surface)] focus:outline-none"
            />
          </div>

          {eligibility.requiresOverride && (
            <div className="rounded-lg border border-[var(--status-warning-border)] bg-[var(--status-warning-soft)] p-3.5">
              <label
                htmlFor="override-reason-input"
                className="block text-[12.5px] font-semibold text-[var(--status-warning)]"
              >
                Override Reason Required
              </label>
              <p className="mt-0.5 text-[12px] text-[var(--text-secondary)]">
                Required fields are incomplete or unresolved conflicts remain. Document why you are approving anyway:
              </p>
              <textarea
                id="override-reason-input"
                rows={2}
                value={overrideReason}
                disabled={submitting}
                onChange={(e) => setOverrideReason(e.target.value)}
                placeholder="e.g., Caller disconnected before providing contractor phone; urgent referral needed."
                className="mt-2 w-full rounded-md border border-[var(--status-warning-border)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-[13px] text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
              />
            </div>
          )}

          <label className="flex cursor-pointer items-start gap-2.5 text-[13px] text-[var(--text-primary)]">
            <input
              type="checkbox"
              checked={confirmed}
              disabled={submitting}
              onChange={(e) => setConfirmed(e.target.checked)}
              className="mt-0.5 accent-[var(--accent-primary)]"
            />
            <span>
              I confirm that I have reviewed this intake record, verified or noted claims accurately, and want to lock it as read-only.
            </span>
          </label>

          {errorMessage && (
            <div
              role="alert"
              className="rounded-lg border border-[var(--status-danger-border)] bg-[var(--status-danger-soft)] px-3 py-2 text-[12.5px] font-medium text-[var(--status-danger)]"
            >
              {errorMessage}
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              disabled={submitting}
              onClick={onClose}
              className="rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] px-4 py-2 text-[13px] font-medium text-[var(--text-secondary)] transition-colors duration-150 hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!eligibility.eligible || submitting}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent-primary)] px-4 py-2 text-[13px] font-medium text-white transition-colors duration-150 hover:bg-[var(--accent-primary-hover)] disabled:cursor-not-allowed disabled:opacity-45"
            >
              {submitting ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <ShieldCheck className="h-3.5 w-3.5" />
              )}
              {submitting ? "Approving..." : "Confirm & Approve"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
