import { NextRequest, NextResponse } from "next/server";
import { canAccessInputTab, getSessionUser } from "@/lib/auth";
import { getDb, logAudit } from "@/lib/db";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  try {
    const user = await getSessionUser();
    const body = await req.json();
    const kind = String(body?.kind ?? "");
    const db = getDb();

    const isHse = kind === "hse" || kind === "resubmit_hse";
    const isQaqc = kind === "ncr" || kind === "resubmit_ncr" || kind === "close_ncr" || kind === "inspection" || kind === "resubmit_inspection";
    const tabNeeded = isHse ? "hse" : isQaqc ? "qaqc" : "daily_log";

    if (!canAccessInputTab(user.role, tabNeeded)) {
      return NextResponse.json({ error: "Your role does not have permission to submit site records" }, { status: 403 });
    }

    const initialStatus = user.role === "PM" ? "Approved" : "Pending Approval";
    const reviewedBy = user.role === "PM" ? user.name : null;
    const reviewedAt = user.role === "PM" ? new Date().toISOString() : null;

    if (kind === "daily_log") {
      const building = String(body.building ?? "").trim();
      const trade = String(body.trade ?? "").trim();
      const logDate = String(body.logDate ?? new Date().toISOString().slice(0, 10));
      if (!building || !trade) {
        return NextResponse.json({ error: "Building and trade are required" }, { status: 400 });
      }
      const res = db
        .prepare(`
          INSERT INTO daily_site_logs (
            log_date, building, trade, planned_manpower, actual_manpower,
            equipment_name, equipment_scheduled_hrs, equipment_active_hrs,
            material_issued, material_theoretical, work_summary,
            created_by, approval_status, reviewed_by, reviewed_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `)
        .run(
          logDate,
          building,
          trade,
          Number(body.plannedManpower ?? 0),
          Number(body.actualManpower ?? 0),
          body.equipmentName ? String(body.equipmentName).trim() : null,
          Number(body.equipmentScheduledHrs ?? 0),
          Number(body.equipmentActiveHrs ?? 0),
          Number(body.materialIssued ?? 0),
          Number(body.materialTheoretical ?? 0),
          body.workSummary ? String(body.workSummary).trim() : null,
          user.name,
          initialStatus,
          reviewedBy,
          reviewedAt
        );
      logAudit(user.name, user.role, "CREATE_DAILY_LOG", "daily_site_log", `${building} · ${trade}`, `${logDate} (${initialStatus})`);
      return NextResponse.json({ ok: true, id: Number(res.lastInsertRowid), approval_status: initialStatus });
    }

    if (kind === "resubmit_daily_log") {
      const id = Number(body.id);
      const existing = db.prepare("SELECT * FROM daily_site_logs WHERE id = ?").get(id) as Record<string, unknown> | undefined;
      if (!existing) return NextResponse.json({ error: "Daily log not found" }, { status: 404 });

      db.prepare(`
        UPDATE daily_site_logs
        SET planned_manpower = ?, actual_manpower = ?, equipment_active_hrs = ?, work_summary = ?,
            approval_status = 'Pending Approval', pm_comment = NULL, reviewed_by = NULL, reviewed_at = NULL
        WHERE id = ?
      `).run(
        Number(body.plannedManpower ?? existing.planned_manpower),
        Number(body.actualManpower ?? existing.actual_manpower),
        Number(body.equipmentActiveHrs ?? existing.equipment_active_hrs),
        body.workSummary !== undefined ? String(body.workSummary) : existing.work_summary,
        id
      );
      logAudit(user.name, user.role, "RESUBMIT", "daily_site_log", `Log #${id}`, "Resubmitted for PM review");
      return NextResponse.json({ ok: true, approval_status: "Pending Approval" });
    }

    if (kind === "ncr") {
      const building = String(body.building ?? "").trim();
      const discipline = String(body.discipline ?? "").trim();
      const ncrNo = String(body.ncrNo ?? "").trim();
      const title = String(body.title ?? "").trim();
      if (!building || !discipline || !ncrNo || !title) {
        return NextResponse.json({ error: "Building, discipline, NCR No, and title are required" }, { status: 400 });
      }
      const res = db
        .prepare(`
          INSERT INTO qaqc_ncrs (
            building, discipline, ncr_no, title, severity, status, raised_date, rework_cost,
            updated_by, approval_status, reviewed_by, reviewed_at
          ) VALUES (?, ?, ?, ?, ?, 'Open', ?, ?, ?, ?, ?, ?)
        `)
        .run(
          building,
          discipline,
          ncrNo,
          title,
          String(body.severity ?? "Major"),
          String(body.raisedDate ?? new Date().toISOString().slice(0, 10)),
          Number(body.reworkCost ?? 0),
          user.name,
          initialStatus,
          reviewedBy,
          reviewedAt
        );
      logAudit(user.name, user.role, "CREATE_NCR", "qaqc_ncr", `${ncrNo}: ${title}`, initialStatus);
      return NextResponse.json({ ok: true, id: Number(res.lastInsertRowid), approval_status: initialStatus });
    }

    if (kind === "resubmit_ncr") {
      const id = Number(body.id);
      const existing = db.prepare("SELECT * FROM qaqc_ncrs WHERE id = ?").get(id) as Record<string, unknown> | undefined;
      if (!existing) return NextResponse.json({ error: "NCR not found" }, { status: 404 });

      db.prepare(`
        UPDATE qaqc_ncrs
        SET title = ?, severity = ?, rework_cost = ?,
            approval_status = 'Pending Approval', pm_comment = NULL, reviewed_by = NULL, reviewed_at = NULL
        WHERE id = ?
      `).run(
        body.title ? String(body.title).trim() : existing.title,
        body.severity ? String(body.severity) : existing.severity,
        body.reworkCost !== undefined ? Number(body.reworkCost) : existing.rework_cost,
        id
      );
      logAudit(user.name, user.role, "RESUBMIT", "qaqc_ncr", String(existing.ncr_no), "Resubmitted for PM review");
      return NextResponse.json({ ok: true, approval_status: "Pending Approval" });
    }

    if (kind === "close_ncr") {
      const id = Number(body.id);
      db.prepare("UPDATE qaqc_ncrs SET status = 'Closed', closed_date = ? WHERE id = ?").run(
        new Date().toISOString().slice(0, 10),
        id
      );
      logAudit(user.name, user.role, "CLOSE_NCR", "qaqc_ncr", `NCR #${id}`, "Marked Closed");
      return NextResponse.json({ ok: true });
    }

    if (kind === "inspection") {
      const building = String(body.building ?? "").trim();
      const discipline = String(body.discipline ?? "").trim();
      if (!building || !discipline) {
        return NextResponse.json({ error: "Building and discipline are required" }, { status: 400 });
      }
      const res = db
        .prepare(`
          INSERT INTO qaqc_inspections (
            building, discipline, inspection_date, total_inspections, first_pass_approved,
            snags_raised, snags_closed, updated_by, approval_status, reviewed_by, reviewed_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `)
        .run(
          building,
          discipline,
          String(body.inspectionDate ?? new Date().toISOString().slice(0, 10)),
          Number(body.totalInspections ?? 0),
          Number(body.firstPassApproved ?? 0),
          Number(body.snagsRaised ?? 0),
          Number(body.snagsClosed ?? 0),
          user.name,
          initialStatus,
          reviewedBy,
          reviewedAt
        );
      logAudit(user.name, user.role, "CREATE_INSPECTION", "qaqc_inspection", `${building} · ${discipline}`, initialStatus);
      return NextResponse.json({ ok: true, id: Number(res.lastInsertRowid), approval_status: initialStatus });
    }

    if (kind === "resubmit_inspection") {
      const id = Number(body.id);
      const existing = db.prepare("SELECT * FROM qaqc_inspections WHERE id = ?").get(id) as Record<string, unknown> | undefined;
      if (!existing) return NextResponse.json({ error: "Inspection not found" }, { status: 404 });

      db.prepare(`
        UPDATE qaqc_inspections
        SET total_inspections = ?, first_pass_approved = ?, snags_raised = ?, snags_closed = ?,
            approval_status = 'Pending Approval', pm_comment = NULL, reviewed_by = NULL, reviewed_at = NULL
        WHERE id = ?
      `).run(
        Number(body.totalInspections ?? existing.total_inspections),
        Number(body.firstPassApproved ?? existing.first_pass_approved),
        Number(body.snagsRaised ?? existing.snags_raised),
        Number(body.snagsClosed ?? existing.snags_closed),
        id
      );
      logAudit(user.name, user.role, "RESUBMIT", "qaqc_inspection", `Inspection #${id}`, "Resubmitted for PM review");
      return NextResponse.json({ ok: true, approval_status: "Pending Approval" });
    }

    if (kind === "hse") {
      const building = String(body.building ?? "").trim();
      const logDate = String(body.logDate ?? new Date().toISOString().slice(0, 10));
      if (!building) {
        return NextResponse.json({ error: "Building is required" }, { status: 400 });
      }
      const res = db
        .prepare(`
          INSERT INTO hse_logs (
            building, log_date, man_hours, lti_count, recordable_count, near_misses,
            unsafe_acts_raised, unsafe_acts_closed, permit_compliance_pct,
            updated_by, approval_status, reviewed_by, reviewed_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `)
        .run(
          building,
          logDate,
          Number(body.manHours ?? 0),
          Number(body.ltiCount ?? 0),
          Number(body.recordableCount ?? 0),
          Number(body.nearMisses ?? 0),
          Number(body.unsafeActsRaised ?? 0),
          Number(body.unsafeActsClosed ?? 0),
          Number(body.permitCompliancePct ?? 100),
          user.name,
          initialStatus,
          reviewedBy,
          reviewedAt
        );
      logAudit(user.name, user.role, "CREATE_HSE", "hse_log", `${building} (${logDate})`, initialStatus);
      return NextResponse.json({ ok: true, id: Number(res.lastInsertRowid), approval_status: initialStatus });
    }

    if (kind === "resubmit_hse") {
      const id = Number(body.id);
      const existing = db.prepare("SELECT * FROM hse_logs WHERE id = ?").get(id) as Record<string, unknown> | undefined;
      if (!existing) return NextResponse.json({ error: "HSE log not found" }, { status: 404 });

      db.prepare(`
        UPDATE hse_logs
        SET man_hours = ?, lti_count = ?, near_misses = ?, unsafe_acts_raised = ?,
            unsafe_acts_closed = ?, permit_compliance_pct = ?,
            approval_status = 'Pending Approval', pm_comment = NULL, reviewed_by = NULL, reviewed_at = NULL
        WHERE id = ?
      `).run(
        Number(body.manHours ?? existing.man_hours),
        Number(body.ltiCount ?? existing.lti_count),
        Number(body.nearMisses ?? existing.near_misses),
        Number(body.unsafeActsRaised ?? existing.unsafe_acts_raised),
        Number(body.unsafeActsClosed ?? existing.unsafe_acts_closed),
        Number(body.permitCompliancePct ?? existing.permit_compliance_pct),
        id
      );
      logAudit(user.name, user.role, "RESUBMIT", "hse_log", `HSE #${id}`, "Resubmitted for PM review");
      return NextResponse.json({ ok: true, approval_status: "Pending Approval" });
    }

    return NextResponse.json({ error: "Unsupported site record kind" }, { status: 400 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to save site record" },
      { status: 500 }
    );
  }
}
