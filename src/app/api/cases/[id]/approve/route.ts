import { NextResponse } from "next/server";
import {
  ApprovalBlockedError,
  CaseApprovedError,
  NotFoundError,
  approveCase,
} from "@/db/intake-repository";
import { approveCaseSchema } from "@/lib/validation/intake";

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

  const parsed = approveCaseSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error:
          parsed.error.issues[0]?.message || "Invalid approval payload.",
      },
      { status: 400 }
    );
  }

  try {
    const { id } = await context.params;
    const approvedCase = approveCase(id, parsed.data);
    return NextResponse.json({ case: approvedCase });
  } catch (error) {
    if (error instanceof NotFoundError) {
      return NextResponse.json({ error: error.message }, { status: 404 });
    }
    if (error instanceof CaseApprovedError) {
      return NextResponse.json({ error: error.message }, { status: 409 });
    }
    if (error instanceof ApprovalBlockedError) {
      return NextResponse.json(
        { error: error.message, blockers: error.blockers },
        { status: 409 }
      );
    }
    console.error("POST /api/cases/[id]/approve failed:", error);
    return NextResponse.json(
      { error: "Failed to approve case." },
      { status: 500 }
    );
  }
}
