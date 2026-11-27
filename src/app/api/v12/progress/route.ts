import { NextRequest, NextResponse } from "next/server";
import { getSessionUser, canApprove } from "@/lib/auth";
import { getDb, logAudit } from "@/lib/db";

export async function POST(req: NextRequest) {
  try {
    const user = await getSessionUser();
    const body = await req.json();
    const db = await getDb();

    if (body.action === "submit") {
      if (user.role === "CXO") {
        return NextResponse.json({ error: "CXO is Read-Only" }, { status: 403 });
      }
      const wbsNodeId = Number(body.wbsNodeId);
      const node = await db.queryOne<{
        id: number;
        project_id: number;
        node_name: string;
        node_type: string;
        planned_qty: number;
        location: string;
      }>("SELECT * FROM wbs_nodes WHERE id = ?", [wbsNodeId]);

      if (!node) {
        return NextResponse.json({ error: "WBS Activity not found" }, { status: 404 });
      }
      // PRD Section 12.1: Daily progress ONLY allowed on leaf-level executable activities
      if (node.node_type !== "Executable Activity") {
        return NextResponse.json(
          { error: "Daily progress can only be entered against leaf-level Executable Activities, not WBS Groups." },
          { status: 400 }
        );
      }

      const dailyQty = Number(body.dailyQty || 0);
      const plannedQty = Number(node.planned_qty || 0);
      const approvedRow = await db.queryOne<{ total: number | null }>(
        "SELECT SUM(daily_qty) AS total FROM activity_progress WHERE wbs_node_id = ? AND approval_status = 'Approved'",
        [wbsNodeId]
      );
      const approvedCum = Number(approvedRow?.total || 0);
      const isOverProgress = plannedQty > 0 && approvedCum + dailyQty > plannedQty ? 1 : 0;

      if (isOverProgress && !body.adjustmentAuthorized) {
        return NextResponse.json(
          {
            error: `Over-progress detected: Approved (${approvedCum}) + New (${dailyQty}) = ${approvedCum + dailyQty} exceeds Planned (${plannedQty}). Correct quantity or flag as Authorized Adjustment.`,
            isOverProgress: true,
          },
          { status: 400 }
        );
      }

      const dailyPct = plannedQty > 0 ? Number(((dailyQty / plannedQty) * 100).toFixed(1)) : Number(body.dailyPct || 0);

      const id = await db.insert(
        `INSERT INTO activity_progress (project_id, wbs_node_id, log_date, location, sub_location, daily_qty, daily_pct, remarks, evidence_note, is_over_progress, adjustment_authorized, approval_status, submitted_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Pending Approval', ?)`,
        [
          Number(node.project_id),
          wbsNodeId,
          String(body.logDate || new Date().toISOString().slice(0, 10)),
          String(body.location || node.location),
          body.subLocation ? String(body.subLocation) : null,
          dailyQty,
          dailyPct,
          body.remarks ? String(body.remarks) : null,
          body.evidenceNote ? String(body.evidenceNote) : null,
          isOverProgress,
          body.adjustmentAuthorized ? 1 : 0,
          user.name,
        ]
      );
      await logAudit(user.name, user.role, "SUBMITTED", "activity_progress", `${node.node_name} (+${dailyQty})`);
      return NextResponse.json({ ok: true, id, isOverProgress: Boolean(isOverProgress) });
    }

    if (body.action === "review") {
      if (!canApprove(user.role)) {
        return NextResponse.json({ error: "Only PM / Admin can approve daily progress" }, { status: 403 });
      }
      const id = Number(body.id);
      const decision = String(body.decision); // Approved | Rejected | Changes Requested
      if (!["Approved", "Rejected", "Changes Requested"].includes(decision)) {
        return NextResponse.json({ error: "Invalid decision" }, { status: 400 });
      }
      if (decision !== "Approved" && !String(body.comment || "").trim()) {
        return NextResponse.json({ error: "Comment is mandatory when rejecting or requesting changes" }, { status: 400 });
      }

      await db.run(
        `UPDATE activity_progress
         SET approval_status = ?, pm_comment = ?, approved_by = ?
         WHERE id = ?`,
        [decision, body.comment ? String(body.comment) : null, user.name, id]
      );
      await logAudit(user.name, user.role, decision.toUpperCase(), "activity_progress", `#${id}`, body.comment);
      return NextResponse.json({ ok: true });
    }

    return NextResponse.json({ error: "Unsupported action" }, { status: 400 });
  } catch (err) {
    console.error("POST /api/v12/progress error:", err);
    return NextResponse.json({ error: err instanceof Error ? err.message : "Failed" }, { status: 500 });
  }
}
