import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { getPendingApprovalsCount } from "@/lib/kpis";

export const runtime = "nodejs";

const ORDER_BY_APPROVAL = `
  ORDER BY CASE approval_status
    WHEN 'Changes Requested' THEN 0
    WHEN 'Pending Approval' THEN 1
    WHEN 'Rejected' THEN 2
    ELSE 3 END, id DESC
`;

export async function GET() {
  try {
    const db = getDb();

    const drawings = db
      .prepare(`
        SELECT d.*,
          (SELECT r.rev_code FROM drawing_revisions r WHERE r.drawing_id = d.id ORDER BY r.rev_num DESC, r.id DESC LIMIT 1) AS latest_rev,
          (SELECT r.submitted_date FROM drawing_revisions r WHERE r.drawing_id = d.id ORDER BY r.rev_num DESC, r.id DESC LIMIT 1) AS latest_date,
          (SELECT r.remark FROM drawing_revisions r WHERE r.drawing_id = d.id ORDER BY r.rev_num DESC, r.id DESC LIMIT 1) AS latest_remark
        FROM drawings d
        ORDER BY CASE d.approval_status
          WHEN 'Changes Requested' THEN 0
          WHEN 'Pending Approval' THEN 1
          WHEN 'Rejected' THEN 2
          ELSE 3 END, d.id DESC
      `)
      .all();

    const revisions = db
      .prepare(`
        SELECT r.*, d.title AS drawing_title, d.sheet_no, d.discipline, d.location
        FROM drawing_revisions r
        JOIN drawings d ON d.id = r.drawing_id
        ORDER BY CASE r.approval_status
          WHEN 'Changes Requested' THEN 0
          WHEN 'Pending Approval' THEN 1
          WHEN 'Rejected' THEN 2
          ELSE 3 END, r.id DESC
      `)
      .all();

    const milestones = db.prepare(`SELECT * FROM wbs_milestones ${ORDER_BY_APPROVAL}`).all();
    const costItems = db.prepare(`SELECT * FROM cost_items ${ORDER_BY_APPROVAL}`).all();
    const changeOrders = db.prepare(`SELECT * FROM change_orders ${ORDER_BY_APPROVAL}`).all();
    const dailyLogs = db.prepare(`SELECT * FROM daily_site_logs ${ORDER_BY_APPROVAL}`).all();
    const ncrs = db.prepare(`SELECT * FROM qaqc_ncrs ${ORDER_BY_APPROVAL}`).all();
    const inspections = db.prepare(`SELECT * FROM qaqc_inspections ${ORDER_BY_APPROVAL}`).all();
    const hseLogs = db.prepare(`SELECT * FROM hse_logs ${ORDER_BY_APPROVAL}`).all();
    const auditLogs = db.prepare("SELECT * FROM audit_logs ORDER BY id DESC LIMIT 50").all();

    const lookupRows = db
      .prepare("SELECT kind, value FROM lookup_values WHERE is_active = 1 ORDER BY sort_order ASC, value ASC")
      .all() as { kind: string; value: string }[];
    const filterOptions: Record<string, string[]> = {};
    for (const r of lookupRows) {
      if (!filterOptions[r.kind]) filterOptions[r.kind] = [];
      if (!filterOptions[r.kind].includes(r.value)) filterOptions[r.kind].push(r.value);
    }

    return NextResponse.json({
      pendingApprovalsCount: getPendingApprovalsCount(),
      filterOptions,
      drawings,
      revisions,
      milestones,
      costItems,
      changeOrders,
      dailyLogs,
      ncrs,
      inspections,
      hseLogs,
      auditLogs,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load input workspace records" },
      { status: 500 }
    );
  }
}
