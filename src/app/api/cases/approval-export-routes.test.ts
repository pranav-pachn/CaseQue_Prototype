import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { POST as approveRoute } from "@/app/api/cases/[id]/approve/route";
import {
  GET as exportRoute,
  POST as postExportRoute,
} from "@/app/api/cases/[id]/export/route";
import { PATCH as editFactRoute } from "@/app/api/cases/[id]/facts/[factId]/route";
import { POST as reopenRoute } from "@/app/api/cases/[id]/reopen/route";
import { POST as addSegmentRoute } from "@/app/api/cases/[id]/segments/route";
import { getDb } from "@/db";
import { createCase, updateCase } from "@/db/intake-repository";
import { DEMO_CASE_IDS, seedDatabase } from "@/db/seed";

let tempDir = "";

beforeEach(() => {
  tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "casecue-approve-route-"));
  process.env.CASEQUE_DB_PATH = path.join(tempDir, "approve-test.db");
});

afterEach(() => {
  delete process.env.CASEQUE_DB_PATH;
  const g = globalThis as unknown as {
    __casecueDbHandle?: { sqlite: { close: () => void } };
    __casecueDbPath?: string;
  };
  g.__casecueDbHandle?.sqlite.close();
  g.__casecueDbHandle = undefined;
  g.__casecueDbPath = undefined;

  if (tempDir && fs.existsSync(tempDir)) {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
});

describe("Approval, Reopen, and Export API routes", () => {
  it("blocks unapproved export, enforces consent & override rules on approve, locks read-only, and allows reopen", async () => {
    const db = getDb();
    seedDatabase(db);

    const completeId = DEMO_CASE_IDS.COMPLETE_READY;
    const incompleteId = DEMO_CASE_IDS.INCOMPLETE;

    // 1. Export must be blocked for unapproved cases (GET & POST) and 404 for missing cases
    const missingExport = await postExportRoute(
      new Request(`http://localhost/api/cases/non-existent/export`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ format: "json" }),
      }),
      { params: Promise.resolve({ id: "non-existent" }) }
    );
    expect(missingExport.status).toBe(404);

    const blockedExport = await exportRoute(
      new Request(`http://localhost/api/cases/${completeId}/export`),
      { params: Promise.resolve({ id: completeId }) }
    );
    expect(blockedExport.status).toBe(403);

    const blockedPostExport = await postExportRoute(
      new Request(`http://localhost/api/cases/${completeId}/export`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ format: "pdf" }),
      }),
      { params: Promise.resolve({ id: completeId }) }
    );
    expect(blockedPostExport.status).toBe(403);

    // 2. Approval requires explicit confirmation
    const missingConfirm = await approveRoute(
      new Request(`http://localhost/api/cases/${completeId}/approve`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ approverName: "Priya Sharma", confirmed: false }),
      }),
      { params: Promise.resolve({ id: completeId }) }
    );
    expect(missingConfirm.status).toBe(400);

    // 3. Complete seeded case approves cleanly without override
    const approveComplete = await approveRoute(
      new Request(`http://localhost/api/cases/${completeId}/approve`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ approverName: "Priya Sharma", confirmed: true }),
      }),
      { params: Promise.resolve({ id: completeId }) }
    );
    expect(approveComplete.status).toBe(200);
    const approvedJson = (await approveComplete.json()) as {
      case: { status: string; approvedBy: string; approvedAt: string };
    };
    expect(approvedJson.case.status).toBe("approved");
    expect(approvedJson.case.approvedBy).toBe("Priya Sharma");
    expect(approvedJson.case.approvedAt).toBeTruthy();

    // 4. Approved case is strictly read-only across segments and facts
    const blockedSegment = await addSegmentRoute(
      new Request(`http://localhost/api/cases/${completeId}/segments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ speaker: "caller", text: "Late note" }),
      }),
      { params: Promise.resolve({ id: completeId }) }
    );
    expect(blockedSegment.status).toBe(409);

    const blockedFact = await editFactRoute(
      new Request(`http://localhost/api/cases/${completeId}/facts/new`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fieldKey: "witnesses",
          displayValue: "Suresh",
        }),
      }),
      { params: Promise.resolve({ id: completeId, factId: "new" }) }
    );
    expect(blockedFact.status).toBe(409);

    // 5. POST /export succeeds for JSON & PDF and logs explicit audit events; GET stays side-effect-free
    const okPostJson = await postExportRoute(
      new Request(`http://localhost/api/cases/${completeId}/export`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ format: "json" }),
      }),
      { params: Promise.resolve({ id: completeId }) }
    );
    expect(okPostJson.status).toBe(200);
    expect(okPostJson.headers.get("Content-Disposition")).toContain(
      "casecue-CC-2026-1003.json"
    );
    const exportPayload = (await okPostJson.json()) as {
      exportFormat: string;
      disclaimer: string;
      case: { status: string; approvedBy: string; approvedWithException: boolean };
      facts: unknown[];
      segments: unknown[];
      auditEvents: Array<{ action: string; newValue: string | null }>;
    };
    expect(exportPayload.exportFormat).toBe("json");
    expect(exportPayload.disclaimer).toMatch(/does not constitute/i);
    expect(exportPayload.case.status).toBe("approved");
    expect(exportPayload.case.approvedWithException).toBe(false);
    expect(exportPayload.facts.length).toBeGreaterThanOrEqual(7);
    expect(
      exportPayload.auditEvents.some(
        (a) => a.action === "export" && a.newValue === "json"
      )
    ).toBe(true);

    const okPostPdf = await postExportRoute(
      new Request(`http://localhost/api/cases/${completeId}/export`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ format: "pdf" }),
      }),
      { params: Promise.resolve({ id: completeId }) }
    );
    expect(okPostPdf.status).toBe(200);
    const pdfPayload = (await okPostPdf.json()) as {
      exportFormat: string;
      auditEvents: Array<{ action: string; newValue: string | null }>;
    };
    expect(pdfPayload.exportFormat).toBe("pdf");
    const exportEventsAfterPdf = pdfPayload.auditEvents.filter(
      (a) => a.action === "export"
    );
    expect(exportEventsAfterPdf.length).toBe(2);
    expect(exportEventsAfterPdf.some((a) => a.newValue === "pdf")).toBe(true);

    // Side-effect-free GET must succeed without adding another export audit event
    const okGetDownload = await exportRoute(
      new Request(`http://localhost/api/cases/${completeId}/export`),
      { params: Promise.resolve({ id: completeId }) }
    );
    expect(okGetDownload.status).toBe(200);
    const getDownloadPayload = (await okGetDownload.json()) as {
      auditEvents: Array<{ action: string }>;
    };
    expect(
      getDownloadPayload.auditEvents.filter((a) => a.action === "export").length
    ).toBe(2);

    // 6. Reopen unlocks case, logs reopen audit, and re-blocks export
    const reopenRes = await reopenRoute(
      new Request(`http://localhost/api/cases/${completeId}/reopen`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          reopenedBy: "Priya Sharma",
          reason: "Caller provided an additional witness name.",
        }),
      }),
      { params: Promise.resolve({ id: completeId }) }
    );
    expect(reopenRes.status).toBe(200);
    const reopenedJson = (await reopenRes.json()) as {
      case: {
        status: string;
        approvedAt: string | null;
        auditEvents: Array<{ action: string }>;
      };
    };
    expect(reopenedJson.case.status).toBe("reviewing");
    expect(reopenedJson.case.approvedAt).toBeNull();
    expect(reopenedJson.case.auditEvents.map((a) => a.action)).toContain(
      "reopen"
    );

    const reblockedExport = await exportRoute(
      new Request(`http://localhost/api/cases/${completeId}/export`),
      { params: Promise.resolve({ id: completeId }) }
    );
    expect(reblockedExport.status).toBe(403);

    // 7. Incomplete case rejects approval without overrideReason, then succeeds with overrideReason
    const missingOverride = await approveRoute(
      new Request(`http://localhost/api/cases/${incompleteId}/approve`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          approverName: "Priya Sharma",
          confirmed: true,
          overrideReason: "",
        }),
      }),
      { params: Promise.resolve({ id: incompleteId }) }
    );
    expect(missingOverride.status).toBe(409);

    const withOverride = await approveRoute(
      new Request(`http://localhost/api/cases/${incompleteId}/approve`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          approverName: "Priya Sharma",
          confirmed: true,
          overrideReason: "Caller disconnected; emergency referral issued.",
        }),
      }),
      { params: Promise.resolve({ id: incompleteId }) }
    );
    expect(withOverride.status).toBe(200);

    // Override-approved export clearly flags approvedWithException and preserves override reason
    const overrideExport = await postExportRoute(
      new Request(`http://localhost/api/cases/${incompleteId}/export`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ format: "json" }),
      }),
      { params: Promise.resolve({ id: incompleteId }) }
    );
    expect(overrideExport.status).toBe(200);
    const overridePayload = (await overrideExport.json()) as {
      case: {
        approvedWithException: boolean;
        approvalOverrideReason: string | null;
      };
    };
    expect(overridePayload.case.approvedWithException).toBe(true);
    expect(overridePayload.case.approvalOverrideReason).toBe(
      "Caller disconnected; emergency referral issued."
    );

    // 8. Unconsented case cannot be approved even with overrideReason
    const fresh = createCase({ title: "No Consent Case" }, db);
    const noConsentApprove = await approveRoute(
      new Request(`http://localhost/api/cases/${fresh.id}/approve`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          approverName: "Priya Sharma",
          confirmed: true,
          overrideReason: "Trying to bypass consent",
        }),
      }),
      { params: Promise.resolve({ id: fresh.id }) }
    );
    expect(noConsentApprove.status).toBe(409);

    updateCase(fresh.id, { consented: true }, db);
  });
});
