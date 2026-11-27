import { NextRequest, NextResponse } from "next/server";
import { canAccessInputTab, getActiveProjectId, getSessionUser } from "@/lib/auth";
import { getDb, logAudit, nowUtc } from "@/lib/db";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  try {
    const user = await getSessionUser();
    if (!canAccessInputTab(user.role, "design")) {
      return NextResponse.json({ error: "Your role cannot submit design drawings" }, { status: 403 });
    }

    const body = await req.json();
    const action = String(body?.action ?? "create");
    const db = await getDb();
    const projectId = await getActiveProjectId();
    const initialStatus = user.role === "PM" ? "Approved" : "Pending Approval";
    const reviewedBy = user.role === "PM" ? user.name : null;
    const reviewedAt = user.role === "PM" ? new Date().toISOString() : null;

    if (action === "create") {
      const discipline = String(body.discipline ?? "").trim();
      const location = String(body.location ?? "").trim();
      const category = String(body.category ?? "General").trim();
      const sheetNo = body.sheetNo ? String(body.sheetNo).trim() : null;
      const title = String(body.title ?? "").trim();
      const level = String(body.level ?? "Overall").trim();
      const drawingType = String(body.drawingType ?? "Working").trim();
      const expectedDate = body.expectedDate ? String(body.expectedDate).trim() : null;
      const link = body.link ? String(body.link).trim() : null;

      if (!discipline || !location || !title) {
        return NextResponse.json({ error: "Discipline, location, and drawing title are required" }, { status: 400 });
      }

      const drawingId = await db.insert(
        `INSERT INTO drawings (
          project_id, discipline, location, category, sheet_no, title, level, drawing_type,
          expected_date, link, created_by, approval_status, reviewed_by, reviewed_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          projectId,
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

      if (body.revCode) {
        const revCode = String(body.revCode).trim().toUpperCase();
        const revNum = Number.parseInt(revCode.replace(/[^0-9]/g, ""), 10) || 0;
        await db.run(
          `INSERT INTO drawing_revisions (
            drawing_id, rev_code, rev_num, submitted_date, remark,
            created_by, approval_status, reviewed_by, reviewed_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            drawingId,
            revCode,
            revNum,
            body.submittedDate ? String(body.submittedDate) : new Date().toISOString().slice(0, 10),
            body.remark ? String(body.remark).trim() : null,
            user.name,
            initialStatus,
            reviewedBy,
            reviewedAt,
          ]
        );
      }

      await logAudit(user.name, user.role, "CREATE_DRAWING", "drawing", title, `${discipline} · ${location} (${initialStatus})`);
      return NextResponse.json({ ok: true, id: drawingId, approval_status: initialStatus });
    }

    if (action === "add_revision") {
      const drawingId = Number(body.drawingId);
      const revCode = String(body.revCode ?? "R0").trim().toUpperCase();
      const submittedDate = body.submittedDate ? String(body.submittedDate) : new Date().toISOString().slice(0, 10);
      const remark = body.remark ? String(body.remark).trim() : null;

      const drawing = await db.queryOne<{ id: number; title: string }>("SELECT id, title FROM drawings WHERE id = ?", [drawingId]);
      if (!drawing) {
        return NextResponse.json({ error: "Drawing not found" }, { status: 404 });
      }
      const revNum = Number.parseInt(revCode.replace(/[^0-9]/g, ""), 10) || 0;
      const revId = await db.insert(
        `INSERT INTO drawing_revisions (
          drawing_id, rev_code, rev_num, submitted_date, remark,
          created_by, approval_status, reviewed_by, reviewed_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [drawingId, revCode, revNum, submittedDate, remark, user.name, initialStatus, reviewedBy, reviewedAt]
      );

      await logAudit(user.name, user.role, "ADD_REVISION", "drawing_revision", `${drawing.title} (${revCode})`, initialStatus);
      return NextResponse.json({ ok: true, id: revId, approval_status: initialStatus });
    }

    if (action === "resubmit_drawing") {
      const id = Number(body.id);
      const title = body.title ? String(body.title).trim() : undefined;
      const drawingType = body.drawingType ? String(body.drawingType).trim() : undefined;
      const expectedDate = body.expectedDate !== undefined ? (body.expectedDate ? String(body.expectedDate) : null) : undefined;
      const existing = await db.queryOne<Record<string, unknown>>("SELECT * FROM drawings WHERE id = ?", [id]);
      if (!existing) return NextResponse.json({ error: "Drawing not found" }, { status: 404 });

      await db.run(
        `UPDATE drawings
         SET title = ?, drawing_type = ?, expected_date = ?, approval_status = 'Pending Approval',
             pm_comment = NULL, reviewed_by = NULL, reviewed_at = NULL, updated_at = ?
         WHERE id = ?`,
        [
          title ?? existing.title,
          drawingType ?? existing.drawing_type,
          expectedDate !== undefined ? expectedDate : existing.expected_date,
          nowUtc(),
          id,
        ]
      );

      await logAudit(user.name, user.role, "RESUBMIT", "drawing", String(title ?? existing.title), "Resubmitted for PM approval");
      return NextResponse.json({ ok: true, approval_status: "Pending Approval" });
    }

    if (action === "resubmit_revision") {
      const id = Number(body.id);
      const revCode = body.revCode ? String(body.revCode).trim().toUpperCase() : undefined;
      const submittedDate = body.submittedDate ? String(body.submittedDate) : undefined;
      const remark = body.remark !== undefined ? String(body.remark).trim() : undefined;
      const existing = await db.queryOne<Record<string, unknown>>("SELECT * FROM drawing_revisions WHERE id = ?", [id]);
      if (!existing) return NextResponse.json({ error: "Revision not found" }, { status: 404 });

      const finalRevCode = revCode ?? String(existing.rev_code);
      const revNum = Number.parseInt(finalRevCode.replace(/[^0-9]/g, ""), 10) || Number(existing.rev_num);
      await db.run(
        `UPDATE drawing_revisions
         SET rev_code = ?, rev_num = ?, submitted_date = ?, remark = ?, approval_status = 'Pending Approval',
             pm_comment = NULL, reviewed_by = NULL, reviewed_at = NULL
         WHERE id = ?`,
        [
          finalRevCode,
          revNum,
          submittedDate ?? existing.submitted_date,
          remark !== undefined ? remark : existing.remark,
          id,
        ]
      );

      await logAudit(user.name, user.role, "RESUBMIT", "drawing_revision", finalRevCode, "Revision resubmitted for PM approval");
      return NextResponse.json({ ok: true, approval_status: "Pending Approval" });
    }

    if (action === "bulk_import") {
      const rows = Array.isArray(body.rows) ? body.rows : [];
      if (rows.length === 0) {
        return NextResponse.json({ error: "No rows provided for bulk import" }, { status: 400 });
      }
      let count = 0;
      await db.transaction(async (tx) => {
        for (const r of rows) {
          if (!r?.title || !r?.discipline) continue;
          await tx.run(
            `INSERT INTO drawings (
              discipline, location, category, sheet_no, title, level, drawing_type,
              expected_date, link, created_by, approval_status, reviewed_by, reviewed_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              String(r.discipline).trim(),
              String(r.location || "AB Building").trim(),
              String(r.category || "General").trim(),
              r.sheetNo ? String(r.sheetNo).trim() : null,
              String(r.title).trim(),
              String(r.level || "Overall").trim(),
              String(r.drawingType || "Working").trim(),
              r.expectedDate ? String(r.expectedDate).trim() : null,
              r.link ? String(r.link).trim() : null,
              user.name,
              initialStatus,
              reviewedBy,
              reviewedAt,
            ]
          );
          count++;
        }
      });
      await logAudit(user.name, user.role, "BULK_IMPORT", "drawing", `${count} drawings`, initialStatus);
      return NextResponse.json({ ok: true, inserted: count, approval_status: initialStatus });
    }

    return NextResponse.json({ error: "Unsupported drawing action" }, { status: 400 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to save drawing record" },
      { status: 500 }
    );
  }
}
