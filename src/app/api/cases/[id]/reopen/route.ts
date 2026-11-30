import { NextResponse } from "next/server";
import {
  ConflictActionError,
  NotFoundError,
  reopenCase,
} from "@/db/intake-repository";
import { reopenCaseSchema } from "@/lib/validation/intake";

export const dynamic = "force-dynamic";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function POST(request: Request, context: RouteContext) {
  let rawBody: unknown = {};
  try {
    const txt = await request.text();
    rawBody = txt ? JSON.parse(txt) : {};
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON request body." },
      { status: 400 }
    );
  }

  const parsed = reopenCaseSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: parsed.error.issues[0]?.message || "Invalid reopen payload.",
      },
      { status: 400 }
    );
  }

  try {
    const { id } = await context.params;
    const reopened = reopenCase(id, parsed.data);
    return NextResponse.json({ case: reopened });
  } catch (error) {
    if (error instanceof NotFoundError) {
      return NextResponse.json({ error: error.message }, { status: 404 });
    }
    if (error instanceof ConflictActionError) {
      return NextResponse.json({ error: error.message }, { status: 409 });
    }
    console.error("POST /api/cases/[id]/reopen failed:", error);
    return NextResponse.json(
      { error: "Failed to reopen case." },
      { status: 500 }
    );
  }
}
