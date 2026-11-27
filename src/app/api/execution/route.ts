import { NextRequest, NextResponse } from "next/server";
import { canAccessInputTab, getActiveProjectId, getSessionUser } from "@/lib/auth";
import { getDb, logAudit, nowUtc } from "@/lib/db";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  try {
    const user = await getSessionUser();
    if (!canAccessInputTab(user.role, "execution")) {
      return NextResponse.json({ error: "Only Project Manager can modify schedule & cost records" }, { status: 403 });
    }

    const body = await req.json();
    const kind = String(body?.kind ?? "");
    const db = await getDb();
    const projectId = await getActiveProjectId();
    const initialStatus = user.role === "PM" ? "Approved" : "Pending Approval";
    const reviewedBy = user.role === "PM" ? user.name : null;
    const reviewedAt = user.role === "PM" ? new Date().toISOString() : null;

    if (kind === "milestone") {
      const building = String(body.building ?? "").trim();
      const discipline = String(body.discipline ?? "").trim();
      const milestoneName = String(body.milestoneName ?? "").trim();
      const baselineDate = String(body.baselineDate ?? "").trim();
      const forecastDate = String(body.forecastDate ?? baselineDate).trim();
      if (!building || !discipline || !milestoneName || !baselineDate) {
        return NextResponse.json({ error: "Building, discipline, milestone name, and baseline date are required" }, { status: 400 });
      }
      const id = await db.insert(
        `INSERT INTO wbs_milestones (
          project_id, building, discipline, milestone_name, baseline_date, forecast_date, actual_date,
          planned_pct, actual_pct, planned_value, earned_value, is_critical, status,
          updated_by, approval_status, reviewed_by, reviewed_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          projectId,
          building,
          discipline,
          milestoneName,
          baselineDate,
          forecastDate,
          body.actualDate ? String(body.actualDate) : null,
          Number(body.plannedPct ?? 0),
          Number(body.actualPct ?? 0),
          Number(body.plannedValue ?? 0),
          Number(body.earnedValue ?? 0),
          body.isCritical ? 1 : 0,
          String(body.status ?? "In Progress"),
          user.name,
          initialStatus,
          reviewedBy,
          reviewedAt,
        ]
      );

      await logAudit(user.name, user.role, "CREATE_MILESTONE", "milestone", milestoneName, `${building} (${initialStatus})`);
      return NextResponse.json({ ok: true, id, approval_status: initialStatus });
    }

    if (kind === "update_milestone") {
      const id = Number(body.id);
      const existing = await db.queryOne<Record<string, unknown>>("SELECT * FROM wbs_milestones WHERE id = ?", [id]);
      if (!existing) return NextResponse.json({ error: "Milestone not found" }, { status: 404 });

      await db.run(
        `UPDATE wbs_milestones
         SET forecast_date = ?, actual_pct = ?, earned_value = ?, status = ?, updated_by = ?, updated_at = ?
         WHERE id = ?`,
        [
          String(body.forecastDate ?? existing.forecast_date),
          Number(body.actualPct ?? existing.actual_pct),
          Number(body.earnedValue ?? existing.earned_value),
          String(body.status ?? existing.status),
          user.name,
          nowUtc(),
          id,
        ]
      );

      await logAudit(user.name, user.role, "UPDATE_MILESTONE", "milestone", String(existing.milestone_name), `Actual ${body.actualPct ?? existing.actual_pct}%`);
      return NextResponse.json({ ok: true });
    }

    if (kind === "resubmit_milestone") {
      const id = Number(body.id);
      const existing = await db.queryOne<Record<string, unknown>>("SELECT * FROM wbs_milestones WHERE id = ?", [id]);
      if (!existing) return NextResponse.json({ error: "Milestone not found" }, { status: 404 });
      await db.run(
        `UPDATE wbs_milestones
         SET milestone_name = ?, forecast_date = ?, actual_pct = ?, earned_value = ?, status = ?,
             approval_status = 'Pending Approval', pm_comment = NULL, reviewed_by = NULL, reviewed_at = NULL, updated_at = ?
         WHERE id = ?`,
        [
          body.milestoneName ? String(body.milestoneName) : existing.milestone_name,
          body.forecastDate ? String(body.forecastDate) : existing.forecast_date,
          Number(body.actualPct ?? existing.actual_pct),
          Number(body.earnedValue ?? existing.earned_value),
          String(body.status ?? existing.status),
          nowUtc(),
          id,
        ]
      );
      await logAudit(user.name, user.role, "RESUBMIT", "milestone", String(existing.milestone_name), "Resubmitted for PM review");
      return NextResponse.json({ ok: true, approval_status: "Pending Approval" });
    }

    if (kind === "cost") {
      const building = String(body.building ?? "").trim();
      const costCode = String(body.costCode ?? "").trim();
      const category = String(body.category ?? "").trim();
      const monthLabel = String(body.monthLabel ?? "").trim();
      if (!building || !costCode || !monthLabel) {
        return NextResponse.json({ error: "Building, cost code, and month are required" }, { status: 400 });
      }
      const id = await db.insert(
        `INSERT INTO cost_items (
          project_id, building, cost_code, category, month_label, budget_bac, committed_po,
          certified_ipc, actual_paid, earned_value, updated_by, approval_status, reviewed_by, reviewed_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          projectId,
          building,
          costCode,
          category || "General",
          monthLabel,
          Number(body.budgetBac ?? 0),
          Number(body.committedPo ?? 0),
          Number(body.certifiedIpc ?? 0),
          Number(body.actualPaid ?? 0),
          Number(body.earnedValue ?? 0),
          user.name,
          initialStatus,
          reviewedBy,
          reviewedAt,
        ]
      );
      await logAudit(user.name, user.role, "CREATE_COST", "cost_item", `${costCode} (${monthLabel})`, `${building} · BAC $${Number(body.budgetBac ?? 0)}M`);
      return NextResponse.json({ ok: true, id, approval_status: initialStatus });
    }

    if (kind === "change_order") {
      const building = String(body.building ?? "").trim();
      const coNumber = String(body.coNumber ?? "").trim();
      const title = String(body.title ?? "").trim();
      if (!building || !coNumber || !title) {
        return NextResponse.json({ error: "Building, CO number, and title are required" }, { status: 400 });
      }
      const id = await db.insert(
        `INSERT INTO change_orders (
          project_id, building, co_number, title, amount, status, submitted_date, reason,
          updated_by, approval_status, reviewed_by, reviewed_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          projectId,
          building,
          coNumber,
          title,
          Number(body.amount ?? 0),
          String(body.status ?? "Pending"),
          String(body.submittedDate ?? new Date().toISOString().slice(0, 10)),
          body.reason ? String(body.reason).trim() : null,
          user.name,
          initialStatus,
          reviewedBy,
          reviewedAt,
        ]
      );
      await logAudit(user.name, user.role, "CREATE_CO", "change_order", `${coNumber}: ${title}`, `$${Number(body.amount ?? 0)}M`);
      return NextResponse.json({ ok: true, id, approval_status: initialStatus });
    }

    if (kind === "update_co_status") {
      const id = Number(body.id);
      const status = String(body.status ?? "Approved");
      await db.run("UPDATE change_orders SET status = ?, updated_by = ?, updated_at = ? WHERE id = ?", [
        status,
        user.name,
        nowUtc(),
        id,
      ]);
      await logAudit(user.name, user.role, "UPDATE_CO_STATUS", "change_order", `CO #${id}`, `Status -> ${status}`);
      return NextResponse.json({ ok: true });
    }

    return NextResponse.json({ error: "Unsupported execution kind" }, { status: 400 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to save execution record" },
      { status: 500 }
    );
  }
}
