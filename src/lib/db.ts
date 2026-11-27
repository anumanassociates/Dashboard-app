import fs from "node:fs";
import path from "node:path";
import initialDrawings from "./initial-drawings.json";
import { initRfiSchema, seedRfiData } from "./rfi";
import { initV12Schema, seedV12Data } from "./v12";

export type ApprovalStatus = "Pending Approval" | "Approved" | "Changes Requested" | "Rejected";

export interface DbClient {
  isPostgres: boolean;
  query<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T[]>;
  queryOne<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T | undefined>;
  run(sql: string, params?: unknown[]): Promise<{ changes: number }>;
  insert(sql: string, params?: unknown[]): Promise<number>;
  exec(sql: string): Promise<void>;
  transaction<T>(fn: (tx: DbClient) => Promise<T>): Promise<T>;
}

interface SeedDrawing {
  discipline: string;
  location: string;
  category: string;
  sheetNo: string | null;
  title: string;
  level: string;
  drawingType: string;
  expectedDate: string | null;
  link: string | null;
  revisions: {
    revCode: string;
    revNum: number;
    submittedDate: string | null;
    remark: string | null;
  }[];
}

export function nowUtc(daysOffset = 0): string {
  const d = new Date(Date.now() + daysOffset * 86_400_000);
  return d.toISOString().replace("T", " ").slice(0, 19);
}

function toPgSql(sql: string): string {
  let out = "";
  let idx = 1;
  let inSingle = false;
  for (let i = 0; i < sql.length; i++) {
    const ch = sql[i];
    if (ch === "'" && sql[i - 1] !== "\\") {
      inSingle = !inSingle;
      out += ch;
    } else if (ch === "?" && !inSingle) {
      out += `$${idx++}`;
    } else {
      out += ch;
    }
  }
  return out;
}

function createPgClientFromRunner(
  runner: { query: (text: string, values?: unknown[]) => Promise<{ rows: Record<string, unknown>[]; rowCount: number | null }> },
  poolForTx?: import("pg").Pool
): DbClient {
  const client: DbClient = {
    isPostgres: true,
    async query<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T[]> {
      const res = await runner.query(toPgSql(sql), params);
      return res.rows as T[];
    },
    async queryOne<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T | undefined> {
      const res = await runner.query(toPgSql(sql), params);
      return res.rows[0] as T | undefined;
    },
    async run(sql: string, params: unknown[] = []): Promise<{ changes: number }> {
      const res = await runner.query(toPgSql(sql), params);
      return { changes: Number(res.rowCount ?? 0) };
    },
    async insert(sql: string, params: unknown[] = []): Promise<number> {
      const trimmed = sql.trim().replace(/;$/, "");
      const withReturning = /\bRETURNING\b/i.test(trimmed) ? trimmed : `${trimmed} RETURNING id`;
      const res = await runner.query(toPgSql(withReturning), params);
      return Number(res.rows[0]?.id ?? 0);
    },
    async exec(sql: string): Promise<void> {
      await runner.query(sql);
    },
    async transaction<T>(fn: (tx: DbClient) => Promise<T>): Promise<T> {
      if (!poolForTx) {
        return fn(client);
      }
      const conn = await poolForTx.connect();
      const txClient = createPgClientFromRunner(conn);
      try {
        await conn.query("BEGIN");
        const result = await fn(txClient);
        await conn.query("COMMIT");
        return result;
      } catch (err) {
        await conn.query("ROLLBACK");
        throw err;
      } finally {
        conn.release();
      }
    },
  };
  return client;
}

function createSqliteClient(sqliteDb: import("node:sqlite").DatabaseSync): DbClient {
  const client: DbClient = {
    isPostgres: false,
    async query<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T[]> {
      return sqliteDb.prepare(sql).all(...params) as T[];
    },
    async queryOne<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T | undefined> {
      return sqliteDb.prepare(sql).get(...params) as T | undefined;
    },
    async run(sql: string, params: unknown[] = []): Promise<{ changes: number }> {
      const res = sqliteDb.prepare(sql).run(...params);
      return { changes: Number(res.changes) };
    },
    async insert(sql: string, params: unknown[] = []): Promise<number> {
      const res = sqliteDb.prepare(sql).run(...params);
      return Number(res.lastInsertRowid);
    },
    async exec(sql: string): Promise<void> {
      sqliteDb.exec(sql);
    },
    async transaction<T>(fn: (tx: DbClient) => Promise<T>): Promise<T> {
      sqliteDb.exec("BEGIN");
      try {
        const result = await fn(client);
        sqliteDb.exec("COMMIT");
        return result;
      } catch (err) {
        sqliteDb.exec("ROLLBACK");
        throw err;
      }
    },
  };
  return client;
}

