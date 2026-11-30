import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { seedDatabase } from "@/db/seed";

export const dynamic = "force-dynamic";

export async function POST() {
  try {
    const result = seedDatabase(getDb());
    return NextResponse.json(result);
  } catch (error) {
    console.error("POST /api/seed failed:", error);
    return NextResponse.json(
      { error: "Failed to seed demo cases." },
      { status: 500 }
    );
  }
}
