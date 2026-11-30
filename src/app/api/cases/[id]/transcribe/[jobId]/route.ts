import { NextResponse } from "next/server";
import {
  CaseApprovedError,
  ConsentRequiredError,
  NotFoundError,
  addTranscriptSegment,
  assertCaseReadyForCapture,
} from "@/db/intake-repository";
import { SttProviderError, getSttProvider } from "@/lib/providers/stt";
import { sttModeSchema, speakerRoleSchema } from "@/lib/validation/intake";
import { getSegmentLanguageLabel } from "@/types/intake";

export const dynamic = "force-dynamic";

interface RouteContext {
  params: Promise<{ id: string; jobId: string }>;
}

export async function GET(request: Request, context: RouteContext) {
  const { id, jobId } = await context.params;

  if (!jobId || !jobId.trim()) {
    return NextResponse.json(
      {
        error: "Missing batch job ID.",
        code: "INVALID_AUDIO",
        retryable: false,
        fallbackAvailable: true,
      },
      { status: 400 }
    );
  }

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
      { error: "Failed to verify case state before polling transcription." },
      { status: 500 }
    );
  }

  const url = new URL(request.url);
  const modeParsed = sttModeSchema.safeParse(
    url.searchParams.get("mode") ?? "transcribe"
  );
  const speakerParsed = speakerRoleSchema.safeParse(
    url.searchParams.get("speaker") ?? "caller"
  );
  const previewOnly = url.searchParams.get("previewOnly") !== "false";

  const mode = modeParsed.success ? modeParsed.data : "transcribe";
  const speaker = speakerParsed.success ? speakerParsed.data : "caller";

  const provider = getSttProvider();
  if (!provider.isConfigured()) {
    return NextResponse.json(
      {
        error:
          "Speech-to-text key (SARVAM_API_KEY) is not configured on the server.",
        code: "MISSING_API_KEY",
        retryable: false,
        fallbackAvailable: true,
      },
      { status: 503 }
    );
  }

  if (!provider.getBatchJobStatus) {
    return NextResponse.json(
      {
        error: "Active STT provider does not support batch status polling.",
        code: "PROVIDER_ERROR",
        retryable: false,
        fallbackAvailable: true,
      },
      { status: 501 }
    );
  }

  try {
    const status = await provider.getBatchJobStatus(jobId.trim(), { mode });

    if (
      status.state === "Accepted" ||
      status.state === "Pending" ||
      status.state === "Running"
    ) {
      return NextResponse.json(
        {
          status: status.state,
          job: {
            jobId: status.jobId,
            state: status.state,
          },
        },
        { status: 200 }
      );
    }

    if (status.state === "Failed" || !status.result) {
      return NextResponse.json(
        {
          status: "Failed",
          error:
            status.errorMessage ||
            "Batch transcription job failed. Retry or use manual transcript entry.",
          code: "BATCH_FAILED",
          retryable: status.retryable ?? true,
          fallbackAvailable: true,
          job: {
            jobId: status.jobId,
            state: "Failed",
          },
        },
        { status: 200 }
      );
    }

    const res = status.result;
    const sttMeta = {
      provider: res.provider,
      model: res.model,
      modeUsed: res.modeUsed,
      strategy: "batch" as const,
      chunkCount: 1,
      detectedLanguageCode: res.detectedLanguageCode,
      confidence: res.confidence,
    };

    if (previewOnly) {
      return NextResponse.json(
        {
          status: "Completed",
          segment: null,
          preview: {
            text: res.text,
            speaker,
            languageCode: res.detectedLanguageCode,
            languageLabel: getSegmentLanguageLabel(res.detectedLanguageCode),
            confidence: res.confidence,
          },
          stt: sttMeta,
        },
        { status: 200 }
      );
    }

    const segment = addTranscriptSegment(id, {
      speaker,
      languageCode: res.detectedLanguageCode,
      text: res.text,
      confidence: res.confidence,
      sourceType: "stt",
      auditAction: "transcribe",
      auditSummary: `Transcribed ${speaker} speech via ${res.provider} batch (${res.model}, mode=${res.modeUsed}, lang=${res.detectedLanguageCode})`,
    });

    return NextResponse.json(
      {
        status: "Completed",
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

    return NextResponse.json(
      {
        error:
          "Failed to poll batch transcription job. Retry or enter text manually.",
        code: "PROVIDER_ERROR",
        retryable: true,
        fallbackAvailable: true,
      },
      { status: 502 }
    );
  }
}
