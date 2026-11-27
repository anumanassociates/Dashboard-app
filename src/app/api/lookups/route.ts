import { NextRequest, NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { getDb, logAudit } from "@/lib/db";

export const runtime = "nodejs";

export async function GET() {
  const db = await getDb();
  const rows = await db.query("SELECT * FROM lookup_values ORDER BY kind ASC, sort_order ASC, value ASC");
  return NextResponse.json({ lookups: rows });
}

export async function POST(req: NextRequest) {
  try {
    const user = await getSessionUser();
    if (user.role !== "PM" && user.role !== "DESIGN") {
      return NextResponse.json({ error: "Only PM or Design Lead can add lookup dimensions" }, { status: 403 });
    }
    const body = await req.json();
    const kind = String(body?.kind ?? "").trim().toUpperCase();
    const value = String(body?.value ?? "").trim();
    if (!kind || !value) {
      return NextResponse.json({ error: "Lookup kind and value are required" }, { status: 400 });
    }
    const db = await getDb();
    await db.run(
      "INSERT INTO lookup_values (kind, value, sort_order, is_active) VALUES (?, ?, 50, 1) ON CONFLICT (kind, value) DO NOTHING",
      [kind, value]
    );
    await logAudit(user.name, user.role, "ADD_LOOKUP", "lookup_value", `${kind}: ${value}`);
    return NextResponse.json({ ok: true, kind, value });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update lookup values" },
      { status: 500 }
    );
  }
}
