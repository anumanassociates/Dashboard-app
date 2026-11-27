import type { DemoUser } from "./auth";
import { nowUtc, type DbClient } from "./db";

export type RfiAggregateStatus =
  | "Draft"
  | "Submitted"
  | "Returned"
  | "Active"
  | "Partially Approved"
  | "Closed"
  | "Cancelled";

export async function initRfiSchema(db: DbClient) {
  const pk = db.isPostgres ? "SERIAL PRIMARY KEY" : "INTEGER PRIMARY KEY AUTOINCREMENT";
  const tsDefault = db.isPostgres
    ? "TEXT NOT NULL DEFAULT TO_CHAR(NOW() AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS')"
    : "TEXT NOT NULL DEFAULT (datetime('now'))";

  await db.exec(`
    CREATE TABLE IF NOT EXISTS rfi_sequences (
      seq_key TEXT PRIMARY KEY,
      last_num INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS rfi_checklist_templates (
      id ${pk},
      discipline TEXT NOT NULL,
      activity TEXT NOT NULL,
      version TEXT NOT NULL DEFAULT 'v1.0',
      itp_ref TEXT NOT NULL,
      is_active INTEGER NOT NULL DEFAULT 1,
      UNIQUE(discipline, activity, version)
    );

    CREATE TABLE IF NOT EXISTS rfi_checklist_items (
      id ${pk},
      template_id INTEGER NOT NULL REFERENCES rfi_checklist_templates(id) ON DELETE CASCADE,
      item_order INTEGER NOT NULL,
      item_code TEXT NOT NULL,
      description TEXT NOT NULL,
      response_type TEXT NOT NULL DEFAULT 'Pass/Fail/NA',
      tolerance_spec TEXT,
      is_mandatory INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS rfi_requests (
      id ${pk},
      project_code TEXT NOT NULL DEFAULT 'SP-CXO',
      request_number TEXT UNIQUE,
      building TEXT NOT NULL,
      floor_level TEXT NOT NULL,
      zone_grid TEXT NOT NULL,
      discipline TEXT NOT NULL,
      activity TEXT NOT NULL,
      sub_activity TEXT,
      inspection_stage TEXT NOT NULL DEFAULT 'Witness Point',
      is_hold_point INTEGER NOT NULL DEFAULT 0,
      hold_point_status TEXT NOT NULL DEFAULT 'None',
      hold_point_released_by TEXT,
      hold_point_released_at TEXT,
      contractor TEXT NOT NULL DEFAULT 'Apex Civil & MEP Contractors',
      work_description TEXT NOT NULL,
      drawing_ref TEXT,
      drawing_rev TEXT,
      itp_ref TEXT,
      checklist_template_id INTEGER REFERENCES rfi_checklist_templates(id),
      checklist_version TEXT,
      preferred_date TEXT,
      remarks TEXT,
      attachment_note TEXT,
      current_cycle INTEGER NOT NULL DEFAULT 1,
      aggregate_status TEXT NOT NULL DEFAULT 'Draft',
      return_reason TEXT,
      withdrawal_status TEXT NOT NULL DEFAULT 'None',
      withdrawal_reason TEXT,
      withdrawal_decision_reason TEXT,
      created_by TEXT NOT NULL,
      created_at ${tsDefault},
      submitted_at TEXT,
      updated_at ${tsDefault}
    );

    CREATE TABLE IF NOT EXISTS rfi_work_portions (
      id ${pk},
      request_id INTEGER NOT NULL REFERENCES rfi_requests(id) ON DELETE CASCADE,
      portion_code TEXT NOT NULL,
      description TEXT NOT NULL,
      internal_status TEXT NOT NULL DEFAULT 'Pending',
      consultant_status TEXT NOT NULL DEFAULT 'Not Available',
      current_state TEXT NOT NULL DEFAULT 'Pending',
      release_state TEXT NOT NULL DEFAULT 'Controlled',
      current_cycle INTEGER NOT NULL DEFAULT 1,
      updated_at ${tsDefault},
      UNIQUE(request_id, portion_code)
    );

    CREATE TABLE IF NOT EXISTS rfi_cycles (
      id ${pk},
      request_id INTEGER NOT NULL REFERENCES rfi_requests(id) ON DELETE CASCADE,
      cycle_number INTEGER NOT NULL,
      status TEXT NOT NULL DEFAULT 'Open',
      created_reason TEXT NOT NULL DEFAULT 'Initial Inspection Cycle',
      internal_assigned_to TEXT,
      internal_scheduled_at TEXT,
      internal_event_status TEXT NOT NULL DEFAULT 'Pending',
      consultant_assigned_to TEXT,
      consultant_scheduled_at TEXT,
      consultant_event_status TEXT NOT NULL DEFAULT 'Not Available',
      opened_at ${tsDefault},
      completed_at TEXT,
      UNIQUE(request_id, cycle_number)
    );

    CREATE TABLE IF NOT EXISTS rfi_checklist_responses (
      id ${pk},
      request_id INTEGER NOT NULL REFERENCES rfi_requests(id) ON DELETE CASCADE,
      cycle_number INTEGER NOT NULL,
      portion_id INTEGER NOT NULL REFERENCES rfi_work_portions(id) ON DELETE CASCADE,
      item_id INTEGER NOT NULL,
      item_code TEXT NOT NULL,
      item_description TEXT NOT NULL,
      is_mandatory INTEGER NOT NULL DEFAULT 1,
      result TEXT NOT NULL,
      measured_value TEXT,
      remarks TEXT,
      evidence_ref TEXT,
      recorded_by TEXT NOT NULL,
      recorded_at ${tsDefault},
      UNIQUE(request_id, cycle_number, portion_id, item_id)
    );

    CREATE TABLE IF NOT EXISTS rfi_observations (
      id ${pk},
      request_id INTEGER NOT NULL REFERENCES rfi_requests(id) ON DELETE CASCADE,
      cycle_number INTEGER NOT NULL,
      portion_id INTEGER NOT NULL REFERENCES rfi_work_portions(id) ON DELETE CASCADE,
      portion_code TEXT NOT NULL,
      checklist_response_id INTEGER,
      description TEXT NOT NULL,
      severity TEXT NOT NULL DEFAULT 'Major',
      status TEXT NOT NULL DEFAULT 'Open',
      due_date TEXT,
      raised_by TEXT NOT NULL,
      raised_at ${tsDefault}
    );

    CREATE TABLE IF NOT EXISTS rfi_rectifications (
      id ${pk},
      observation_id INTEGER NOT NULL REFERENCES rfi_observations(id) ON DELETE CASCADE,
      submission_number INTEGER NOT NULL,
      action_taken TEXT NOT NULL,
      evidence_note TEXT NOT NULL,
      submitted_by TEXT NOT NULL,
      submitted_at ${tsDefault},
      verification_outcome TEXT NOT NULL DEFAULT 'Pending',
      verification_reason TEXT,
      verified_by TEXT,
      verified_at TEXT
    );

    CREATE TABLE IF NOT EXISTS rfi_approvals (
      id ${pk},
      request_id INTEGER NOT NULL REFERENCES rfi_requests(id) ON DELETE CASCADE,
      cycle_number INTEGER NOT NULL,
      stage TEXT NOT NULL,
      portion_id INTEGER,
      portion_code TEXT,
      decision TEXT NOT NULL,
      reason TEXT,
      decided_by TEXT NOT NULL,
      decided_role TEXT NOT NULL,
      decided_at ${tsDefault}
    );

    CREATE TABLE IF NOT EXISTS rfi_cycle_reports (
      id ${pk},
      request_id INTEGER NOT NULL REFERENCES rfi_requests(id) ON DELETE CASCADE,
      cycle_number INTEGER NOT NULL,
      report_type TEXT NOT NULL DEFAULT 'Consolidated',
      version INTEGER NOT NULL,
      summary_text TEXT NOT NULL,
      snapshot_json TEXT NOT NULL,
      generated_by TEXT NOT NULL,
      generated_at ${tsDefault}
    );
  `);
}

