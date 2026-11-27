import { NextRequest, NextResponse } from "next/server";
import { computeDashboardPayload } from "@/lib/kpis";

export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  try {
    const sp = req.nextUrl.searchParams;
    const payload = await computeDashboardPayload({
      building: sp.get("building") ?? undefined,
      discipline: sp.get("discipline") ?? undefined,
      lookupBucket: sp.get("lookupBucket") ?? undefined,
      status: sp.get("status") ?? undefined,
    });
    return NextResponse.json(payload);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to compute dashboard metrics" },
      { status: 500 }
    );
  }
}
