import { NextResponse } from "next/server";
import {
  CaseApprovedError,
  ConsentRequiredError,
  NotFoundError,
  addTranscriptSegment,
  assertCaseReadyForCapture,
} from "@/db/intake-repository";
import {
  MAX_BATCH_AUDIO_BYTES,
  MAX_REST_AUDIO_BYTES,
  SttProviderError,
  getSttProvider,
  isSupportedAudioMimeType,
  mergeOverlappingTranscripts,
  normalizeBaseMimeType,
  selectSarvamStrategy,
} from "@/lib/providers/stt";
import { transcribeMetadataSchema } from "@/lib/validation/intake";
import { SegmentLanguageCode, getSegmentLanguageLabel } from "@/types/intake";

export const dynamic = "force-dynamic";

const MAX_CHUNKS_PER_TURN = 12;

interface RouteContext {
  params: Promise<{ id: string }>;
}

function inferMimeTypeFromFile(file: File): string {
  const declared = normalizeBaseMimeType(file.type || "");
  if (declared) return declared;
  const name = (file.name || "").toLowerCase();
  if (name.endsWith(".wav")) return "audio/wav";
  if (name.endsWith(".ogg")) return "audio/ogg";
  if (name.endsWith(".opus")) return "audio/opus";
  if (name.endsWith(".mp3")) return "audio/mpeg";
  if (name.endsWith(".m4a") || name.endsWith(".mp4")) return "audio/mp4";
  if (name.endsWith(".flac")) return "audio/flac";
  return "audio/webm";
}

function pickMajorityLanguage(
  codes: SegmentLanguageCode[]
): SegmentLanguageCode {
  if (codes.length === 0) return "en-IN";
  const counts = new Map<SegmentLanguageCode, number>();
  for (const code of codes) {
    counts.set(code, (counts.get(code) ?? 0) + 1);
  }
  let best = codes[0];
  let bestCount = 0;
  for (const [code, count] of counts.entries()) {
    if (count > bestCount) {
      best = code;
      bestCount = count;
    }
  }
  return best;
}

