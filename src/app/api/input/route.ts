import { NextResponse } from "next/server";
import { getActiveProjectId } from "@/lib/auth";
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
    const db = await getDb();
    const projectId = await getActiveProjectId();

    const [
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
      lookupRows,
      pendingApprovalsCount,
    ] = await Promise.all([
      db.query(
        `
        SELECT d.*,
          (SELECT r.rev_code FROM drawing_revisions r WHERE r.drawing_id = d.id ORDER BY r.rev_num DESC, r.id DESC LIMIT 1) AS latest_rev,
          (SELECT r.submitted_date FROM drawing_revisions r WHERE r.drawing_id = d.id ORDER BY r.rev_num DESC, r.id DESC LIMIT 1) AS latest_date,
          (SELECT r.remark FROM drawing_revisions r WHERE r.drawing_id = d.id ORDER BY r.rev_num DESC, r.id DESC LIMIT 1) AS latest_remark
        FROM drawings d
        WHERE d.project_id = ?
        ORDER BY CASE d.approval_status
          WHEN 'Changes Requested' THEN 0
          WHEN 'Pending Approval' THEN 1
          WHEN 'Rejected' THEN 2
          ELSE 3 END, d.id DESC
      `,
        [projectId]
      ),
      db.query(
        `
        SELECT r.*, d.title AS drawing_title, d.sheet_no, d.discipline, d.location
        FROM drawing_revisions r
        JOIN drawings d ON d.id = r.drawing_id
        WHERE d.project_id = ?
        ORDER BY CASE r.approval_status
          WHEN 'Changes Requested' THEN 0
          WHEN 'Pending Approval' THEN 1
          WHEN 'Rejected' THEN 2
          ELSE 3 END, r.id DESC
      `,
        [projectId]
      ),
      db.query(`SELECT * FROM wbs_milestones WHERE project_id = ? ${ORDER_BY_APPROVAL}`, [projectId]),
      db.query(`SELECT * FROM cost_items WHERE project_id = ? ${ORDER_BY_APPROVAL}`, [projectId]),
      db.query(`SELECT * FROM change_orders WHERE project_id = ? ${ORDER_BY_APPROVAL}`, [projectId]),
      db.query(`SELECT * FROM daily_site_logs WHERE project_id = ? ${ORDER_BY_APPROVAL}`, [projectId]),
      db.query(`SELECT * FROM qaqc_ncrs WHERE project_id = ? ${ORDER_BY_APPROVAL}`, [projectId]),
      db.query(`SELECT * FROM qaqc_inspections WHERE project_id = ? ${ORDER_BY_APPROVAL}`, [projectId]),
      db.query(`SELECT * FROM hse_logs WHERE project_id = ? ${ORDER_BY_APPROVAL}`, [projectId]),
      db.query("SELECT * FROM audit_logs ORDER BY id DESC LIMIT 50"),
      db.query<{ kind: string; value: string }>(
        "SELECT kind, value FROM lookup_values WHERE is_active = 1 ORDER BY sort_order ASC, value ASC"
      ),
      getPendingApprovalsCount(projectId),
    ]);

    const filterOptions: Record<string, string[]> = {};
    for (const r of lookupRows) {
      if (!filterOptions[r.kind]) filterOptions[r.kind] = [];
      if (!filterOptions[r.kind].includes(r.value)) filterOptions[r.kind].push(r.value);
    }

    return NextResponse.json({
      pendingApprovalsCount,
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
