import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { PATCH as editFactRoute } from "@/app/api/cases/[id]/facts/[factId]/route";
import { POST as verifyFactRoute } from "@/app/api/cases/[id]/facts/[factId]/verify/route";
import { POST as resolveConflictRoute } from "@/app/api/cases/[id]/conflicts/[conflictId]/resolve/route";
import { GET as listCasesRoute } from "@/app/api/cases/route";
import { getDb } from "@/db";
import { createCase, updateCase } from "@/db/intake-repository";
import { DEMO_CASE_IDS, seedDatabase } from "@/db/seed";
import { cases } from "@/db/schema";

let tempDir = "";

beforeEach(() => {
  tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "casecue-facts-route-"));
  process.env.CASEQUE_DB_PATH = path.join(tempDir, "facts-test.db");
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

describe("Fact edit, verify, and conflict resolution API routes", () => {
  it("adds/edits facts, rejects verify without basis, verifies with basis, and exposes completeness in GET /api/cases", async () => {
    const db = getDb();
    const created = createCase({ title: "Fact Edit & Verify Test" }, db);
    updateCase(created.id, { consented: true }, db);

    // Add missing fact via factId="new"
    const addRes = await editFactRoute(
      new Request(`http://localhost/api/cases/${created.id}/facts/new`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fieldKey: "promised_wage",
          displayValue: "15000",
        }),
      }),
      { params: Promise.resolve({ id: created.id, factId: "new" }) }
    );
    expect(addRes.status).toBe(200);
    const addedBody = (await addRes.json()) as {
      case: { facts: Array<{ id: string; displayValue: string; evidenceStatus: string }> };
    };
    expect(addedBody.case.facts).toHaveLength(1);
    expect(addedBody.case.facts[0].displayValue).toBe("₹15,000");
    expect(addedBody.case.facts[0].evidenceStatus).toBe("Claimed");

    const factId = addedBody.case.facts[0].id;

    // Verify requires non-empty basis
    const badVerify = await verifyFactRoute(
      new Request(
        `http://localhost/api/cases/${created.id}/facts/${factId}/verify`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ basis: "" }),
        }
      ),
      { params: Promise.resolve({ id: created.id, factId }) }
    );
    expect(badVerify.status).toBe(400);

    // Verify with basis succeeds
    const goodVerify = await verifyFactRoute(
      new Request(
        `http://localhost/api/cases/${created.id}/facts/${factId}/verify`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            basis: "Caller confirmed and showed WhatsApp offer message",
          }),
        }
      ),
      { params: Promise.resolve({ id: created.id, factId }) }
    );
    expect(goodVerify.status).toBe(200);
    const verifiedBody = (await goodVerify.json()) as {
      case: {
        facts: Array<{
          evidenceStatus: string;
          verificationBasis: string;
        }>;
        auditEvents: Array<{ action: string }>;
      };
    };
    expect(verifiedBody.case.facts[0].evidenceStatus).toBe("Verified");
    expect(verifiedBody.case.facts[0].verificationBasis).toBe(
      "Caller confirmed and showed WhatsApp offer message"
    );

    // Editing a verified fact with a new value resets verification status to Claimed
    const editRes = await editFactRoute(
      new Request(`http://localhost/api/cases/${created.id}/facts/${factId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ displayValue: "₹16,000" }),
      }),
      { params: Promise.resolve({ id: created.id, factId }) }
    );
    expect(editRes.status).toBe(200);
    const editedBody = (await editRes.json()) as {
      case: { facts: Array<{ displayValue: string; evidenceStatus: string }> };
    };
    expect(editedBody.case.facts[0].displayValue).toBe("₹16,000");
    expect(editedBody.case.facts[0].evidenceStatus).toBe("Claimed");

    // Case list reports requiredComplete & weightedScore
    const listRes = await listCasesRoute();
    const listBody = (await listRes.json()) as {
      cases: Array<{ requiredComplete: number; requiredTotal: number; weightedScore: number }>;
    };
    expect(listBody.cases[0].requiredComplete).toBe(1);
    expect(listBody.cases[0].requiredTotal).toBe(7);
    expect(listBody.cases[0].weightedScore).toBeGreaterThan(0);
  });

  it("resolves seeded wage conflict transactionally and blocks verification while conflicting", async () => {
    const db = getDb();
    seedDatabase(db);

    const caseId = DEMO_CASE_IDS.CONFLICTING;
    const conflictingFactId = "31111111-1111-4111-8111-111111111206"; // ₹15,000

    // Cannot verify a conflicting claim before resolution
    const blockedVerify = await verifyFactRoute(
      new Request(
        `http://localhost/api/cases/${caseId}/facts/${conflictingFactId}/verify`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ basis: "Should fail until resolved" }),
        }
      ),
      { params: Promise.resolve({ id: caseId, factId: conflictingFactId }) }
    );
    expect(blockedVerify.status).toBe(409);

    // Resolve conflict
    const resolveRes = await resolveConflictRoute(
      new Request(
        `http://localhost/api/cases/${caseId}/conflicts/conflict-promised-wage-demo2/resolve`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            chosenFactId: conflictingFactId,
            resolvedValue: "₹15,000",
            reason:
              "Caller confirmed ₹15,000 was agreed initially before contractor offered ₹12,000.",
          }),
        }
      ),
      {
        params: Promise.resolve({
          id: caseId,
          conflictId: "conflict-promised-wage-demo2",
        }),
      }
    );
    expect(resolveRes.status).toBe(200);
    const resolvedBody = (await resolveRes.json()) as {
      case: {
        facts: Array<{
          id: string;
          fieldKey: string;
          active: boolean;
          evidenceStatus: string;
          resolutionReason: string | null;
        }>;
        auditEvents: Array<{ action: string; reason: string | null }>;
      };
    };

    const activeWages = resolvedBody.case.facts.filter(
      (f) => f.fieldKey === "promised_wage" && f.active
    );
    expect(activeWages).toHaveLength(1);
    expect(activeWages[0].id).toBe(conflictingFactId);
    expect(activeWages[0].evidenceStatus).toBe("Claimed");
    expect(activeWages[0].resolutionReason).toContain("₹15,000");
    expect(
      resolvedBody.case.auditEvents.some((a) => a.action === "conflict_resolve")
    ).toBe(true);

    // Approved cases reject fact edits
    db.update(cases)
      .set({ status: "approved", approvedBy: "Supervisor" })
      .where(eq(cases.id, caseId))
      .run();

    const approvedEdit = await editFactRoute(
      new Request(
        `http://localhost/api/cases/${caseId}/facts/${conflictingFactId}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ displayValue: "₹20,000" }),
        }
      ),
      { params: Promise.resolve({ id: caseId, factId: conflictingFactId }) }
    );
    expect(approvedEdit.status).toBe(409);
  });
});
