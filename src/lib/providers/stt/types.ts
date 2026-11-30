import { SegmentLanguageCode } from "@/types/intake";

export const REST_MAX_DURATION_SECONDS = 30;
export const MAX_RECORDING_DURATION_SECONDS = 180;
export const SERVER_MAX_DURATION_SECONDS = 185; // Allows minor timer/encoder jitter around 3 min
export const MAX_REST_AUDIO_BYTES = 15 * 1024 * 1024; // 15 MB
export const MAX_BATCH_AUDIO_BYTES = 50 * 1024 * 1024; // 50 MB

export const SUPPORTED_AUDIO_MIME_TYPES = new Set<string>([
  "audio/webm",
  "audio/ogg",
  "audio/opus",
  "audio/wav",
  "audio/x-wav",
  "audio/wave",
  "audio/vnd.wave",
  "audio/mp3",
  "audio/mpeg",
  "audio/mp4",
  "audio/m4a",
  "audio/x-m4a",
  "audio/aac",
  "audio/flac",
  "audio/amr",
  "audio/x-ms-wma",
  "audio/aiff",
  "audio/x-aiff",
]);

export type SttMode = "transcribe" | "codemix";

export type SttLanguageHint = "auto" | SegmentLanguageCode;

export type SttStrategy = "rest" | "batch";

export type SttBatchJobState =
  | "Accepted"
  | "Pending"
  | "Running"
  | "Completed"
  | "Failed";

export interface SttTranscribeInput {
  audioBytes: Uint8Array;
  mimeType: string;
  filename?: string;
  mode?: SttMode;
  languageCode?: SttLanguageHint;
  durationSeconds?: number;
  timeoutMs?: number;
}

export interface SttTranscribeResult {
  text: string;
  detectedLanguageCode: SegmentLanguageCode;
  confidence: number;
  modeUsed: SttMode;
  provider: string;
  model: string;
  strategy?: SttStrategy;
  durationSeconds?: number;
}

export interface SttBatchSubmitResult {
  jobId: string;
  state: SttBatchJobState;
  provider: string;
  model: string;
  modeUsed: SttMode;
}

export interface SttBatchStatusResult {
  jobId: string;
  state: SttBatchJobState;
  result?: SttTranscribeResult;
  errorMessage?: string;
  retryable?: boolean;
}

export interface SttProvider {
  readonly name: string;
  isConfigured(): boolean;
  transcribe(input: SttTranscribeInput): Promise<SttTranscribeResult>;
  transcribeShort?(input: SttTranscribeInput): Promise<SttTranscribeResult>;
  submitBatchJob?(input: SttTranscribeInput): Promise<SttBatchSubmitResult>;
  getBatchJobStatus?(
    jobId: string,
    options?: { mode?: SttMode; timeoutMs?: number }
  ): Promise<SttBatchStatusResult>;
}

export function normalizeBaseMimeType(mimeType: string): string {
  return (mimeType || "").split(";")[0].trim().toLowerCase();
}

export function isSupportedAudioMimeType(mimeType: string): boolean {
  const base = normalizeBaseMimeType(mimeType);
  return SUPPORTED_AUDIO_MIME_TYPES.has(base);
}

export function mapLanguageToSarvamRest(
  hint?: SttLanguageHint
): SegmentLanguageCode | undefined {
  if (!hint || hint === "auto") return undefined;
  return hint;
}

export function mapLanguageToSarvamBatch(
  hint?: SttLanguageHint
): SegmentLanguageCode | "unknown" {
  if (!hint || hint === "auto") return "unknown";
  return hint;
}

export function normalizeSarvamLanguageCode(raw: unknown): SegmentLanguageCode {
  if (typeof raw !== "string") return "en-IN";
  const lower = raw.toLowerCase();
  if (lower.startsWith("hi")) return "hi-IN";
  if (lower.startsWith("te")) return "te-IN";
  if (lower.startsWith("ta")) return "ta-IN";
  return "en-IN";
}

export function selectSarvamStrategy(durationSeconds?: number): SttStrategy {
  if (
    typeof durationSeconds === "number" &&
    Number.isFinite(durationSeconds) &&
    durationSeconds > REST_MAX_DURATION_SECONDS
  ) {
    return "batch";
  }
  return "rest";
}
