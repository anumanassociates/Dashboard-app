import { nowUtc, type ApprovalStatus, type DbClient } from "./db";

export interface DynamicFormField {
  id: string;
  label: string;
  type:
    | "short_text"
    | "long_text"
    | "number"
    | "date"
    | "time"
    | "select"
    | "yes_no"
    | "checkbox"
    | "file"
    | "signature"
    | "employee_selector"
    | "location_selector"
    | "activity_selector"
    | "quantity"
    | "currency"
    | "checklist";
  required?: boolean;
  placeholder?: string;
  options?: string[];
  showOnCard?: boolean;
  showAsBadge?: boolean;
  conditionalOn?: {
    fieldId: string;
    operator: "equals" | "not_equals";
    value: string;
  };
}

export interface DynamicFormSchema {
  sections: {
    id: string;
    title: string;
    fields: DynamicFormField[];
  }[];
}

export async function initV12Schema(db: DbClient) {
  const pk = db.isPostgres ? "SERIAL PRIMARY KEY" : "INTEGER PRIMARY KEY AUTOINCREMENT";
  const tsDefault = db.isPostgres
    ? "TEXT NOT NULL DEFAULT TO_CHAR(NOW() AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS')"
    : "TEXT NOT NULL DEFAULT (datetime('now'))";

  await db.exec(`
    CREATE TABLE IF NOT EXISTS companies (
      id ${pk},
      code TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      deployment_model TEXT NOT NULL DEFAULT 'Model B - Shared App / Isolated DB',
      isolation_key TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'Active',
      created_at ${tsDefault}
    );

    CREATE TABLE IF NOT EXISTS company_employees (
      id ${pk},
      company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
      emp_code TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      email TEXT NOT NULL,
      mobile TEXT,
      department TEXT NOT NULL,
      designation TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'Active',
      created_at ${tsDefault}
    );

    CREATE TABLE IF NOT EXISTS projects (
      id ${pk},
      company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
      code TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      client TEXT NOT NULL,
      location TEXT NOT NULL,
      pm_name TEXT NOT NULL,
      start_date TEXT NOT NULL,
      planned_end_date TEXT NOT NULL,
      currency TEXT NOT NULL DEFAULT 'USD',
      enabled_modules_json TEXT NOT NULL DEFAULT '["design","execution","daily_log","quality_safety"]',
      schedule_source TEXT NOT NULL DEFAULT 'Primavera P6 XER',
      status TEXT NOT NULL DEFAULT 'Active',
      created_at ${tsDefault}
    );

    CREATE TABLE IF NOT EXISTS project_members (
      id ${pk},
      project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
      employee_id INTEGER NOT NULL REFERENCES company_employees(id) ON DELETE CASCADE,
      project_role TEXT NOT NULL,
      UNIQUE(project_id, employee_id)
    );

    CREATE TABLE IF NOT EXISTS schedule_versions (
      id ${pk},
      project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
      version_no INTEGER NOT NULL,
      label TEXT NOT NULL,
      source_format TEXT NOT NULL DEFAULT 'Custom Builder',
      source_filename TEXT,
      uploaded_by TEXT NOT NULL,
      approval_status TEXT NOT NULL DEFAULT 'Approved',
      is_active INTEGER NOT NULL DEFAULT 1,
      notes TEXT,
      created_at ${tsDefault}
    );

    CREATE TABLE IF NOT EXISTS wbs_nodes (
      id ${pk},
      project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
      version_id INTEGER NOT NULL REFERENCES schedule_versions(id) ON DELETE CASCADE,
      parent_id INTEGER,
      wbs_code TEXT NOT NULL,
      node_name TEXT NOT NULL,
      node_type TEXT NOT NULL DEFAULT 'Executable Activity',
      source_activity_id TEXT,
      hierarchy_level INTEGER NOT NULL DEFAULT 1,
      discipline TEXT NOT NULL DEFAULT 'Structure',
      location TEXT NOT NULL DEFAULT 'Tower A',
      planned_start TEXT,
      planned_finish TEXT,
      planned_duration INTEGER NOT NULL DEFAULT 10,
      planned_qty REAL NOT NULL DEFAULT 0,
      unit TEXT DEFAULT 'm3',
      weightage REAL NOT NULL DEFAULT 1,
      dependencies TEXT,
      status TEXT NOT NULL DEFAULT 'In Progress'
    );

    CREATE TABLE IF NOT EXISTS activity_progress (
      id ${pk},
      project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
      wbs_node_id INTEGER NOT NULL REFERENCES wbs_nodes(id) ON DELETE CASCADE,
      log_date TEXT NOT NULL,
      location TEXT NOT NULL,
      sub_location TEXT,
      daily_qty REAL NOT NULL DEFAULT 0,
      daily_pct REAL NOT NULL DEFAULT 0,
      remarks TEXT,
      evidence_note TEXT,
      is_over_progress INTEGER NOT NULL DEFAULT 0,
      adjustment_authorized INTEGER NOT NULL DEFAULT 0,
      approval_status TEXT NOT NULL DEFAULT 'Pending Approval',
      pm_comment TEXT,
      submitted_by TEXT NOT NULL,
      approved_by TEXT,
      created_at ${tsDefault}
    );

    CREATE TABLE IF NOT EXISTS dynamic_forms (
      id ${pk},
      company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
      category TEXT NOT NULL,
      form_group TEXT NOT NULL,
      name TEXT NOT NULL,
      code TEXT NOT NULL,
      version INTEGER NOT NULL DEFAULT 1,
      status TEXT NOT NULL DEFAULT 'Active',
      target_approver_role TEXT NOT NULL DEFAULT 'PM',
      schema_json TEXT NOT NULL,
      created_by TEXT NOT NULL,
      created_at ${tsDefault},
      UNIQUE(code, version)
    );

    CREATE TABLE IF NOT EXISTS project_form_assignments (
      id ${pk},
      project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
      form_id INTEGER NOT NULL REFERENCES dynamic_forms(id) ON DELETE CASCADE,
      is_enabled INTEGER NOT NULL DEFAULT 1,
      allowed_roles_json TEXT NOT NULL DEFAULT '["SITE_ENGINEER","QAQC_ENGINEER","SAFETY_ENGINEER","PM"]',
      UNIQUE(project_id, form_id)
    );

    CREATE TABLE IF NOT EXISTS dynamic_form_submissions (
      id ${pk},
      project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
      form_id INTEGER NOT NULL REFERENCES dynamic_forms(id) ON DELETE CASCADE,
      form_version INTEGER NOT NULL DEFAULT 1,
      category TEXT NOT NULL,
      form_name TEXT NOT NULL,
      data_json TEXT NOT NULL,
      approval_status TEXT NOT NULL DEFAULT 'Pending Approval',
      target_approver_role TEXT NOT NULL DEFAULT 'PM',
      reviewer_comment TEXT,
      submitted_by TEXT NOT NULL,
      reviewed_by TEXT,
      created_at ${tsDefault}
    );
  `);

  await ensureProjectColumns(db);
}

