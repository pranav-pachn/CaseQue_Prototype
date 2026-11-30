import { describe, expect, it } from "vitest";
import {
  REST_MAX_DURATION_SECONDS,
  SttProviderError,
  createMockSttProvider,
  createSarvamSttProvider,
  isSupportedAudioMimeType,
  mapLanguageToSarvamBatch,
  mapLanguageToSarvamRest,
  selectSarvamStrategy,
} from "@/lib/providers/stt";

describe("SarvamSttProvider (saaras:v4)", () => {
  const sampleAudio = new Uint8Array([1, 2, 3, 4]);

  it("throws MISSING_API_KEY when SARVAM_API_KEY is absent", async () => {
    const provider = createSarvamSttProvider({ apiKey: "" });
    expect(provider.isConfigured()).toBe(false);

    await expect(
      provider.transcribe({
        audioBytes: sampleAudio,
        mimeType: "audio/webm",
      })
    ).rejects.toMatchObject({
      name: "SttProviderError",
      code: "MISSING_API_KEY",
      statusCode: 503,
      retryable: false,
    });
  });

  it("rejects empty audio payloads with INVALID_AUDIO", async () => {
    const provider = createSarvamSttProvider({ apiKey: "test-key" });

    await expect(
      provider.transcribe({
        audioBytes: new Uint8Array(),
        mimeType: "audio/webm",
      })
    ).rejects.toMatchObject({
      code: "INVALID_AUDIO",
      statusCode: 400,
    });
  });

  it("sends saaras:v4 transcribe mode with auto-detection when languageCode is auto", async () => {
    let capturedHeaders: HeadersInit | undefined;
    let capturedForm: FormData | undefined;

    const provider = createSarvamSttProvider({
      apiKey: "server-secret-key",
      fetchImpl: async (_url, init) => {
        capturedHeaders = init?.headers;
        capturedForm = init?.body as FormData;
        return new Response(
          JSON.stringify({
            transcript: "मेरा नाम Raju Verma है",
            language_code: "hi-IN",
            language_probability: 0.94,
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      },
    });

    const result = await provider.transcribe({
      audioBytes: sampleAudio,
      mimeType: "audio/webm;codecs=opus",
      mode: "transcribe",
      languageCode: "auto",
    });

    expect(capturedHeaders).toEqual({
      "api-subscription-key": "server-secret-key",
    });
    expect(capturedForm?.get("model")).toBe("saaras:v4");
    expect(capturedForm?.get("mode")).toBe("transcribe");
    expect(capturedForm?.get("language_code")).toBeNull();

    expect(result).toEqual({
      text: "मेरा नाम Raju Verma है",
      detectedLanguageCode: "hi-IN",
      confidence: 0.94,
      modeUsed: "transcribe",
      provider: "sarvam",
      model: "saaras:v4",
    });
  });

  it("supports codemix mode separately with explicit language hint", async () => {
    let capturedMode: FormDataEntryValue | null = null;
    let capturedLang: FormDataEntryValue | null = null;

    const provider = createSarvamSttProvider({
      apiKey: "server-secret-key",
      fetchImpl: async (_url, init) => {
        const body = init?.body as FormData;
        capturedMode = body.get("mode");
        capturedLang = body.get("language_code");
        return new Response(
          JSON.stringify({
            transcript: "Mesthri Venkat Rao ₹15,000 chepparu",
            language_code: "te-IN",
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      },
    });

    const result = await provider.transcribe({
      audioBytes: sampleAudio,
      mimeType: "audio/webm",
      mode: "codemix",
      languageCode: "te-IN",
    });

    expect(capturedMode).toBe("codemix");
    expect(capturedLang).toBe("te-IN");
    expect(result.modeUsed).toBe("codemix");
    expect(result.detectedLanguageCode).toBe("te-IN");
  });

  it("maps 429 rate limit, AbortError timeout, network failure, and empty transcripts cleanly", async () => {
    const rateLimited = createSarvamSttProvider({
      apiKey: "k",
      fetchImpl: async () => new Response("slow down", { status: 429 }),
    });
    await expect(
      rateLimited.transcribe({ audioBytes: sampleAudio, mimeType: "audio/webm" })
    ).rejects.toMatchObject({
      code: "RATE_LIMITED",
      statusCode: 429,
      retryable: true,
    });

    const timedOut = createSarvamSttProvider({
      apiKey: "k",
      fetchImpl: async () => {
        const err = new Error("Aborted");
        err.name = "AbortError";
        throw err;
      },
    });
    await expect(
      timedOut.transcribe({ audioBytes: sampleAudio, mimeType: "audio/webm" })
    ).rejects.toMatchObject({
      code: "TIMEOUT",
      statusCode: 504,
      retryable: true,
    });

    const netErr = createSarvamSttProvider({
      apiKey: "k",
      fetchImpl: async () => {
        throw new Error("ECONNRESET");
      },
    });
    await expect(
      netErr.transcribe({ audioBytes: sampleAudio, mimeType: "audio/webm" })
    ).rejects.toBeInstanceOf(SttProviderError);

    const emptySpeech = createSarvamSttProvider({
      apiKey: "k",
      fetchImpl: async () =>
        new Response(JSON.stringify({ transcript: "   " }), { status: 200 }),
    });
    await expect(
      emptySpeech.transcribe({ audioBytes: sampleAudio, mimeType: "audio/webm" })
    ).rejects.toMatchObject({
      code: "INVALID_AUDIO",
      statusCode: 422,
    });
  });

  it("routes <=30s to REST and >30s to Batch, validates formats/limits/auth, and maps languages", async () => {
    expect(REST_MAX_DURATION_SECONDS).toBe(30);
    expect(selectSarvamStrategy(30)).toBe("rest");
    expect(selectSarvamStrategy(30.1)).toBe("batch");
    expect(selectSarvamStrategy(95)).toBe("batch");

    expect(isSupportedAudioMimeType("audio/webm;codecs=opus")).toBe(true);
    expect(isSupportedAudioMimeType("audio/ogg")).toBe(true);
    expect(isSupportedAudioMimeType("application/octet-stream")).toBe(false);

    expect(mapLanguageToSarvamRest("auto")).toBeUndefined();
    expect(mapLanguageToSarvamRest("te-IN")).toBe("te-IN");
    expect(mapLanguageToSarvamBatch("auto")).toBe("unknown");
    expect(mapLanguageToSarvamBatch("ta-IN")).toBe("ta-IN");

    const provider = createSarvamSttProvider({
      apiKey: "secret-key-abc",
      fetchImpl: async () => new Response("Unexpected", { status: 500 }),
    });

    await expect(
      provider.submitBatchJob!({
        audioBytes: sampleAudio,
        mimeType: "video/avi",
        durationSeconds: 45,
      })
    ).rejects.toMatchObject({
      code: "UNSUPPORTED_FORMAT",
      statusCode: 415,
      retryable: false,
    });

    await expect(
      provider.submitBatchJob!({
        audioBytes: sampleAudio,
        mimeType: "audio/webm",
        durationSeconds: 190,
      })
    ).rejects.toMatchObject({
      code: "AUDIO_TOO_LONG",
      statusCode: 400,
      retryable: false,
    });

    const authFail = createSarvamSttProvider({
      apiKey: "secret-key-abc",
      fetchImpl: async () => new Response("Unauthorized", { status: 401 }),
    });
    try {
      await authFail.transcribe({ audioBytes: sampleAudio, mimeType: "audio/webm" });
      throw new Error("Expected error");
    } catch (err) {
      expect(err).toBeInstanceOf(SttProviderError);
      const sttErr = err as SttProviderError;
      expect(sttErr.code).toBe("AUTH_ERROR");
      expect(sttErr.retryable).toBe(false);
      expect(sttErr.message).not.toContain("secret-key-abc");
    }
  });

  it("executes verified Sarvam Batch API flow (init -> upload -> start -> poll -> download) and handles failure/timeout", async () => {
    const calls: string[] = [];
    let pollCount = 0;

    const batchProvider = createSarvamSttProvider({
      apiKey: "server-batch-key",
      batchPollIntervalMs: 1,
      batchWaitTimeoutMs: 200,
      fetchImpl: async (url, init) => {
        const urlStr = String(url);
        calls.push(`${init?.method ?? "GET"} ${urlStr}`);

        if (urlStr.endsWith("/speech-to-text/job/v1")) {
          const parsedBody = JSON.parse(String(init?.body)) as {
            job_parameters: { model: string; mode: string; language_code: string };
          };
          expect(parsedBody.job_parameters.model).toBe("saaras:v4");
          expect(parsedBody.job_parameters.language_code).toBe("unknown");
          return new Response(JSON.stringify({ job_id: "job-123" }), {
            status: 200,
          });
        }

        if (urlStr.endsWith("/speech-to-text/job/v1/upload-files")) {
          return new Response(
            JSON.stringify({
              upload_urls: {
                "recording.webm": {
                  file_url: "https://azure.blob.example/container/recording.webm?sas=1",
                },
              },
            }),
            { status: 200 }
          );
        }

        if (urlStr.startsWith("https://azure.blob.example/") && init?.method === "PUT") {
          expect(init?.method).toBe("PUT");
          expect((init?.headers as Record<string, string>)["x-ms-blob-type"]).toBe(
            "BlockBlob"
          );
          expect(
            (init?.headers as Record<string, string>)["api-subscription-key"]
          ).toBeUndefined();
          return new Response(null, { status: 201 });
        }

        if (urlStr.endsWith("/speech-to-text/job/v1/job-123/start")) {
          return new Response(JSON.stringify({ job_state: "Accepted" }), {
            status: 200,
          });
        }

        if (urlStr.endsWith("/speech-to-text/job/v1/job-123/status")) {
          pollCount += 1;
          if (pollCount === 1) {
            return new Response(
              JSON.stringify({ job_id: "job-123", job_state: "Running" }),
              { status: 200 }
            );
          }
          return new Response(
            JSON.stringify({
              job_id: "job-123",
              job_state: "Completed",
              job_details: [
                {
                  state: "Success",
                  outputs: [{ file_name: "0.json" }],
                },
              ],
            }),
            { status: 200 }
          );
        }

        if (urlStr.endsWith("/speech-to-text/job/v1/download-files")) {
          return new Response(
            JSON.stringify({
              download_urls: {
                "0.json": {
                  file_url: "https://azure.blob.example/container/0.json?sas=2",
                },
              },
            }),
            { status: 200 }
          );
        }

        if (urlStr.includes("/0.json")) {
          return new Response(
            JSON.stringify({
              transcript: "నా పేరు Ramesh Naik, మేస్త్రి Venkat Rao.",
              language_code: "te-IN",
              language_probability: 0.95,
            }),
            { status: 200 }
          );
        }

        return new Response("Not Found", { status: 404 });
      },
    });

    const result = await batchProvider.transcribe({
      audioBytes: sampleAudio,
      mimeType: "audio/webm",
      durationSeconds: 75,
      mode: "transcribe",
      languageCode: "auto",
    });

    expect(result).toEqual({
      text: "నా పేరు Ramesh Naik, మేస్త్రి Venkat Rao.",
      detectedLanguageCode: "te-IN",
      confidence: 0.95,
      modeUsed: "transcribe",
      provider: "sarvam",
      model: "saaras:v4",
      strategy: "batch",
      durationSeconds: 75,
    });
    expect(pollCount).toBe(2);
    expect(calls).toHaveLength(8);

    const mockProvider = createMockSttProvider({ pollsBeforeComplete: 2 });
    const sub = await mockProvider.submitBatchJob!({
      audioBytes: sampleAudio,
      mimeType: "audio/webm",
      durationSeconds: 60,
    });
    expect((await mockProvider.getBatchJobStatus!(sub.jobId)).state).toBe("Running");
    expect((await mockProvider.getBatchJobStatus!(sub.jobId)).state).toBe("Completed");

    // Failed batch job -> BATCH_FAILED
    const failedBatch = createSarvamSttProvider({
      apiKey: "server-batch-key",
      fetchImpl: async (url) => {
        const urlStr = String(url);
        if (urlStr.endsWith("/speech-to-text/job/v1")) {
          return new Response(JSON.stringify({ job_id: "job-fail" }), { status: 200 });
        }
        if (urlStr.endsWith("/upload-files")) {
          return new Response(
            JSON.stringify({
              upload_urls: { "recording.webm": { file_url: "https://put.example/up" } },
            }),
            { status: 200 }
          );
        }
        if (urlStr.startsWith("https://put.example/")) {
          return new Response(null, { status: 201 });
        }
        if (urlStr.endsWith("/start")) {
          return new Response(JSON.stringify({ job_state: "Accepted" }), { status: 200 });
        }
        return new Response(
          JSON.stringify({
            job_id: "job-fail",
            job_state: "Failed",
            error_message: "Audio could not be decoded cleanly",
          }),
          { status: 200 }
        );
      },
    });
    await expect(
      failedBatch.transcribe({
        audioBytes: sampleAudio,
        mimeType: "audio/webm",
        durationSeconds: 45,
      })
    ).rejects.toMatchObject({
      code: "BATCH_FAILED",
      retryable: true,
    });

    // Polling timeout -> BATCH_TIMEOUT
    const timeoutBatch = createSarvamSttProvider({
      apiKey: "server-batch-key",
      batchPollIntervalMs: 5,
      batchWaitTimeoutMs: 12,
      fetchImpl: async (url) => {
        const urlStr = String(url);
        if (urlStr.endsWith("/speech-to-text/job/v1")) {
          return new Response(JSON.stringify({ job_id: "job-slow" }), { status: 200 });
        }
        if (urlStr.endsWith("/upload-files")) {
          return new Response(
            JSON.stringify({
              upload_urls: { "recording.webm": { file_url: "https://put.example/up" } },
            }),
            { status: 200 }
          );
        }
        if (urlStr.startsWith("https://put.example/")) {
          return new Response(null, { status: 201 });
        }
        if (urlStr.endsWith("/start")) {
          return new Response(JSON.stringify({ job_state: "Accepted" }), { status: 200 });
        }
        return new Response(
          JSON.stringify({ job_id: "job-slow", job_state: "Running" }),
          { status: 200 }
        );
      },
    });
    await expect(
      timeoutBatch.transcribe({
        audioBytes: sampleAudio,
        mimeType: "audio/webm",
        durationSeconds: 50,
      })
    ).rejects.toMatchObject({
      code: "BATCH_TIMEOUT",
      statusCode: 504,
      retryable: true,
    });
  });
});
