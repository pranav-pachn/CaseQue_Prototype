"use client";

import React, { useState } from "react";
import {
  Download,
  FileJson,
  FileText,
  History,
  Lock,
  Printer,
  ShieldAlert,
  ShieldCheck,
  Unlock,
} from "lucide-react";
import { CaseRecord, CompletenessSummary } from "@/core/types";
import { FIELD_SPEC_MAP, FIELD_SPECS } from "@/core/fields";
import { exportCaseAsJson, exportCaseAsPdf } from "@/lib/export";

declare global {
  interface Window {
    casecueDesktop?: {
      isDesktop: boolean;
      exportPdf: (suggestedFilename?: string) => Promise<{
        saved: boolean;
        filePath?: string;
        canceled?: boolean;
        error?: string;
      }>;
      hasSarvamEnv?: () => Promise<boolean>;
      sarvamStt?: (payload: {
        audioBytes: number[];
        mimeType: string;
        languageCode: string;
        apiKey?: string;
        translateToEnglish: boolean;
      }) => Promise<{
        transcript: string;
        englishTranslation?: string;
        detectedLanguageCode?: string;
      }>;
      minimizeWindow?: () => void;
      maximizeWindow?: () => void;
      closeWindow?: () => void;
    };
  }
}

interface AuditExportViewProps {
  caseRecord: CaseRecord | null;
  completeness: CompletenessSummary | null;
  onOpenApproval: () => void;
  onReopenCase: () => void;
  onBackToWorkspace: () => void;
}