async function addColIfMissing(db: DbClient, table: string, col: string, defSql: string) {
  if (db.isPostgres) {
    await db.exec(`ALTER TABLE ${table} ADD COLUMN IF NOT EXISTS ${col} ${defSql};`);
  } else {
    const cols = await db.query<{ name: string }>(`PRAGMA table_info(${table})`);
    if (!cols.some((c) => c.name === col)) {
      await db.exec(`ALTER TABLE ${table} ADD COLUMN ${col} ${defSql};`);
    }
  }
}

export async function ensureProjectColumns(db: DbClient) {
  await addColIfMissing(db, "projects", "enabled_modules_json", `TEXT NOT NULL DEFAULT '["design","execution","daily_log","quality_safety"]'`);
  await addColIfMissing(db, "projects", "schedule_source", `TEXT NOT NULL DEFAULT 'Blank WBS'`);

  const tables = [
    "drawings",
    "wbs_milestones",
    "cost_items",
    "change_orders",
    "qaqc_ncrs",
    "qaqc_inspections",
    "hse_logs",
    "daily_site_logs",
    "rfi_requests",
  ];
  for (const tbl of tables) {
    await addColIfMissing(db, tbl, "project_id", "INTEGER NOT NULL DEFAULT 1");
  }
}

export async function seedV12Data(db: DbClient) {
  const existingCompany = await db.queryOne<{ cnt: number | string }>("SELECT COUNT(*) AS cnt FROM companies");
  if (Number(existingCompany?.cnt || 0) > 0) return;

  const companyId = await db.insert(
    `INSERT INTO companies (code, name, deployment_model, isolation_key, status)
     VALUES (?, ?, ?, ?, ?)`,
    ["ANUMAN-01", "Anuman Infra & Constructions Pvt. Ltd.", "Model B - Shared App / Isolated DB", "iso_anuman_prod_01", "Active"]
  );

  const employees = [
    ["EMP-101", "Rajesh Sharma", "rajesh.sharma@sitepulse.io", "+91-98201-11001", "Executive", "Chief Executive Officer"],
    ["EMP-102", "Anita Verma", "anita.verma@sitepulse.io", "+91-98201-11002", "Project Management", "Project Manager"],
    ["EMP-103", "Rohan Desai", "rohan.desai@sitepulse.io", "+91-98201-11003", "Project Management", "Project Administrator"],
    ["EMP-104", "Karthik Nair", "karthik.nair@sitepulse.io", "+91-98201-11004", "Design & Engineering", "Design Coordinator"],
    ["EMP-105", "Vikram Patel", "vikram.patel@sitepulse.io", "+91-98201-11005", "Civil Execution", "Senior Site Engineer"],
    ["EMP-106", "Meera Iyer", "meera.iyer@sitepulse.io", "+91-98201-11006", "Quality (QA/QC)", "Internal QA/QC Engineer"],
    ["EMP-107", "Suresh Kulkarni", "suresh.kulkarni@sitepulse.io", "+91-98201-11007", "Quality (QA/QC)", "Quality Head"],
    ["EMP-108", "Deepak Joshi", "deepak.joshi@sitepulse.io", "+91-98201-11008", "HSE & Safety", "Safety Engineer"],
    ["EMP-109", "Priya Menon", "priya.menon@sitepulse.io", "+91-98201-11009", "HSE & Safety", "Safety Head"],
    ["EMP-110", "Dr. Arvind Menon", "arvind.menon@consultant.io", "+91-98201-11010", "PMC / Consultant", "External Consultant"],
  ];

  const empIds: number[] = [];
  for (const e of employees) {
    const id = await db.insert(
      `INSERT INTO company_employees (company_id, emp_code, name, email, mobile, department, designation, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'Active')`,
      [companyId, ...e]
    );
    empIds.push(id);
  }

  const p1Id = await db.insert(
    `INSERT INTO projects (company_id, code, name, client, location, pm_name, start_date, planned_end_date, currency, enabled_modules_json, schedule_source, status)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      companyId,
      "SAMPLE-01",
      "Sample Project — Horizon Towers",
      "Horizon Properties Ltd.",
      "Mumbai BKC",
      "Anita Verma",
      "2025-04-01",
      "2027-03-31",
      "USD",
      '["design","execution","daily_log","quality_safety"]',
      "Primavera P6 XER",
      "Active",
    ]
  );

  for (let i = 0; i < empIds.length; i++) {
    await db.insert(
      `INSERT INTO project_members (project_id, employee_id, project_role) VALUES (?, ?, ?)`,
      [p1Id, empIds[i], employees[i][5]]
    );
  }

  // Schedule Version 1 (Baseline) for Project 1
  const v1Id = await db.insert(
    `INSERT INTO schedule_versions (project_id, version_no, label, source_format, source_filename, uploaded_by, approval_status, is_active, notes)
     VALUES (?, 1, 'Version 1 – Original Baseline', 'Primavera P6 XER', 'Horizon_Tower_Baseline_v1.xer', 'Anita Verma', 'Approved', 1, 'Initial contract baseline WBS')`,
    [p1Id]
  );

  // Hierarchical WBS Nodes (Variable depth)
  const rootTowerA = await db.insert(
    `INSERT INTO wbs_nodes (project_id, version_id, parent_id, wbs_code, node_name, node_type, hierarchy_level, discipline, location, planned_start, planned_finish, planned_duration, planned_qty, unit, weightage, status)
     VALUES (?, ?, NULL, '1', 'AB Building (Tower A)', 'WBS Group', 1, 'Structure', 'AB Building', '2025-04-01', '2026-12-31', 640, 0, 'm3', 60, 'In Progress')`,
    [p1Id, v1Id]
  );

  const floor5 = await db.insert(
    `INSERT INTO wbs_nodes (project_id, version_id, parent_id, wbs_code, node_name, node_type, hierarchy_level, discipline, location, planned_start, planned_finish, planned_duration, planned_qty, unit, weightage, status)
     VALUES (?, ?, ?, '1.1', 'Level 5 – Podium & Core', 'WBS Group', 2, 'Structure', 'AB Building', '2026-06-01', '2026-11-30', 180, 0, 'm3', 60, 'In Progress')`,
    [p1Id, v1Id, rootTowerA]
  );

  const structWork = await db.insert(
    `INSERT INTO wbs_nodes (project_id, version_id, parent_id, wbs_code, node_name, node_type, hierarchy_level, discipline, location, planned_start, planned_finish, planned_duration, planned_qty, unit, weightage, status)
     VALUES (?, ?, ?, '1.1.1', 'Structural Concrete Work', 'WBS Group', 3, 'Structure', 'AB Building', '2026-06-01', '2026-10-30', 150, 0, 'm3', 60, 'In Progress')`,
    [p1Id, v1Id, floor5]
  );

  const colConc = await db.insert(
    `INSERT INTO wbs_nodes (project_id, version_id, parent_id, wbs_code, node_name, node_type, source_activity_id, hierarchy_level, discipline, location, planned_start, planned_finish, planned_duration, planned_qty, unit, weightage, status)
     VALUES (?, ?, ?, '1.1.1.1', 'Column Concrete (M45)', 'Executable Activity', 'A1010', 4, 'Structure', 'AB Building', '2026-06-01', '2026-08-15', 75, 120, 'm3', 20, 'Completed')`,
    [p1Id, v1Id, structWork]
  );

  const beamConc = await db.insert(
    `INSERT INTO wbs_nodes (project_id, version_id, parent_id, wbs_code, node_name, node_type, source_activity_id, hierarchy_level, discipline, location, planned_start, planned_finish, planned_duration, planned_qty, unit, weightage, dependencies, status)
     VALUES (?, ?, ?, '1.1.1.2', 'Beam Concrete & Post-Tensioning', 'Executable Activity', 'A1020', 4, 'Structure', 'AB Building', '2026-08-16', '2026-10-15', 60, 180, 'm3', 20, 'A1010 FS', 'In Progress')`,
    [p1Id, v1Id, structWork]
  );

  const slabConc = await db.insert(
    `INSERT INTO wbs_nodes (project_id, version_id, parent_id, wbs_code, node_name, node_type, source_activity_id, hierarchy_level, discipline, location, planned_start, planned_finish, planned_duration, planned_qty, unit, weightage, dependencies, status)
     VALUES (?, ?, ?, '1.1.1.3', 'Slab Concrete & Shuttering', 'Executable Activity', 'A1030', 4, 'Structure', 'AB Building', '2026-10-01', '2026-11-25', 55, 250, 'm3', 20, 'A1020 SS+10', 'In Progress')`,
    [p1Id, v1Id, structWork]
  );

  const rootTowerB = await db.insert(
    `INSERT INTO wbs_nodes (project_id, version_id, parent_id, wbs_code, node_name, node_type, hierarchy_level, discipline, location, planned_start, planned_finish, planned_duration, planned_qty, unit, weightage, status)
     VALUES (?, ?, NULL, '2', 'CD Building (MEP & Finishes)', 'WBS Group', 1, 'MEPF', 'CD Building', '2026-07-01', '2027-02-28', 240, 0, 'm', 40, 'In Progress')`,
    [p1Id, v1Id]
  );

  const mepGroup = await db.insert(
    `INSERT INTO wbs_nodes (project_id, version_id, parent_id, wbs_code, node_name, node_type, hierarchy_level, discipline, location, planned_start, planned_finish, planned_duration, planned_qty, unit, weightage, status)
     VALUES (?, ?, ?, '2.1', 'MEP First Fix & Risers', 'WBS Group', 2, 'MEPF', 'CD Building', '2026-07-01', '2026-12-20', 170, 0, 'm', 40, 'In Progress')`,
    [p1Id, v1Id, rootTowerB]
  );

  const elecAct = await db.insert(
    `INSERT INTO wbs_nodes (project_id, version_id, parent_id, wbs_code, node_name, node_type, source_activity_id, hierarchy_level, discipline, location, planned_start, planned_finish, planned_duration, planned_qty, unit, weightage, status)
     VALUES (?, ?, ?, '2.1.1', 'HV/LV Cable Tray & Conduits', 'Executable Activity', 'M2010', 3, 'Electrical', 'CD Building', '2026-07-10', '2026-11-10', 120, 1500, 'm', 20, 'Delayed')`,
    [p1Id, v1Id, mepGroup]
  );

  const ffAct = await db.insert(
    `INSERT INTO wbs_nodes (project_id, version_id, parent_id, wbs_code, node_name, node_type, source_activity_id, hierarchy_level, discipline, location, planned_start, planned_finish, planned_duration, planned_qty, unit, weightage, status)
     VALUES (?, ?, ?, '2.1.2', 'Fire Fighting Sprinkler Header', 'Executable Activity', 'M2020', 3, 'FireFighting', 'CD Building', '2026-09-01', '2026-12-20', 110, 800, 'm', 20, 'In Progress')`,
    [p1Id, v1Id, mepGroup]
  );

  // Seed Daily Progress against Leaf Activities ONLY
  const progressRows: [number, string, string, string, number, number, string, ApprovalStatus, string | null, string][] = [
    [colConc, "2026-11-18", "AB Building", "Level 5 Grid A1-C4", 120, 100, "All 24 columns poured and cured.", "Approved", "Verified with cube test", "Vikram Patel"],
    [beamConc, "2026-11-22", "AB Building", "Level 5 Grid B1-D4", 90, 50, "North wing beams poured.", "Approved", "Approved by PM", "Vikram Patel"],
    [beamConc, "2026-11-25", "AB Building", "Level 5 Grid D4-F6", 45, 25, "South wing beam pour.", "Approved", "Approved by PM", "Vikram Patel"],
    [slabConc, "2026-11-26", "AB Building", "Level 5 Zone 1", 100, 40, "Zone 1 slab pour completed.", "Approved", "Approved", "Vikram Patel"],
    [elecAct, "2026-11-24", "CD Building", "Riser Shaft 1 & 2", 850, 56.7, "Cable tray installation.", "Approved", "Approved", "Vikram Patel"],
    [ffAct, "2026-11-26", "CD Building", "Basement & Ground Header", 320, 40, "Hydro-testing section 1.", "Approved", "Approved", "Vikram Patel"],
    [beamConc, "2026-11-27", "AB Building", "Level 5 Remaining", 30, 16.7, "Awaiting PM sign-off.", "Pending Approval", null, "Vikram Patel"],
  ];

  for (const r of progressRows) {
    await db.insert(
      `INSERT INTO activity_progress (project_id, wbs_node_id, log_date, location, sub_location, daily_qty, daily_pct, remarks, approval_status, pm_comment, submitted_by, approved_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [p1Id, r[0], r[1], r[2], r[3], r[4], r[5], r[6], r[7], r[8], r[9], r[7] === "Approved" ? "Anita Verma" : null]
    );
  }

  // Seed Dynamic Forms (matching Inncircles Arena & PRD Section 6/14)
  const ptwSchema: DynamicFormSchema = {
    sections: [
      {
        id: "sec-1",
        title: "Permit Details & Hazard Check",
        fields: [
          { id: "location", label: "Work Location / Zone", type: "location_selector", required: true, showOnCard: true },
          { id: "contractor", label: "Subcontractor Name", type: "short_text", required: true, showOnCard: true },
          { id: "supervisor", label: "Responsible Supervisor", type: "employee_selector", required: true },
          {
            id: "work_area_safe",
            label: "Is the work area safe and barricaded?",
            type: "yes_no",
            required: true,
            showAsBadge: true,
          },
          {
            id: "hazard_desc",
            label: "Hazard Description & Corrective Action",
            type: "long_text",
            required: true,
            conditionalOn: { fieldId: "work_area_safe", operator: "equals", value: "No" },
          },
          { id: "ppe_verified", label: "Mandatory PPE & Gas/Isolation Check Verified", type: "checkbox", required: true },
          { id: "valid_until", label: "Permit Valid Until", type: "date", required: true },
        ],
      },
    ],
  };

  const mirSchema: DynamicFormSchema = {
    sections: [
      {
        id: "sec-mir",
        title: "Material Inspection Details",
        fields: [
          { id: "material_name", label: "Material Description", type: "short_text", required: true, showOnCard: true },
          { id: "supplier", label: "Supplier / Manufacturer", type: "short_text", required: true },
          { id: "qty", label: "Delivered Quantity", type: "quantity", required: true, showOnCard: true },
          { id: "mtc_attached", label: "Mill Test Certificate (MTC) Verified", type: "yes_no", required: true, showAsBadge: true },
          { id: "remarks", label: "Inspection Remarks", type: "long_text" },
        ],
      },
    ],
  };

  const formDefs: [string, string, string, string, string, DynamicFormSchema][] = [
    ["Project Forms", "HSE - PTW", "NIGHT WORK PERMIT", "PTW-NIGHT", "SAFETY_HEAD", ptwSchema],
    ["Project Forms", "HSE - PTW", "EXCAVATION WORK PERMIT", "PTW-EXCAV", "SAFETY_HEAD", ptwSchema],
    ["Project Forms", "HSE - PTW", "BLASTING WORK PERMIT", "PTW-BLAST", "SAFETY_HEAD", ptwSchema],
    ["Project Forms", "HSE - PTW", "GENERAL WORK PERMIT", "PTW-GEN", "SAFETY_HEAD", ptwSchema],
    ["Project Forms", "HSE - PTW", "ELECTRICAL WORK PERMIT", "PTW-ELEC", "SAFETY_HEAD", ptwSchema],
    ["Project Forms", "HSE - PTW", "CONFINED SPACE ENTRY PERMIT", "PTW-CONF", "SAFETY_HEAD", ptwSchema],
    ["Project Forms", "HSE - PTW", "LIFTING WORK PERMIT", "PTW-LIFT", "SAFETY_HEAD", ptwSchema],
    ["Project Forms", "HSE - PTW", "HOT WORK PERMIT", "PTW-HOT", "SAFETY_HEAD", ptwSchema],
    ["Project Forms", "HSE - PTW", "WORKING AT HEIGHT", "PTW-HEIGHT", "SAFETY_HEAD", ptwSchema],
    ["Project Forms", "HSE - Toolbox Talk", "DAILY TOOLBOX TALK (TBT)", "HSE-TBT", "SAFETY_HEAD", ptwSchema],
    ["Quality Forms", "QP - Material Inspection Request", "MATERIAL INSPECTION REQUEST (MIR)", "QP-MIR", "QAQC_MANAGER", mirSchema],
    ["Quality Forms", "QP - Bar Bending Schedule", "BAR BENDING SCHEDULE CHECK", "QP-BBS", "QAQC_MANAGER", mirSchema],
    ["Construction Forms", "QP - Daily Site Report", "DAILY SITE PROGRESS REPORT", "CON-DSR", "PM", mirSchema],
    ["Cost Forms", "Cost - Requisition Form", "MATERIAL REQUISITION FORM", "COST-REQ", "PM", mirSchema],
  ];

  const formIds: { id: number; category: string; name: string; approver: string }[] = [];
  for (const f of formDefs) {
    const fid = await db.insert(
      `INSERT INTO dynamic_forms (company_id, category, form_group, name, code, version, status, target_approver_role, schema_json, created_by)
       VALUES (?, ?, ?, ?, ?, 1, 'Active', ?, ?, 'Neha Kapoor')`,
      [companyId, f[0], f[1], f[2], f[3], f[4], JSON.stringify(f[5])]
    );
    await db.insert(
      `INSERT INTO project_form_assignments (project_id, form_id, is_enabled) VALUES (?, ?, 1)`,
      [p1Id, fid]
    );
    formIds.push({ id: fid, category: f[0], name: f[2], approver: f[4] });
  }

  // Seed active & pending Dynamic Form Submissions
  await db.insert(
    `INSERT INTO dynamic_form_submissions (project_id, form_id, form_version, category, form_name, data_json, approval_status, target_approver_role, reviewer_comment, submitted_by, reviewed_by)
     VALUES (?, ?, 1, ?, ?, ?, 'Approved', ?, 'Approved for night concrete shift.', 'Deepak Joshi', 'Priya Menon')`,
    [
      p1Id,
      formIds[0].id,
      formIds[0].category,
      formIds[0].name,
      JSON.stringify({ location: "AB Building - Level 5", contractor: "Apex Civil", work_area_safe: "Yes", ppe_verified: true, valid_until: "2026-11-30" }),
      formIds[0].approver,
    ]
  );

  await db.insert(
    `INSERT INTO dynamic_form_submissions (project_id, form_id, form_version, category, form_name, data_json, approval_status, target_approver_role, reviewer_comment, submitted_by, reviewed_by)
     VALUES (?, ?, 1, ?, ?, ?, 'Approved', ?, 'Hot work welding clearance issued.', 'Deepak Joshi', 'Priya Menon')`,
    [
      p1Id,
      formIds[7].id,
      formIds[7].category,
      formIds[7].name,
      JSON.stringify({ location: "CD Building - Shaft 1", contractor: "Spark MEP", work_area_safe: "Yes", ppe_verified: true, valid_until: "2026-12-02" }),
      formIds[7].approver,
    ]
  );

  await db.insert(
    `INSERT INTO dynamic_form_submissions (project_id, form_id, form_version, category, form_name, data_json, approval_status, target_approver_role, reviewer_comment, submitted_by, reviewed_by)
     VALUES (?, ?, 1, ?, ?, ?, 'Pending Approval', ?, NULL, 'Vikram Patel', NULL)`,
    [
      p1Id,
      formIds[10].id,
      formIds[10].category,
      formIds[10].name,
      JSON.stringify({ material_name: "Fe550D TMT Rebar 20mm (45 MT)", supplier: "Tata Steel", qty: 45, mtc_attached: "Yes", remarks: "Batch #TS-9921 arrived at Gate 2" }),
      formIds[10].approver,
    ]
  );
}

