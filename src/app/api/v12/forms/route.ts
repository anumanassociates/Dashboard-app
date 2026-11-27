import { NextRequest, NextResponse } from "next/server";
import { getActiveProjectId, getSessionUser, canConfigureTemplates, canApprove, canApproveSafety, canApproveQuality } from "@/lib/auth";
import { getDb, logAudit } from "@/lib/db";

export async function GET(req: NextRequest) {
  try {
    const activeProjId = await getActiveProjectId();
    const projectId = Number(req.nextUrl.searchParams.get("projectId") || activeProjId);
    const db = await getDb();
    const forms = await db.query("SELECT * FROM dynamic_forms ORDER BY category ASC, form_group ASC, id ASC");
    const assignments = await db.query(
      "SELECT * FROM project_form_assignments WHERE project_id = ?",
      [projectId]
    );
    const submissions = await db.query(
      "SELECT * FROM dynamic_form_submissions WHERE project_id = ? ORDER BY id DESC LIMIT 100",
      [projectId]
    );
    return NextResponse.json({ forms, assignments, submissions });
  } catch (err) {
    console.error("GET /api/v12/forms error:", err);
    return NextResponse.json({ error: "Failed to load dynamic forms" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await getSessionUser();
    const body = await req.json();
    const db = await getDb();
    const activeProjId = await getActiveProjectId();
    const reqProjectId = Number(body.projectId || activeProjId);

    if (body.action === "create_form") {
      if (!canConfigureTemplates(user.role)) {
        return NextResponse.json({ error: "Only Company/Project Admin or PM can create or version form templates" }, { status: 403 });
      }
      const code = String(body.code || `FRM-${Date.now().toString().slice(-4)}`).toUpperCase();
      const maxVer = await db.queryOne<{ v: number | null }>(
        "SELECT MAX(version) AS v FROM dynamic_forms WHERE code = ?",
        [code]
      );
      const nextVer = Number(maxVer?.v || 0) + 1;
      const formId = await db.insert(
        `INSERT INTO dynamic_forms (company_id, category, form_group, name, code, version, status, target_approver_role, schema_json, created_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          1,
          String(body.category || "Project Forms"),
          String(body.formGroup || "HSE - PTW"),
          String(body.name),
          code,
          nextVer,
          String(body.status || "Active"),
          String(body.targetApproverRole || "PM"),
          JSON.stringify(body.schema || { sections: [] }),
          user.name,
        ]
      );
      await db.insert(
        `INSERT INTO project_form_assignments (project_id, form_id, is_enabled) VALUES (?, ?, 1)`,
        [reqProjectId, formId]
      );
      await logAudit(user.name, user.role, "PUBLISHED", "dynamic_forms", `${body.name} v${nextVer}`);
      return NextResponse.json({ ok: true, id: formId, version: nextVer });
    }

    if (body.action === "submit_form") {
      if (user.role === "CXO") {
        return NextResponse.json({ error: "CXO is Read-Only" }, { status: 403 });
      }
      const form = await db.queryOne<{
        id: number;
        version: number;
        category: string;
        name: string;
        target_approver_role: string;
      }>("SELECT * FROM dynamic_forms WHERE id = ?", [Number(body.formId)]);
      if (!form) {
        return NextResponse.json({ error: "Form template not found" }, { status: 404 });
      }
      const id = await db.insert(
        `INSERT INTO dynamic_form_submissions (project_id, form_id, form_version, category, form_name, data_json, approval_status, target_approver_role, submitted_by)
         VALUES (?, ?, ?, ?, ?, ?, 'Pending Approval', ?, ?)`,
        [
          reqProjectId,
          form.id,
          form.version,
          form.category,
          form.name,
          JSON.stringify(body.data || {}),
          form.target_approver_role,
          user.name,
        ]
      );
      await logAudit(user.name, user.role, "SUBMITTED", "dynamic_form_submissions", form.name);
      return NextResponse.json({ ok: true, id });
    }

    if (body.action === "review_submission") {
      const subId = Number(body.id);
      const sub = await db.queryOne<{ target_approver_role: string; form_name: string }>(
        "SELECT target_approver_role, form_name FROM dynamic_form_submissions WHERE id = ?",
        [subId]
      );
      if (!sub) return NextResponse.json({ error: "Submission not found" }, { status: 404 });

      const target = sub.target_approver_role;
      const authorized =
        (target === "SAFETY_HEAD" && canApproveSafety(user.role)) ||
        (target === "QAQC_MANAGER" && canApproveQuality(user.role)) ||
        (target === "PM" && canApprove(user.role)) ||
        user.role === "COMPANY_ADMIN";

      if (!authorized) {
        return NextResponse.json(
          { error: `Role-based approval rule (PRD Sec 13.1): This form must be approved by ${target}, not ${user.role}.` },
          { status: 403 }
        );
      }

      const decision = String(body.decision);
      await db.run(
        `UPDATE dynamic_form_submissions
         SET approval_status = ?, reviewer_comment = ?, reviewed_by = ?
         WHERE id = ?`,
        [decision, body.comment ? String(body.comment) : null, user.name, subId]
      );
      await logAudit(user.name, user.role, decision.toUpperCase(), "dynamic_form_submissions", sub.form_name, body.comment);
      return NextResponse.json({ ok: true });
    }

    return NextResponse.json({ error: "Unsupported action" }, { status: 400 });
  } catch (err) {
    console.error("POST /api/v12/forms error:", err);
    return NextResponse.json({ error: err instanceof Error ? err.message : "Failed" }, { status: 500 });
  }
}