async function initSchema(db: DbClient) {
  const pk = db.isPostgres ? "SERIAL PRIMARY KEY" : "INTEGER PRIMARY KEY AUTOINCREMENT";
  const tsDefault = db.isPostgres
    ? "TEXT NOT NULL DEFAULT TO_CHAR(NOW() AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS')"
    : "TEXT NOT NULL DEFAULT (datetime('now'))";

  if (!db.isPostgres) {
    await db.exec("PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;");
  }

  await db.exec(`
    CREATE TABLE IF NOT EXISTS lookup_values (
      id ${pk},
      kind TEXT NOT NULL,
      value TEXT NOT NULL,
      sort_order INTEGER NOT NULL DEFAULT 0,
      is_active INTEGER NOT NULL DEFAULT 1,
      UNIQUE(kind, value)
    );

    CREATE TABLE IF NOT EXISTS drawings (
      id ${pk},
      discipline TEXT NOT NULL,
      location TEXT NOT NULL,
      category TEXT NOT NULL,
      sheet_no TEXT,
      title TEXT NOT NULL,
      level TEXT NOT NULL,
      drawing_type TEXT NOT NULL DEFAULT 'Working',
      expected_date TEXT,
      link TEXT,
      created_by TEXT NOT NULL DEFAULT 'Google Sheet Seed',
      updated_at ${tsDefault},
      approval_status TEXT NOT NULL DEFAULT 'Approved',
      pm_comment TEXT,
      reviewed_by TEXT,
      reviewed_at TEXT
    );

    CREATE TABLE IF NOT EXISTS drawing_revisions (
      id ${pk},
      drawing_id INTEGER NOT NULL REFERENCES drawings(id) ON DELETE CASCADE,
      rev_code TEXT NOT NULL,
      rev_num INTEGER NOT NULL,
      submitted_date TEXT,
      remark TEXT,
      created_by TEXT NOT NULL DEFAULT 'Google Sheet Seed',
      created_at ${tsDefault},
      approval_status TEXT NOT NULL DEFAULT 'Approved',
      pm_comment TEXT,
      reviewed_by TEXT,
      reviewed_at TEXT
    );

    CREATE TABLE IF NOT EXISTS wbs_milestones (
      id ${pk},
      building TEXT NOT NULL,
      discipline TEXT NOT NULL,
      milestone_name TEXT NOT NULL,
      baseline_date TEXT NOT NULL,
      forecast_date TEXT NOT NULL,
      actual_date TEXT,
      planned_pct DOUBLE PRECISION NOT NULL DEFAULT 0,
      actual_pct DOUBLE PRECISION NOT NULL DEFAULT 0,
      planned_value DOUBLE PRECISION NOT NULL DEFAULT 0,
      earned_value DOUBLE PRECISION NOT NULL DEFAULT 0,
      is_critical INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'In Progress',
      updated_by TEXT NOT NULL DEFAULT 'System Seed',
      updated_at ${tsDefault},
      approval_status TEXT NOT NULL DEFAULT 'Approved',
      pm_comment TEXT,
      reviewed_by TEXT,
      reviewed_at TEXT
    );

    CREATE TABLE IF NOT EXISTS cost_items (
      id ${pk},
      building TEXT NOT NULL,
      cost_code TEXT NOT NULL,
      category TEXT NOT NULL,
      month_label TEXT NOT NULL,
      budget_bac DOUBLE PRECISION NOT NULL DEFAULT 0,
      committed_po DOUBLE PRECISION NOT NULL DEFAULT 0,
      certified_ipc DOUBLE PRECISION NOT NULL DEFAULT 0,
      actual_paid DOUBLE PRECISION NOT NULL DEFAULT 0,
      earned_value DOUBLE PRECISION NOT NULL DEFAULT 0,
      updated_by TEXT NOT NULL DEFAULT 'System Seed',
      updated_at ${tsDefault},
      approval_status TEXT NOT NULL DEFAULT 'Approved',
      pm_comment TEXT,
      reviewed_by TEXT,
      reviewed_at TEXT
    );

    CREATE TABLE IF NOT EXISTS change_orders (
      id ${pk},
      building TEXT NOT NULL,
      co_number TEXT NOT NULL,
      title TEXT NOT NULL,
      amount DOUBLE PRECISION NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'Pending',
      submitted_date TEXT NOT NULL,
      reason TEXT,
      updated_by TEXT NOT NULL DEFAULT 'System Seed',
      updated_at ${tsDefault},
      approval_status TEXT NOT NULL DEFAULT 'Approved',
      pm_comment TEXT,
      reviewed_by TEXT,
      reviewed_at TEXT
    );

    CREATE TABLE IF NOT EXISTS qaqc_ncrs (
      id ${pk},
      building TEXT NOT NULL,
      discipline TEXT NOT NULL,
      ncr_no TEXT NOT NULL,
      title TEXT NOT NULL,
      severity TEXT NOT NULL DEFAULT 'Major',
      status TEXT NOT NULL DEFAULT 'Open',
      raised_date TEXT NOT NULL,
      closed_date TEXT,
      rework_cost DOUBLE PRECISION NOT NULL DEFAULT 0,
      updated_by TEXT NOT NULL DEFAULT 'System Seed',
      approval_status TEXT NOT NULL DEFAULT 'Approved',
      pm_comment TEXT,
      reviewed_by TEXT,
      reviewed_at TEXT
    );

    CREATE TABLE IF NOT EXISTS qaqc_inspections (
      id ${pk},
      building TEXT NOT NULL,
      discipline TEXT NOT NULL,
      inspection_date TEXT NOT NULL,
      total_inspections INTEGER NOT NULL DEFAULT 0,
      first_pass_approved INTEGER NOT NULL DEFAULT 0,
      snags_raised INTEGER NOT NULL DEFAULT 0,
      snags_closed INTEGER NOT NULL DEFAULT 0,
      updated_by TEXT NOT NULL DEFAULT 'System Seed',
      approval_status TEXT NOT NULL DEFAULT 'Approved',
      pm_comment TEXT,
      reviewed_by TEXT,
      reviewed_at TEXT
    );

    CREATE TABLE IF NOT EXISTS hse_logs (
      id ${pk},
      building TEXT NOT NULL,
      log_date TEXT NOT NULL,
      man_hours DOUBLE PRECISION NOT NULL DEFAULT 0,
      lti_count INTEGER NOT NULL DEFAULT 0,
      recordable_count INTEGER NOT NULL DEFAULT 0,
      near_misses INTEGER NOT NULL DEFAULT 0,
      unsafe_acts_raised INTEGER NOT NULL DEFAULT 0,
      unsafe_acts_closed INTEGER NOT NULL DEFAULT 0,
      permit_compliance_pct DOUBLE PRECISION NOT NULL DEFAULT 100,
      updated_by TEXT NOT NULL DEFAULT 'System Seed',
      approval_status TEXT NOT NULL DEFAULT 'Approved',
      pm_comment TEXT,
      reviewed_by TEXT,
      reviewed_at TEXT
    );

    CREATE TABLE IF NOT EXISTS daily_site_logs (
      id ${pk},
      log_date TEXT NOT NULL,
      building TEXT NOT NULL,
      trade TEXT NOT NULL,
      planned_manpower INTEGER NOT NULL DEFAULT 0,
      actual_manpower INTEGER NOT NULL DEFAULT 0,
      equipment_name TEXT,
      equipment_scheduled_hrs DOUBLE PRECISION NOT NULL DEFAULT 0,
      equipment_active_hrs DOUBLE PRECISION NOT NULL DEFAULT 0,
      material_issued DOUBLE PRECISION NOT NULL DEFAULT 0,
      material_theoretical DOUBLE PRECISION NOT NULL DEFAULT 0,
      work_summary TEXT,
      created_by TEXT NOT NULL DEFAULT 'System Seed',
      created_at ${tsDefault},
      approval_status TEXT NOT NULL DEFAULT 'Approved',
      pm_comment TEXT,
      reviewed_by TEXT,
      reviewed_at TEXT
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id ${pk},
      actor_name TEXT NOT NULL,
      actor_role TEXT NOT NULL,
      action TEXT NOT NULL,
      entity_type TEXT NOT NULL,
      entity_label TEXT NOT NULL,
      details TEXT,
      created_at ${tsDefault}
    );
  `);
}