export async function seedRfiData(db: DbClient) {
  const tplCountRow = await db.queryOne<{ c: number | string }>("SELECT COUNT(*) AS c FROM rfi_checklist_templates");
  if (Number(tplCountRow?.c ?? 0) === 0) {
    const insTplSql =
      "INSERT INTO rfi_checklist_templates (discipline, activity, version, itp_ref, is_active) VALUES (?, ?, ?, ?, 1)";
    const insItemSql =
      "INSERT INTO rfi_checklist_items (template_id, item_order, item_code, description, response_type, tolerance_spec, is_mandatory) VALUES (?, ?, ?, ?, ?, ?, ?)";

    const t1 = await db.insert(insTplSql, ["Structure", "Reinforcement & Rebar Inspection", "v1.2", "ITP-STR-04"]);
    await db.run(insItemSql, [t1, 1, "STR-01", "Rebar diameter, grade & bar bending schedule match approved GFC", "Pass/Fail/NA", "Zero grade deviation", 1]);
    await db.run(insItemSql, [t1, 2, "STR-02", "Stirrup / link spacing & lap length check", "Measurement", "150mm c/c ±10mm", 1]);
    await db.run(insItemSql, [t1, 3, "STR-03", "Concrete cover blocks secured cleanly at soffit/sides", "Measurement", "40mm ±3mm", 1]);
    await db.run(insItemSql, [t1, 4, "STR-04", "Formwork cleanliness, tie-wires bent inward & MEP sleeves fixed", "Pass/Fail/NA", "Visual + dimensional", 0]);

    const t2 = await db.insert(insTplSql, ["MEPF", "Chilled Water Pipe Hydro-Test", "v1.0", "ITP-MEP-09"]);
    await db.run(insItemSql, [t2, 1, "MEP-01", "Pipe support hangers, anchors & slope alignment verified", "Pass/Fail/NA", "As per approved shop dwg", 1]);
    await db.run(insItemSql, [t2, 2, "MEP-02", "Hydrostatic test pressure held for 24 hrs with calibrated gauge", "Measurement", "12.0 Bar (Zero drop)", 1]);
    await db.run(insItemSql, [t2, 3, "MEP-03", "Weld joints / flanged connections checked for zero weeping", "Pass/Fail/NA", "100% joint inspection", 1]);

    const t3 = await db.insert(insTplSql, ["Architecture", "Waterproofing & Ponding Test", "v1.1", "ITP-ARC-06"]);
    await db.run(insItemSql, [t3, 1, "ARC-01", "Substrate surface preparation, fillet coving & primer coat", "Pass/Fail/NA", "Clean & moisture <5%", 1]);
    await db.run(insItemSql, [t3, 2, "ARC-02", "Membrane dry film thickness & turn-up height", "Measurement", "1.5mm min / 300mm turn-up", 1]);
    await db.run(insItemSql, [t3, 3, "ARC-03", "48-hour flood / ponding test with zero soffit dampness", "Pass/Fail/NA", "48 hrs continuous", 1]);

    const t4 = await db.insert(insTplSql, ["Electrical", "Earthing & Megger Insulation Test", "v1.0", "ITP-ELE-03"]);
    await db.run(insItemSql, [t4, 1, "ELE-01", "Earth pit resistance measurement", "Measurement", "< 1.5 Ohm", 1]);
    await db.run(insItemSql, [t4, 2, "ELE-02", "Cable insulation IR Megger test", "Measurement", "> 500 MOhm", 1]);
  }

  const rfiCountRow = await db.queryOne<{ c: number | string }>("SELECT COUNT(*) AS c FROM rfi_requests");
  if (Number(rfiCountRow?.c ?? 0) > 0) return;

  const tMinus2d = nowUtc(-2);
  const tMinus1d = nowUtc(-1);
  const tMinus3h = nowUtc(-0.125);

  await db.transaction(async (tx) => {
    await tx.run("INSERT INTO rfi_sequences (seq_key, last_num) VALUES ('SP-CXO-2026', 3) ON CONFLICT (seq_key) DO NOTHING");

    const r1 = await tx.insert(
      `INSERT INTO rfi_requests (
        project_code, request_number, building, floor_level, zone_grid, discipline,
        activity, sub_activity, inspection_stage, is_hold_point, hold_point_status,
        contractor, work_description, drawing_ref, drawing_rev, itp_ref,
        checklist_template_id, checklist_version, preferred_date, remarks,
        current_cycle, aggregate_status, created_by, submitted_at
      ) VALUES (
        'SP-CXO', 'RFI-SP-2026-0001', 'AB Building', 'Third Floor', 'Grid B4-B8', 'Structure',
        'Reinforcement & Rebar Inspection', 'Core Column Cage & Links', 'Hold Point', 1, 'Active',
        'Larsen Structural Works', 'Vertical column reinforcement & confining stirrup placement before shutter closure',
        'S-302', 'R2', 'ITP-STR-04', 1, 'v1.2', '2026-11-26', 'Appendix A Structural Pilot',
        2, 'Partially Approved', 'Vikram Patel', ?
      )`,
      [tMinus2d]
    );

    const p1c1 = await tx.insert(
      `INSERT INTO rfi_work_portions (request_id, portion_code, description, internal_status, consultant_status, current_state, release_state, current_cycle)
       VALUES (?, 'C1', 'Column C1 North Core Grid B4', 'Approved', 'Approved', 'Released', 'Released', 1)`,
      [r1]
    );
    const p1c2 = await tx.insert(
      `INSERT INTO rfi_work_portions (request_id, portion_code, description, internal_status, consultant_status, current_state, release_state, current_cycle)
       VALUES (?, 'C2', 'Column C2 Center Core Grid B6', 'Approved', 'Approved', 'Released', 'Released', 1)`,
      [r1]
    );
    const p1c3 = await tx.insert(
      `INSERT INTO rfi_work_portions (request_id, portion_code, description, internal_status, consultant_status, current_state, release_state, current_cycle)
       VALUES (?, 'C3', 'Column C3 South Core Grid B8', 'Rectification', 'Not Available', 'Rectification', 'Controlled', 2)`,
      [r1]
    );

    await tx.run(
      `INSERT INTO rfi_cycles (request_id, cycle_number, status, created_reason, internal_assigned_to, internal_scheduled_at, internal_event_status, consultant_assigned_to, consultant_scheduled_at, consultant_event_status, opened_at, completed_at)
       VALUES (?, 1, 'Completed', 'Initial Inspection Cycle', 'Meera Iyer', '2026-11-24 10:00', 'Approved', 'Dr. Arvind Menon', '2026-11-24 15:00', 'Approved', ?, ?)`,
      [r1, tMinus2d, tMinus1d]
    );
    await tx.run(
      `INSERT INTO rfi_cycles (request_id, cycle_number, status, created_reason, internal_assigned_to, internal_scheduled_at, internal_event_status, consultant_event_status)
       VALUES (?, 2, 'In Progress', 'Reinspection for Portion C3 Rectification', 'Meera Iyer', '2026-11-26 11:00', 'In Progress', 'Not Available')`,
      [r1]
    );

    const respC3Fail = await tx.insert(
      `INSERT INTO rfi_checklist_responses (request_id, cycle_number, portion_id, item_id, item_code, item_description, is_mandatory, result, measured_value, remarks, evidence_ref, recorded_by)
       VALUES (?, 1, ?, 2, 'STR-02', 'Stirrup / link spacing & lap length check', 1, 'Fail', '195mm c/c (Spec 150mm)', 'Spacing exceeded max tolerance in middle zone', 'photo-c3-stirrup.jpg', 'Meera Iyer')`,
      [r1, p1c3]
    );
    await tx.run(
      `INSERT INTO rfi_checklist_responses (request_id, cycle_number, portion_id, item_id, item_code, item_description, is_mandatory, result, measured_value, remarks, recorded_by)
       VALUES (?, 1, ?, 1, 'STR-01', 'Rebar diameter, grade & bar bending schedule match approved GFC', 1, 'Pass', 'Fe550D 25mm verified', 'OK', 'Meera Iyer')`,
      [r1, p1c1]
    );
    await tx.run(
      `INSERT INTO rfi_checklist_responses (request_id, cycle_number, portion_id, item_id, item_code, item_description, is_mandatory, result, measured_value, remarks, recorded_by)
       VALUES (?, 1, ?, 1, 'STR-01', 'Rebar diameter, grade & bar bending schedule match approved GFC', 1, 'Pass', 'Fe550D 25mm verified', 'OK', 'Meera Iyer')`,
      [r1, p1c2]
    );

    const obs1 = await tx.insert(
      `INSERT INTO rfi_observations (request_id, cycle_number, portion_id, portion_code, checklist_response_id, description, severity, status, due_date, raised_by)
       VALUES (?, 1, ?, 'C3', ?, 'Stirrup spacing at C3 mid-height measured 195mm vs 150mm GFC requirement. Add 2 extra 10mm links.', 'Major', 'Submitted', '2026-11-27', 'Meera Iyer')`,
      [r1, p1c3, respC3Fail]
    );

    await tx.run(
      `INSERT INTO rfi_rectifications (observation_id, submission_number, action_taken, evidence_note, submitted_by, verification_outcome)
       VALUES (?, 1, 'Inserted additional 10mm Fe550D stirrup links at 145mm c/c and re-tied spacers.', 'rectified-c3-tape-photo.jpg', 'Vikram Patel', 'Pending')`,
      [obs1]
    );

    await tx.run(
      `INSERT INTO rfi_approvals (request_id, cycle_number, stage, portion_id, portion_code, decision, reason, decided_by, decided_role)
       VALUES
         (?, 1, 'INTERNAL_QAQC', ?, 'C1', 'Approved', 'All checklist items passed within tolerance', 'Meera Iyer', 'QAQC_ENGINEER'),
         (?, 1, 'INTERNAL_QAQC', ?, 'C2', 'Approved', 'All checklist items passed within tolerance', 'Meera Iyer', 'QAQC_ENGINEER'),
         (?, 1, 'CONSULTANT', ?, 'C1', 'Approved', 'Verified on site; concrete pour cleared for C1 (subject to Hold Point release)', 'Dr. Arvind Menon', 'CONSULTANT'),
         (?, 1, 'CONSULTANT', ?, 'C2', 'Approved', 'Verified on site; concrete pour cleared for C2', 'Dr. Arvind Menon', 'CONSULTANT')`,
      [r1, p1c1, r1, p1c2, r1, p1c1, r1, p1c2]
    );

    await tx.run(
      `INSERT INTO rfi_cycle_reports (request_id, cycle_number, report_type, version, summary_text, snapshot_json, generated_by)
       VALUES (?, 1, 'Consolidated', 1, 'Cycle 1: C1 & C2 Approved by Internal QA/QC & Consultant. C3 failed STR-02 and moved to Cycle 2 rectification.', '{}', 'Meera Iyer')`,
      [r1]
    );

    const r2 = await tx.insert(
      `INSERT INTO rfi_requests (
        project_code, request_number, building, floor_level, zone_grid, discipline,
        activity, sub_activity, inspection_stage, is_hold_point, hold_point_status,
        contractor, work_description, drawing_ref, drawing_rev, itp_ref,
        checklist_template_id, checklist_version, preferred_date,
        current_cycle, aggregate_status, created_by, submitted_at
      ) VALUES (
        'SP-CXO', 'RFI-SP-2026-0002', 'CD Building', 'Second Floor', 'Shaft S1-S2', 'MEPF',
        'Chilled Water Pipe Hydro-Test', 'Riser Branch Pressure Hold', 'Witness Point', 0, 'None',
        'ThermFlow MEP Services', '24-hour hydrostatic test at 12 Bar on chilled water header risers',
        'M-204', 'R1', 'ITP-MEP-09', 2, 'v1.0', '2026-11-26',
        1, 'Active', 'Vikram Patel', ?
      )`,
      [tMinus1d]
    );
    await tx.run(
      `INSERT INTO rfi_work_portions (request_id, portion_code, description, internal_status, consultant_status, current_state, release_state, current_cycle)
       VALUES (?, 'M1', 'Riser Shaft S1 North Header', 'Approved', 'Pending External', 'External Pending', 'Controlled', 1)`,
      [r2]
    );
    await tx.run(
      `INSERT INTO rfi_work_portions (request_id, portion_code, description, internal_status, consultant_status, current_state, release_state, current_cycle)
       VALUES (?, 'M2', 'Riser Shaft S2 South Header', 'Approved', 'Pending External', 'External Pending', 'Controlled', 1)`,
      [r2]
    );
    await tx.run(
      `INSERT INTO rfi_cycles (request_id, cycle_number, status, created_reason, internal_assigned_to, internal_scheduled_at, internal_event_status, consultant_assigned_to, consultant_scheduled_at, consultant_event_status)
       VALUES (?, 1, 'In Progress', 'Initial Inspection Cycle', 'Meera Iyer', '2026-11-25 14:00', 'Approved', 'Dr. Arvind Menon', '2026-11-26 16:00', 'Scheduled')`,
      [r2]
    );

    const r3 = await tx.insert(
      `INSERT INTO rfi_requests (
        project_code, request_number, building, floor_level, zone_grid, discipline,
        activity, sub_activity, inspection_stage, is_hold_point, hold_point_status,
        contractor, work_description, drawing_ref, drawing_rev, itp_ref,
        checklist_template_id, checklist_version, preferred_date,
        current_cycle, aggregate_status, created_by, submitted_at
      ) VALUES (
        'SP-CXO', 'RFI-SP-2026-0003', 'EF Building', 'Basement', 'Sump Area A', 'Architecture',
        'Waterproofing & Ponding Test', 'Crystalline & Membrane Coat', 'Witness Point', 0, 'None',
        'ShieldTech Coatings', '48-hour water ponding leak test for underground domestic sump tank',
        'A-112', 'R0', 'ITP-ARC-06', 3, 'v1.1', '2026-11-27',
        1, 'Submitted', 'Vikram Patel', ?
      )`,
      [tMinus3h]
    );
    await tx.run(
      `INSERT INTO rfi_work_portions (request_id, portion_code, description, internal_status, consultant_status, current_state, release_state, current_cycle)
       VALUES (?, 'W1', 'Sump Compartment 1 (Potable)', 'Pending', 'Not Available', 'Pending', 'Controlled', 1)`,
      [r3]
    );
    await tx.run(
      `INSERT INTO rfi_cycles (request_id, cycle_number, status, created_reason, internal_event_status, consultant_event_status)
       VALUES (?, 1, 'Open', 'Initial Inspection Cycle', 'Pending', 'Not Available')`,
      [r3]
    );
  });
}