export function AuditExportView({
  caseRecord,
  completeness,
  onOpenApproval,
  onReopenCase,
  onBackToWorkspace,
}: AuditExportViewProps) {
  const [exportNotice, setExportNotice] = useState<string | null>(null);

  if (!caseRecord || !completeness) {
    return (
      <div className="mx-auto max-w-3xl px-6 py-12 text-center">
        <p className="text-[14px] text-[#6B6B6B]">
          Select an intake case first to inspect its audit trail or export.
        </p>
      </div>
    );
  }

  const isApproved = caseRecord.status === "approved";

  const handleDownloadPdf = async () => {
    if (!isApproved) return;
    if (typeof window !== "undefined" && window.casecueDesktop?.isDesktop) {
      const res = await window.casecueDesktop.exportPdf(
        `${caseRecord.caseNumber}-approved-intake.pdf`
      );
      if (res.saved && res.filePath) {
        setExportNotice(`Saved native Indic-script PDF to ${res.filePath}`);
      }
      return;
    }
    exportCaseAsPdf(caseRecord, completeness);
  };

  return (
    <div className="mx-auto max-w-4xl px-6 py-7 sm:px-9">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-[24px] font-semibold tracking-tight text-[#1A1A1A] dark:text-[#F3F2EE]">
            Audit &amp;{" "}
            <span className="font-editorial text-[28px] font-normal italic">
              Export
            </span>
          </h1>
          <p className="mt-1 text-[13px] text-[#6B6B6B] dark:text-[#A1A09A]">
            {caseRecord.caseNumber} — {caseRecord.title}
          </p>
        </div>

        <button
          type="button"
          onClick={onBackToWorkspace}
          className="rounded-full border border-[#DCD7CC] bg-white px-4 py-2 text-[12.5px] font-medium text-[#1A1A1A] hover:bg-[#FAF9F6] dark:border-[#343434] dark:bg-[#252525] dark:text-[#F3F2EE] dark:hover:bg-[#2D2D2D]"
        >
          Back to Workspace
        </button>
      </div>

      {/* Export Gate Card */}
      <div className="mt-6 rounded-2xl border border-[#ECE9E2] bg-white p-5 dark:border-[#2E2E2E] dark:bg-[#222222]">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div className="flex items-start gap-3">
            {isApproved ? (
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#E8F3F0] text-[#0F5C4D] dark:bg-[#16312A] dark:text-[#48B89F]">
                <ShieldCheck className="h-5 w-5" />
              </div>
            ) : (
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#F6E3C3] text-[#8A5200] dark:bg-[#3A2B15] dark:text-[#F5B74C]">
                <Lock className="h-5 w-5" />
              </div>
            )}
            <div>
              <h2 className="text-[15px] font-semibold text-[#1A1A1A] dark:text-[#F3F2EE]">
                {isApproved
                  ? "Approved & Export Unlocked"
                  : "Export Blocked Until Caseworker Approval"}
              </h2>
              <p className="mt-0.5 text-[12.5px] text-[#6B6B6B] dark:text-[#A1A09A]">
                {isApproved
                  ? `Approved by ${caseRecord.approvedBy} on ${new Date(
                      caseRecord.approvedAt || caseRecord.updatedAt
                    ).toLocaleString("en-IN")}.`
                  : "Nothing is exported unapproved. Review facts, resolve required conflicts, and sign off first."}
              </p>
              {caseRecord.approvalOverrideReason && (
                <p className="mt-1 text-[12px] text-[#8A5200] dark:text-[#F5B74C]">
                  Override reason: {caseRecord.approvalOverrideReason}
                </p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {!isApproved ? (
              <button
                type="button"
                onClick={onOpenApproval}
                className="rounded-full bg-[#1A1A1A] px-4 py-2 text-[12.5px] font-medium text-white hover:opacity-90 dark:bg-[#F3F2EE] dark:text-[#141414]"
              >
                Review &amp; Approve
              </button>
            ) : (
              <button
                type="button"
                onClick={onReopenCase}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#DCD7CC] bg-white px-3.5 py-2 text-[12.5px] font-medium text-[#1A1A1A] hover:bg-[#FAF9F6] dark:border-[#343434] dark:bg-[#282828] dark:text-[#F3F2EE] dark:hover:bg-[#303030]"
              >
                <Unlock className="h-3.5 w-3.5" />
                Reopen to Edit
              </button>
            )}
          </div>
        </div>

        {/* Export Actions */}
        <div className="mt-5 grid grid-cols-1 gap-3 border-t border-[#ECE9E2] pt-4 dark:border-[#2E2E2E] sm:grid-cols-3">
          <button
            type="button"
            disabled={!isApproved}
            onClick={handleDownloadPdf}
            className="flex items-center justify-center gap-2 rounded-xl border border-[#ECE9E2] bg-[#FAF9F6] px-4 py-3 text-[13px] font-medium text-[#1A1A1A] transition-colors duration-150 hover:bg-[#1A1A1A] hover:text-white disabled:cursor-not-allowed disabled:opacity-40 dark:border-[#333333] dark:bg-[#282828] dark:text-[#F3F2EE] dark:hover:bg-[#F3F2EE] dark:hover:text-[#141414]"
          >
            <FileText className="h-4 w-4" />
            Download PDF
            <Download className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            disabled={!isApproved}
            onClick={() => exportCaseAsJson(caseRecord, completeness)}
            className="flex items-center justify-center gap-2 rounded-xl border border-[#ECE9E2] bg-[#FAF9F6] px-4 py-3 text-[13px] font-medium text-[#1A1A1A] transition-colors duration-150 hover:bg-[#1A1A1A] hover:text-white disabled:cursor-not-allowed disabled:opacity-40 dark:border-[#333333] dark:bg-[#282828] dark:text-[#F3F2EE] dark:hover:bg-[#F3F2EE] dark:hover:text-[#141414]"
          >
            <FileJson className="h-4 w-4" />
            Download JSON
            <Download className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            disabled={!isApproved}
            onClick={() => window.print()}
            className="flex items-center justify-center gap-2 rounded-xl border border-[#ECE9E2] bg-[#FAF9F6] px-4 py-3 text-[13px] font-medium text-[#1A1A1A] transition-colors duration-150 hover:bg-[#1A1A1A] hover:text-white disabled:cursor-not-allowed disabled:opacity-40 dark:border-[#333333] dark:bg-[#282828] dark:text-[#F3F2EE] dark:hover:bg-[#F3F2EE] dark:hover:text-[#141414]"
          >
            <Printer className="h-4 w-4" />
            Print / Browser PDF
          </button>
        </div>

        {exportNotice && (
          <div className="mt-3 rounded-xl border border-[#DCE7E3] bg-[#E8F3F0] px-3 py-2 text-[12px] font-medium text-[#0F5C4D] dark:border-[#2E5D50] dark:bg-[#16312A] dark:text-[#66CEB7]">
            {exportNotice}
          </div>
        )}

        <div className="mt-3 flex items-center gap-2 text-[11.5px] text-[#6B6B6B] dark:text-[#A1A09A]">
          <ShieldAlert className="h-3.5 w-3.5 shrink-0 text-[#8A5200] dark:text-[#F5B74C]" />
          <span>
            Exported records distinguish Verified facts (with caseworker basis) from Worker-reported claims. For native Telugu/Devanagari/Tamil script quotes in PDF, use <strong>Print / Browser PDF</strong>.
          </span>
        </div>
      </div>

      {/* Audit Event Log */}
      <div className="no-print mt-6 rounded-2xl border border-[#ECE9E2] bg-white dark:border-[#2E2E2E] dark:bg-[#222222]">
        <div className="flex items-center gap-2 border-b border-[#ECE9E2] px-5 py-3.5 dark:border-[#2E2E2E]">
          <History className="h-4 w-4 text-[#6B6B6B] dark:text-[#A1A09A]" />
          <h3 className="text-[14px] font-semibold text-[#1A1A1A] dark:text-[#F3F2EE]">
            Audit Trail ({caseRecord.auditEvents.length} events)
          </h3>
        </div>

        <div className="divide-y divide-[#ECE9E2] dark:divide-[#2E2E2E]">
          {[...caseRecord.auditEvents].reverse().map((ev) => (
            <div
              key={ev.id}
              className="flex flex-col justify-between gap-1 px-5 py-3 sm:flex-row sm:items-center"
            >
              <div>
                <div className="flex items-center gap-2">
                  <span className="rounded-md bg-[#F3F0E8] px-2 py-0.5 text-[10.5px] font-semibold uppercase text-[#4A463F] dark:bg-[#2E2E2E] dark:text-[#D0CFC8]">
                    {ev.action}
                  </span>
                  {ev.fieldKey && (
                    <span className="text-[12px] font-medium text-[#0F5C4D] dark:text-[#48B89F]">
                      {FIELD_SPEC_MAP[ev.fieldKey].label}
                    </span>
                  )}
                </div>
                <p className="mt-1 text-[13px] text-[#1A1A1A] dark:text-[#F3F2EE]">{ev.summary}</p>
                {ev.reason && (
                  <p className="text-[11.5px] text-[#6B6B6B] dark:text-[#A1A09A]">
                    Reason: {ev.reason}
                  </p>
                )}
              </div>
              <div className="shrink-0 text-left sm:text-right">
                <div className="text-[12px] font-medium text-[#1A1A1A] dark:text-[#F3F2EE]">
                  {ev.actor}
                </div>
                <div className="tabular-nums text-[11px] text-[#8F8B82] dark:text-[#7C7B75]">
                  {new Date(ev.timestamp).toLocaleString("en-IN")}
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Print-Optimized Report (full Indic script + source quotes + disclaimer) */}
      <div className="print-only hidden space-y-5 p-4 text-[#1A1A1A]">
        <div className="border-b border-[#ECE9E2] pb-3">
          <h1 className="text-[20px] font-semibold text-[#0F5C4D]">
            CaseCue — Approved Intake Record
          </h1>
          <p className="mt-1 text-[12px] text-[#4A463F]">
            Case {caseRecord.caseNumber} · Approved by {caseRecord.approvedBy || "—"} ·{" "}
            {caseRecord.approvedAt
              ? new Date(caseRecord.approvedAt).toLocaleString("en-IN")
              : "Unapproved"}
          </p>
          <p className="mt-2 rounded-lg border border-[#E9C98E] bg-[#FCF7EC] p-2 text-[11px] text-[#8A5200]">
            Documentation record only — not legal advice, credibility judgment, or legal merit. Unverified items are labeled Worker-reported.
          </p>
        </div>

        <div className="text-[12px] font-semibold">
          Completeness: {completeness.weightedScore}% weighted · Required{" "}
          {completeness.requiredComplete}/{completeness.requiredTotal} · Important{" "}
          {completeness.importantComplete}/{completeness.importantTotal} · Optional{" "}
          {completeness.optionalComplete}/{completeness.optionalTotal}
        </div>

        <table className="w-full border-collapse text-left text-[11.5px]">
          <thead>
            <tr className="border-b border-[#D8D3C8]">
              <th className="py-1.5 pr-3">Field</th>
              <th className="py-1.5 pr-3">Value &amp; Source Quote</th>
              <th className="py-1.5">Verification Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#ECE9E2]">
            {FIELD_SPECS.map((spec) => {
              const facts = caseRecord.facts.filter(
                (f) => f.active && f.fieldKey === spec.key
              );
              return (
                <tr key={spec.key} className="align-top">
                  <td className="py-2 pr-3 font-medium">
                    {spec.label}{" "}
                    <span className="text-[10px] text-[#6B6B6B]">
                      ({spec.tier})
                    </span>
                  </td>
                  <td className="py-2 pr-3">
                    {facts.length === 0 ? (
                      <span className="italic text-[#8F8B82]">Missing</span>
                    ) : (
                      facts.map((f) => (
                        <div key={f.id} className="mb-1">
                          <div className="font-semibold">{f.displayValue}</div>
                          {f.sourceQuote && (
                            <div className="font-indic text-[10.5px] text-[#6B6B6B]">
                              “{f.sourceQuote}”
                            </div>
                          )}
                        </div>
                      ))
                    )}
                  </td>
                  <td className="py-2">
                    {facts.length === 0
                      ? "Missing"
                      : facts
                          .map((f) =>
                            f.evidenceStatus === "Verified"
                              ? `Verified (${f.verificationBasis || "basis logged"})`
                              : `${f.evidenceStatus} (Worker-reported)`
                          )
                          .join("; ")}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
