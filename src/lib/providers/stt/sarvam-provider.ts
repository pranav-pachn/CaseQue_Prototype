import { SttProviderError } from "./errors";
import {
  MAX_BATCH_AUDIO_BYTES,
  MAX_REST_AUDIO_BYTES,
  REST_MAX_DURATION_SECONDS,
  SERVER_MAX_DURATION_SECONDS,
  SttBatchJobState,
  SttBatchStatusResult,
  SttBatchSubmitResult,
  SttMode,
  SttProvider,
  SttTranscribeInput,
  SttTranscribeResult,
  isSupportedAudioMimeType,
  mapLanguageToSarvamBatch,
  mapLanguageToSarvamRest,
  normalizeBaseMimeType,
  normalizeSarvamLanguageCode,
  selectSarvamStrategy,
} from "./types";

const SARVAM_BASE_URL = "https://api.sarvam.ai";
const SARVAM_REST_ENDPOINT = `${SARVAM_BASE_URL}/speech-to-text`;
const SARVAM_BATCH_BASE = `${SARVAM_BASE_URL}/speech-to-text/job/v1`;
const SARVAM_MODEL = "saaras:v4";

const DEFAULT_REST_TIMEOUT_MS = 25_000;
const DEFAULT_BATCH_REQUEST_TIMEOUT_MS = 25_000;
const DEFAULT_BATCH_WAIT_TIMEOUT_MS = 90_000;
const DEFAULT_BATCH_POLL_INTERVAL_MS = 2_000;

function inferAudioFilename(mimeType: string, fallback?: string): string {
  if (fallback && fallback.trim()) {
    return fallback.trim().replace(/[^a-zA-Z0-9._-]/g, "_");
  }
  if (mimeType.includes("wav")) return "recording.wav";
  if (mimeType.includes("ogg")) return "recording.ogg";
  if (mimeType.includes("opus")) return "recording.opus";
  if (mimeType.includes("mp4") || mimeType.includes("m4a")) {
    return "recording.m4a";
  }
  if (mimeType.includes("mpeg") || mimeType.includes("mp3")) {
    return "recording.mp3";
  }
  if (mimeType.includes("aac")) return "recording.aac";
  if (mimeType.includes("flac")) return "recording.flac";
  return "recording.webm";
}

function normalizeBatchState(raw: unknown): SttBatchJobState {
  if (typeof raw !== "string") return "Pending";
  const lower = raw.toLowerCase();
  if (lower === "accepted") return "Accepted";
  if (lower === "pending") return "Pending";
  if (lower === "running") return "Running";
  if (lower === "completed" || lower === "partiallycompleted") return "Completed";
  if (lower === "failed") return "Failed";
  return "Pending";
}

function validateAudioInput(
  input: SttTranscribeInput,
  maxBytes: number,
  enforceMaxDuration = true
): { mimeType: string; filename: string; mode: SttMode } {
  if (!input.audioBytes || input.audioBytes.byteLength === 0) {
    throw new SttProviderError(
      "INVALID_AUDIO",
      400,
      "Audio recording is empty. Please record again or type the transcript manually.",
      false
    );
  }

  const mimeType = normalizeBaseMimeType(input.mimeType || "audio/webm");
  if (!isSupportedAudioMimeType(mimeType)) {
    throw new SttProviderError(
      "UNSUPPORTED_FORMAT",
      415,
      `Unsupported audio format "${mimeType || "unknown"}". Record in WebM, OGG, WAV, MP3, or M4A, or enter the transcript manually.`,
      false
    );
  }

  if (input.audioBytes.byteLength > maxBytes) {
    const maxMb = Math.round(maxBytes / (1024 * 1024));
    throw new SttProviderError(
      "INVALID_AUDIO",
      400,
      `Audio payload exceeds the ${maxMb} MB limit. Record a shorter segment or enter text manually.`,
      false
    );
  }

  if (
    enforceMaxDuration &&
    typeof input.durationSeconds === "number" &&
    Number.isFinite(input.durationSeconds)
  ) {
    if (input.durationSeconds <= 0) {
      throw new SttProviderError(
        "INVALID_AUDIO",
        400,
        "Recording duration must be greater than zero.",
        false
      );
    }
    if (input.durationSeconds > SERVER_MAX_DURATION_SECONDS) {
      throw new SttProviderError(
        "AUDIO_TOO_LONG",
        400,
        "Recording exceeds the 3-minute per-segment limit. Stop earlier for long explanations or record in separate segments.",
        false
      );
    }
  }

  const mode: SttMode = input.mode === "codemix" ? "codemix" : "transcribe";
  const filename = inferAudioFilename(mimeType, input.filename);
  return { mimeType, filename, mode };
}