export async function allocateNextRfiNumber(db: DbClient, projectCode = "SP-CXO"): Promise<string> {
  const year = new Date().getFullYear();
  const seqKey = `${projectCode}-${year}`;
  await db.run("INSERT INTO rfi_sequences (seq_key, last_num) VALUES (?, 0) ON CONFLICT (seq_key) DO NOTHING", [seqKey]);
  await db.run("UPDATE rfi_sequences SET last_num = last_num + 1 WHERE seq_key = ?", [seqKey]);
  const row = await db.queryOne<{ last_num: number | string }>("SELECT last_num FROM rfi_sequences WHERE seq_key = ?", [seqKey]);
  const seqStr = String(Number(row?.last_num ?? 1)).padStart(4, "0");
  return `RFI-SP-${year}-${seqStr}`;
}

export async function recomputeRequestAggregateStatus(db: DbClient, requestId: number): Promise<RfiAggregateStatus> {
  const req = await db.queryOne<Record<string, unknown>>("SELECT * FROM rfi_requests WHERE id = ?", [requestId]);
  if (!req) return "Draft";

  const nowStr = nowUtc();
  if (req.withdrawal_status === "Approved") {
    await db.run("UPDATE rfi_requests SET aggregate_status = 'Cancelled', updated_at = ? WHERE id = ?", [nowStr, requestId]);
    return "Cancelled";
  }

  const currentStatus = String(req.aggregate_status);
  if (currentStatus === "Draft" || currentStatus === "Returned" || currentStatus === "Cancelled") {
    return currentStatus as RfiAggregateStatus;
  }

  const portions = await db.query<Record<string, unknown>>(
    "SELECT * FROM rfi_work_portions WHERE request_id = ?",
    [requestId]
  );

  if (portions.length === 0) return currentStatus as RfiAggregateStatus;

  const releasedCount = portions.filter((p) => p.release_state === "Released").length;
  const internalApprovedCount = portions.filter((p) => p.internal_status === "Approved").length;
  const allReleased = releasedCount === portions.length;
  const holdReleased = Number(req.is_hold_point) === 0 || req.hold_point_status === "Released";

  let nextStatus: RfiAggregateStatus = "Active";
  if (allReleased && holdReleased) {
    nextStatus = "Closed";
  } else if (releasedCount > 0 || (internalApprovedCount > 0 && internalApprovedCount < portions.length)) {
    nextStatus = "Partially Approved";
  } else {
    const cycle = await db.queryOne<Record<string, unknown>>(
      "SELECT * FROM rfi_cycles WHERE request_id = ? AND cycle_number = ?",
      [requestId, Number(req.current_cycle)]
    );
    if (cycle && cycle.internal_event_status === "Pending" && !cycle.internal_assigned_to) {
      nextStatus = "Submitted";
    } else {
      nextStatus = "Active";
    }
  }

  await db.run("UPDATE rfi_requests SET aggregate_status = ?, updated_at = ? WHERE id = ?", [
    nextStatus,
    nowStr,
    requestId,
  ]);
  return nextStatus;
}

