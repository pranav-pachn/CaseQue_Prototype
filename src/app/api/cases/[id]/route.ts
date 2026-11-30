import { NextResponse } from "next/server";
import {
  CaseApprovedError,
  NotFoundError,
  deleteCase,
  getCaseById,
  updateCase,
} from "@/db/intake-repository";
import { updateCaseSchema } from "@/lib/validation/intake";

export const dynamic = "force-dynamic";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function GET(_request: Request, context: RouteContext) {
  try {
    const { id } = await context.params;
    const found = getCaseById(id);
    if (!found) {
      return NextResponse.json({ error: "Case not found." }, { status: 404 });
    }
    return NextResponse.json({ case: found });
  } catch (error) {
    console.error("GET /api/cases/[id] failed:", error);
    return NextResponse.json(
      { error: "Failed to load case details." },
      { status: 500 }
    );
  }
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

  const parsed = updateCaseSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: parsed.error.issues[0]?.message || "Invalid update payload.",
      },
      { status: 400 }
    );
  }

  try {
    const { id } = await context.params;
    const updated = updateCase(id, parsed.data);
    return NextResponse.json({ case: updated });
  } catch (error) {
    if (error instanceof NotFoundError) {
      return NextResponse.json({ error: error.message }, { status: 404 });
    }
    if (error instanceof CaseApprovedError) {
      return NextResponse.json({ error: error.message }, { status: 409 });
    }
    console.error("PATCH /api/cases/[id] failed:", error);
    return NextResponse.json(
      { error: "Failed to update case." },
      { status: 500 }
    );
  }
}

export async function DELETE(_request: Request, context: RouteContext) {
  try {
    const { id } = await context.params;
    const removed = deleteCase(id);
    if (!removed) {
      return NextResponse.json({ error: "Case not found." }, { status: 404 });
    }
    return NextResponse.json({ deleted: true, id });
  } catch (error) {
    if (error instanceof CaseApprovedError) {
      return NextResponse.json({ error: error.message }, { status: 409 });
    }
    console.error("DELETE /api/cases/[id] failed:", error);
    return NextResponse.json(
      { error: "Failed to delete case." },
      { status: 500 }
    );
  }
}
