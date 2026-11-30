import { NextResponse } from "next/server";
import { createCase, listCases } from "@/db/intake-repository";
import { createCaseSchema } from "@/lib/validation/intake";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const items = listCases();
    return NextResponse.json({ cases: items });
  } catch (error) {
    console.error("GET /api/cases failed:", error);
    return NextResponse.json(
      { error: "Failed to load saved cases from SQLite." },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  let rawBody: unknown = {};
  try {
    const text = await request.text();
    rawBody = text ? JSON.parse(text) : {};
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON request body." },
      { status: 400 }
    );
  }

  const parsed = createCaseSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: parsed.error.issues[0]?.message || "Invalid case payload.",
      },
      { status: 400 }
    );
  }

  try {
    const created = createCase(parsed.data);
    return NextResponse.json({ case: created }, { status: 201 });
  } catch (error) {
    console.error("POST /api/cases failed:", error);
    return NextResponse.json(
      { error: "Failed to create case in SQLite." },
      { status: 500 }
    );
  }
}
