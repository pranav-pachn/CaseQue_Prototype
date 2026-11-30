import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { GET as getCaseRoute } from "@/app/api/cases/[id]/route";
import { POST as addSegmentRoute } from "@/app/api/cases/[id]/segments/route";
import { POST as transcribeRoute } from "@/app/api/cases/[id]/transcribe/route";
import { GET as pollBatchRoute } from "@/app/api/cases/[id]/transcribe/[jobId]/route";
import { getDb } from "@/db";
import {
  addTranscriptSegment,
  createCase,
  updateCase,
} from "@/db/intake-repository";
import { cases } from "@/db/schema";
import {
  SttProviderError,
  createMockSttProvider,
  createSarvamSttProvider,
  setSttProviderForTest,
} from "@/lib/providers/stt";

let tempDir = "";

function buildAudioForm(options?: {
  speaker?: string;
  mode?: string;
  languageCode?: string;
}): FormData {
  const form = new FormData();
  const audioFile = new File([new Uint8Array([10, 20, 30, 40])], "clip.webm", {
    type: "audio/webm",
  });
  form.append("audio", audioFile);
  if (options?.speaker) form.append("speaker", options.speaker);
  if (options?.mode) form.append("mode", options.mode);
  if (options?.languageCode) form.append("languageCode", options.languageCode);
  return form;
}

beforeEach(() => {
  tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "casecue-stt-route-"));
  process.env.CASEQUE_DB_PATH = path.join(tempDir, "stt-test.db");
  setSttProviderForTest(null);
});

