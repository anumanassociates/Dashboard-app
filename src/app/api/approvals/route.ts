import { NextRequest, NextResponse } from "next/server";
import { canApprove, getSessionUser } from "@/lib/auth";
import { getDb, logAudit } from "@/lib/db";

export const runtime = "nodejs";

const ENTITY_TABLE_MAP: Record<string, { table: string; labelCol: string }> = {
  drawing: { table: "drawings", labelCol: "title" },
  drawing_revision: { table: "drawing_revisions", labelCol: "rev_code" },
  milestone: { table: "wbs_milestones", labelCol: "milestone_name" },
  cost_item: { table: "cost_items", labelCol: "cost_code" },
  change_order: { table: "change_orders", labelCol: "co_number" },
  daily_site_log: { table: "daily_site_logs", labelCol: "trade" },
  qaqc_ncr: { table: "qaqc_ncrs", labelCol: "ncr_no" },
  qaqc_inspection: { table: "qaqc_inspections", labelCol: "discipline" },
  hse_log: { table: "hse_logs", labelCol: "building" },
};

export async function GET() {
  try {
    const db = getDb();
    const items: Record<string, unknown>[] = [];

    for (const [entityType, meta] of Object.entries(ENTITY_TABLE_MAP)) {
      const rows = db
        .prepare(`SELECT *, '${entityType}' AS entity_type FROM ${meta.table} WHERE approval_status != 'Approved' ORDER BY id DESC`)
        .all() as Record<string, unknown>[];
      for (const r of rows) {
        items.push({
          ...r,
          entity_type: entityType,
          display_label: String(r[meta.labelCol] ?? `#${r.id}`),
        });
      }
    }

    return NextResponse.json({ items });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load approval queue" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await getSessionUser();
    if (!canApprove(user.role)) {
      return NextResponse.json(
        { error: "Forbidden: Only the Project Manager (PM) can approve, send back, or reject submissions." },
        { status: 403 }
      );
    }

    const body = await req.json();
    const entityType = String(body?.entityType ?? "");
    const id = Number(body?.id);
    const decision = String(body?.decision ?? "");
    const comment = body?.comment ? String(body.comment).trim() : "";

    const meta = ENTITY_TABLE_MAP[entityType];
    if (!meta || !Number.isFinite(id)) {
      return NextResponse.json({ error: "Invalid entityType or record id" }, { status: 400 });
    }

    if (decision !== "Approved" && decision !== "Rejected" && decision !== "Changes Requested") {
      return NextResponse.json({ error: "Decision must be Approved, Rejected, or Changes Requested" }, { status: 400 });
    }

    if ((decision === "Rejected" || decision === "Changes Requested") && !comment) {
      return NextResponse.json(
        { error: "A PM comment is required when rejecting or sending back a submission." },
        { status: 400 }
      );
    }

    const db = getDb();
    const existing = db.prepare(`SELECT * FROM ${meta.table} WHERE id = ?`).get(id) as Record<string, unknown> | undefined;
    if (!existing) {
      return NextResponse.json({ error: "Submission record not found" }, { status: 404 });
    }

    const nowIso = new Date().toISOString();
    db.prepare(`
      UPDATE ${meta.table}
      SET approval_status = ?, pm_comment = ?, reviewed_by = ?, reviewed_at = ?
      WHERE id = ?
    `).run(decision, comment || null, user.name, nowIso, id);

    // When PM approves a new drawing, also approve its pending initial revision(s) so it surfaces immediately as Received/Commented on Design Dashboard
    if (entityType === "drawing" && decision === "Approved") {
      db.prepare(`
        UPDATE drawing_revisions
        SET approval_status = 'Approved', pm_comment = ?, reviewed_by = ?, reviewed_at = ?
        WHERE drawing_id = ? AND approval_status = 'Pending Approval'
      `).run(comment || null, user.name, nowIso, id);
    }

    const label = String(existing[meta.labelCol] ?? `#${id}`);
    logAudit(user.name, user.role, `PM_${decision.toUpperCase().replace(/\s+/g, "_")}`, entityType, label, comment || "Approved without comment");

    return NextResponse.json({ ok: true, entityType, id, decision, comment: comment || null });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to record PM decision" },
      { status: 500 }
    );
  }
}