function mapHttpError(status: number, contextLabel: string): SttProviderError {
  if (status === 401 || status === 403) {
    return new SttProviderError(
      "AUTH_ERROR",
      502,
      "Speech service authentication failed. Check server SARVAM_API_KEY or use manual entry.",
      false
    );
  }
  if (status === 429) {
    return new SttProviderError(
      "RATE_LIMITED",
      429,
      "Speech-to-text rate limit reached. Please wait a moment and retry, or use manual entry.",
      true
    );
  }
  if (status === 400 || status === 415 || status === 422) {
    return new SttProviderError(
      "INVALID_AUDIO",
      400,
      `${contextLabel} was rejected by the speech service (${status}). Try another recording or manual entry.`,
      false
    );
  }
  return new SttProviderError(
    "PROVIDER_ERROR",
    502,
    `${contextLabel} failed with provider status ${status}. Retry or continue with manual entry.`,
    true
  );
}

async function fetchWithTimeout(
  fetchImpl: typeof fetch,
  url: string,
  init: RequestInit,
  timeoutMs: number,
  timeoutMessage: string
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetchImpl(url, {
      ...init,
      signal: controller.signal,
    });
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") {
      throw new SttProviderError("TIMEOUT", 504, timeoutMessage, true);
    }
    throw new SttProviderError(
      "NETWORK_ERROR",
      502,
      "Could not reach Sarvam speech-to-text service. Check network connectivity or enter text manually.",
      true
    );
  } finally {
    clearTimeout(timer);
  }
}

function parseSarvamTranscriptPayload(
  raw: unknown,
  modeUsed: SttMode,
  strategy: "rest" | "batch",
  durationSeconds?: number
): SttTranscribeResult {
  if (!raw || typeof raw !== "object") {
    throw new SttProviderError(
      "INVALID_RESPONSE",
      502,
      "Speech service returned an invalid transcript payload.",
      true
    );
  }
  const data = raw as {
    transcript?: unknown;
    language_code?: unknown;
    language_probability?: unknown;
  };
  const transcript =
    typeof data.transcript === "string" ? data.transcript.trim() : "";

  if (!transcript) {
    throw new SttProviderError(
      "INVALID_AUDIO",
      422,
      "No speech was detected in the recording. Please retry closer to the mic or type the transcript manually.",
      true
    );
  }

  const prob =
    typeof data.language_probability === "number" &&
    Number.isFinite(data.language_probability)
      ? Math.min(1, Math.max(0.4, data.language_probability))
      : 0.9;

  return {
    text: transcript,
    detectedLanguageCode: normalizeSarvamLanguageCode(data.language_code),
    confidence: prob,
    modeUsed,
    provider: "sarvam",
    model: SARVAM_MODEL,
    ...(strategy === "batch" ? { strategy: "batch" as const } : {}),
    ...(durationSeconds !== undefined ? { durationSeconds } : {}),
  };
}

export interface SarvamAdapterOptions {
  apiKey?: string;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
  batchPollIntervalMs?: number;
  batchWaitTimeoutMs?: number;
}