export async function getRfiOverviewPayload(db: DbClient) {
  const requests = await db.query<Record<string, unknown>>(`
    SELECT r.*,
      (SELECT COUNT(*) FROM rfi_work_portions p WHERE p.request_id = r.id) AS portion_count,
      (SELECT COUNT(*) FROM rfi_work_portions p WHERE p.request_id = r.id AND p.release_state = 'Released') AS released_count,
      (SELECT COUNT(*) FROM rfi_work_portions p WHERE p.request_id = r.id AND p.internal_status = 'Approved') AS internal_approved_count,
      (SELECT COUNT(*) FROM rfi_observations o WHERE o.request_id = r.id AND o.status != 'Verified') AS open_observations_count,
      (SELECT c.internal_assigned_to FROM rfi_cycles c WHERE c.request_id = r.id AND c.cycle_number = r.current_cycle LIMIT 1) AS internal_inspector,
      (SELECT c.internal_scheduled_at FROM rfi_cycles c WHERE c.request_id = r.id AND c.cycle_number = r.current_cycle LIMIT 1) AS internal_scheduled_at,
      (SELECT c.consultant_scheduled_at FROM rfi_cycles c WHERE c.request_id = r.id AND c.cycle_number = r.current_cycle LIMIT 1) AS consultant_scheduled_at,
      (SELECT COUNT(*) FROM rfi_cycle_reports rep WHERE rep.request_id = r.id) AS report_count
    FROM rfi_requests r
    ORDER BY r.id DESC
  `);

  const templates = await db.query<Record<string, unknown>>(
    "SELECT * FROM rfi_checklist_templates WHERE is_active = 1 ORDER BY discipline ASC, activity ASC"
  );

  const templateItems = await db.query<Record<string, unknown>>(
    "SELECT * FROM rfi_checklist_items ORDER BY template_id ASC, item_order ASC"
  );

  const allPortions = await db.query<Record<string, unknown>>("SELECT * FROM rfi_work_portions");

  const summary = {
    totalRequests: requests.length,
    draftCount: requests.filter((r) => r.aggregate_status === "Draft").length,
    submittedCount: requests.filter((r) => r.aggregate_status === "Submitted").length,
    returnedCount: requests.filter((r) => r.aggregate_status === "Returned").length,
    activeCount: requests.filter((r) => r.aggregate_status === "Active").length,
    partiallyApprovedCount: requests.filter((r) => r.aggregate_status === "Partially Approved").length,
    closedCount: requests.filter((r) => r.aggregate_status === "Closed").length,
    cancelledCount: requests.filter((r) => r.aggregate_status === "Cancelled").length,
    consultantEligibleCount: allPortions.filter((p) => p.internal_status === "Approved" && p.consultant_status !== "Approved").length,
    openObservationsCount: requests.reduce((s, r) => s + Number(r.open_observations_count || 0), 0),
    totalPortions: allPortions.length,
    releasedPortions: allPortions.filter((p) => p.release_state === "Released").length,
    portionPassRatePct:
      allPortions.length > 0
        ? Number(((allPortions.filter((p) => p.internal_status === "Approved").length / allPortions.length) * 100).toFixed(1))
        : 100,
    holdPointsPending: requests.filter((r) => Number(r.is_hold_point) === 1 && r.hold_point_status !== "Released" && r.aggregate_status !== "Cancelled").length,
  };

  return { requests, templates, templateItems, summary };
}

