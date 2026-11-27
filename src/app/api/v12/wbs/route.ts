import { NextRequest, NextResponse } from "next/server";
import { getActiveProjectId, getSessionUser, canConfigureTemplates } from "@/lib/auth";
import { getDb, logAudit } from "@/lib/db";
import { getComputedWbsNodes, parseScheduleText } from "@/lib/v12";

export async function GET(req: NextRequest) {
  try {
    const activeProjId = await getActiveProjectId();
    const projectId = Number(req.nextUrl.searchParams.get("projectId") || activeProjId);
    const versionIdParam = req.nextUrl.searchParams.get("versionId");
    const versionId = versionIdParam ? Number(versionIdParam) : undefined;

    const db = await getDb();
    const wbs = await getComputedWbsNodes(db, projectId, versionId);
    const progressLogs = await db.query(
      `SELECT p.*, w.wbs_code, w.node_name, w.unit, w.planned_qty
       FROM activity_progress p
       JOIN wbs_nodes w ON w.id = p.wbs_node_id
       WHERE p.project_id = ?
       ORDER BY p.id DESC
       LIMIT 100`,
      [projectId]
    );
    return NextResponse.json({ ...wbs, progressLogs });
  } catch (err) {
    console.error("GET /api/v12/wbs error:", err);
    return NextResponse.json({ error: "Failed to load WBS schedule" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await getSessionUser();
    if (!canConfigureTemplates(user.role)) {
      return NextResponse.json({ error: "Only Admin or PM can modify WBS or import schedules" }, { status: 403 });
    }
    const body = await req.json();
    const db = await getDb();
    const activeProjId = await getActiveProjectId();
    const projectId = Number(body.projectId || activeProjId);

    if (body.action === "add_node") {
      const parentId = body.parentId ? Number(body.parentId) : null;
      let level = 1;
      if (parentId) {
        const parent = await db.queryOne<{ hierarchy_level: number }>(
          "SELECT hierarchy_level FROM wbs_nodes WHERE id = ?",
          [parentId]
        );
        if (parent) level = Number(parent.hierarchy_level) + 1;
      }

      const activeVer = await db.queryOne<{ id: number }>(
        "SELECT id FROM schedule_versions WHERE project_id = ? AND is_active = 1 ORDER BY version_no DESC LIMIT 1",
        [projectId]
      );
      const versionId =
        activeVer?.id ??
        (await db.insert(
          `INSERT INTO schedule_versions (project_id, version_no, label, source_format, uploaded_by, approval_status, is_active)
           VALUES (?, 1, 'Version 1 – Custom WBS', 'Custom Builder', ?, 'Approved', 1)`,
          [projectId, user.name]
        ));

      const id = await db.insert(
        `INSERT INTO wbs_nodes (project_id, version_id, parent_id, wbs_code, node_name, node_type, source_activity_id, hierarchy_level, discipline, location, planned_start, planned_finish, planned_duration, planned_qty, unit, weightage, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'In Progress')`,
        [
          projectId,
          versionId,
          parentId,
          String(body.wbsCode),
          String(body.nodeName),
          body.nodeType === "WBS Group" ? "WBS Group" : "Executable Activity",
          body.sourceActivityId ? String(body.sourceActivityId) : null,
          level,
          String(body.discipline || "Structure"),
          String(body.location || "AB Building"),
          body.plannedStart ? String(body.plannedStart) : null,
          body.plannedFinish ? String(body.plannedFinish) : null,
          Number(body.plannedDuration || 15),
          Number(body.plannedQty || 0),
          String(body.unit || "m3"),
          Number(body.weightage || 10),
        ]
      );
      await logAudit(user.name, user.role, "CREATED", "wbs_nodes", `${body.wbsCode} ${body.nodeName}`);
      return NextResponse.json({ ok: true, id });
    }

    if (body.action === "import_schedule") {
      const content = String(body.content || "");
      const format = String(body.sourceFormat || "CSV");
      const filename = String(body.filename || "schedule_import");
      const parsed = parseScheduleText(content, format);
      if (parsed.length === 0) {
        return NextResponse.json({ error: "No valid WBS/activity rows parsed from file" }, { status: 400 });
      }

      if (body.previewOnly) {
        // Compute diff against active version
        const existing = await db.query<{ source_activity_id: string; node_name: string }>(
          `SELECT w.source_activity_id, w.node_name
           FROM wbs_nodes w
           JOIN schedule_versions v ON v.id = w.version_id
           WHERE w.project_id = ? AND v.is_active = 1`,
          [projectId]
        );
        const existingIds = new Set(existing.map((e) => e.source_activity_id).filter(Boolean));
        const incomingIds = new Set(parsed.map((p) => p.source_activity_id).filter(Boolean));
        const newCount = parsed.filter((p) => !existingIds.has(p.source_activity_id)).length;
        const matchedCount = parsed.filter((p) => existingIds.has(p.source_activity_id)).length;
        const deletedCount = existing.filter((e) => e.source_activity_id && !incomingIds.has(e.source_activity_id)).length;
        return NextResponse.json({
          preview: parsed.slice(0, 50),
          totalParsed: parsed.length,
          diff: { newCount, matchedCount, deletedCount },
        });
      }

      const maxVerRow = await db.queryOne<{ max_v: number | null }>(
        "SELECT MAX(version_no) AS max_v FROM schedule_versions WHERE project_id = ?",
        [projectId]
      );
      const nextVer = Number(maxVerRow?.max_v || 0) + 1;

      await db.run("UPDATE schedule_versions SET is_active = 0 WHERE project_id = ?", [projectId]);
      const versionId = await db.insert(
        `INSERT INTO schedule_versions (project_id, version_no, label, source_format, source_filename, uploaded_by, approval_status, is_active, notes)
         VALUES (?, ?, ?, ?, ?, ?, 'Approved', 1, ?)`,
        [
          projectId,
          nextVer,
          String(body.label || `Version ${nextVer} – Revised Schedule`),
          format,
          filename,
          user.name,
          `Imported ${parsed.length} WBS/activity rows. Historical progress preserved.`,
        ]
      );

      // Map wbs_code -> inserted id so parent_id links automatically
      const codeToId = new Map<string, number>();
      for (const r of parsed) {
        const parts = r.wbs_code.split(".");
        const parentCode = parts.length > 1 ? parts.slice(0, -1).join(".") : null;
        const parentId = parentCode ? codeToId.get(parentCode) ?? null : null;
        const insertedId = await db.insert(
          `INSERT INTO wbs_nodes (project_id, version_id, parent_id, wbs_code, node_name, node_type, source_activity_id, hierarchy_level, discipline, location, planned_start, planned_finish, planned_duration, planned_qty, unit, weightage, status)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'In Progress')`,
          [
            projectId,
            versionId,
            parentId,
            r.wbs_code,
            r.node_name,
            r.node_type,
            r.source_activity_id,
            r.hierarchy_level,
            r.discipline,
            r.location,
            r.planned_start,
            r.planned_finish,
            r.planned_duration,
            r.planned_qty,
            r.unit,
            r.weightage,
          ]
        );
        codeToId.set(r.wbs_code, insertedId);
      }

      await logAudit(user.name, user.role, "IMPORTED", "schedule_versions", `v${nextVer} (${filename})`, `${parsed.length} nodes`);
      return NextResponse.json({ ok: true, versionId, versionNo: nextVer, count: parsed.length });
    }

    return NextResponse.json({ error: "Unsupported action" }, { status: 400 });
  } catch (err) {
    console.error("POST /api/v12/wbs error:", err);
    return NextResponse.json({ error: err instanceof Error ? err.message : "Failed" }, { status: 500 });
  }
}
