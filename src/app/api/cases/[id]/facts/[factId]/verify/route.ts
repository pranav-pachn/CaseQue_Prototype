import { NextResponse } from "next/server";
import {
  CaseApprovedError,
  ConflictActionError,
  NotFoundError,
  verifyCaseFact,
} from "@/db/intake-repository";
import { verifyFactSchema } from "@/lib/validation/intake";

export const dynamic = "force-dynamic";

interface RouteContext {
  params: Promise<{ id: string; factId: string }>;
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

  const parsed = verifyFactSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error:
          parsed.error.issues[0]?.message ||
          "Verification basis is required.",
      },
      { status: 400 }
    );
  }

  try {
    const { id, factId } = await context.params;
    const updatedCase = verifyCaseFact(id, factId, parsed.data);
    return NextResponse.json({ case: updatedCase });
  } catch (error) {
    if (error instanceof NotFoundError) {
      return NextResponse.json({ error: error.message }, { status: 404 });
    }
    if (error instanceof CaseApprovedError || error instanceof ConflictActionError) {
      return NextResponse.json({ error: error.message }, { status: 409 });
    }
    console.error("POST /api/cases/[id]/facts/[factId]/verify failed:", error);
    return NextResponse.json(
      { error: "Failed to verify fact." },
      { status: 500 }
    );
  }
}
