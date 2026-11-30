"use client";

import React, { useEffect, useState } from "react";
import {
  AlertTriangle,
  Download,
  FileCheck2,
  Loader2,
  Lock,
  Printer,
  ShieldAlert,
  X,
} from "lucide-react";
import {
  CASE_DETAIL_CATEGORIES,
  CompletenessSummary,
  ConflictRecord,
  FIELD_SPEC_MAP,
  FIELD_SPECS,
} from "@/core";
import {
  CaseDetailDto,
  EvidenceStatus,
  SegmentLanguageCode,
} from "@/types/intake";
import { FeedbackState, StatusBanner } from "@/components/shared/StatusBanner";

interface ExportPanelProps {
  open: boolean;
  caseRecord: CaseDetailDto;
  completeness: CompletenessSummary;
  conflicts?: ConflictRecord[];
  onClose: () => void;
  onExportRecord: (format: "json" | "pdf") => Promise<Record<string, unknown>>;
}

function getScriptMeta(code: SegmentLanguageCode): {
  langAttr: string;
  scriptClass: string;
} {
  if (code === "te-IN") return { langAttr: "te", scriptClass: "script-te" };
  if (code === "hi-IN") return { langAttr: "hi", scriptClass: "script-hi" };
  if (code === "ta-IN") return { langAttr: "ta", scriptClass: "script-ta" };
  return { langAttr: "en", scriptClass: "" };
}

function getStatusBadgeStyle(status: EvidenceStatus | "Missing"): string {
  switch (status) {
    case "Verified":
      return "border-[#A9C7B7] bg-[#EEF5F0] text-[#1D5B3E]";
    case "Claimed":
      return "border-[#D6C5A3] bg-[#FAF6EB] text-[#78591A]";
    case "Unclear":
      return "border-[#BCC9DE] bg-[#F1F5FA] text-[#2B4E7E]";
    case "Conflicting":
      return "border-[#DDB6B2] bg-[#FCF0EF] text-[#942C24]";
    default:
      return "border-[#D8D4CA] bg-[#F6F4EF] text-[#6B685E]";
  }
}

