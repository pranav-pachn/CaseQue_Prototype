import { NextResponse } from "next/server";
import {
  CaseApprovedError,
  ConflictActionError,
  NotFoundError,
  editOrCreateCaseFact,
} from "@/db/intake-repository";
import { editFactSchema } from "@/lib/validation/intake";

export const dynamic = "force-dynamic";

interface RouteContext {
  params: Promise<{ id: string; factId: string }>;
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

  const parsed = editFactSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: parsed.error.issues[0]?.message || "Invalid fact edit payload.",
      },
      { status: 400 }
    );
  }

  try {
    const { id, factId } = await context.params;
    const updatedCase = editOrCreateCaseFact(id, factId, parsed.data);
    return NextResponse.json({ case: updatedCase });
  } catch (error) {
    if (error instanceof NotFoundError) {
      return NextResponse.json({ error: error.message }, { status: 404 });
    }
    if (error instanceof CaseApprovedError) {
      return NextResponse.json({ error: error.message }, { status: 409 });
    }
    if (error instanceof ConflictActionError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    console.error("PATCH /api/cases/[id]/facts/[factId] failed:", error);
    return NextResponse.json(
      { error: "Failed to save fact edit." },
      { status: 500 }
    );
  }
}
