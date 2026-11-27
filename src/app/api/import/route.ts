import { NextRequest, NextResponse } from "next/server";
import { canAccessInputTab, getSessionUser } from "@/lib/auth";
import { getDb, logAudit } from "@/lib/db";

export const runtime = "nodejs";

type ImportEntity =
  | "drawings"
  | "milestones"
  | "cost_items"
  | "change_orders"
  | "daily_site_logs"
  | "qaqc_ncrs"
  | "qaqc_inspections"
  | "hse_logs";

const ENTITY_TAB_MAP: Record<ImportEntity, "design" | "execution" | "daily_log" | "quality_safety"> = {
  drawings: "design",
  milestones: "execution",
  cost_items: "execution",
  change_orders: "execution",
  daily_site_logs: "daily_log",
  qaqc_ncrs: "quality_safety",
  qaqc_inspections: "quality_safety",
  hse_logs: "quality_safety",
};

function str(row: Record<string, unknown>, ...keys: string[]): string {
  for (const k of keys) {
    const val = row[k];
    if (val !== undefined && val !== null && String(val).trim() !== "") {
      return String(val).trim();
    }
  }
  return "";
}

function num(row: Record<string, unknown>, ...keys: string[]): number {
  const s = str(row, ...keys);
  if (!s) return 0;
  const n = Number(s.replace(/,/g, ""));
  return Number.isFinite(n) ? n : 0;
}

function normalizeKeys(raw: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(raw)) {
    const norm = k
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_+|_+$/g, "");
    out[norm] = v;
  }
  return out;
}

