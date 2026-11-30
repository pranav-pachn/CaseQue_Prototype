import { NextResponse } from "next/server";
import {
  CaseApprovedError,
  ConsentRequiredError,
  NotFoundError,
  deleteTranscriptSegment,
  updateTranscriptSegment,
} from "@/db/intake-repository";
import { updateSegmentSchema } from "@/lib/validation/intake";

export const dynamic = "force-dynamic";

interface RouteContext {
  params: Promise<{ id: string; segmentId: string }>;
}

export async function PATCH(request: Request, context: RouteContext) {
  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON request body." },
      { status: 400 }
    );
  }

  const parsed = updateSegmentSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error:
          parsed.error.issues[0]?.message ||
          "Invalid transcript segment update.",
      },
      { status: 400 }
    );
  }

  try {
    const { id, segmentId } = await context.params;
    const segment = updateTranscriptSegment(id, segmentId, parsed.data.text);
    return NextResponse.json({ segment });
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
    console.error("PATCH /api/cases/[id]/segments/[segmentId] failed:", error);
    return NextResponse.json(
      { error: "Failed to update transcript segment." },
      { status: 500 }
    );
  }
}

export async function DELETE(_request: Request, context: RouteContext) {
  try {
    const { id, segmentId } = await context.params;
    const deleted = deleteTranscriptSegment(id, segmentId);
    if (!deleted) {
      return NextResponse.json(
        { error: "Transcript segment not found." },
        { status: 404 }
      );
    }
    return NextResponse.json({ deleted: true, id: segmentId });
  } catch (error) {
    if (error instanceof CaseApprovedError) {
      return NextResponse.json({ error: error.message }, { status: 409 });
    }
    console.error("DELETE /api/cases/[id]/segments/[segmentId] failed:", error);
    return NextResponse.json(
      { error: "Failed to delete transcript segment." },
      { status: 500 }
    );
  }
}
