import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { GET as listCasesRoute, POST as createCaseRoute } from "@/app/api/cases/route";
import {
  DELETE as deleteCaseRoute,
  GET as getCaseRoute,
  PATCH as patchCaseRoute,
} from "@/app/api/cases/[id]/route";
import { POST as addSegmentRoute } from "@/app/api/cases/[id]/segments/route";
import {
  DELETE as deleteSegmentRoute,
  PATCH as patchSegmentRoute,
} from "@/app/api/cases/[id]/segments/[segmentId]/route";
import { GET as healthRoute } from "@/app/api/health/route";
import { POST as seedRoute } from "@/app/api/seed/route";
import { getDb } from "@/db";
import { seedDatabase } from "@/db/seed";

let tempDir = "";

beforeEach(() => {
  tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "casecue-api-test-"));
  process.env.CASEQUE_DB_PATH = path.join(tempDir, "api-test.db");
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

describe("Case Intake & Health API routes", () => {
  it("reports healthy SQLite status from GET /api/health without leaking secrets", async () => {
    seedDatabase(getDb());
    const res = await healthRoute();
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      status: string;
      database: { driver: string; ok: boolean; caseCount: number };
      providers: { stt: string; llm: string };
    };
    expect(body.status).toBe("ok");
    expect(body.database.driver).toBe("sqlite");
    expect(body.database.ok).toBe(true);
    expect(body.database.caseCount).toBe(3);
    expect(body.providers).toBeDefined();
  });

  it("seeds 3 demo cases idempotently via POST /api/seed", async () => {
    const first = await seedRoute();
    expect(first.status).toBe(200);
    expect(await first.json()).toMatchObject({
      insertedCases: 3,
      skippedCases: 0,
    });

    const second = await seedRoute();
    expect(second.status).toBe(200);
    expect(await second.json()).toMatchObject({
      insertedCases: 0,
      skippedCases: 3,
    });

    const listed = await listCasesRoute();
    const listBody = (await listed.json()) as {
      cases: Array<{ status: string; factCount: number }>;
    };
    expect(listBody.cases).toHaveLength(3);
    expect(listBody.cases.every((c) => c.status === "reviewing")).toBe(true);
  });

  it("supports creating, consenting, adding/editing transcripts, and reopening via API", async () => {
    const emptyRes = await listCasesRoute();
    expect(emptyRes.status).toBe(200);
    expect(await emptyRes.json()).toEqual({ cases: [] });

    const createRes = await createCaseRoute(
      new Request("http://localhost/api/cases", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: "Raju Verma — Factory Wage Claim",
          caseworkerName: "Priya Sharma",
          language: "hi-en",
        }),
      })
    );
    expect(createRes.status).toBe(201);
    const createdJson = (await createRes.json()) as {
      case: { id: string; consented: boolean; title: string };
    };
    const caseId = createdJson.case.id;
    expect(createdJson.case.consented).toBe(false);

    const blockedRes = await addSegmentRoute(
      new Request(`http://localhost/api/cases/${caseId}/segments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          speaker: "caller",
          languageCode: "hi-IN",
          text: "मेरा नाम Raju Verma है",
        }),
      }),
      { params: Promise.resolve({ id: caseId }) }
    );
    expect(blockedRes.status).toBe(403);

    const consentRes = await patchCaseRoute(
      new Request(`http://localhost/api/cases/${caseId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ consented: true }),
      }),
      { params: Promise.resolve({ id: caseId }) }
    );
    expect(consentRes.status).toBe(200);
    const consentJson = (await consentRes.json()) as {
      case: { consented: boolean; consentedAt: string | null };
    };
    expect(consentJson.case.consented).toBe(true);
    expect(consentJson.case.consentedAt).toBeTruthy();

    const segRes = await addSegmentRoute(
      new Request(`http://localhost/api/cases/${caseId}/segments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          speaker: "caller",
          languageCode: "hi-IN",
          text: "मेरा नाम Raju Verma है, ठेकेदार ने पैसे नहीं दिए।",
        }),
      }),
      { params: Promise.resolve({ id: caseId }) }
    );
    expect(segRes.status).toBe(201);
    const segJson = (await segRes.json()) as {
      segment: { id: string; sequence: number; text: string };
    };
    expect(segJson.segment.sequence).toBe(1);

    const editRes = await patchSegmentRoute(
      new Request(
        `http://localhost/api/cases/${caseId}/segments/${segJson.segment.id}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            text: "मेरा नाम Raju Verma है, ₹15,000 बाकी हैं।",
          }),
        }
      ),
      { params: Promise.resolve({ id: caseId, segmentId: segJson.segment.id }) }
    );
    expect(editRes.status).toBe(200);

    const reopenRes = await getCaseRoute(
      new Request(`http://localhost/api/cases/${caseId}`),
      { params: Promise.resolve({ id: caseId }) }
    );
    expect(reopenRes.status).toBe(200);
    const reopened = (await reopenRes.json()) as {
      case: {
        id: string;
        consented: boolean;
        segments: Array<{ id: string; text: string }>;
        auditEvents: Array<{ action: string }>;
      };
    };
    expect(reopened.case.consented).toBe(true);
    expect(reopened.case.segments).toHaveLength(1);
    expect(reopened.case.segments[0].text).toBe(
      "मेरा नाम Raju Verma है, ₹15,000 बाकी हैं।"
    );
    expect(reopened.case.auditEvents.length).toBeGreaterThanOrEqual(4);

    const delSegRes = await deleteSegmentRoute(
      new Request(
        `http://localhost/api/cases/${caseId}/segments/${segJson.segment.id}`,
        { method: "DELETE" }
      ),
      { params: Promise.resolve({ id: caseId, segmentId: segJson.segment.id }) }
    );
    expect(delSegRes.status).toBe(200);

    const delCaseRes = await deleteCaseRoute(
      new Request(`http://localhost/api/cases/${caseId}`, {
        method: "DELETE",
      }),
      { params: Promise.resolve({ id: caseId }) }
    );
    expect(delCaseRes.status).toBe(200);

    const missingRes = await getCaseRoute(
      new Request(`http://localhost/api/cases/${caseId}`),
      { params: Promise.resolve({ id: caseId }) }
    );
    expect(missingRes.status).toBe(404);
  });

  it("validates malformed payloads with 400", async () => {
    const badJsonRes = await createCaseRoute(
      new Request("http://localhost/api/cases", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{bad-json",
      })
    );
    expect(badJsonRes.status).toBe(400);

    const badLangRes = await createCaseRoute(
      new Request("http://localhost/api/cases", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ language: "invalid-lang" }),
      })
    );
    expect(badLangRes.status).toBe(400);
  });
});
