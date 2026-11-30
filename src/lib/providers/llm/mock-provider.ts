import { extractFactsWithRules } from "./rule-extractor";
import {
  LlmExtractionInput,
  LlmExtractionProvider,
  LlmExtractionResult,
} from "./types";

export function createMockLlmProvider(): LlmExtractionProvider {
  return {
    name: "mock",
    model: "mock-structured-v1",
    isConfigured(): boolean {
      return true;
    },
    async extract(input: LlmExtractionInput): Promise<LlmExtractionResult> {
      const candidates = extractFactsWithRules(input.segments).map((c) => ({
        ...c,
        origin: "mock" as const,
      }));
      return {
        candidates,
        provider: "mock",
        model: "mock-structured-v1",
        mode: "mock",
      };
    },
  };
}
