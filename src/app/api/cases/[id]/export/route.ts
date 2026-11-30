import { NextResponse } from "next/server";
import {
  ExportBlockedError,
  NotFoundError,
  exportApprovedCase,
} from "@/db/intake-repository";
import { exportCaseSchema } from "@/lib/validation/intake";

export const dynamic = "force-dynamic";

interface RouteContext {
  params: Promise<{ id: string }>;
}

/**
 * Side-effect-free download for approved JSON exports.
 * Explicit audited exports (JSON and Print/PDF) go through POST /api/cases/[id]/export.
 */
export async function GET(_request: Request, context: RouteContext) {
  try {
    const { id } = await context.params;
    const payload = exportApprovedCase(id, {
      format: "json",
      recordAudit: false,
    });
    return NextResponse.json(payload, {
      status: 200,
      headers: {
        "Content-Disposition": `attachment; filename="casecue-${payload.case.caseNumber}.json"`,
      },
    });
  } catch (error) {
    if (error instanceof NotFoundError) {
      return NextResponse.json({ error: error.message }, { status: 404 });
    }
    if (error instanceof ExportBlockedError) {
      return NextResponse.json({ error: error.message }, { status: 403 });
    }
    return NextResponse.json(
      { error: "Failed to export case." },
      { status: 500 }
    );
  }
}

export async function POST(request: Request, context: RouteContext) {
  try {
    const { id } = await context.params;

    let rawBody: unknown = {};
    const text = await request.text();
    if (text.trim().length > 0) {
      try {
        rawBody = JSON.parse(text);
      } catch {
        return NextResponse.json(
          { error: "Invalid JSON export payload." },
          { status: 400 }
        );
      }
    }

    const parsed = exportCaseSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: parsed.error.issues[0]?.message || "Invalid export options.",
        },
        { status: 400 }
      );
    }

    const payload = exportApprovedCase(id, {
      format: parsed.data.format,
      exportedBy: parsed.data.exportedBy,
      recordAudit: true,
    });

    const headers: Record<string, string> = {};
    if (parsed.data.format === "json") {
      headers["Content-Disposition"] =
        `attachment; filename="casecue-${payload.case.caseNumber}.json"`;
    }

    return NextResponse.json(payload, {
      status: 200,
      headers,
    });
  } catch (error) {
    if (error instanceof NotFoundError) {
      return NextResponse.json({ error: error.message }, { status: 404 });
    }
    if (error instanceof ExportBlockedError) {
      return NextResponse.json({ error: error.message }, { status: 403 });
    }
    return NextResponse.json(
      { error: "Failed to record export event." },
      { status: 500 }
    );
  }
}