export interface ComputedWbsNode {
  id: number;
  project_id: number;
  version_id: number;
  parent_id: number | null;
  wbs_code: string;
  node_name: string;
  node_type: "WBS Group" | "Executable Activity";
  source_activity_id: string | null;
  hierarchy_level: number;
  discipline: string;
  location: string;
  planned_start: string | null;
  planned_finish: string | null;
  planned_duration: number;
  planned_qty: number;
  unit: string;
  weightage: number;
  dependencies: string | null;
  status: string;
  approved_qty: number;
  pending_qty: number;
  remaining_qty: number;
  completion_pct: number;
}

export async function getComputedWbsNodes(db: DbClient, projectId: number, versionId?: number): Promise<{
  versions: Record<string, unknown>[];
  activeVersionId: number | null;
  nodes: ComputedWbsNode[];
}> {
  const versions = await db.query<Record<string, unknown>>(
    "SELECT * FROM schedule_versions WHERE project_id = ? ORDER BY version_no DESC",
    [projectId]
  );
  const activeVer = versionId
    ? versions.find((v) => Number(v.id) === versionId)
    : versions.find((v) => Number(v.is_active) === 1) ?? versions[0];

  if (!activeVer) {
    return { versions: [], activeVersionId: null, nodes: [] };
  }

  const verId = Number(activeVer.id);
  const rawNodes = await db.query<Record<string, unknown>>(
    "SELECT * FROM wbs_nodes WHERE project_id = ? AND version_id = ? ORDER BY wbs_code ASC, id ASC",
    [projectId, verId]
  );

  const progressRows = await db.query<{
    wbs_node_id: number;
    approval_status: string;
    daily_qty: number;
    daily_pct: number;
  }>(
    "SELECT wbs_node_id, approval_status, daily_qty, daily_pct FROM activity_progress WHERE project_id = ?",
    [projectId]
  );

  const approvedQtyByNode = new Map<number, number>();
  const pendingQtyByNode = new Map<number, number>();
  for (const p of progressRows) {
    const nid = Number(p.wbs_node_id);
    if (p.approval_status === "Approved") {
      approvedQtyByNode.set(nid, (approvedQtyByNode.get(nid) ?? 0) + Number(p.daily_qty || 0));
    } else if (p.approval_status === "Pending Approval") {
      pendingQtyByNode.set(nid, (pendingQtyByNode.get(nid) ?? 0) + Number(p.daily_qty || 0));
    }
  }

  const nodeMap = new Map<number, ComputedWbsNode>();
  const computed: ComputedWbsNode[] = rawNodes.map((n) => {
    const id = Number(n.id);
    const plannedQty = Number(n.planned_qty || 0);
    const approvedQty = Number((approvedQtyByNode.get(id) ?? 0).toFixed(2));
    const pendingQty = Number((pendingQtyByNode.get(id) ?? 0).toFixed(2));
    const remainingQty = Math.max(0, Number((plannedQty - approvedQty).toFixed(2)));
    const isLeaf = String(n.node_type) === "Executable Activity";
    const completionPct =
      isLeaf && plannedQty > 0
        ? Math.min(100, Number(((approvedQty / plannedQty) * 100).toFixed(1)))
        : 0;

    const item: ComputedWbsNode = {
      id,
      project_id: Number(n.project_id),
      version_id: Number(n.version_id),
      parent_id: n.parent_id !== null && n.parent_id !== undefined ? Number(n.parent_id) : null,
      wbs_code: String(n.wbs_code),
      node_name: String(n.node_name),
      node_type: (n.node_type as "WBS Group" | "Executable Activity") || "Executable Activity",
      source_activity_id: n.source_activity_id ? String(n.source_activity_id) : null,
      hierarchy_level: Number(n.hierarchy_level || 1),
      discipline: String(n.discipline || "General"),
      location: String(n.location || "Main"),
      planned_start: n.planned_start ? String(n.planned_start) : null,
      planned_finish: n.planned_finish ? String(n.planned_finish) : null,
      planned_duration: Number(n.planned_duration || 0),
      planned_qty: plannedQty,
      unit: String(n.unit || "m3"),
      weightage: Number(n.weightage || 1),
      dependencies: n.dependencies ? String(n.dependencies) : null,
      status: String(n.status || "In Progress"),
      approved_qty: approvedQty,
      pending_qty: pendingQty,
      remaining_qty: remainingQty,
      completion_pct: completionPct,
    };
    nodeMap.set(id, item);
    return item;
  });

  // Bottom-up parent WBS rollup (PRD Section 12.5)
  const childrenMap = new Map<number, ComputedWbsNode[]>();
  for (const node of computed) {
    if (node.parent_id !== null) {
      if (!childrenMap.has(node.parent_id)) childrenMap.set(node.parent_id, []);
      childrenMap.get(node.parent_id)!.push(node);
    }
  }

  function rollup(node: ComputedWbsNode): number {
    if (node.node_type === "Executable Activity") {
      return node.completion_pct;
    }
    const kids = childrenMap.get(node.id) ?? [];
    if (kids.length === 0) return 0;

    let totalWeight = 0;
    let weightedSum = 0;
    let totalPlanned = 0;
    let totalApproved = 0;
    const units = new Set<string>();

    for (const k of kids) {
      const pct = rollup(k);
      const w = k.weightage > 0 ? k.weightage : 1;
      totalWeight += w;
      weightedSum += pct * w;
      if (k.planned_qty > 0) {
        totalPlanned += k.planned_qty;
        totalApproved += k.approved_qty;
        units.add(k.unit);
      }
    }

    // Use quantity rollup if all children share compatible unit, else weighted average
    if (units.size === 1 && totalPlanned > 0) {
      node.planned_qty = Number(totalPlanned.toFixed(2));
      node.approved_qty = Number(totalApproved.toFixed(2));
      node.remaining_qty = Math.max(0, Number((totalPlanned - totalApproved).toFixed(2)));
      node.completion_pct = Math.min(100, Number(((totalApproved / totalPlanned) * 100).toFixed(1)));
    } else {
      node.completion_pct = totalWeight > 0 ? Number((weightedSum / totalWeight).toFixed(1)) : 0;
    }
    return node.completion_pct;
  }

  for (const node of computed) {
    if (node.parent_id === null) {
      rollup(node);
    }
  }

  return { versions, activeVersionId: verId, nodes: computed };
}