export async function getRfiDetail(db: DbClient, requestId: number, user?: DemoUser | null) {
  const request = await db.queryOne<Record<string, unknown>>("SELECT * FROM rfi_requests WHERE id = ?", [requestId]);
  if (!request) return null;

  let portions = await db.query<Record<string, unknown>>(
    "SELECT * FROM rfi_work_portions WHERE request_id = ? ORDER BY portion_code ASC",
    [requestId]
  );

  if (user?.role === "CONSULTANT") {
    portions = portions.filter(
      (p) =>
        p.internal_status === "Approved" ||
        p.consultant_status === "Approved" ||
        p.consultant_status === "Rejected" ||
        p.consultant_status === "On Hold"
    );
  }

  const cycles = await db.query("SELECT * FROM rfi_cycles WHERE request_id = ? ORDER BY cycle_number ASC", [requestId]);

  const checklistItems = request.checklist_template_id
    ? await db.query("SELECT * FROM rfi_checklist_items WHERE template_id = ? ORDER BY item_order ASC", [
        Number(request.checklist_template_id),
      ])
    : [];

  const responses = await db.query(
    "SELECT * FROM rfi_checklist_responses WHERE request_id = ? ORDER BY cycle_number DESC, portion_id ASC, item_id ASC",
    [requestId]
  );

  const observations = await db.query<Record<string, unknown>>(
    "SELECT * FROM rfi_observations WHERE request_id = ? ORDER BY id DESC",
    [requestId]
  );

  const rectifications = await db.query(
    `SELECT rec.*
     FROM rfi_rectifications rec
     JOIN rfi_observations obs ON obs.id = rec.observation_id
     WHERE obs.request_id = ?
     ORDER BY rec.observation_id ASC, rec.submission_number ASC`,
    [requestId]
  );

  const approvals = await db.query("SELECT * FROM rfi_approvals WHERE request_id = ? ORDER BY id DESC", [requestId]);

  const reports = await db.query(
    "SELECT * FROM rfi_cycle_reports WHERE request_id = ? ORDER BY cycle_number DESC, version DESC",
    [requestId]
  );

  const auditLogs = await db.query(
    "SELECT * FROM audit_logs WHERE entity_type LIKE 'rfi%' AND entity_label LIKE ? ORDER BY id DESC LIMIT 60",
    [`%#${requestId}%`]
  );

  return {
    request,
    portions,
    cycles,
    checklistItems,
    responses,
    observations,
    rectifications,
    approvals,
    reports,
    auditLogs,
  };
}
