import { jsPDF } from "jspdf";
import { CaseRecord, CompletenessSummary } from "@/core/types";
import { FIELD_SPEC_MAP, FIELD_SPECS } from "@/core/fields";

export function exportCaseAsJson(
  caseRecord: CaseRecord,
  completeness: CompletenessSummary
): void {
  if (caseRecord.status !== "approved") {
    throw new Error("Export blocked: case must be approved first.");
  }

  const payload = {
    schemaVersion: "casecue-export-v1",
    exportedAt: new Date().toISOString(),
    disclaimer:
      "Worker-reported intake documentation record. Unless marked Verified with an explicit caseworker basis, claims have not been independently verified. This record is not legal advice.",
    case: {
      id: caseRecord.id,
      caseNumber: caseRecord.caseNumber,
      status: caseRecord.status,
      language: caseRecord.language,
      consent: caseRecord.consent,
      approvedAt: caseRecord.approvedAt,
      approvedBy: caseRecord.approvedBy,
      approvalOverrideReason: caseRecord.approvalOverrideReason || null,
    },
    completeness: {
      weightedScore: completeness.weightedScore,
      required: `${completeness.requiredComplete}/${completeness.requiredTotal}`,
      important: `${completeness.importantComplete}/${completeness.importantTotal}`,
      optional: `${completeness.optionalComplete}/${completeness.optionalTotal}`,
    },
    structuredFacts: FIELD_SPECS.map((spec) => {
      const facts = caseRecord.facts.filter(
        (f) => f.active && f.fieldKey === spec.key
      );
      return {
        fieldKey: spec.key,
        label: spec.label,
        tier: spec.tier,
        status: completeness.fieldStatuses[spec.key],
        assertions: facts.map((f) => ({
          displayValue: f.displayValue,
          evidenceStatus: f.evidenceStatus,
          sourceLabel:
            f.evidenceStatus === "Verified"
              ? `Verified (${f.verificationBasis || "caseworker basis"})`
              : "Worker-reported claim",
          origin: f.origin,
          sourceQuote: f.sourceQuote,
        })),
      };
    }),
    transcript: caseRecord.segments,
    auditTrail: caseRecord.auditEvents,
  };

  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: "application/json",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${caseRecord.caseNumber}-approved.json`;
  a.click();
  URL.revokeObjectURL(url);
}

export function exportCaseAsPdf(
  caseRecord: CaseRecord,
  completeness: CompletenessSummary
): void {
  if (caseRecord.status !== "approved") {
    throw new Error("Export blocked: case must be approved first.");
  }

  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 44;
  const maxWidth = pageWidth - margin * 2;
  let y = 48;

  const addLine = (
    text: string,
    opts?: { size?: number; bold?: boolean; color?: [number, number, number]; gap?: number }
  ) => {
    const size = opts?.size ?? 10;
    const gap = opts?.gap ?? 6;
    doc.setFont("helvetica", opts?.bold ? "bold" : "normal");
    doc.setFontSize(size);
    if (opts?.color) {
      doc.setTextColor(opts.color[0], opts.color[1], opts.color[2]);
    } else {
      doc.setTextColor(26, 26, 26);
    }
    const lines = doc.splitTextToSize(text, maxWidth);
    if (y + lines.length * (size * 1.35) > 780) {
      doc.addPage();
      y = 48;
    }
    doc.text(lines, margin, y);
    y += lines.length * (size * 1.35) + gap;
  };

  // Header
  addLine("CaseCue — Approved Case Intake Record", {
    size: 16,
    bold: true,
    color: [15, 92, 77],
    gap: 4,
  });
  addLine(
    `Case: ${caseRecord.caseNumber}  |  Status: APPROVED  |  Approver: ${
      caseRecord.approvedBy || caseRecord.caseworkerName
    }`,
    { size: 10, bold: true, gap: 3 }
  );
  addLine(
    `Approved at: ${
      caseRecord.approvedAt
        ? new Date(caseRecord.approvedAt).toLocaleString("en-IN")
        : "—"
    }  |  Consent recorded: ${
      caseRecord.consent.consented ? "Yes" : "No"
    }`,
    { size: 9, color: [107, 107, 107], gap: 10 }
  );

  // Disclaimer banner
  addLine(
    "NOTICE: Claims below are labeled either 'Worker-reported' or 'Verified (with basis)'. Completeness reflects documentation coverage only—not legal advice, credibility judgment, or legal merit.",
    { size: 8.5, color: [138, 82, 0], gap: 12 }
  );

  // Completeness
  addLine(
    `Completeness Summary: ${completeness.weightedScore}% weighted  |  Required ${completeness.requiredComplete}/${completeness.requiredTotal}  |  Important ${completeness.importantComplete}/${completeness.importantTotal}  |  Optional ${completeness.optionalComplete}/${completeness.optionalTotal}`,
    { size: 10, bold: true, gap: 12 }
  );

  // Structured facts
  addLine("Structured Case Facts", { size: 12, bold: true, gap: 6 });
  for (const spec of FIELD_SPECS) {
    const facts = caseRecord.facts.filter(
      (f) => f.active && f.fieldKey === spec.key
    );
    const labelPrefix = `${spec.label} [${spec.tier.toUpperCase()}]`;
    if (facts.length === 0) {
      addLine(`${labelPrefix}: Missing`, {
        size: 9.5,
        color: [120, 120, 120],
        gap: 4,
      });
      continue;
    }

    for (const f of facts) {
      const badge =
        f.evidenceStatus === "Verified"
          ? `Verified — ${f.verificationBasis || "Caseworker checked"}`
          : `${f.evidenceStatus} (Worker-reported)`;
      // Strip non-Latin glyphs safely for Helvetica PDF fallback while preserving English/numbers
      const cleanVal = f.displayValue.replace(/[^\x20-\x7E₹]/g, "?");
      addLine(`${labelPrefix}: ${cleanVal}  [${badge}]`, {
        size: 9.5,
        bold: true,
        gap: 2,
      });
      if (f.sourceQuote) {
        const cleanQuote = f.sourceQuote.replace(/[^\x20-\x7E₹]/g, "?");
        addLine(`   Source quote: "${cleanQuote}"`, {
          size: 8.5,
          color: [107, 107, 107],
          gap: 5,
        });
      }
    }
  }

  // Audit history
  y += 6;
  addLine("Audit History", { size: 12, bold: true, gap: 6 });
  for (const ev of caseRecord.auditEvents.slice(-10)) {
    const fieldLabel = ev.fieldKey ? ` (${FIELD_SPEC_MAP[ev.fieldKey].label})` : "";
    addLine(
      `${new Date(ev.timestamp).toLocaleTimeString("en-IN")} — ${ev.actor}: ${ev.summary}${fieldLabel}`,
      { size: 8.5, color: [90, 90, 90], gap: 3 }
    );
  }

  doc.save(`${caseRecord.caseNumber}-intake-record.pdf`);
}
