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
      const id = await db.insert(
        `INSERT INTO projects (company_id, code, name, client, location, pm_name, start_date, planned_end_date, currency, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'Active')`,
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
        ]
      );
      // Create blank baseline schedule version 1 for new project
      await db.insert(
        `INSERT INTO schedule_versions (project_id, version_no, label, source_format, uploaded_by, approval_status, is_active, notes)
         VALUES (?, 1, 'Version 1 – Project Baseline', 'Custom Builder', ?, 'Approved', 1, 'Initial project WBS')`,
        [id, user.name]
      );
      await logAudit(user.name, user.role, "CREATED", "projects", String(body.name), `Currency: ${body.currency || "USD"}`);
      return NextResponse.json({ ok: true, id });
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