export function createSarvamSttProvider(
  options: SarvamAdapterOptions = {}
): SttProvider {
  const getKey = () =>
    (options.apiKey !== undefined
      ? options.apiKey
      : process.env.SARVAM_API_KEY || ""
    ).trim();

  const fetchImpl = options.fetchImpl ?? fetch;

  const requireApiKey = (): string => {
    const apiKey = getKey();
    if (!apiKey) {
      throw new SttProviderError(
        "MISSING_API_KEY",
        503,
        "Speech-to-text key (SARVAM_API_KEY) is not configured on the server. Use manual transcript entry or configure the key.",
        false
      );
    }
    return apiKey;
  };

  const transcribeShort = async (
    input: SttTranscribeInput
  ): Promise<SttTranscribeResult> => {
    const apiKey = requireApiKey();
    const { mimeType, filename, mode } = validateAudioInput(
      input,
      MAX_REST_AUDIO_BYTES,
      false
    );

    if (
      typeof input.durationSeconds === "number" &&
      input.durationSeconds > REST_MAX_DURATION_SECONDS
    ) {
      throw new SttProviderError(
        "AUDIO_TOO_LONG",
        400,
        "Recordings longer than 30 seconds require asynchronous batch transcription.",
        false
      );
    }

    const copyBytes = new Uint8Array(input.audioBytes.byteLength);
    copyBytes.set(input.audioBytes);
    const blob = new Blob([copyBytes.buffer], { type: mimeType });

    const form = new FormData();
    form.append("file", blob, filename);
    form.append("model", SARVAM_MODEL);
    form.append("mode", mode);
    const mappedLang = mapLanguageToSarvamRest(input.languageCode);
    if (mappedLang) {
      form.append("language_code", mappedLang);
    }

    const timeoutMs =
      input.timeoutMs ?? options.timeoutMs ?? DEFAULT_REST_TIMEOUT_MS;

    const res = await fetchWithTimeout(
      fetchImpl,
      SARVAM_REST_ENDPOINT,
      {
        method: "POST",
        headers: {
          "api-subscription-key": apiKey,
        },
        body: form,
      },
      timeoutMs,
      "Speech transcription timed out. You can retry or enter the transcript manually."
    );

    if (!res.ok) {
      throw mapHttpError(res.status, "Speech transcription");
    }

    let json: unknown;
    try {
      json = await res.json();
    } catch {
      throw new SttProviderError(
        "INVALID_RESPONSE",
        502,
        "Speech service returned malformed JSON.",
        true
      );
    }

    return parseSarvamTranscriptPayload(
      json,
      mode,
      "rest",
      input.durationSeconds
    );
  };

  const submitBatchJob = async (
    input: SttTranscribeInput
  ): Promise<SttBatchSubmitResult> => {
    const apiKey = requireApiKey();
    const { mimeType, filename, mode } = validateAudioInput(
      input,
      MAX_BATCH_AUDIO_BYTES,
      true
    );

    const timeoutMs =
      input.timeoutMs ?? options.timeoutMs ?? DEFAULT_BATCH_REQUEST_TIMEOUT_MS;

    // 1. Initialize batch job
    const initRes = await fetchWithTimeout(
      fetchImpl,
      SARVAM_BATCH_BASE,
      {
        method: "POST",
        headers: {
          "api-subscription-key": apiKey,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          job_parameters: {
            model: SARVAM_MODEL,
            mode,
            language_code: mapLanguageToSarvamBatch(input.languageCode),
            with_diarization: false,
            with_timestamps: false,
          },
        }),
      },
      timeoutMs,
      "Timed out while starting Sarvam batch transcription job."
    );

    if (!initRes.ok) {
      throw mapHttpError(initRes.status, "Batch job creation");
    }

    let initJson: { job_id?: unknown };
    try {
      initJson = (await initRes.json()) as { job_id?: unknown };
    } catch {
      throw new SttProviderError(
        "INVALID_RESPONSE",
        502,
        "Invalid JSON returned while creating batch transcription job.",
        true
      );
    }

    const jobId =
      typeof initJson.job_id === "string" ? initJson.job_id.trim() : "";
    if (!jobId) {
      throw new SttProviderError(
        "INVALID_RESPONSE",
        502,
        "Speech batch service did not return a job identifier.",
        true
      );
    }

    // 2. Request presigned upload URL
    const uploadLinksRes = await fetchWithTimeout(
      fetchImpl,
      `${SARVAM_BATCH_BASE}/upload-files`,
      {
        method: "POST",
        headers: {
          "api-subscription-key": apiKey,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          job_id: jobId,
          files: [filename],
        }),
      },
      timeoutMs,
      "Timed out while requesting batch audio upload link."
    );

    if (!uploadLinksRes.ok) {
      throw mapHttpError(uploadLinksRes.status, "Batch upload link request");
    }

    let uploadLinksJson: {
      upload_urls?: Record<string, { file_url?: unknown }>;
    };
    try {
      uploadLinksJson =
        (await uploadLinksRes.json()) as typeof uploadLinksJson;
    } catch {
      throw new SttProviderError(
        "INVALID_RESPONSE",
        502,
        "Malformed upload link payload from Sarvam batch service.",
        true
      );
    }

    const uploadUrl = uploadLinksJson.upload_urls?.[filename]?.file_url;
    if (typeof uploadUrl !== "string" || !uploadUrl) {
      throw new SttProviderError(
        "INVALID_RESPONSE",
        502,
        "Sarvam batch service did not provide an upload URL for the recording.",
        true
      );
    }

    // 3. Upload original audio to Azure Blob SAS URL
    const copyBytes = new Uint8Array(input.audioBytes.byteLength);
    copyBytes.set(input.audioBytes);
    const putRes = await fetchWithTimeout(
      fetchImpl,
      uploadUrl,
      {
        method: "PUT",
        headers: {
          "x-ms-blob-type": "BlockBlob",
          "Content-Type": mimeType,
        },
        body: new Blob([copyBytes.buffer], { type: mimeType }),
      },
      timeoutMs,
      "Timed out while uploading recording for batch transcription."
    );

    if (!putRes.ok) {
      throw new SttProviderError(
        "PROVIDER_ERROR",
        502,
        `Audio upload to transcription storage failed (${putRes.status}). Please retry or type manually.`,
        true
      );
    }

    // 4. Start job processing
    const startRes = await fetchWithTimeout(
      fetchImpl,
      `${SARVAM_BATCH_BASE}/${encodeURIComponent(jobId)}/start`,
      {
        method: "POST",
        headers: {
          "api-subscription-key": apiKey,
        },
      },
      timeoutMs,
      "Timed out while starting batch transcription."
    );

    if (!startRes.ok) {
      throw mapHttpError(startRes.status, "Batch job start");
    }

    let startJson: { job_state?: unknown } = {};
    try {
      startJson = (await startRes.json()) as { job_state?: unknown };
    } catch {
      // Some 200 responses may have empty body; default state is Accepted
    }

    return {
      jobId,
      state: startJson.job_state
        ? normalizeBatchState(startJson.job_state)
        : "Accepted",
      provider: "sarvam",
      model: SARVAM_MODEL,
      modeUsed: mode,
    };
  };

  const getBatchJobStatus = async (
    jobId: string,
    pollOptions: { mode?: SttMode; timeoutMs?: number } = {}
  ): Promise<SttBatchStatusResult> => {
    const apiKey = requireApiKey();
    const timeoutMs =
      pollOptions.timeoutMs ??
      options.timeoutMs ??
      DEFAULT_BATCH_REQUEST_TIMEOUT_MS;
    const mode: SttMode =
      pollOptions.mode === "codemix" ? "codemix" : "transcribe";

    const statusRes = await fetchWithTimeout(
      fetchImpl,
      `${SARVAM_BATCH_BASE}/${encodeURIComponent(jobId)}/status`,
      {
        method: "GET",
        headers: {
          "api-subscription-key": apiKey,
        },
      },
      timeoutMs,
      "Timed out while checking batch transcription status."
    );

    if (!statusRes.ok) {
      throw mapHttpError(statusRes.status, "Batch status check");
    }

    let statusJson: {
      job_state?: unknown;
      error_message?: unknown;
      job_details?: Array<{
        state?: unknown;
        error_message?: unknown;
        outputs?: Array<{ file_name?: unknown }>;
      }>;
    };
    try {
      statusJson = (await statusRes.json()) as typeof statusJson;
    } catch {
      throw new SttProviderError(
        "INVALID_RESPONSE",
        502,
        "Malformed JSON returned from batch status endpoint.",
        true
      );
    }

    const state = normalizeBatchState(statusJson.job_state);

    if (state === "Accepted" || state === "Pending" || state === "Running") {
      return { jobId, state };
    }

    if (state === "Failed") {
      const detailErr = statusJson.job_details?.[0]?.error_message;
      const rawMsg =
        typeof statusJson.error_message === "string" &&
        statusJson.error_message.trim()
          ? statusJson.error_message.trim()
          : typeof detailErr === "string" && detailErr.trim()
          ? detailErr.trim()
          : "Batch transcription job failed. Retry or enter text manually.";
      return {
        jobId,
        state: "Failed",
        errorMessage: rawMsg.slice(0, 180),
        retryable: true,
      };
    }

    // Completed: locate successful output filename
    const detail = statusJson.job_details?.find(
      (d) =>
        d.state === "Success" &&
        Array.isArray(d.outputs) &&
        d.outputs.length > 0 &&
        typeof d.outputs[0]?.file_name === "string"
    );
    const outputFileName = detail?.outputs?.[0]?.file_name;

    if (typeof outputFileName !== "string" || !outputFileName) {
      const failedDetail = statusJson.job_details?.find(
        (d) => typeof d.error_message === "string" && d.error_message.trim()
      );
      if (failedDetail?.error_message) {
        return {
          jobId,
          state: "Failed",
          errorMessage: String(failedDetail.error_message).slice(0, 180),
          retryable: true,
        };
      }
      throw new SttProviderError(
        "INVALID_RESPONSE",
        502,
        "Completed batch job had no transcription output file.",
        true
      );
    }

    // Request presigned download link (POST only per Sarvam docs)
    const downloadLinksRes = await fetchWithTimeout(
      fetchImpl,
      `${SARVAM_BATCH_BASE}/download-files`,
      {
        method: "POST",
        headers: {
          "api-subscription-key": apiKey,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          job_id: jobId,
          files: [outputFileName],
        }),
      },
      timeoutMs,
      "Timed out while requesting completed batch transcript URL."
    );

    if (!downloadLinksRes.ok) {
      throw mapHttpError(downloadLinksRes.status, "Batch download link request");
    }

    let downloadLinksJson: {
      download_urls?: Record<string, { file_url?: unknown }>;
    };
    try {
      downloadLinksJson =
        (await downloadLinksRes.json()) as typeof downloadLinksJson;
    } catch {
      throw new SttProviderError(
        "INVALID_RESPONSE",
        502,
        "Malformed download link response from batch service.",
        true
      );
    }

    const downloadUrl = downloadLinksJson.download_urls?.[outputFileName]?.file_url;
    if (typeof downloadUrl !== "string" || !downloadUrl) {
      throw new SttProviderError(
        "INVALID_RESPONSE",
        502,
        "Sarvam batch service did not provide a download URL for output file.",
        true
      );
    }

    const outputRes = await fetchWithTimeout(
      fetchImpl,
      downloadUrl,
      { method: "GET" },
      timeoutMs,
      "Timed out while downloading completed batch transcript."
    );

    if (!outputRes.ok) {
      throw new SttProviderError(
        "PROVIDER_ERROR",
        502,
        `Failed to download batch transcript output (${outputRes.status}). Retry or use manual entry.`,
        true
      );
    }

    let outputJson: unknown;
    try {
      outputJson = await outputRes.json();
    } catch {
      throw new SttProviderError(
        "INVALID_RESPONSE",
        502,
        "Downloaded batch transcript output was malformed JSON.",
        true
      );
    }

    return {
      jobId,
      state: "Completed",
      result: parseSarvamTranscriptPayload(outputJson, mode, "batch"),
    };
  };

  return {
    name: "sarvam",

    isConfigured(): boolean {
      return Boolean(getKey());
    },

    transcribeShort,
    submitBatchJob,
    getBatchJobStatus,

    async transcribe(input: SttTranscribeInput): Promise<SttTranscribeResult> {
      const strategy = selectSarvamStrategy(input.durationSeconds);
      if (strategy === "rest") {
        return transcribeShort(input);
      }

      const submission = await submitBatchJob(input);
      const waitTimeoutMs =
        options.batchWaitTimeoutMs ?? DEFAULT_BATCH_WAIT_TIMEOUT_MS;
      const pollIntervalMs =
        options.batchPollIntervalMs ?? DEFAULT_BATCH_POLL_INTERVAL_MS;
      const deadline = Date.now() + waitTimeoutMs;

      while (Date.now() <= deadline) {
        const status = await getBatchJobStatus(submission.jobId, {
          mode: submission.modeUsed,
          timeoutMs: input.timeoutMs,
        });
        if (status.state === "Completed" && status.result) {
          return {
            ...status.result,
            durationSeconds: input.durationSeconds,
          };
        }
        if (status.state === "Failed") {
          throw new SttProviderError(
            "BATCH_FAILED",
            502,
            status.errorMessage ||
              "Batch transcription failed. Retry or use manual transcript entry.",
            true
          );
        }
        await new Promise((resolve) => setTimeout(resolve, pollIntervalMs));
      }

      throw new SttProviderError(
        "BATCH_TIMEOUT",
        504,
        "Batch transcription did not finish in time. You can retry or enter the transcript manually.",
        true
      );
    },
  };
}