export async function POST(req: NextRequest) {
  try {
    const user = await getSessionUser();
    const body = await req.json();
    const entityType = String(body?.entityType ?? "") as ImportEntity;
    const rawRows = Array.isArray(body?.rows) ? body.rows : [];

    const requiredTab = ENTITY_TAB_MAP[entityType];
    if (!requiredTab) {
      return NextResponse.json({ error: `Unsupported import entityType: ${entityType}` }, { status: 400 });
    }
    if (!canAccessInputTab(user.role, requiredTab)) {
      return NextResponse.json({ error: `Role ${user.role} cannot import ${entityType}` }, { status: 403 });
    }
    if (rawRows.length === 0) {
      return NextResponse.json({ error: "Excel sheet contains 0 data rows" }, { status: 400 });
    }

    const db = await getDb();
    const initialStatus = user.role === "PM" ? "Approved" : "Pending Approval";
    const reviewedBy = user.role === "PM" ? user.name : null;
    const reviewedAt = user.role === "PM" ? new Date().toISOString() : null;
    const todayIso = new Date().toISOString().slice(0, 10);

    let inserted = 0;

    await db.transaction(async (tx) => {
      for (const raw of rawRows) {
        if (!raw || typeof raw !== "object") continue;
        const r = normalizeKeys(raw as Record<string, unknown>);

        if (entityType === "drawings") {
          const title = str(r, "title", "drawing_title", "name");
          if (!title) continue;
          const discipline = str(r, "discipline") || "Architecture";
          const location = str(r, "location", "building", "zone") || "AB Building";
          const category = str(r, "category") || "Floor Plan";
          const sheetNo = str(r, "sheet_no", "sheet", "drawing_no") || null;
          const level = str(r, "level", "floor") || "Overall";
          const drawingType = str(r, "drawing_type", "type") || "Working";
          const expectedDate = str(r, "expected_date", "submission_date") || null;
          const link = str(r, "link", "url") || null;

          const drawingId = await tx.insert(
            `INSERT INTO drawings (
              discipline, location, category, sheet_no, title, level, drawing_type,
              expected_date, link, created_by, approval_status, reviewed_by, reviewed_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              discipline,
              location,
              category,
              sheetNo,
              title,
              level,
              drawingType,
              expectedDate,
              link,
              user.name,
              initialStatus,
              reviewedBy,
              reviewedAt,
            ]
          );

          const revCode = str(r, "rev_code", "revision", "rev");
          if (revCode) {
            const revNum = Number.parseInt(revCode.replace(/[^0-9]/g, ""), 10) || 0;
            await tx.run(
              `INSERT INTO drawing_revisions (
                drawing_id, rev_code, rev_num, submitted_date, remark,
                created_by, approval_status, reviewed_by, reviewed_at
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
              [
                drawingId,
                revCode.toUpperCase(),
                revNum,
                str(r, "submitted_date") || todayIso,
                str(r, "remark", "comment") || null,
                user.name,
                initialStatus,
                reviewedBy,
                reviewedAt,
              ]
            );
          }
          inserted++;
        } else if (entityType === "milestones") {
          const milestoneName = str(r, "milestone_name", "milestone", "title");
          if (!milestoneName) continue;
          await tx.run(
            `INSERT INTO wbs_milestones (
              building, discipline, milestone_name, baseline_date, forecast_date, actual_date,
              planned_pct, actual_pct, planned_value, earned_value, is_critical, status,
              updated_by, approval_status, reviewed_by, reviewed_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              str(r, "building", "location") || "AB Building",
              str(r, "discipline") || "Structure",
              milestoneName,
              str(r, "baseline_date") || todayIso,
              str(r, "forecast_date", "baseline_date") || todayIso,
              str(r, "actual_date") || null,
              num(r, "planned_pct"),
              num(r, "actual_pct"),
              num(r, "planned_value", "pv"),
              num(r, "earned_value", "ev"),
              str(r, "is_critical").toLowerCase() === "true" || str(r, "is_critical") === "1" ? 1 : 0,
              str(r, "status") || "In Progress",
              user.name,
              initialStatus,
              reviewedBy,
              reviewedAt,
            ]
          );
          inserted++;
        } else if (entityType === "cost_items") {
          const costCode = str(r, "cost_code", "code");
          if (!costCode) continue;
          await tx.run(
            `INSERT INTO cost_items (
              building, cost_code, category, month_label, budget_bac, committed_po,
              certified_ipc, actual_paid, earned_value, updated_by, approval_status, reviewed_by, reviewed_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              str(r, "building") || "AB Building",
              costCode,
              str(r, "category") || "Civil & Structure",
              str(r, "month_label", "month") || todayIso.slice(0, 7),
              num(r, "budget_bac", "bac"),
              num(r, "committed_po", "committed"),
              num(r, "certified_ipc", "ipc"),
              num(r, "actual_paid", "actual"),
              num(r, "earned_value", "ev"),
              user.name,
              initialStatus,
              reviewedBy,
              reviewedAt,
            ]
          );
          inserted++;
        } else if (entityType === "change_orders") {
          const coNumber = str(r, "co_number", "vo_number", "co_no");
          const title = str(r, "title", "description");
          if (!coNumber || !title) continue;
          await tx.run(
            `INSERT INTO change_orders (
              building, co_number, title, amount, status, submitted_date, reason,
              updated_by, approval_status, reviewed_by, reviewed_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              str(r, "building") || "AB Building",
              coNumber,
              title,
              num(r, "amount"),
              str(r, "status") || "Pending",
              str(r, "submitted_date") || todayIso,
              str(r, "reason") || null,
              user.name,
              initialStatus,
              reviewedBy,
              reviewedAt,
            ]
          );
          inserted++;
        } else if (entityType === "daily_site_logs") {
          const building = str(r, "building") || "AB Building";
          const trade = str(r, "trade");
          if (!trade) continue;
          await tx.run(
            `INSERT INTO daily_site_logs (
              log_date, building, trade, planned_manpower, actual_manpower,
              equipment_name, equipment_scheduled_hrs, equipment_active_hrs,
              material_issued, material_theoretical, work_summary,
              created_by, approval_status, reviewed_by, reviewed_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              str(r, "log_date", "date") || todayIso,
              building,
              trade,
              num(r, "planned_manpower"),
              num(r, "actual_manpower"),
              str(r, "equipment_name") || null,
              num(r, "equipment_scheduled_hrs"),
              num(r, "equipment_active_hrs"),
              num(r, "material_issued"),
              num(r, "material_theoretical"),
              str(r, "work_summary", "summary") || null,
              user.name,
              initialStatus,
              reviewedBy,
              reviewedAt,
            ]
          );
          inserted++;
        } else if (entityType === "qaqc_ncrs") {
          const ncrNo = str(r, "ncr_no", "ncr");
          const title = str(r, "title", "description");
          if (!ncrNo || !title) continue;
          await tx.run(
            `INSERT INTO qaqc_ncrs (
              building, discipline, ncr_no, title, severity, status, raised_date, rework_cost,
              updated_by, approval_status, reviewed_by, reviewed_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              str(r, "building") || "AB Building",
              str(r, "discipline") || "Structure",
              ncrNo,
              title,
              str(r, "severity") || "Major",
              str(r, "status") || "Open",
              str(r, "raised_date", "date") || todayIso,
              num(r, "rework_cost"),
              user.name,
              initialStatus,
              reviewedBy,
              reviewedAt,
            ]
          );
          inserted++;
        } else if (entityType === "qaqc_inspections") {
          const building = str(r, "building") || "AB Building";
          const discipline = str(r, "discipline") || "Structure";
          const total = num(r, "total_inspections", "total");
          if (total <= 0) continue;
          await tx.run(
            `INSERT INTO qaqc_inspections (
              building, discipline, inspection_date, total_inspections, first_pass_approved,
              snags_raised, snags_closed, updated_by, approval_status, reviewed_by, reviewed_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              building,
              discipline,
              str(r, "inspection_date", "date") || todayIso,
              total,
              num(r, "first_pass_approved"),
              num(r, "snags_raised"),
              num(r, "snags_closed"),
              user.name,
              initialStatus,
              reviewedBy,
              reviewedAt,
            ]
          );
          inserted++;
        } else if (entityType === "hse_logs") {
          const building = str(r, "building") || "AB Building";
          const manHours = num(r, "man_hours", "safe_man_hours");
          if (manHours <= 0 && !str(r, "log_date", "date")) continue;
          await tx.run(
            `INSERT INTO hse_logs (
              building, log_date, man_hours, lti_count, recordable_count, near_misses,
              unsafe_acts_raised, unsafe_acts_closed, permit_compliance_pct,
              updated_by, approval_status, reviewed_by, reviewed_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              building,
              str(r, "log_date", "date") || todayIso,
              manHours,
              num(r, "lti_count", "lti"),
              num(r, "recordable_count"),
              num(r, "near_misses"),
              num(r, "unsafe_acts_raised"),
              num(r, "unsafe_acts_closed"),
              num(r, "permit_compliance_pct", "ptw_pct") || 100,
              user.name,
              initialStatus,
              reviewedBy,
              reviewedAt,
            ]
          );
          inserted++;
        }
      }
    });

    if (inserted === 0) {
      return NextResponse.json(
        { error: "No valid rows matched the expected columns for this template. Download the Excel template to verify headers." },
        { status: 400 }
      );
    }

    await logAudit(user.name, user.role, "EXCEL_IMPORT", entityType, `${inserted} row(s)`, `Imported via Excel (${initialStatus})`);
    return NextResponse.json({ ok: true, inserted, approval_status: initialStatus });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to import Excel rows" },
      { status: 500 }
    );
  }
}
