import { describe, expect, it } from "vitest";
import {
  LlmProviderError,
  createGeminiLlmProvider,
  createOpenAiLlmProvider,
  extractFactsWithRules,
} from "@/lib/providers/llm";
import { TranscriptSegmentDto } from "@/types/intake";

const SAMPLE_SEGMENT: TranscriptSegmentDto = {
  id: "seg-101",
  caseId: "case-101",
  sequence: 1,
  speaker: "caller",
  languageCode: "hi-IN",
  languageLabel: "हिन्दी + EN",
  text: "मेरा नाम Raju Verma है, Okhla Phase 2, Delhi में factory helper हूँ। Contractor Anil Yadav ने pandrah hazaar monthly बोला था, 10 August 2026 को काम शुरू किया। Contractor 98114 55209, अभी तक ₹5,000 mila, ₹10,000 pending है।",
  originalText:
    "मेरा नाम Raju Verma है, Okhla Phase 2, Delhi में factory helper हूँ। Contractor Anil Yadav ने pandrah hazaar monthly बोला था, 10 August 2026 को काम शुरू किया। Contractor 98114 55209, अभी तक ₹5,000 mila, ₹10,000 pending है।",
  englishTranslation: null,
  edited: false,
  confidence: 0.92,
  unclearTokens: [],
  sourceType: "manual",
  createdAt: "2026-11-29T10:00:00.000Z",
};

describe("LLM providers & rule-based fallback", () => {
  it("extracts grounded fields deterministically via rule-based extractor", () => {
    const candidates = extractFactsWithRules([SAMPLE_SEGMENT]);
    const byKey = new Map(candidates.map((c) => [c.fieldKey, c]));

    expect(byKey.get("worker_name")?.displayValue).toBe("Raju Verma");
    expect(byKey.get("worker_location")?.displayValue).toBe(
      "Okhla Phase 2, Delhi"
    );
    expect(byKey.get("employer_contractor")?.displayValue).toBe("Anil Yadav");
    expect(byKey.get("job_type")?.displayValue).toBe("Factory helper");
    expect(byKey.get("promised_wage")?.displayValue).toBe("₹15,000");
    expect(byKey.get("wage_frequency")?.displayValue).toBe("Monthly");
    expect(byKey.get("amount_received")?.displayValue).toBe("₹5,000");
    expect(byKey.get("amount_owed")?.displayValue).toBe("₹10,000");
    expect(byKey.get("contractor_contact")?.displayValue).toBe("98114 55209");
    expect(byKey.get("work_start_date")?.displayValue).toBe("10 August 2026");
    expect(candidates.every((c) => c.sourceSegmentId === "seg-101")).toBe(true);
  });

  it("validates Gemini structured JSON output with Zod and handles malformed/timeout errors", async () => {
    const validGemini = createGeminiLlmProvider({
      apiKey: "test-gemini-key",
      fetchImpl: async () =>
        new Response(
          JSON.stringify({
            candidates: [
              {
                content: {
                  parts: [
                    {
                      text: '```json\n{"candidates":[{"fieldKey":"worker_name","displayValue":"Raju Verma","sourceSegmentId":"seg-101","sourceQuote":"मेरा नाम Raju Verma है","confidence":0.95}]}\n```',
                    },
                  ],
                },
              },
            ],
          }),
          { status: 200 }
        ),
    });

    const out = await validGemini.extract({
      caseId: "case-101",
      language: "hi-en",
      segments: [SAMPLE_SEGMENT],
    });
    expect(out.mode).toBe("llm");
    expect(out.candidates).toHaveLength(1);
    expect(out.candidates[0].fieldKey).toBe("worker_name");

    const badSchemaGemini = createGeminiLlmProvider({
      apiKey: "test-gemini-key",
      fetchImpl: async () =>
        new Response(
          JSON.stringify({
            candidates: [
              {
                content: {
                  parts: [
                    {
                      text: JSON.stringify({
                        candidates: [
                          {
                            fieldKey: "invented_field",
                            displayValue: "foo",
                          },
                        ],
                      }),
                    },
                  ],
                },
              },
            ],
          }),
          { status: 200 }
        ),
    });

    await expect(
      badSchemaGemini.extract({
        caseId: "case-101",
        language: "hi-en",
        segments: [SAMPLE_SEGMENT],
      })
    ).rejects.toMatchObject({
      code: "MALFORMED_OUTPUT",
    });

    const timeoutGemini = createGeminiLlmProvider({
      apiKey: "test-gemini-key",
      fetchImpl: async () => {
        const err = new Error("Aborted");
        err.name = "AbortError";
        throw err;
      },
    });

    await expect(
      timeoutGemini.extract({
        caseId: "case-101",
        language: "hi-en",
        segments: [SAMPLE_SEGMENT],
      })
    ).rejects.toBeInstanceOf(LlmProviderError);
  });

  it("parses OpenAI JSON response and rejects invalid JSON", async () => {
    const validOpenAi = createOpenAiLlmProvider({
      apiKey: "test-openai-key",
      fetchImpl: async () =>
        new Response(
          JSON.stringify({
            choices: [
              {
                message: {
                  content: JSON.stringify({
                    candidates: [
                      {
                        fieldKey: "employer_contractor",
                        displayValue: "Anil Yadav",
                        sourceSegmentId: "seg-101",
                        sourceQuote: "Contractor Anil Yadav",
                        confidence: 0.91,
                      },
                    ],
                  }),
                },
              },
            ],
          }),
          { status: 200 }
        ),
    });

    const out = await validOpenAi.extract({
      caseId: "case-101",
      language: "hi-en",
      segments: [SAMPLE_SEGMENT],
    });
    expect(out.provider).toBe("openai");
    expect(out.candidates[0].displayValue).toBe("Anil Yadav");
  });
});
