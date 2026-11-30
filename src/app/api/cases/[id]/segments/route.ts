import { NextResponse } from "next/server";
import {
  CaseApprovedError,
  ConsentRequiredError,
  NotFoundError,
  addTranscriptSegment,
} from "@/db/intake-repository";
import { addSegmentSchema } from "@/lib/validation/intake";

export const dynamic = "force-dynamic";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function POST(request: Request, context: RouteContext) {
  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON request body." },
      { status: 400 }
    );
  }

  const parsed = addSegmentSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error:
          parsed.error.issues[0]?.message ||
          "Invalid transcript segment payload.",
      },
      { status: 400 }
    );
  }

  try {
    const { id } = await context.params;
    const segment = addTranscriptSegment(id, parsed.data);
    return NextResponse.json({ segment }, { status: 201 });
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
    console.error("POST /api/cases/[id]/segments failed:", error);
    return NextResponse.json(
      { error: "Failed to save transcript segment." },
      { status: 500 }
    );
  }
}