afterEach(() => {
  setSttProviderForTest(null);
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

describe("POST /api/cases/[id]/transcribe", () => {
  it("enforces consent gate and approved read-only lock before STT", async () => {
    const db = getDb();
    const created = createCase({ title: "Voice Consent Test" }, db);

    const blockedRes = await transcribeRoute(
      new Request(`http://localhost/api/cases/${created.id}/transcribe`, {
        method: "POST",
        body: buildAudioForm(),
      }),
      { params: Promise.resolve({ id: created.id }) }
    );
    expect(blockedRes.status).toBe(403);

    updateCase(created.id, { consented: true }, db);
    db.update(cases)
      .set({ status: "approved", approvedBy: "Supervisor" })
      .where(eq(cases.id, created.id))
      .run();

    const approvedRes = await transcribeRoute(
      new Request(`http://localhost/api/cases/${created.id}/transcribe`, {
        method: "POST",
        body: buildAudioForm(),
      }),
      { params: Promise.resolve({ id: created.id }) }
    );
    expect(approvedRes.status).toBe(409);
  });

  it("handles missing STT key and provider errors gracefully without losing the case", async () => {
    const db = getDb();
    const created = createCase({ title: "STT Failure Safety Test" }, db);
    updateCase(created.id, { consented: true }, db);
    addTranscriptSegment(
      created.id,
      { speaker: "caller", text: "Existing manual line before STT attempt" },
      db
    );

    setSttProviderForTest(createSarvamSttProvider({ apiKey: "" }));
    const missingKeyRes = await transcribeRoute(
      new Request(`http://localhost/api/cases/${created.id}/transcribe`, {
        method: "POST",
        body: buildAudioForm(),
      }),
      { params: Promise.resolve({ id: created.id }) }
    );
    expect(missingKeyRes.status).toBe(503);
    const missingJson = (await missingKeyRes.json()) as {
      code: string;
      fallbackAvailable: boolean;
    };
    expect(missingJson.code).toBe("MISSING_API_KEY");
    expect(missingJson.fallbackAvailable).toBe(true);

    setSttProviderForTest({
      name: "sarvam",
      isConfigured: () => true,
      async transcribe() {
        throw new SttProviderError("PROVIDER_ERROR", 502, "Upstream failure", true);
      },
    });
    const failedRes = await transcribeRoute(
      new Request(`http://localhost/api/cases/${created.id}/transcribe`, {
        method: "POST",
        body: buildAudioForm(),
      }),
      { params: Promise.resolve({ id: created.id }) }
    );
    expect(failedRes.status).toBe(502);

    // Case and prior manual segment remain intact
    const getRes = await getCaseRoute(
      new Request(`http://localhost/api/cases/${created.id}`),
      { params: Promise.resolve({ id: created.id }) }
    );
    expect(getRes.status).toBe(200);
    const caseJson = (await getRes.json()) as {
      case: { segments: Array<{ text: string }> };
    };
    expect(caseJson.case.segments).toHaveLength(1);
    expect(caseJson.case.segments[0].text).toBe(
      "Existing manual line before STT attempt"
    );
  });

  it("persists STT segment and transcribe audit event on success", async () => {
    const db = getDb();
    const created = createCase({ title: "Sarvam Saaras v4 Test" }, db);
    updateCase(created.id, { consented: true }, db);

    setSttProviderForTest(
      createSarvamSttProvider({
        apiKey: "server-key",
        fetchImpl: async () =>
          new Response(
            JSON.stringify({
              transcript: "కాంట్రాక్టర్ Venkat Rao ₹15,000 చెప్పారు.",
              language_code: "te-IN",
              language_probability: 0.92,
            }),
            { status: 200, headers: { "Content-Type": "application/json" } }
          ),
      })
    );

    const res = await transcribeRoute(
      new Request(`http://localhost/api/cases/${created.id}/transcribe`, {
        method: "POST",
        body: buildAudioForm({
          speaker: "caller",
          mode: "codemix",
          languageCode: "auto",
        }),
      }),
      { params: Promise.resolve({ id: created.id }) }
    );

    expect(res.status).toBe(201);
    const body = (await res.json()) as {
      segment: {
        text: string;
        sourceType: string;
        languageCode: string;
        confidence: number;
      };
      stt: { model: string; modeUsed: string };
    };
    expect(body.segment.text).toBe("కాంట్రాక్టర్ Venkat Rao ₹15,000 చెప్పారు.");
    expect(body.segment.sourceType).toBe("stt");
    expect(body.segment.languageCode).toBe("te-IN");
    expect(body.stt).toEqual({
      provider: "sarvam",
      model: "saaras:v4",
      modeUsed: "codemix",
      strategy: "single",
      chunkCount: 1,
      detectedLanguageCode: "te-IN",
      confidence: 0.92,
    });

    const getRes = await getCaseRoute(
      new Request(`http://localhost/api/cases/${created.id}`),
      { params: Promise.resolve({ id: created.id }) }
    );
    const reopened = (await getRes.json()) as {
      case: {
        segments: Array<{ sourceType: string }>;
        auditEvents: Array<{ action: string }>;
      };
    };
    expect(reopened.case.segments).toHaveLength(1);
    expect(reopened.case.auditEvents.map((a) => a.action)).toContain(
      "transcribe"
    );
  });

  it("transcribes multi-chunk long recordings sequentially and deduplicates overlapping boundaries", async () => {
    const db = getDb();
    const created = createCase({ title: "Long Audio Chunked Test" }, db);
    updateCase(created.id, { consented: true }, db);

    const responses = [
      {
        text: "My name is Raju Verma and Contractor Anil Yadav promised ₹15,000",
        detectedLanguageCode: "hi-IN" as const,
        confidence: 0.92,
      },
      {
        text: "promised ₹15,000 per month at Okhla Phase 2, Delhi",
        detectedLanguageCode: "hi-IN" as const,
        confidence: 0.9,
      },
      {
        text: "Okhla Phase 2, Delhi, paid only ₹5,000 cash.",
        detectedLanguageCode: "en-IN" as const,
        confidence: 0.88,
      },
    ];

    let callIdx = 0;
    setSttProviderForTest({
      name: "sarvam",
      isConfigured: () => true,
      async transcribe() {
        const next = responses[callIdx];
        callIdx += 1;
        return {
          ...next,
          modeUsed: "transcribe",
          provider: "sarvam",
          model: "saaras:v4",
        };
      },
    });

    const form = new FormData();
    for (let i = 0; i < 3; i += 1) {
      form.append(
        "chunks",
        new File([new Uint8Array([1, 2, 3, 4])], `chunk-${i + 1}.wav`, {
          type: "audio/wav",
        })
      );
    }
    form.append("speaker", "caller");
    form.append("mode", "transcribe");
    form.append("languageCode", "auto");
    form.append("durationSeconds", "65");

    const res = await transcribeRoute(
      new Request(`http://localhost/api/cases/${created.id}/transcribe`, {
        method: "POST",
        body: form,
      }),
      { params: Promise.resolve({ id: created.id }) }
    );

    expect(res.status).toBe(201);
    const body = (await res.json()) as {
      segment: { text: string; languageCode: string };
      stt: { strategy: string; chunkCount: number };
    };
    expect(callIdx).toBe(3);
    expect(body.stt.strategy).toBe("chunked");
    expect(body.stt.chunkCount).toBe(3);
    expect(body.segment.languageCode).toBe("hi-IN");
    expect(body.segment.text).toBe(
      "My name is Raju Verma and Contractor Anil Yadav promised ₹15,000 per month at Okhla Phase 2, Delhi paid only ₹5,000 cash."
    );
  });

  it("supports async batch submission (>30s), status polling, editable preview save with originalText preserved, and batch/validation errors", async () => {
    const db = getDb();
    const created = createCase({ title: "Long Batch Intake Test" }, db);
    updateCase(created.id, { consented: true }, db);

    // Unsupported format rejected (415)
    setSttProviderForTest(createMockSttProvider());
    const badMimeForm = new FormData();
    badMimeForm.append(
      "audio",
      new File([new Uint8Array([1, 2, 3])], "bad.avi", { type: "video/avi" })
    );
    badMimeForm.append("durationSeconds", "20");
    const badMimeRes = await transcribeRoute(
      new Request(`http://localhost/api/cases/${created.id}/transcribe`, {
        method: "POST",
        body: badMimeForm,
      }),
      { params: Promise.resolve({ id: created.id }) }
    );
    expect(badMimeRes.status).toBe(415);

    // Duration > 3 minutes rejected (400 AUDIO_TOO_LONG)
    const tooLongForm = new FormData();
    tooLongForm.append(
      "audio",
      new File([new Uint8Array([1, 2, 3])], "long.webm", { type: "audio/webm" })
    );
    tooLongForm.append("durationSeconds", "195");
    const tooLongRes = await transcribeRoute(
      new Request(`http://localhost/api/cases/${created.id}/transcribe`, {
        method: "POST",
        body: tooLongForm,
      }),
      { params: Promise.resolve({ id: created.id }) }
    );
    expect(tooLongRes.status).toBe(400);
    expect(((await tooLongRes.json()) as { code: string }).code).toBe(
      "AUDIO_TOO_LONG"
    );

    // Long audio (75s) with asyncBatch=true -> 202 Accepted + poll Running -> Completed preview
    setSttProviderForTest(
      createMockSttProvider({
        text: "मैं Raju Verma हूँ, Rs 15000 बाकी है।",
        languageCode: "hi-IN",
        pollsBeforeComplete: 2,
      })
    );

    const batchForm = new FormData();
    batchForm.append(
      "audio",
      new File([new Uint8Array([1, 2, 3, 4])], "long.webm", {
        type: "audio/webm",
      })
    );
    batchForm.append("durationSeconds", "75");
    batchForm.append("speaker", "caller");
    batchForm.append("mode", "transcribe");
    batchForm.append("previewOnly", "true");
    batchForm.append("asyncBatch", "true");

    const submitRes = await transcribeRoute(
      new Request(`http://localhost/api/cases/${created.id}/transcribe`, {
        method: "POST",
        body: batchForm,
      }),
      { params: Promise.resolve({ id: created.id }) }
    );
    expect(submitRes.status).toBe(202);
    const submitJson = (await submitRes.json()) as {
      job: { jobId: string; state: string };
      stt: { strategy: string };
    };
    expect(submitJson.stt.strategy).toBe("batch");
    expect(submitJson.job.jobId).toBeTruthy();

    // First poll -> Running
    const poll1 = await pollBatchRoute(
      new Request(
        `http://localhost/api/cases/${created.id}/transcribe/${submitJson.job.jobId}?mode=transcribe&speaker=caller&previewOnly=true`
      ),
      { params: Promise.resolve({ id: created.id, jobId: submitJson.job.jobId }) }
    );
    expect(poll1.status).toBe(200);
    expect(((await poll1.json()) as { status: string }).status).toBe("Running");

    // Second poll -> Completed preview (still unsaved until caseworker reviews & saves)
    const poll2 = await pollBatchRoute(
      new Request(
        `http://localhost/api/cases/${created.id}/transcribe/${submitJson.job.jobId}?mode=transcribe&speaker=caller&previewOnly=true`
      ),
      { params: Promise.resolve({ id: created.id, jobId: submitJson.job.jobId }) }
    );
    expect(poll2.status).toBe(200);
    const poll2Json = (await poll2.json()) as {
      status: string;
      segment: null;
      preview: { text: string; languageCode: string };
    };
    expect(poll2Json.status).toBe("Completed");
    expect(poll2Json.segment).toBeNull();
    expect(poll2Json.preview.text).toBe("मैं Raju Verma हूँ, Rs 15000 बाकी है।");

    // Caseworker edits preview and saves segment -> preserves originalText
    const saveSegRes = await addSegmentRoute(
      new Request(`http://localhost/api/cases/${created.id}/segments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          speaker: "caller",
          languageCode: poll2Json.preview.languageCode,
          text: "मैं Raju Verma हूँ, ₹15,000 बाकी है।",
          originalText: poll2Json.preview.text,
          confidence: 0.92,
          sourceType: "stt",
        }),
      }),
      { params: Promise.resolve({ id: created.id }) }
    );
    expect(saveSegRes.status).toBe(201);
    const savedSeg = (await saveSegRes.json()) as {
      segment: {
        text: string;
        originalText: string;
        edited: boolean;
        sourceType: string;
      };
    };
    expect(savedSeg.segment.text).toBe("मैं Raju Verma हूँ, ₹15,000 बाकी है।");
    expect(savedSeg.segment.originalText).toBe(
      "मैं Raju Verma हूँ, Rs 15000 बाकी है।"
    );
    expect(savedSeg.segment.edited).toBe(true);
    expect(savedSeg.segment.sourceType).toBe("stt");
  });
});
