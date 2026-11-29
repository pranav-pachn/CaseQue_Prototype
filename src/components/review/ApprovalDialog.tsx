"use client";

import React, { useEffect, useState } from "react";
import { motion } from "framer-motion";
import {
  AlertTriangle,
  CheckCircle2,
  Lock,
  ShieldCheck,
  X,
} from "lucide-react";
import { CaseRecord, CompletenessSummary } from "@/core/types";

interface ApprovalDialogProps {
  open: boolean;
  caseRecord: CaseRecord;
  completeness: CompletenessSummary;
  onClose: () => void;
  onConfirmApprove: (payload: {
    approverName: string;
    overrideReason?: string;
  }) => void;
}

export function ApprovalDialog({
  open,
  caseRecord,
  completeness,
  onClose,
  onConfirmApprove,
}: ApprovalDialogProps) {
  const [approverName, setApproverName] = useState(caseRecord.caseworkerName);
  const [overrideReason, setOverrideReason] = useState("");
  const [acknowledgedWorkerClaims, setAcknowledgedWorkerClaims] = useState(true);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  const missingConsent = !caseRecord.consent.consented;
  const hasBlockers =
    completeness.requiredComplete < completeness.requiredTotal ||
    caseRecord.conflicts.some((c) => !c.resolved);

  const canSubmit =
    !missingConsent &&
    approverName.trim().length > 0 &&
    acknowledgedWorkerClaims &&
    (!hasBlockers || overrideReason.trim().length >= 6);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="approval-dialog-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#1A1A1A]/35 p-4 backdrop-blur-xs"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.98, y: 6 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.16, ease: "easeOut" }}
        className="w-full max-w-lg rounded-2xl border border-[#ECE9E2] bg-white p-6 shadow-xl dark:border-[#333333] dark:bg-[#1F1F1F]"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2
              id="approval-dialog-title"
              className="text-[18px] font-semibold text-[#1A1A1A] dark:text-[#F3F2EE]"
            >
              Approve &amp; Lock Intake Record
            </h2>
            <p className="mt-0.5 text-[12.5px] text-[#6B6B6B] dark:text-[#A1A09A]">
              {caseRecord.caseNumber} · Approved records become read-only and
              unlock PDF/JSON export.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close approval dialog"
            className="rounded-lg p-1.5 text-[#6B6B6B] hover:bg-[#F3F0E8] hover:text-[#1A1A1A] dark:text-[#A1A09A] dark:hover:bg-[#2C2C2C] dark:hover:text-[#F3F2EE]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 space-y-3">
          {/* Consent Check */}
          <div
            className={`flex items-start gap-2.5 rounded-xl border p-3 text-[12.5px] ${
              missingConsent
                ? "border-[#F3C5C2] bg-[#FDEBEB] text-[#7A1810] dark:border-[#5C2926] dark:bg-[#321B1A] dark:text-[#F28B82]"
                : "border-[#DCE7E3] bg-[#E8F3F0]/60 text-[#0F5C4D] dark:border-[#2E5D50] dark:bg-[#16312A] dark:text-[#66CEB7]"
            }`}
          >
            {missingConsent ? (
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            ) : (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
            )}
            <div>
              {missingConsent
                ? "Blocked: Caller recording consent has not been recorded yet. Enable consent first."
                : "Caller consent recorded and logged."}
            </div>
          </div>

          {/* Completeness & Conflicts Summary */}
          <div className="rounded-xl border border-[#ECE9E2] bg-[#FAF9F6] p-3.5 text-[12.5px] dark:border-[#303030] dark:bg-[#252525]">
            <div className="flex items-center justify-between font-medium text-[#1A1A1A] dark:text-[#F3F2EE]">
              <span>Required fields complete</span>
              <span className="tabular-nums">
                {completeness.requiredComplete}/{completeness.requiredTotal}
              </span>
            </div>
            <div className="mt-1 flex items-center justify-between font-medium text-[#1A1A1A] dark:text-[#F3F2EE]">
              <span>Open contradictions</span>
              <span className="tabular-nums">
                {caseRecord.conflicts.filter((c) => !c.resolved).length}
              </span>
            </div>

            {completeness.blockerReasons.length > 0 && (
              <ul className="mt-2.5 space-y-1 border-t border-[#ECE9E2] pt-2 text-[12px] text-[#8A5200] dark:border-[#363636] dark:text-[#F5B74C]">
                {completeness.blockerReasons.map((reason) => (
                  <li key={reason}>• {reason}</li>
                ))}
              </ul>
            )}
          </div>

          {/* Override Reason if blockers exist */}
          {!missingConsent && hasBlockers && (
            <div className="rounded-xl border border-[#E9C98E] bg-[#FCF7EC] p-3.5 dark:border-[#5C441E] dark:bg-[#2C2214]">
              <label className="block text-[12.5px] font-semibold text-[#8A5200] dark:text-[#F5B74C]">
                Caseworker override reason (required due to incomplete/conflicting fields)
              </label>
              <textarea
                value={overrideReason}
                onChange={(e) => setOverrideReason(e.target.value)}
                rows={2}
                placeholder="e.g., Caller disconnected before sharing contractor phone; urgent legal-aid referral needed today."
                className="mt-1.5 w-full rounded-lg border border-[#E2C285] bg-white p-2 text-[12.5px] text-[#1A1A1A] focus:border-[#0F5C4D] focus:outline-none dark:border-[#5C441E] dark:bg-[#1D1D1D] dark:text-[#F3F2EE]"
              />
            </div>
          )}

          {/* Approver Name */}
          <div>
            <label className="block text-[12.5px] font-medium text-[#1A1A1A] dark:text-[#F3F2EE]">
              Approving caseworker name
            </label>
            <input
              type="text"
              value={approverName}
              onChange={(e) => setApproverName(e.target.value)}
              placeholder="Enter full name"
              className="mt-1 w-full rounded-xl border border-[#ECE9E2] bg-[#FAF9F6] px-3 py-2 text-[13px] text-[#1A1A1A] focus:border-[#0F5C4D] focus:bg-white focus:outline-none dark:border-[#343434] dark:bg-[#252525] dark:text-[#F3F2EE] dark:focus:bg-[#1B1B1B]"
            />
          </div>

          {/* Worker-reported claim disclosure */}
          <label className="flex items-start gap-2.5 rounded-xl border border-[#ECE9E2] p-3 text-[12px] text-[#4A463F] dark:border-[#333333] dark:text-[#C5C4BE]">
            <input
              type="checkbox"
              checked={acknowledgedWorkerClaims}
              onChange={(e) => setAcknowledgedWorkerClaims(e.target.checked)}
              className="mt-0.5 h-4 w-4 accent-[#0F5C4D]"
            />
            <span>
              I understand that unverified fields will be explicitly labeled{" "}
              <strong>Worker-reported</strong> in exported PDF and JSON records.
            </span>
          </label>
        </div>

        <div className="mt-5 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-full border border-[#ECE9E2] bg-white px-4 py-2 text-[12.5px] font-medium text-[#6B6B6B] hover:text-[#1A1A1A] dark:border-[#343434] dark:bg-[#252525] dark:text-[#A1A09A] dark:hover:text-[#F3F2EE]"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={!canSubmit}
            onClick={() =>
              onConfirmApprove({
                approverName: approverName.trim(),
                overrideReason: hasBlockers ? overrideReason.trim() : undefined,
              })
            }
            className="inline-flex items-center gap-1.5 rounded-full bg-[#1A1A1A] px-5 py-2 text-[12.5px] font-medium text-white transition-opacity duration-150 hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40 dark:bg-[#F3F2EE] dark:text-[#141414]"
          >
            <Lock className="h-3.5 w-3.5" />
            Approve &amp; Lock
            <ShieldCheck className="h-3.5 w-3.5 text-[#8CD4C2] dark:text-[#0F5C4D]" />
          </button>
        </div>
      </motion.div>
    </div>
  );
}