async function seedDatabase(db: DbClient) {
  const existing = await db.queryOne<{ cnt: number | string }>("SELECT COUNT(*) AS cnt FROM drawings");
  if (existing && Number(existing.cnt) > 0) return;

  const drawingsSeed = initialDrawings as SeedDrawing[];
  const reviewedAt3d = nowUtc(-3);
  const reviewedAt2d = nowUtc(-2);
  const reviewedAt1d = nowUtc(-1);

  await db.transaction(async (tx) => {
    const insertLookupSql =
      "INSERT INTO lookup_values (kind, value, sort_order, is_active) VALUES (?, ?, ?, 1) ON CONFLICT (kind, value) DO NOTHING";

    const disciplines = [
      "Architecture",
      "Structure",
      "Mechanical",
      "Electrical",
      "Plumbing",
      "FireFighting",
      "MEPF",
      "Landscape",
    ];
    const buildings = ["AB Building", "CD Building", "EF Building", "Master Plan"];
    const drawingTypes = ["GFC", "Working", "Concept", "Tender", "As-Built", "Shop Drawing"];
    const levels = [
      "Overall",
      "Basement",
      "Ground Floor",
      "First Floor",
      "Second Floor",
      "Third Floor",
      "Fourth Floor",
      "Terrace",
    ];

    for (let i = 0; i < disciplines.length; i++) await tx.run(insertLookupSql, ["DISCIPLINE", disciplines[i], i + 1]);
    for (let i = 0; i < buildings.length; i++) await tx.run(insertLookupSql, ["BUILDING", buildings[i], i + 1]);
    for (let i = 0; i < buildings.length; i++) await tx.run(insertLookupSql, ["LOCATION", buildings[i], i + 1]);
    for (let i = 0; i < drawingTypes.length; i++) await tx.run(insertLookupSql, ["DRAWING_TYPE", drawingTypes[i], i + 1]);
    for (let i = 0; i < levels.length; i++) await tx.run(insertLookupSql, ["LEVEL", levels[i], i + 1]);

    const catSet = new Set<string>();
    for (const d of drawingsSeed) {
      await tx.run(insertLookupSql, ["DISCIPLINE", d.discipline.trim(), 99]);
      await tx.run(insertLookupSql, ["LOCATION", d.location.trim(), 99]);
      await tx.run(insertLookupSql, ["LEVEL", d.level.trim(), 99]);
      await tx.run(insertLookupSql, ["DRAWING_TYPE", d.drawingType.trim(), 99]);
      catSet.add(d.category.trim());
    }
    let catIdx = 1;
    for (const c of catSet) {
      await tx.run(insertLookupSql, ["CATEGORY", c, catIdx++]);
    }

    for (const d of drawingsSeed) {
      const drawingId = await tx.insert(
        `INSERT INTO drawings (
          discipline, location, category, sheet_no, title, level, drawing_type,
          expected_date, link, created_by, approval_status, reviewed_by, reviewed_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'Google Sheet Import', 'Approved', 'Anita Verma', ?)`,
        [
          d.discipline.trim(),
          d.location.trim(),
          d.category.trim(),
          d.sheetNo,
          d.title.trim(),
          d.level.trim(),
          d.drawingType.trim(),
          d.expectedDate,
          d.link,
          reviewedAt3d,
        ]
      );
      for (const rev of d.revisions) {
        await tx.run(
          `INSERT INTO drawing_revisions (
            drawing_id, rev_code, rev_num, submitted_date, remark,
            created_by, approval_status, reviewed_by, reviewed_at
          ) VALUES (?, ?, ?, ?, ?, 'Google Sheet Import', 'Approved', 'Anita Verma', ?)`,
          [drawingId, rev.revCode, rev.revNum, rev.submittedDate, rev.remark, reviewedAt3d]
        );
      }
    }

    const milestonesSeed = [
      ["AB Building", "Structure", "Substructure & Raft Pour", "2025-11-15", "2025-11-20", "2025-11-19", 100, 100, 12.5, 12.5, 1, "Completed"],
      ["AB Building", "Structure", "Superstructure Level 3 Slab", "2026-01-30", "2026-02-08", null, 85, 78, 18.0, 16.4, 1, "Delayed"],
      ["AB Building", "MEPF", "Riser & Chilled Water Shafts", "2026-03-10", "2026-03-12", null, 60, 56, 9.5, 8.9, 0, "In Progress"],
      ["CD Building", "Structure", "Plinth Beams & Grade Slab", "2025-12-20", "2025-12-28", "2025-12-29", 100, 100, 10.2, 10.2, 1, "Completed"],
      ["CD Building", "Architecture", "Facade Glazing & Blockwork", "2026-02-28", "2026-03-18", null, 70, 58, 14.0, 11.4, 1, "Delayed"],
      ["CD Building", "Electrical", "HT Panel & Transformer Yard", "2026-03-25", "2026-03-25", null, 55, 55, 7.8, 7.8, 0, "On Track"],
      ["EF Building", "Structure", "Excavation & Pile Caps", "2026-01-15", "2026-01-14", "2026-01-14", 100, 100, 8.4, 8.4, 0, "Completed"],
      ["EF Building", "Plumbing", "STP & Underground Sump Works", "2026-03-05", "2026-03-09", null, 65, 62, 6.2, 5.9, 0, "In Progress"],
      ["Master Plan", "Landscape", "Peripheral Roads & Storm Drain", "2026-04-15", "2026-04-18", null, 45, 42, 5.4, 5.0, 0, "In Progress"],
    ];
    for (const m of milestonesSeed) {
      await tx.run(
        `INSERT INTO wbs_milestones (
          building, discipline, milestone_name, baseline_date, forecast_date, actual_date,
          planned_pct, actual_pct, planned_value, earned_value, is_critical, status,
          updated_by, approval_status, reviewed_by, reviewed_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Anita Verma', 'Approved', 'Anita Verma', ?)`,
        [...m, reviewedAt2d]
      );
    }

    const costSeed = [
      ["AB Building", "STR-01", "Civil & Structure", "2025-10", 14.0, 13.5, 11.2, 10.8, 11.4],
      ["AB Building", "STR-02", "Civil & Structure", "2025-11", 16.5, 15.8, 14.1, 13.6, 14.3],
      ["CD Building", "ARC-01", "Facade & Finishes", "2025-12", 12.0, 11.0, 9.8, 9.9, 9.3],
      ["AB Building", "MEP-01", "MEPF Packages", "2026-01", 15.0, 14.2, 12.5, 12.7, 12.1],
      ["CD Building", "STR-03", "Superstructure", "2026-02", 18.0, 17.1, 14.9, 15.4, 14.2],
      ["EF Building", "INF-01", "Substructure & Infra", "2026-03", 16.5, 15.4, 13.8, 13.9, 13.6],
    ];
    for (const c of costSeed) {
      await tx.run(
        `INSERT INTO cost_items (
          building, cost_code, category, month_label, budget_bac, committed_po,
          certified_ipc, actual_paid, earned_value, updated_by, approval_status, reviewed_by, reviewed_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'Anita Verma', 'Approved', 'Anita Verma', ?)`,
        [...c, reviewedAt2d]
      );
    }

    const coSeed = [
      ["AB Building", "VO-014", "Seismic Zone Upgrade Steel Grade Reinforcement", 1.85, "Approved", "2026-01-12", "Structural consultant R3 revision"],
      ["CD Building", "VO-019", "Double Glazed Low-E Facade Acoustic Spec", 1.24, "Approved", "2026-02-02", "Client acoustic rating upgrade"],
      ["EF Building", "VO-023", "Additional Dewatering & Sheet Piling", 0.92, "Pending", "2026-02-24", "High water table encountered at Grid C4"],
      ["Master Plan", "VO-025", "Solar Carport Canopy EV Charger Ducting", 0.65, "Pending", "2026-03-04", "Sustainability mandate addition"],
    ];
    for (const co of coSeed) {
      await tx.run(
        `INSERT INTO change_orders (
          building, co_number, title, amount, status, submitted_date, reason,
          updated_by, approval_status, reviewed_by, reviewed_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, 'Anita Verma', 'Approved', 'Anita Verma', ?)`,
        [...co, reviewedAt2d]
      );
    }

    const ncrSeed = [
      ["AB Building", "Structure", "NCR-AB-011", "Honeycombing observed at Shear Wall SW-04", "Critical", "Open", "2026-02-18", null, 0.18, "Vikram Patel", "Approved", null, "Anita Verma", "2026-02-19"],
      ["CD Building", "Architecture", "NCR-CD-007", "AAC block mortar joint thickness out of tolerance", "Major", "Closed", "2026-01-22", "2026-02-05", 0.06, "Vikram Patel", "Approved", null, "Anita Verma", "2026-01-23"],
      ["CD Building", "MEPF", "NCR-CD-014", "Chilled water pipe insulation vapor barrier tear", "Major", "Open", "2026-02-26", null, 0.09, "Vikram Patel", "Approved", null, "Anita Verma", "2026-02-27"],
      ["EF Building", "Structure", "NCR-EF-003", "Anchor bolt alignment deviation > 5mm at Pedestal P8", "Minor", "Closed", "2026-01-30", "2026-02-10", 0.03, "Vikram Patel", "Approved", null, "Anita Verma", "2026-01-31"],
      ["AB Building", "FireFighting", "NCR-AB-019", "Sprinkler main branch pressure test drop at L2", "Major", "Open", "2026-03-05", null, 0.05, "Vikram Patel", "Pending Approval", null, null, null],
    ];
    for (const n of ncrSeed) {
      await tx.run(
        `INSERT INTO qaqc_ncrs (
          building, discipline, ncr_no, title, severity, status, raised_date, closed_date, rework_cost,
          updated_by, approval_status, pm_comment, reviewed_by, reviewed_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        n
      );
    }

    const inspSeed = [
      ["AB Building", "Structure", "2026-02-20", 42, 38, 16, 14],
      ["CD Building", "Architecture", "2026-02-24", 35, 30, 22, 18],
      ["EF Building", "MEPF", "2026-02-28", 28, 25, 11, 10],
      ["AB Building", "Electrical", "2026-03-03", 24, 22, 8, 7],
    ];
    for (const i of inspSeed) {
      await tx.run(
        `INSERT INTO qaqc_inspections (
          building, discipline, inspection_date, total_inspections, first_pass_approved, snags_raised, snags_closed,
          updated_by, approval_status, reviewed_by, reviewed_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, 'Vikram Patel', 'Approved', 'Anita Verma', ?)`,
        [...i, reviewedAt1d]
      );
    }

    const hseSeed = [
      ["AB Building", "2026-02-14", 68500, 0, 1, 3, 18, 17, 96.5, "Vikram Patel", "Approved", null, "Anita Verma", "2026-02-15"],
      ["CD Building", "2026-02-21", 54200, 0, 0, 2, 14, 13, 98.0, "Vikram Patel", "Approved", null, "Anita Verma", "2026-02-22"],
      ["EF Building", "2026-02-28", 41800, 0, 1, 1, 12, 11, 95.0, "Vikram Patel", "Approved", null, "Anita Verma", "2026-03-01"],
      ["AB Building", "2026-03-05", 19400, 0, 0, 1, 6, 5, 97.5, "Vikram Patel", "Pending Approval", null, null, null],
      ["CD Building", "2026-03-04", 16200, 0, 0, 2, 9, 4, 89.0, "Vikram Patel", "Changes Requested", "Please attach toolbox talk closure note for the 5 open unsafe acts before approval.", "Anita Verma", "2026-03-05"],
    ];
    for (const h of hseSeed) {
      await tx.run(
        `INSERT INTO hse_logs (
          building, log_date, man_hours, lti_count, recordable_count, near_misses,
          unsafe_acts_raised, unsafe_acts_closed, permit_compliance_pct,
          updated_by, approval_status, pm_comment, reviewed_by, reviewed_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        h
      );
    }

    const dailySeed = [
      ["2026-03-01", "AB Building", "Civil & Bar Bending", 145, 138, "Tower Crane TC-01", 10, 9.2, 42.5, 41.0, "L3 core wall reinforcement and shuttering complete", "Approved", "Anita Verma", "2026-03-02"],
      ["2026-03-02", "CD Building", "Masonry & Facade", 120, 108, "Hoist Passenger HP-2", 10, 8.6, 36.0, 34.5, "North elevation curtain wall brackets installed", "Approved", "Anita Verma", "2026-03-03"],
      ["2026-03-03", "EF Building", "MEPF & Plumbing", 90, 86, "Excavator EX-04", 8, 7.5, 18.0, 17.8, "STP baffle wall formwork and sleeve alignment", "Approved", "Anita Verma", "2026-03-04"],
      ["2026-03-04", "AB Building", "Finishing & Plaster", 160, 152, "Tower Crane TC-01", 10, 9.4, 51.0, 49.5, "Level 1 partition layout and conduit chasing", "Approved", "Anita Verma", "2026-03-05"],
      ["2026-03-05", "AB Building", "Civil & Concreting", 155, 149, "Boom Placer BP-02", 10, 9.0, 128.0, 125.0, "Level 3 Zone-B slab concrete pour (pending PM sign-off)", "Pending Approval", null, null],
    ];
    for (const d of dailySeed) {
      await tx.run(
        `INSERT INTO daily_site_logs (
          log_date, building, trade, planned_manpower, actual_manpower,
          equipment_name, equipment_scheduled_hrs, equipment_active_hrs,
          material_issued, material_theoretical, work_summary,
          created_by, approval_status, reviewed_by, reviewed_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Vikram Patel', ?, ?, ?)`,
        d
      );
    }

    await tx.run(
      `INSERT INTO audit_logs (actor_name, actor_role, action, entity_type, entity_label, details)
       VALUES ('System Bootstrap', 'PM', 'SEED', 'database', 'Initial Seed', 'Seeded 140 drawings from Google Sheet and starter CXO operational records.')`
    );
  });
}

const globalForDb = globalThis as unknown as { __sitepulseDbPromise?: Promise<DbClient> };

async function createAndInitDb(): Promise<DbClient> {
  const pgUrl = process.env.DATABASE_URL || process.env.POSTGRES_URL || process.env.SUPABASE_DB_URL;

  let client: DbClient;
  if (pgUrl) {
    const { Pool } = await import("pg");
    const isLocal = pgUrl.includes("localhost") || pgUrl.includes("127.0.0.1");
    const pool = new Pool({
      connectionString: pgUrl,
      ssl: isLocal ? false : { rejectUnauthorized: false },
      max: 5,
    });
    client = createPgClientFromRunner(pool, pool);
  } else {
    const { DatabaseSync } = await import("node:sqlite");
    const dataDir = path.join(process.cwd(), "data");
    fs.mkdirSync(dataDir, { recursive: true });
    const dbPath = path.join(dataDir, "dashboard.db");
    const sqliteDb = new DatabaseSync(dbPath);
    client = createSqliteClient(sqliteDb);
  }

  await initSchema(client);
  await initRfiSchema(client);
  await initV12Schema(client);
  await seedDatabase(client);
  await seedRfiData(client);
  await seedV12Data(client);
  return client;
}

export async function getDb(): Promise<DbClient> {
  if (!globalForDb.__sitepulseDbPromise) {
    globalForDb.__sitepulseDbPromise = createAndInitDb().catch((err) => {
      globalForDb.__sitepulseDbPromise = undefined;
      throw err;
    });
  }
  return globalForDb.__sitepulseDbPromise;
}

export async function logAudit(
  actorName: string,
  actorRole: string,
  action: string,
  entityType: string,
  entityLabel: string,
  details?: string
) {
  const db = await getDb();
  await db.run(
    `INSERT INTO audit_logs (actor_name, actor_role, action, entity_type, entity_label, details)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [actorName, actorRole, action, entityType, entityLabel, details ?? null]
  );
}
