import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { eq } from "drizzle-orm";
import { afterEach, describe, expect, it } from "vitest";
import { checkDatabaseHealth, createDatabase } from "@/db";
import { cases } from "@/db/schema";
import {
  CaseApprovedError,
  ConsentRequiredError,
  NotFoundError,
  addTranscriptSegment,
  createCase,
  deleteCase,
  deleteTranscriptSegment,
  getCaseById,
  listCases,
  updateCase,
  updateTranscriptSegment,
} from "@/db/intake-repository";
import { DEMO_CASE_IDS, seedDatabase } from "@/db/seed";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const tempDirs: string[] = [];
const openHandles: Array<{ sqlite: { close: () => void } }> = [];

function createTempDbPath(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "casecue-repo-test-"));
  tempDirs.push(dir);
  return path.join(dir, "test.db");
}

afterEach(() => {
  while (openHandles.length > 0) {
    const handle = openHandles.pop();
    try {
      handle?.sqlite.close();
    } catch {
      // ignore already closed handles
    }
  }
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir && fs.existsSync(dir)) {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }
});

describe("intake-repository (4-table SQLite + Drizzle)", () => {
  it("creates cases, records audit events, enforces consent gate, and persists segments across reopen", () => {
    const dbPath = createTempDbPath();
    const firstHandle = createDatabase(dbPath);
    openHandles.push(firstHandle);

    const created = createCase(
      {
        title: "Ramesh Naik — Wage Intake",
        caseworkerName: "Priya Sharma",
        language: "te-en",
      },
      firstHandle.db
    );

    expect(created.id).toMatch(UUID_REGEX);
    expect(created.status).toBe("draft");
    expect(created.consented).toBe(false);
    expect(created.consentedAt).toBeNull();
    expect(created.segments).toEqual([]);
    expect(created.auditEvents.map((e) => e.action)).toEqual(["create"]);

    expect(() =>
      addTranscriptSegment(
        created.id,
        {
          speaker: "caller",
          languageCode: "te-IN",
          text: "నా పేరు Ramesh Naik",
        },
        firstHandle.db
      )
    ).toThrow(ConsentRequiredError);

    const consented = updateCase(
      created.id,
      { consented: true },
      firstHandle.db
    );
    expect(consented.consented).toBe(true);
    expect(consented.consentedAt).toBeTruthy();

    const seg1 = addTranscriptSegment(
      created.id,
      {
        speaker: "caller",
        languageCode: "te-IN",
        text: "నా పేరు Ramesh Naik, ₹15,000 జీతం చెప్పారు.",
      },
      firstHandle.db
    );
    const seg2 = addTranscriptSegment(
      created.id,
      {
        speaker: "caseworker",
        languageCode: "en-IN",
        text: "Noted. Can you share the contractor's name?",
      },
      firstHandle.db
    );

    expect(seg1.id).toMatch(UUID_REGEX);
    expect(seg1.sequence).toBe(1);
    expect(seg2.sequence).toBe(2);
    firstHandle.sqlite.close();

    const secondHandle = createDatabase(dbPath);
    openHandles.push(secondHandle);
    const summaryList = listCases(secondHandle.db);
    expect(summaryList).toHaveLength(1);
    expect(summaryList[0].id).toBe(created.id);
    expect(summaryList[0].status).toBe("reviewing");
    expect(summaryList[0].segmentCount).toBe(2);
    expect(summaryList[0].consented).toBe(true);

    const reopened = getCaseById(created.id, secondHandle.db);
    expect(reopened).not.toBeNull();
    expect(reopened?.segments.map((s) => s.text)).toEqual([
      "నా పేరు Ramesh Naik, ₹15,000 జీతం చెప్పారు.",
      "Noted. Can you share the contractor's name?",
    ]);

    const updatedSeg = updateTranscriptSegment(
      created.id,
      seg1.id,
      "Updated caller transcript line",
      secondHandle.db
    );
    expect(updatedSeg.text).toBe("Updated caller transcript line");
    expect(updatedSeg.edited).toBe(true);
    expect(updatedSeg.originalText).toBe(
      "నా పేరు Ramesh Naik, ₹15,000 జీతం చెప్పారు."
    );

    expect(deleteTranscriptSegment(created.id, seg2.id, secondHandle.db)).toBe(
      true
    );
    const afterDelete = getCaseById(created.id, secondHandle.db);
    expect(afterDelete?.segments).toHaveLength(1);
    expect(afterDelete?.auditEvents.map((e) => e.action)).toEqual([
      "create",
      "consent",
      "transcript_add",
      "transcript_add",
      "transcript_edit",
      "transcript_delete",
    ]);

    expect(deleteCase(created.id, secondHandle.db)).toBe(true);
    expect(getCaseById(created.id, secondHandle.db)).toBeNull();
    secondHandle.sqlite.close();
  });

  it("blocks mutations on approved cases", () => {
    const { db, sqlite } = createDatabase(":memory:");
    const created = createCase({ title: "Locked Case" }, db);
    updateCase(created.id, { consented: true }, db);

    db.update(cases)
      .set({ status: "approved", approvedBy: "Supervisor" })
      .where(eq(cases.id, created.id))
      .run();

    expect(() => updateCase(created.id, { title: "New" }, db)).toThrow(
      CaseApprovedError
    );
    expect(() =>
      addTranscriptSegment(
        created.id,
        { speaker: "caller", text: "Cannot append" },
        db
      )
    ).toThrow(CaseApprovedError);
    expect(() => deleteCase(created.id, db)).toThrow(CaseApprovedError);

    sqlite.close();
  });

  it("seeds 3 synthetic demo cases idempotently and passes health check", () => {
    const handle = createDatabase(":memory:");

    const first = seedDatabase(handle.db);
    expect(first.insertedCases).toBe(3);
    expect(first.skippedCases).toBe(0);

    const second = seedDatabase(handle.db);
    expect(second.insertedCases).toBe(0);
    expect(second.skippedCases).toBe(3);

    const health = checkDatabaseHealth(handle);
    expect(health.ok).toBe(true);
    expect(health.caseCount).toBe(3);
    expect(health.segmentCount).toBe(6);
    expect(health.factCount).toBe(24);
    expect(health.auditEventCount).toBe(3);

    const conflictCase = getCaseById(DEMO_CASE_IDS.CONFLICTING, handle.db);
    const wageFacts = conflictCase?.facts.filter(
      (f) => f.fieldKey === "promised_wage"
    );
    expect(wageFacts).toHaveLength(2);
    expect(wageFacts?.every((f) => f.evidenceStatus === "Conflicting")).toBe(
      true
    );

    handle.sqlite.close();
  });

  it("throws NotFoundError when updating a missing case", () => {
    const { db, sqlite } = createDatabase(":memory:");
    expect(() => updateCase("missing-id", { consented: true }, db)).toThrow(
      NotFoundError
    );
    sqlite.close();
  });
});