export function ExportPanel({
  open,
  caseRecord,
  completeness,
  conflicts = [],
  onClose,
  onExportRecord,
}: ExportPanelProps) {
  const [exportStatus, setExportStatus] = useState<FeedbackState>({
    kind: "idle",
  });
  const [activeFormat, setActiveFormat] = useState<"json" | "pdf" | null>(null);
  const onCloseRef = React.useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return;
    setExportStatus({ kind: "idle" });
    setActiveFormat(null);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") onCloseRef.current();
    };
    window.addEventListener("keydown", onEsc);
    return () => window.removeEventListener("keydown", onEsc);
  }, [open]);

  if (!open) return null;

  const isApproved = caseRecord.status === "approved";
  const hasException = Boolean(caseRecord.approvalOverrideReason?.trim());
  const unresolvedCount = conflicts.filter((c) => !c.resolved).length;

  const handleDownloadJson = async () => {
    if (exportStatus.kind === "loading") return;
    setActiveFormat("json");
    setExportStatus({
      kind: "loading",
      message: "Recording export audit event and generating JSON...",
    });
    try {
      const payload = await onExportRecord("json");
      const blob = new Blob([JSON.stringify(payload, null, 2)], {
        type: "application/json",
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `casecue-${caseRecord.caseNumber}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setExportStatus({
        kind: "success",
        message: `Exported casecue-${caseRecord.caseNumber}.json and logged audit event.`,
      });
    } catch (err) {
      setExportStatus({
        kind: "error",
        message:
          err instanceof Error ? err.message : "Failed to export JSON record.",
      });
    } finally {
      setActiveFormat(null);
    }
  };

  const handlePrintPdf = async () => {
    if (exportStatus.kind === "loading") return;
    setActiveFormat("pdf");
    setExportStatus({
      kind: "loading",
      message: "Recording print/PDF export audit event...",
    });
    try {
      await onExportRecord("pdf");
      setExportStatus({
        kind: "success",
        message:
          "Audit event recorded. Opening system Print / Save PDF dialog...",
      });
      await new Promise((resolve) => setTimeout(resolve, 80));
      window.print();
    } catch (err) {
      setExportStatus({
        kind: "error",
        message:
          err instanceof Error
            ? `Cannot open print report: ${err.message}`
            : "Failed to record print audit event. Print aborted.",
      });
    } finally {
      setActiveFormat(null);
    }
  };

  return (
    <div
      className="no-print fixed inset-0 z-50 flex items-center justify-center bg-black/35 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="export-dialog-title"
    >
      <div className="w-full max-w-lg rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2
              id="export-dialog-title"
              className="flex items-center gap-2 text-[18px] font-semibold text-[var(--text-primary)]"
            >
              <FileCheck2 className="h-5 w-5 text-[var(--accent-primary)]" />
              Export Case Record ({caseRecord.caseNumber})
            </h2>
            <p className="mt-1 text-[13px] text-[var(--text-secondary)]">
              Only explicitly approved records can be exported. Both JSON and Print/PDF exports are logged to the audit trail.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close export dialog"
            className="rounded-md p-1 text-[var(--text-muted)] transition-colors duration-150 hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {!isApproved ? (
          <div className="mt-4 rounded-lg border border-[var(--status-warning-border)] bg-[var(--status-warning-soft)] p-4 text-[13px]">
            <div className="flex items-center gap-2 font-semibold text-[var(--status-warning)]">
              <Lock className="h-4 w-4" />
              Export Blocked Until Approved
            </div>
            <p className="mt-1 text-[12.5px] text-[var(--text-secondary)]">
              Review the Case Checklist, resolve or document any blockers, and click{" "}
              <strong className="font-semibold text-[var(--text-primary)]">
                Approve
              </strong>{" "}
              first. The server enforces this gate on{" "}
              <code className="font-mono-code">
                /api/cases/{caseRecord.id}/export
              </code>
              .
            </p>
          </div>
        ) : (
          <div className="mt-4 space-y-4">
            <div className="rounded-lg border border-[var(--accent-primary-border)] bg-[var(--accent-primary-soft)] p-3.5 text-[13px]">
              <p className="font-semibold text-[var(--accent-primary)]">
                Approved by {caseRecord.approvedBy}
                {hasException ? " · Approved with exception" : ""}
              </p>
              <p className="mt-0.5 text-[12.5px] text-[var(--text-secondary)]">
                {caseRecord.approvedAt
                  ? `Locked at ${new Date(caseRecord.approvedAt).toLocaleString(
                      "en-IN"
                    )}`
                  : ""}
              </p>
              <p className="mt-1 text-[12.5px] text-[var(--text-secondary)]">
                Required fields: {completeness.requiredComplete}/
                {completeness.requiredTotal} · Weighted:{" "}
                {completeness.weightedScore}%
                {unresolvedCount > 0
                  ? ` · Unresolved conflicts: ${unresolvedCount}`
                  : ""}
              </p>
            </div>

            {hasException && (
              <div className="rounded-lg border border-[var(--status-warning-border)] bg-[var(--status-warning-soft)] p-3.5 text-[12.5px]">
                <div className="flex items-center gap-1.5 font-semibold text-[var(--status-warning)]">
                  <AlertTriangle className="h-3.5 w-3.5" />
                  Approved with exception
                </div>
                <p className="mt-1 text-[var(--text-primary)]">
                  <span className="font-medium">Override reason:</span>{" "}
                  {caseRecord.approvalOverrideReason}
                </p>
              </div>
            )}

            <div className="rounded-lg border border-[var(--border-strong)] bg-[var(--bg-recessed)] p-3.5 text-[12.5px]">
              <div className="flex items-center gap-1.5 font-semibold text-[var(--text-primary)]">
                <ShieldAlert className="h-3.5 w-3.5 text-[var(--status-warning)]" />
                Privacy & Confidentiality Notice
              </div>
              <p className="mt-1 leading-relaxed text-[var(--text-secondary)]">
                This export contains worker-provided information, personal details, and intake conversation records. Store and share it only with authorized personnel.
              </p>
            </div>

            <StatusBanner
              status={exportStatus}
              onDismiss={() => setExportStatus({ kind: "idle" })}
            />

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                disabled={exportStatus.kind === "loading"}
                onClick={() => void handleDownloadJson()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent-primary)] px-4 py-2 text-[13.5px] font-medium text-white transition-colors duration-150 hover:bg-[var(--accent-primary-hover)] disabled:opacity-50"
              >
                {exportStatus.kind === "loading" && activeFormat === "json" ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Download className="h-3.5 w-3.5" />
                )}
                Download JSON
              </button>

              <button
                type="button"
                disabled={exportStatus.kind === "loading"}
                onClick={() => void handlePrintPdf()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] px-4 py-2 text-[13.5px] font-medium text-[var(--text-primary)] transition-colors duration-150 hover:bg-[var(--bg-subtle)] disabled:opacity-50"
              >
                {exportStatus.kind === "loading" && activeFormat === "pdf" ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Printer className="h-3.5 w-3.5" />
                )}
                Print / Save PDF Report
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export function PrintableCaseReport({
  caseRecord,
  completeness,
  conflicts = [],
}: {
  caseRecord: CaseDetailDto;
  completeness: CompletenessSummary;
  conflicts?: ConflictRecord[];
}) {
  if (caseRecord.status !== "approved") return null;

  const activeFacts = caseRecord.facts.filter((f) => f.active);
  const verifiedFacts = activeFacts.filter(
    (f) => f.evidenceStatus === "Verified"
  );
  const claimedCount = activeFacts.filter(
    (f) => f.evidenceStatus === "Claimed"
  ).length;
  const unclearCount = activeFacts.filter(
    (f) => f.evidenceStatus === "Unclear"
  ).length;
  const conflictingCount = activeFacts.filter(
    (f) => f.evidenceStatus === "Conflicting"
  ).length;

  const workerName = activeFacts
    .find((f) => f.fieldKey === "worker_name")
    ?.displayValue?.trim();
  const jobType = activeFacts
    .find((f) => f.fieldKey === "job_type")
    ?.displayValue?.trim();
  const complaintFact = activeFacts.find(
    (f) => f.fieldKey === "complaint_summary"
  )?.displayValue;

  const primaryTitle = workerName || caseRecord.title;
  const unresolvedConflicts = conflicts.filter((c) => !c.resolved);
  const missingRequired = completeness.missingChips.filter(
    (c) => c.tier === "required"
  );
  const missingImportant = completeness.missingChips.filter(
    (c) => c.tier === "important"
  );
  const hasException =
    Boolean(caseRecord.approvalOverrideReason?.trim()) ||
    missingRequired.length > 0 ||
    unresolvedConflicts.length > 0;

  const approvedDateLabel = caseRecord.approvedAt
    ? new Date(caseRecord.approvedAt).toLocaleDateString("en-IN", {
        day: "numeric",
        month: "short",
        year: "numeric",
      })
    : "Recorded";
  const consentDateLabel = caseRecord.consentedAt
    ? new Date(caseRecord.consentedAt).toLocaleDateString("en-IN", {
        day: "numeric",
        month: "short",
        year: "numeric",
      })
    : caseRecord.consented
    ? "Confirmed"
    : "Not recorded";
  const generatedAtLabel = new Date().toLocaleString("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
  });

  return (
    <article className="print-only px-6 py-4 text-[#1F1F1B] print:p-0">
      {/* 1. Official Intake Document Masthead & Case Overview */}
      <header className="border-b-2 border-[#1F1F1B] pb-4">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#1D5B3E]">
              CASECUE
            </p>
            <p className="text-[12px] text-[#5A5952]">
              Worker Complaint · Intake Record
            </p>
          </div>
          <div className="text-right text-[10.5px] text-[#5A5952]">
            <p className="font-semibold uppercase tracking-[0.06em] text-[#1F1F1B]">
              Confidential — Authorized Use Only
            </p>
            <p className="tabular-nums mt-0.5">
              Generated: {generatedAtLabel}
            </p>
          </div>
        </div>

        <div className="mt-4">
          <h1 className="text-[22px] font-semibold leading-tight text-[#1F1F1B]">
            {primaryTitle}
          </h1>
          <p className="mt-1 text-[12.5px] text-[#4E4C45]">
            <span className="tabular-nums font-medium">
              {caseRecord.caseNumber}
            </span>
            {jobType ? ` · ${jobType}` : ""}
            {primaryTitle !== caseRecord.title ? ` · ${caseRecord.title}` : ""}
          </p>
        </div>

        <dl className="mt-4 grid grid-cols-4 gap-3 rounded-md border border-[#D8D4CA] bg-[#FAF8F4] px-3.5 py-2.5 text-[11.5px]">
          <div>
            <dt className="text-[10.5px] font-medium uppercase tracking-wide text-[#6B685E]">
              Record status
            </dt>
            <dd className="mt-0.5 font-semibold text-[#1D5B3E]">
              Approved
              {caseRecord.approvalOverrideReason ? " (Exception)" : ""}
            </dd>
          </div>
          <div>
            <dt className="text-[10.5px] font-medium uppercase tracking-wide text-[#6B685E]">
              Caseworker
            </dt>
            <dd className="mt-0.5 font-medium text-[#1F1F1B]">
              {caseRecord.caseworkerName}
            </dd>
          </div>
          <div>
            <dt className="text-[10.5px] font-medium uppercase tracking-wide text-[#6B685E]">
              Approved by
            </dt>
            <dd className="mt-0.5 font-medium text-[#1F1F1B]">
              {caseRecord.approvedBy || caseRecord.caseworkerName} ·{" "}
              {approvedDateLabel}
            </dd>
          </div>
          <div>
            <dt className="text-[10.5px] font-medium uppercase tracking-wide text-[#6B685E]">
              Consent recorded
            </dt>
            <dd className="mt-0.5 font-medium text-[#1F1F1B]">
              {consentDateLabel} ({caseRecord.disclosureVersion})
            </dd>
          </div>
        </dl>
      </header>

      {/* 2. Evidence Status Semantics & Non-Determination Disclaimer */}
      <section className="print-avoid-break mt-4 rounded-md border border-[#D8D4CA] bg-[#FCFAF7] p-3.5">
        <h2 className="text-[11.5px] font-semibold uppercase tracking-[0.06em] text-[#1F1F1B]">
          Information Status
        </h2>
        <div className="mt-2 grid grid-cols-4 gap-2 text-[11px]">
          <div className="rounded border border-[#A9C7B7] bg-[#EEF5F0] px-2 py-1.5">
            <div className="font-semibold text-[#1D5B3E]">
              Verified ({verifiedFacts.length})
            </div>
            <div className="mt-0.5 text-[#3F4A43]">
              Checked with documented basis
            </div>
          </div>
          <div className="rounded border border-[#D6C5A3] bg-[#FAF6EB] px-2 py-1.5">
            <div className="font-semibold text-[#78591A]">
              Claimed ({claimedCount})
            </div>
            <div className="mt-0.5 text-[#544A35]">
              Reported by worker
            </div>
          </div>
          <div className="rounded border border-[#BCC9DE] bg-[#F1F5FA] px-2 py-1.5">
            <div className="font-semibold text-[#2B4E7E]">
              Unclear ({unclearCount})
            </div>
            <div className="mt-0.5 text-[#3F4B5D]">
              Remains uncertain
            </div>
          </div>
          <div className="rounded border border-[#DDB6B2] bg-[#FCF0EF] px-2 py-1.5">
            <div className="font-semibold text-[#942C24]">
              Conflicting ({conflictingCount})
            </div>
            <div className="mt-0.5 text-[#5D3C39]">
              Competing statements remain
            </div>
          </div>
        </div>
        <p className="mt-2.5 text-[11px] leading-relaxed text-[#4E4C45]">
          Information in this record is based on worker statements and caseworker documentation. Approval confirms the intake record was reviewed and{" "}
          <strong className="font-semibold text-[#1F1F1B]">
            does not constitute a determination of legal merit or independent verification of all claims
          </strong>
          .
        </p>
      </section>

      {/* 3. Approved with Exception & Unresolved Items */}
      {(hasException || missingImportant.length > 0) && (
        <section className="print-avoid-break mt-4 rounded-md border border-[#D6C5A3] bg-[#FDF9F0] p-3.5">
          {caseRecord.approvalOverrideReason ? (
            <div>
              <h2 className="text-[12.5px] font-semibold text-[#78591A]">
                Approved with exception
              </h2>
              <p className="mt-0.5 text-[11px] text-[#4E4C45]">
                Required information was incomplete or an unresolved conflict remained at approval time.
              </p>
              <p className="mt-2 rounded border border-[#E6DAC0] bg-white px-2.5 py-2 text-[11.5px] text-[#1F1F1B]">
                <strong className="font-semibold">Override reason:</strong>{" "}
                {caseRecord.approvalOverrideReason}
              </p>
            </div>
          ) : (
            <h2 className="text-[12px] font-semibold text-[#78591A]">
              Unresolved Items & Remaining Gaps at Approval
            </h2>
          )}

          {(unresolvedConflicts.length > 0 ||
            missingRequired.length > 0 ||
            missingImportant.length > 0) && (
            <div className="mt-2.5 space-y-1 text-[11px] text-[#3F3D37]">
              {unresolvedConflicts.length > 0 && (
                <p>
                  <strong className="font-semibold text-[#942C24]">
                    Unresolved conflicts ({unresolvedConflicts.length}):
                  </strong>{" "}
                  {unresolvedConflicts
                    .map(
                      (c) =>
                        `${c.fieldLabel} (${c.assertions.map((item) => item.displayValue).join(" vs ")})`
                    )
                    .join("; ")}
                </p>
              )}
              {missingRequired.length > 0 && (
                <p>
                  <strong className="font-semibold text-[#78591A]">
                    Missing required ({missingRequired.length}):
                  </strong>{" "}
                  {missingRequired
                    .map((c) => c.label.replace(/\s+missing$/i, ""))
                    .join(", ")}
                </p>
              )}
              {missingImportant.length > 0 && (
                <p>
                  <strong className="font-semibold">
                    Missing important ({missingImportant.length}):
                  </strong>{" "}
                  {missingImportant
                    .map((c) => c.label.replace(/\s+missing$/i, ""))
                    .join(", ")}
                </p>
              )}
            </div>
          )}
        </section>
      )}

      {/* 4. Intake Summary */}
      <section className="print-avoid-break mt-4">
        <h2 className="border-b border-[#DDDAD2] pb-1 text-[13px] font-semibold text-[#1F1F1B]">
          Intake Summary
        </h2>
        <p className="mt-2 text-[12px] leading-relaxed text-[#2C2B27]">
          {complaintFact
            ? complaintFact
            : caseRecord.segments.length > 0
            ? `Intake includes ${caseRecord.segments.length} documented conversation segments across ${activeFacts.length} extracted fields.`
            : "No structured complaint summary extracted."}
        </p>
        <p className="tabular-nums mt-1 text-[11px] text-[#5A5952]">
          Required complete: {completeness.requiredComplete}/
          {completeness.requiredTotal} · Important complete:{" "}
          {completeness.importantComplete}/{completeness.importantTotal} ·
          Weighted completeness: {completeness.weightedScore}% · Transcript segments:{" "}
          {caseRecord.segments.length}
        </p>
      </section>

      {/* 5. Grouped Structured Facts Tables (with repeating thead & non-splitting rows) */}
      <section className="mt-5 space-y-5">
        <h2 className="border-b border-[#DDDAD2] pb-1 text-[13px] font-semibold text-[#1F1F1B]">
          Structured Facts & Claims
        </h2>

        {CASE_DETAIL_CATEGORIES.map((category) => {
          const specs = category.fieldKeys.map((key) => FIELD_SPEC_MAP[key]);
          const completeCount = specs.filter(
            (spec) => completeness.fieldStatuses[spec.key] === "Complete"
          ).length;

          return (
            <div key={category.id} className="space-y-1.5">
              <div className="flex items-baseline justify-between gap-2 pt-1">
                <h3 className="text-[12px] font-semibold text-[#1F1F1B]">
                  {category.title}
                </h3>
                <span className="tabular-nums text-[10.5px] text-[#5A5952]">
                  {completeCount}/{specs.length} complete
                </span>
              </div>

              <table className="w-full table-fixed border-collapse text-left text-[11.5px]">
                <thead>
                  <tr className="border-b-2 border-[#B8B3A8] text-[10px] uppercase tracking-wide text-[#5A5952]">
                    <th className="w-[22%] py-1.5 pr-3">Field</th>
                    <th className="w-[27%] py-1.5 pr-3">Value</th>
                    <th className="w-[14%] py-1.5 pr-3">Status</th>
                    <th className="w-[37%] py-1.5">Source Quote / Attribution</th>
                  </tr>
                </thead>
                <tbody>
                  {specs.map((spec) => {
                    const matchingFacts = activeFacts.filter(
                      (f) => f.fieldKey === spec.key
                    );
                    const primaryFact = matchingFacts[0];
                    const statusLabel: EvidenceStatus | "Missing" = primaryFact
                      ? primaryFact.evidenceStatus
                      : "Missing";
                    const displayValue =
                      matchingFacts.length > 1
                        ? matchingFacts.map((f) => f.displayValue).join(" / ")
                        : primaryFact?.displayValue ?? "—";
                    const sourceText =
                      matchingFacts
                        .map((f) =>
                          f.verificationBasis
                            ? `Basis: ${f.verificationBasis}`
                            : f.sourceQuote
                            ? `"${f.sourceQuote}"`
                            : null
                        )
                        .filter(Boolean)
                        .join(" | ") || "—";

                    return (
                      <tr key={spec.key} className="border-b border-[#E8E4DA]">
                        <td className="py-2 pr-3 align-top font-medium text-[#1F1F1B]">
                          {spec.label}
                        </td>
                        <td className="break-words py-2 pr-3 align-top text-[#1F1F1B]">
                          {displayValue}
                        </td>
                        <td className="py-2 pr-3 align-top">
                          <span
                            className={`inline-block rounded border px-1.5 py-0.5 text-[10px] font-semibold ${getStatusBadgeStyle(
                              statusLabel
                            )}`}
                          >
                            {statusLabel}
                          </span>
                        </td>
                        <td className="break-words py-2 align-top text-[11px] leading-relaxed text-[#4E4C45]">
                          {sourceText}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          );
        })}
      </section>

      {/* 6. Verification Notes */}
      <section className="print-avoid-break mt-5">
        <h2 className="border-b border-[#DDDAD2] pb-1 text-[13px] font-semibold text-[#1F1F1B]">
          Verification Notes ({verifiedFacts.length})
        </h2>
        {verifiedFacts.length === 0 ? (
          <p className="mt-2 text-[11.5px] text-[#5A5952]">
            No claims in this intake record have been marked as Verified with independent documentation yet; all recorded facts remain worker-reported statements unless explicitly verified above.
          </p>
        ) : (
          <ul className="mt-2 space-y-1.5 text-[11.5px]">
            {verifiedFacts.map((fact) => {
              const spec = FIELD_SPECS.find((s) => s.key === fact.fieldKey);
              return (
                <li
                  key={fact.id}
                  className="rounded border border-[#D8E4DD] bg-[#F7FBF9] px-3 py-2"
                >
                  <span className="font-semibold text-[#1D5B3E]">
                    {spec?.label || fact.fieldKey}:
                  </span>{" "}
                  <span className="font-medium text-[#1F1F1B]">
                    {fact.displayValue}
                  </span>{" "}
                  —{" "}
                  <span className="text-[#3A3E3B]">
                    Basis: {fact.verificationBasis || "Verified by caseworker"}
                  </span>
                  {fact.verifiedBy && (
                    <span className="text-[#5A5952]">
                      {" "}
                      ({fact.verifiedBy}
                      {fact.verifiedAt
                        ? `, ${new Date(fact.verifiedAt).toLocaleDateString("en-IN")}`
                        : ""}
                      )
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* 7. Conversation Record (Original-Language Transcript Preserved) */}
      <section className="mt-5">
        <h2 className="border-b border-[#DDDAD2] pb-1 text-[13px] font-semibold text-[#1F1F1B]">
          Conversation Record ({caseRecord.segments.length} segments)
        </h2>
        <div className="mt-2 divide-y divide-[#E8E4DA]">
          {caseRecord.segments.map((seg) => {
            const scriptMeta = getScriptMeta(seg.languageCode);
            const showOriginalDiff =
              seg.edited &&
              seg.originalText.trim() !== "" &&
              seg.originalText.trim() !== seg.text.trim();

            return (
              <div
                key={seg.id}
                className="print-avoid-break py-2.5 text-[12px]"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 text-[10.5px] text-[#5A5952]">
                  <span>
                    <strong className="font-semibold text-[#1F1F1B]">
                      #{seg.sequence} ·{" "}
                      {seg.speaker === "caller" ? "Caller" : "Caseworker"}
                    </strong>{" "}
                    · {seg.languageLabel}
                    {seg.edited ? " · Edited" : ""}
                  </span>
                  <span className="tabular-nums">
                    {new Date(seg.createdAt).toLocaleTimeString("en-IN", {
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </span>
                </div>

                <p
                  lang={scriptMeta.langAttr}
                  className={`${scriptMeta.scriptClass} mt-1 break-words text-[12.5px] leading-[1.6] text-[#1F1F1B]`}
                >
                  {seg.text}
                </p>

                {showOriginalDiff && (
                  <p className="mt-1 break-words text-[11px] text-[#5A5952]">
                    <span className="font-medium">Original STT text:</span>{" "}
                    <span lang={scriptMeta.langAttr} className={scriptMeta.scriptClass}>
                      {seg.originalText}
                    </span>
                  </p>
                )}

                {seg.englishTranslation && (
                  <p className="mt-1 break-words text-[11.5px] text-[#4E4C45]">
                    <span className="font-medium">English:</span>{" "}
                    {seg.englishTranslation}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* 8. Document Footer */}
      <footer className="print-avoid-break mt-6 flex flex-wrap items-center justify-between gap-2 border-t border-[#C8C4BA] pt-2.5 text-[10px] text-[#5A5952]">
        <span className="tabular-nums">
          CaseCue Record {caseRecord.caseNumber} · Generated {generatedAtLabel}
        </span>
        <span>
          Confidential — Worker Intake Record · Store and share only with authorized personnel
        </span>
      </footer>
    </article>
  );
}