export async function POST(request: Request, context: RouteContext) {
  const { id } = await context.params;

  try {
    assertCaseReadyForCapture(id);
  } catch (error) {
    if (error instanceof NotFoundError) {
      return NextResponse.json({ error: error.message }, { status: 404 });
    }
    if (error instanceof CaseApprovedError) {
      return NextResponse.json({ error: error.message }, { status: 409 });
    }
    if (error instanceof ConsentRequiredError) {
      return NextResponse.json({ error: error.message }, { status: 403 });
    }
    return NextResponse.json(
      { error: "Failed to verify case state before transcription." },
      { status: 500 }
    );
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json(
      { error: "Expected multipart/form-data with audio file." },
      { status: 400 }
    );
  }

  const chunkEntries = formData
    .getAll("chunks")
    .filter((item): item is File => item instanceof File);
  const singleEntry = formData.get("audio");

  const audioFiles: File[] =
    chunkEntries.length > 0
      ? chunkEntries
      : singleEntry instanceof File
      ? [singleEntry]
      : [];

  if (audioFiles.length === 0) {
    return NextResponse.json(
      {
        error: "Missing audio file in form field 'audio'.",
        code: "INVALID_AUDIO",
        retryable: false,
        fallbackAvailable: true,
      },
      { status: 400 }
    );
  }

  if (audioFiles.length > MAX_CHUNKS_PER_TURN) {
    return NextResponse.json(
      {
        error: `Audio exceeds maximum of ${MAX_CHUNKS_PER_TURN} segments per turn.`,
        code: "INVALID_AUDIO",
        retryable: false,
        fallbackAvailable: true,
      },
      { status: 400 }
    );
  }

  const parsedMeta = transcribeMetadataSchema.safeParse({
    speaker: formData.get("speaker") ?? undefined,
    mode: formData.get("mode") ?? undefined,
    languageCode: formData.get("languageCode") ?? undefined,
    durationSeconds: formData.get("durationSeconds") ?? undefined,
    previewOnly: formData.get("previewOnly") ?? undefined,
    asyncBatch: formData.get("asyncBatch") ?? undefined,
  });

  if (!parsedMeta.success) {
    const issueMsg =
      parsedMeta.error.issues[0]?.message || "Invalid transcription parameters.";
    const isDurationError = issueMsg.includes("3-minute");
    return NextResponse.json(
      {
        error: issueMsg,
        code: isDurationError ? "AUDIO_TOO_LONG" : "INVALID_AUDIO",
        retryable: false,
        fallbackAvailable: true,
      },
      { status: 400 }
    );
  }

  const provider = getSttProvider();
  if (!provider.isConfigured()) {
    return NextResponse.json(
      {
        error:
          "Speech-to-text key (SARVAM_API_KEY) is not configured on the server. Use manual transcript entry or configure the key.",
        code: "MISSING_API_KEY",
        retryable: false,
        fallbackAvailable: true,
      },
      { status: 503 }
    );
  }

  const primaryStrategy = selectSarvamStrategy(parsedMeta.data.durationSeconds);
  const maxBytesPerFile =
    primaryStrategy === "batch" ? MAX_BATCH_AUDIO_BYTES : MAX_REST_AUDIO_BYTES;

  for (const file of audioFiles) {
    if (file.size === 0) {
      return NextResponse.json(
        {
          error: "Audio recording is empty. Record again or enter text manually.",
          code: "INVALID_AUDIO",
          retryable: false,
          fallbackAvailable: true,
        },
        { status: 400 }
      );
    }

    const mime = inferMimeTypeFromFile(file);
    if (!isSupportedAudioMimeType(mime)) {
      return NextResponse.json(
        {
          error: `Unsupported audio format "${mime}". Record in WebM, OGG, WAV, MP3, or M4A, or enter text manually.`,
          code: "UNSUPPORTED_FORMAT",
          retryable: false,
          fallbackAvailable: true,
        },
        { status: 415 }
      );
    }

    if (file.size > maxBytesPerFile) {
      const mbLimit = Math.round(maxBytesPerFile / (1024 * 1024));
      return NextResponse.json(
        {
          error: `Audio file exceeds the ${mbLimit} MB upload limit.`,
          code: "INVALID_AUDIO",
          retryable: false,
          fallbackAvailable: true,
        },
        { status: 400 }
      );
    }
  }

  try {
    // Long single recording (>30s) -> Asynchronous Sarvam Batch API when supported & requested
    if (
      audioFiles.length === 1 &&
      primaryStrategy === "batch" &&
      parsedMeta.data.asyncBatch &&
      provider.submitBatchJob
    ) {
      const file = audioFiles[0];
      const audioBytes = new Uint8Array(await file.arrayBuffer());
      const mimeType = inferMimeTypeFromFile(file);

      const job = await provider.submitBatchJob({
        audioBytes,
        mimeType,
        filename: file.name || "recording.webm",
        mode: parsedMeta.data.mode,
        languageCode: parsedMeta.data.languageCode,
        durationSeconds: parsedMeta.data.durationSeconds,
      });

      return NextResponse.json(
        {
          segment: null,
          job: {
            jobId: job.jobId,
            state: job.state,
          },
          stt: {
            provider: job.provider,
            model: job.model,
            modeUsed: job.modeUsed,
            strategy: "batch" as const,
            chunkCount: 1,
          },
        },
        { status: 202 }
      );
    }

    // Legacy / multi-part chunked path OR synchronous single REST / wait-for-batch path
    const strategy: "single" | "chunked" | "batch" =
      audioFiles.length > 1
        ? "chunked"
        : primaryStrategy === "batch"
        ? "batch"
        : "single";

    const chunkTexts: string[] = [];
    const chunkLanguages: SegmentLanguageCode[] = [];
    const chunkConfidences: number[] = [];
    let providerName = provider.name;
    let modelName = "saaras:v4";
    let modeUsed = parsedMeta.data.mode;

    for (let i = 0; i < audioFiles.length; i += 1) {
      const file = audioFiles[i];
      const audioBytes = new Uint8Array(await file.arrayBuffer());
      const mimeType = inferMimeTypeFromFile(file);

      const sttResult =
        audioFiles.length === 1 &&
        primaryStrategy === "rest" &&
        provider.transcribeShort
          ? await provider.transcribeShort({
              audioBytes,
              mimeType,
              filename: file.name || "recording.webm",
              mode: parsedMeta.data.mode,
              languageCode: parsedMeta.data.languageCode,
              durationSeconds: parsedMeta.data.durationSeconds,
            })
          : await provider.transcribe({
              audioBytes,
              mimeType,
              filename: file.name || `clip-${i + 1}.webm`,
              mode: parsedMeta.data.mode,
              languageCode: parsedMeta.data.languageCode,
              durationSeconds:
                audioFiles.length === 1
                  ? parsedMeta.data.durationSeconds
                  : undefined,
            });

      chunkTexts.push(sttResult.text);
      chunkLanguages.push(sttResult.detectedLanguageCode);
      chunkConfidences.push(sttResult.confidence);
      providerName = sttResult.provider;
      modelName = sttResult.model;
      modeUsed = sttResult.modeUsed;
    }

    const mergedText =
      audioFiles.length === 1
        ? chunkTexts[0]
        : mergeOverlappingTranscripts(chunkTexts);
    const detectedLanguageCode = pickMajorityLanguage(chunkLanguages);
    const avgConfidence =
      chunkConfidences.reduce((sum, val) => sum + val, 0) /
      Math.max(1, chunkConfidences.length);

    const sttMeta = {
      provider: providerName,
      model: modelName,
      modeUsed,
      strategy,
      chunkCount: audioFiles.length,
      detectedLanguageCode,
      confidence: avgConfidence,
    };

    if (parsedMeta.data.previewOnly) {
      return NextResponse.json(
        {
          segment: null,
          preview: {
            text: mergedText,
            speaker: parsedMeta.data.speaker,
            languageCode: detectedLanguageCode,
            languageLabel: getSegmentLanguageLabel(detectedLanguageCode),
            confidence: avgConfidence,
          },
          stt: sttMeta,
        },
        { status: 200 }
      );
    }

    const segment = addTranscriptSegment(id, {
      speaker: parsedMeta.data.speaker,
      languageCode: detectedLanguageCode,
      text: mergedText,
      confidence: avgConfidence,
      sourceType: "stt",
      auditAction: "transcribe",
      auditSummary: `Transcribed ${parsedMeta.data.speaker} speech via ${providerName} (${modelName}, mode=${modeUsed}, strategy=${strategy}, lang=${detectedLanguageCode})`,
    });

    return NextResponse.json(
      {
        segment,
        stt: sttMeta,
      },
      { status: 201 }
    );
  } catch (error) {
    if (error instanceof SttProviderError) {
      return NextResponse.json(
        {
          error: error.message,
          code: error.code,
          retryable: error.retryable,
          fallbackAvailable: true,
        },
        { status: error.statusCode }
      );
    }
    if (error instanceof NotFoundError) {
      return NextResponse.json({ error: error.message }, { status: 404 });
    }
    if (error instanceof CaseApprovedError) {
      return NextResponse.json({ error: error.message }, { status: 409 });
    }
    if (error instanceof ConsentRequiredError) {
      return NextResponse.json({ error: error.message }, { status: 403 });
    }

    return NextResponse.json(
      {
        error:
          "Unexpected transcription failure. Your case is safe; retry or use manual text entry.",
        code: "PROVIDER_ERROR",
        retryable: true,
        fallbackAvailable: true,
      },
      { status: 502 }
    );
  }
}
