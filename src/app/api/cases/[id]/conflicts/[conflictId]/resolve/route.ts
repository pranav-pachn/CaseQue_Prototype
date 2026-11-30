import { NextResponse } from "next/server";
import {
  CaseApprovedError,
  NotFoundError,
  resolveCaseConflict,
} from "@/db/intake-repository";
import { resolveConflictSchema } from "@/lib/validation/intake";

export const dynamic = "force-dynamic";

interface RouteContext {
  params: Promise<{ id: string; conflictId: string }>;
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

  const parsed = resolveConflictSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error:
          parsed.error.issues[0]?.message ||
          "Resolved value and reason are required.",
      },
      { status: 400 }
    );
  }

  try {
    const { id, conflictId } = await context.params;
    const updatedCase = resolveCaseConflict(id, conflictId, parsed.data);
    return NextResponse.json({ case: updatedCase });
  } catch (error) {
    if (error instanceof NotFoundError) {
      return NextResponse.json({ error: error.message }, { status: 404 });
    }
    if (error instanceof CaseApprovedError) {
      return NextResponse.json({ error: error.message }, { status: 409 });
    }
    console.error(
      "POST /api/cases/[id]/conflicts/[conflictId]/resolve failed:",
      error
    );
    return NextResponse.json(
      { error: "Failed to resolve conflict." },
      { status: 500 }
    );
  }
}
