import { NextResponse } from "next/server";
import { checkDatabaseHealth } from "@/db";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const dbHealth = checkDatabaseHealth();
    const hasSarvamKey = Boolean(process.env.SARVAM_API_KEY?.trim());
    const hasLlmKey = Boolean(
      process.env.GEMINI_API_KEY?.trim() ||
        process.env.OPENAI_API_KEY?.trim() ||
        process.env.LLM_API_KEY?.trim()
    );

    return NextResponse.json({
      status: "ok",
      database: {
        driver: "sqlite",
        ...dbHealth,
      },
      providers: {
        stt: hasSarvamKey ? "sarvam-configured" : "manual-fallback",
        llm: hasLlmKey ? "configured" : "rule-fallback",
      },
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error("GET /api/health failed:", error);
    return NextResponse.json(
      {
        status: "error",
        database: { driver: "sqlite", ok: false },
        error: "Database health check failed.",
        timestamp: new Date().toISOString(),
      },
      { status: 500 }
    );
  }
}