export interface ParsedScheduleRow {
  wbs_code: string;
  node_name: string;
  node_type: "WBS Group" | "Executable Activity";
  source_activity_id: string;
  hierarchy_level: number;
  discipline: string;
  location: string;
  planned_start: string;
  planned_finish: string;
  planned_duration: number;
  planned_qty: number;
  unit: string;
  weightage: number;
}

export function parseScheduleText(content: string, format: string): ParsedScheduleRow[] {
  const rows: ParsedScheduleRow[] = [];
  const trimmed = content.trim();

  // MSP / P6 XML basic parser
  if (format.includes("XML") || trimmed.startsWith("<")) {
    const taskMatches = trimmed.match(/<Task>[\s\S]*?<\/Task>/gi) ?? [];
    for (let i = 0; i < taskMatches.length; i++) {
      const block = taskMatches[i];
      const getTag = (tag: string) => {
        const m = block.match(new RegExp(`<${tag}>([\\s\\S]*?)<\\/${tag}>`, "i"));
        return m ? m[1].trim() : "";
      };
      const name = getTag("Name");
      if (!name) continue;
      const outline = getTag("OutlineNumber") || String(i + 1);
      const isSummary = getTag("Summary") === "1" || getTag("Summary").toLowerCase() === "true";
      const start = getTag("Start").slice(0, 10) || "2026-06-01";
      const finish = getTag("Finish").slice(0, 10) || "2026-07-01";
      const uid = getTag("UID") || `XML-${i + 1}`;
      rows.push({
        wbs_code: outline,
        node_name: name,
        node_type: isSummary ? "WBS Group" : "Executable Activity",
        source_activity_id: uid,
        hierarchy_level: outline.split(".").length,
        discipline: "Structure",
        location: "AB Building",
        planned_start: start,
        planned_finish: finish,
        planned_duration: 30,
        planned_qty: isSummary ? 0 : 100,
        unit: "m3",
        weightage: 10,
      });
    }
    return rows;
  }

  // Primavera P6 XER parser (%T TASK)
  if (format.includes("XER") || trimmed.includes("%T\tTASK")) {
    const lines = trimmed.split(/\r?\n/);
    let inTask = false;
    let headers: string[] = [];
    let idx = 1;
    for (const line of lines) {
      if (line.startsWith("%T\t")) {
        inTask = line.trim() === "%T\tTASK";
        headers = [];
        continue;
      }
      if (inTask && line.startsWith("%F\t")) {
        headers = line.slice(3).split("\t");
        continue;
      }
      if (inTask && line.startsWith("%R\t")) {
        const vals = line.slice(3).split("\t");
        const obj: Record<string, string> = {};
        headers.forEach((h, i) => {
          obj[h] = vals[i] ?? "";
        });
        rows.push({
          wbs_code: `1.${idx++}`,
          node_name: obj.task_name || `Activity ${obj.task_code}`,
          node_type: "Executable Activity",
          source_activity_id: obj.task_code || obj.task_id || `XER-${idx}`,
          hierarchy_level: 2,
          discipline: "Structure",
          location: "AB Building",
          planned_start: (obj.target_start_date || "2026-06-01").slice(0, 10),
          planned_finish: (obj.target_end_date || "2026-07-15").slice(0, 10),
          planned_duration: Math.max(1, Math.round(Number(obj.target_drtn_hr_cnt || 80) / 8)),
          planned_qty: 100,
          unit: "m3",
          weightage: 10,
        });
      }
    }
    return rows;
  }

  // CSV fallback: wbs_code,node_name,node_type,discipline,location,planned_start,planned_finish,planned_qty,unit
  const lines = trimmed.split(/\r?\n/).filter((l) => l.trim().length > 0);
  for (let i = 0; i < lines.length; i++) {
    const cols = lines[i].split(",").map((c) => c.trim().replace(/^"|"$/g, ""));
    if (i === 0 && /wbs|code|name/i.test(cols[0])) continue;
    if (cols.length < 2) continue;
    const wbsCode = cols[0] || String(i + 1);
    const nodeType = cols[2]?.toLowerCase().includes("group") ? "WBS Group" : "Executable Activity";
    rows.push({
      wbs_code: wbsCode,
      node_name: cols[1],
      node_type: nodeType,
      source_activity_id: cols[3] || `ACT-${i + 1}`,
      hierarchy_level: wbsCode.split(".").length,
      discipline: cols[4] || "Structure",
      location: cols[5] || "AB Building",
      planned_start: cols[6] || "2026-06-01",
      planned_finish: cols[7] || "2026-07-01",
      planned_duration: 30,
      planned_qty: Number(cols[8] || (nodeType === "WBS Group" ? 0 : 100)),
      unit: cols[9] || "m3",
      weightage: Number(cols[10] || 10),
    });
  }
  return rows;
}
