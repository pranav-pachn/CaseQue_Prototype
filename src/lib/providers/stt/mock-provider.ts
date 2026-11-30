import {
  SttBatchStatusResult,
  SttBatchSubmitResult,
  SttMode,
  SttProvider,
  SttTranscribeInput,
  SttTranscribeResult,
  selectSarvamStrategy,
} from "./types";

export interface MockSttProviderOptions {
  text?: string;
  languageCode?: "en-IN" | "hi-IN" | "te-IN" | "ta-IN";
  confidence?: number;
  pollsBeforeComplete?: number;
}

export function createMockSttProvider(
  options: MockSttProviderOptions = {}
): SttProvider {
  const defaultText =
    options.text ??
    "मेरा नाम Raju Verma है, Okhla Delhi में construction mason हूँ।";
  const defaultLang = options.languageCode ?? "hi-IN";
  const confidence = options.confidence ?? 0.92;
  const pollsNeeded = options.pollsBeforeComplete ?? 1;
  const jobPollCounts = new Map<string, number>();

  const buildResult = (
    input: { mode?: SttMode; languageCode?: "auto" | "en-IN" | "hi-IN" | "te-IN" | "ta-IN"; durationSeconds?: number },
    strategy: "rest" | "batch"
  ): SttTranscribeResult => ({
    text: defaultText,
    detectedLanguageCode:
      input.languageCode && input.languageCode !== "auto"
        ? input.languageCode
        : defaultLang,
    confidence,
    modeUsed: input.mode === "codemix" ? "codemix" : "transcribe",
    provider: "mock-stt",
    model: "saaras:v4-mock",
    strategy,
    ...(input.durationSeconds !== undefined
      ? { durationSeconds: input.durationSeconds }
      : {}),
  });

  return {
    name: "mock-stt",

    isConfigured(): boolean {
      return true;
    },

    async transcribeShort(
      input: SttTranscribeInput
    ): Promise<SttTranscribeResult> {
      return buildResult(input, "rest");
    },

    async submitBatchJob(
      input: SttTranscribeInput
    ): Promise<SttBatchSubmitResult> {
      const jobId = `mock-job-${Date.now()}`;
      jobPollCounts.set(jobId, 0);
      return {
        jobId,
        state: "Accepted",
        provider: "mock-stt",
        model: "saaras:v4-mock",
        modeUsed: input.mode === "codemix" ? "codemix" : "transcribe",
      };
    },

    async getBatchJobStatus(
      jobId: string,
      pollOptions: { mode?: SttMode } = {}
    ): Promise<SttBatchStatusResult> {
      const count = (jobPollCounts.get(jobId) ?? 0) + 1;
      jobPollCounts.set(jobId, count);

      if (count < pollsNeeded) {
        return {
          jobId,
          state: "Running",
        };
      }

      return {
        jobId,
        state: "Completed",
        result: buildResult({ mode: pollOptions.mode }, "batch"),
      };
    },

    async transcribe(input: SttTranscribeInput): Promise<SttTranscribeResult> {
      const strategy = selectSarvamStrategy(input.durationSeconds);
      return buildResult(input, strategy);
    },
  };
}
