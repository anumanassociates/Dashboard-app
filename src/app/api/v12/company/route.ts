import { NextRequest, NextResponse } from "next/server";
import { getSessionUser, canConfigureTemplates } from "@/lib/auth";
import { getDb, logAudit } from "@/lib/db";

export async function GET() {
  try {
    const db = await getDb();
    const companies = await db.query("SELECT * FROM companies ORDER BY id ASC");
    const employees = await db.query("SELECT * FROM company_employees ORDER BY id ASC");
    const projects = await db.query("SELECT * FROM projects ORDER BY id ASC");
    const members = await db.query(
      `SELECT pm.*, e.name AS employee_name, e.emp_code, e.department
       FROM project_members pm
       JOIN company_employees e ON e.id = pm.employee_id
       ORDER BY pm.project_id ASC, pm.id ASC`
    );
    return NextResponse.json({ companies, employees, projects, members });
  } catch (err) {
    console.error("GET /api/v12/company error:", err);
    return NextResponse.json({ error: "Failed to load company workspace" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await getSessionUser();
    if (!canConfigureTemplates(user.role)) {
      return NextResponse.json({ error: "Only Company Admin, Project Admin, or PM can manage company/project setup" }, { status: 403 });
    }
    const body = await req.json();
    const db = await getDb();

    if (body.action === "create_employee") {
      const id = await db.insert(
        `INSERT INTO company_employees (company_id, emp_code, name, email, mobile, department, designation, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'Active')`,
        [
          Number(body.companyId || 1),
          String(body.empCode),
          String(body.name),
          String(body.email),
          body.mobile ? String(body.mobile) : null,
          String(body.department || "Civil Execution"),
          String(body.designation || "Engineer"),
        ]
      );
      await logAudit(user.name, user.role, "CREATED", "company_employees", String(body.name), `Code: ${body.empCode}`);
      return NextResponse.json({ ok: true, id });
    }

    if (body.action === "create_project") {
      const enabledModules = Array.isArray(body.enabledModules)
        ? body.enabledModules
        : ["design", "execution", "daily_log", "quality_safety"];
      const scheduleSource = String(body.scheduleSource || "Blank WBS");

      const id = await db.insert(
        `INSERT INTO projects (company_id, code, name, client, location, pm_name, start_date, planned_end_date, currency, enabled_modules_json, schedule_source, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Active')`,
        [
          Number(body.companyId || 1),
          String(body.code),
          String(body.name),
          String(body.client),
          String(body.location),
          String(body.pmName || user.name),
          String(body.startDate),
          String(body.plannedEndDate),
          body.currency === "INR" ? "INR" : "USD",
          JSON.stringify(enabledModules),
          scheduleSource,
        ]
      );

      // Assign selected dynamic forms (or all active forms if none explicitly passed)
      const selectedFormIds: number[] = Array.isArray(body.selectedFormIds) ? body.selectedFormIds.map(Number) : [];
      if (selectedFormIds.length > 0) {
        for (const fid of selectedFormIds) {
          await db.run(
            `INSERT INTO project_form_assignments (project_id, form_id, is_enabled) VALUES (?, ?, 1)`,
            [id, fid]
          );
        }
      }

      // Create Schedule Version 1 (starts blank unless Company Template selected)
      const verId = await db.insert(
        `INSERT INTO schedule_versions (project_id, version_no, label, source_format, uploaded_by, approval_status, is_active, notes)
         VALUES (?, 1, ?, ?, ?, 'Approved', 1, 'Initial project schedule')`,
        [id, `Version 1 – ${scheduleSource}`, scheduleSource, user.name]
      );

      if (scheduleSource === "Company WBS Template") {
        const g1 = await db.insert(
          `INSERT INTO wbs_nodes (project_id, version_id, parent_id, wbs_code, node_name, node_type, hierarchy_level, discipline, location, planned_qty, unit, weightage, status)
           VALUES (?, ?, NULL, '1', 'Substructure & Foundation', 'WBS Group', 1, 'Structure', 'Zone A', 0, 'm3', 50, 'Not Started')`,
          [id, verId]
        );
        await db.insert(
          `INSERT INTO wbs_nodes (project_id, version_id, parent_id, wbs_code, node_name, node_type, source_activity_id, hierarchy_level, discipline, location, planned_qty, unit, weightage, status)
           VALUES (?, ?, ?, '1.1', 'Excavation & PCC', 'Executable Activity', 'TPL-101', 2, 'Structure', 'Zone A', 100, 'm3', 50, 'Not Started')`,
          [id, verId, g1]
        );
      }

      await logAudit(user.name, user.role, "CREATED", "projects", String(body.name), `Currency: ${body.currency || "USD"} | Schedule: ${scheduleSource}`);
      return NextResponse.json({ ok: true, id });
    }

    if (body.action === "delete_project") {
      const projectId = Number(body.projectId);
      if (!projectId) {
        return NextResponse.json({ error: "projectId is required" }, { status: 400 });
      }
      const proj = await db.queryOne<{ name: string }>("SELECT name FROM projects WHERE id = ?", [projectId]);
      if (!proj) {
        return NextResponse.json({ error: "Project not found" }, { status: 404 });
      }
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
        "activity_progress",
        "wbs_nodes",
        "schedule_versions",
        "dynamic_form_submissions",
        "project_form_assignments",
        "project_members",
      ];
      for (const tbl of tables) {
        await db.run(`DELETE FROM ${tbl} WHERE project_id = ?`, [projectId]);
      }
      await db.run("DELETE FROM projects WHERE id = ?", [projectId]);
      await logAudit(user.name, user.role, "DELETED", "projects", proj.name, `Project #${projectId} deleted`);
      return NextResponse.json({ ok: true });
    }

    if (body.action === "assign_member") {
      await db.run(
        `INSERT INTO project_members (project_id, employee_id, project_role)
         VALUES (?, ?, ?)`,
        [Number(body.projectId), Number(body.employeeId), String(body.projectRole || "Site Engineer")]
      );
      return NextResponse.json({ ok: true });
    }

    return NextResponse.json({ error: "Unsupported action" }, { status: 400 });
  } catch (err) {
    console.error("POST /api/v12/company error:", err);
    return NextResponse.json({ error: err instanceof Error ? err.message : "Operation failed" }, { status: 500 });
  }
}
