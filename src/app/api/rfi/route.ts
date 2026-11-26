import { NextRequest, NextResponse } from "next/server";
import { canAccessInputTab, getSessionUser, isInternalQaqc, isQaqcManager } from "@/lib/auth";
import { getDb, logAudit } from "@/lib/db";
import {
  allocateNextRfiNumber,
  getRfiDetail,
  getRfiOverviewPayload,
  recomputeRequestAggregateStatus,
} from "@/lib/rfi";

export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  try {
    const user = await getSessionUser();
    const db = getDb();
    const idParam = req.nextUrl.searchParams.get("id");

    if (idParam) {
      const detail = getRfiDetail(db, Number(idParam), user);
      if (!detail) {
        return NextResponse.json({ error: "RFI request not found" }, { status: 404 });
      }
      return NextResponse.json(detail);
    }

    const overview = getRfiOverviewPayload(db);
    // FR-013: Consultant portal only lists requests that have at least one eligible / decided portion
    if (user.role === "CONSULTANT") {
      overview.requests = overview.requests.filter(
        (r) => Number(r.internal_approved_count || 0) > 0 || Number(r.released_count || 0) > 0
      );
    }
    return NextResponse.json(overview);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load RFI/WIR data" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await getSessionUser();
    if (!canAccessInputTab(user.role, "quality_safety")) {
      return NextResponse.json({ error: "Forbidden: Role lacks Quality/RFI workspace access" }, { status: 403 });
    }

    const body = await req.json();
    const action = String(body?.action ?? "");
    const db = getDb();

    // 1. CREATE DRAFT OR SUBMIT NEW RFI REQUEST (Site Engineer / PM)
    if (action === "create_request") {
      if (user.role !== "SITE_ENGINEER" && user.role !== "PM") {
        return NextResponse.json({ error: "Only Site Engineer (or PM) can create inspection requests" }, { status: 403 });
      }
      const building = String(body.building ?? "").trim();
      const floorLevel = String(body.floorLevel ?? "").trim();
      const zoneGrid = String(body.zoneGrid ?? "").trim();
      const discipline = String(body.discipline ?? "").trim();
      const activity = String(body.activity ?? "").trim();
      const workDescription = String(body.workDescription ?? "").trim();
      const submitNow = Boolean(body.submitNow);
      const portions: { code: string; description: string }[] = Array.isArray(body.portions) ? body.portions : [];

      if (!building || !floorLevel || !discipline || !activity || !workDescription) {
        return NextResponse.json(
          { error: "Building, floor, discipline, activity, and work description are required" },
          { status: 400 }
        );
      }
      if (portions.length === 0) {
        return NextResponse.json(
          { error: "At least one work portion (e.g. C1, C2) is required per FR-005" },
          { status: 400 }
        );
      }

      const stage = String(body.inspectionStage ?? "Witness Point");
      const isHoldPoint = stage === "Hold Point" ? 1 : 0;
      const holdPointStatus = isHoldPoint ? "Active" : "None";

      const tpl = db
        .prepare("SELECT id, version, itp_ref FROM rfi_checklist_templates WHERE discipline = ? AND activity = ? AND is_active = 1 LIMIT 1")
        .get(discipline, activity) as { id: number; version: string; itp_ref: string } | undefined;

      const templateId = body.checklistTemplateId ? Number(body.checklistTemplateId) : tpl?.id ?? null;
      const templateVersion = tpl?.version ?? (body.checklistVersion ? String(body.checklistVersion) : "v1.0");
      const itpRef = String(body.itpRef ?? tpl?.itp_ref ?? "ITP-GEN-01").trim();

      let requestNumber: string | null = null;
      let requestId = 0;

      db.exec("BEGIN");
      try {
        if (submitNow) {
          requestNumber = allocateNextRfiNumber(db, "SP-CXO");
        }
        const res = db
          .prepare(`
            INSERT INTO rfi_requests (
              project_code, request_number, building, floor_level, zone_grid, discipline,
              activity, sub_activity, inspection_stage, is_hold_point, hold_point_status,
              contractor, work_description, drawing_ref, drawing_rev, itp_ref,
              checklist_template_id, checklist_version, preferred_date, remarks, attachment_note,
              current_cycle, aggregate_status, created_by, submitted_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?)
          `)
          .run(
            "SP-CXO",
            requestNumber,
            building,
            floorLevel,
            zoneGrid || "General Zone",
            discipline,
            activity,
            body.subActivity ? String(body.subActivity).trim() : null,
            stage,
            isHoldPoint,
            holdPointStatus,
            String(body.contractor ?? "Apex Civil & MEP Contractors").trim(),
            workDescription,
            body.drawingRef ? String(body.drawingRef).trim() : null,
            body.drawingRev ? String(body.drawingRev).trim() : null,
            itpRef,
            templateId,
            templateVersion,
            body.preferredDate ? String(body.preferredDate) : null,
            body.remarks ? String(body.remarks).trim() : null,
            body.attachmentNote ? String(body.attachmentNote).trim() : null,
            submitNow ? "Submitted" : "Draft",
            user.name,
            submitNow ? new Date().toISOString() : null
          );
        requestId = Number(res.lastInsertRowid);

        const insPortion = db.prepare(`
          INSERT INTO rfi_work_portions (
            request_id, portion_code, description, internal_status, consultant_status, current_state, release_state, current_cycle
          ) VALUES (?, ?, ?, 'Pending', 'Not Available', 'Pending', 'Controlled', 1)
        `);
        const seenCodes = new Set<string>();
        for (const p of portions) {
          const code = String(p.code ?? "").trim().toUpperCase();
          const desc = String(p.description ?? code).trim();
          if (!code || seenCodes.has(code)) continue;
          seenCodes.add(code);
          insPortion.run(requestId, code, desc);
        }

        if (submitNow) {
          db.prepare(`
            INSERT INTO rfi_cycles (request_id, cycle_number, status, created_reason, internal_event_status, consultant_event_status)
            VALUES (?, 1, 'Open', 'Initial Inspection Cycle', 'Pending', 'Not Available')
          `).run(requestId);
        }

        db.exec("COMMIT");
      } catch (err) {
        db.exec("ROLLBACK");
        throw err;
      }

      logAudit(
        user.name,
        user.role,
        submitNow ? "RFI_SUBMITTED" : "RFI_DRAFT_SAVED",
        "rfi_request",
        `RFI #${requestId} (${requestNumber ?? "Draft"})`,
        `${building} · ${discipline} · ${portions.length} portion(s)`
      );
      return NextResponse.json({ ok: true, id: requestId, request_number: requestNumber, status: submitNow ? "Submitted" : "Draft" });
    }

    // 2. SUBMIT OR RESUBMIT DRAFT / RETURNED REQUEST (Site Engineer / PM)
    if (action === "submit_request") {
      if (user.role !== "SITE_ENGINEER" && user.role !== "PM") {
        return NextResponse.json({ error: "Only Site Engineer can submit or resubmit requests" }, { status: 403 });
      }
      const requestId = Number(body.requestId);
      const existing = db.prepare("SELECT * FROM rfi_requests WHERE id = ?").get(requestId) as Record<string, unknown> | undefined;
      if (!existing) return NextResponse.json({ error: "RFI request not found" }, { status: 404 });
      if (existing.aggregate_status !== "Draft" && existing.aggregate_status !== "Returned") {
        return NextResponse.json({ error: "Only Draft or Returned requests can be submitted" }, { status: 400 });
      }

      let reqNum = existing.request_number ? String(existing.request_number) : null;
      db.exec("BEGIN");
      try {
        if (!reqNum) {
          reqNum = allocateNextRfiNumber(db, String(existing.project_code || "SP-CXO"));
        }
        db.prepare(`
          UPDATE rfi_requests
          SET request_number = ?, work_description = ?, preferred_date = ?, remarks = ?,
              aggregate_status = 'Submitted', return_reason = NULL,
              submitted_at = COALESCE(submitted_at, datetime('now')), updated_at = datetime('now')
          WHERE id = ?
        `).run(
          reqNum,
          body.workDescription ? String(body.workDescription).trim() : existing.work_description,
          body.preferredDate !== undefined ? body.preferredDate : existing.preferred_date,
          body.remarks !== undefined ? body.remarks : existing.remarks,
          requestId
        );
        db.prepare(`
          INSERT OR IGNORE INTO rfi_cycles (request_id, cycle_number, status, created_reason, internal_event_status, consultant_event_status)
          VALUES (?, ?, 'Open', 'Initial Inspection Cycle', 'Pending', 'Not Available')
        `).run(requestId, Number(existing.current_cycle || 1));
        db.exec("COMMIT");
      } catch (err) {
        db.exec("ROLLBACK");
        throw err;
      }

      logAudit(user.name, user.role, "RFI_SUBMITTED", "rfi_request", `RFI #${requestId} (${reqNum})`, "Submitted for QA/QC review");
      return NextResponse.json({ ok: true, request_number: reqNum, aggregate_status: "Submitted" });
    }

    // 3. INTERNAL QA/QC VALIDATE / RETURN / SCHEDULE (FR-007, FR-008)
    if (action === "validate_or_schedule") {
      if (!isInternalQaqc(user.role)) {
        return NextResponse.json({ error: "Forbidden: Only Internal QA/QC can validate, return, or schedule internal inspections" }, { status: 403 });
      }
      const requestId = Number(body.requestId);
      const outcome = String(body.outcome ?? "Accept");
      const reqRow = db.prepare("SELECT * FROM rfi_requests WHERE id = ?").get(requestId) as Record<string, unknown> | undefined;
      if (!reqRow) return NextResponse.json({ error: "RFI request not found" }, { status: 404 });

      const cycleNum = Number(reqRow.current_cycle || 1);
      if (outcome === "Return") {
        const reason = String(body.reason ?? "").trim();
        if (!reason) return NextResponse.json({ error: "A return reason is mandatory (FR-007)" }, { status: 400 });
        db.prepare(`
          UPDATE rfi_requests SET aggregate_status = 'Returned', return_reason = ?, updated_at = datetime('now') WHERE id = ?
        `).run(reason, requestId);
        db.prepare(`
          INSERT INTO rfi_approvals (request_id, cycle_number, stage, decision, reason, decided_by, decided_role)
          VALUES (?, ?, 'INTERNAL_QAQC', 'Returned', ?, ?, ?)
        `).run(requestId, cycleNum, reason, user.name, user.role);
        logAudit(user.name, user.role, "RFI_RETURNED", "rfi_request", `RFI #${requestId}`, reason);
        return NextResponse.json({ ok: true, aggregate_status: "Returned" });
      }

      const assignedTo = String(body.assignedTo ?? user.name).trim();
      const scheduledAt = String(body.scheduledAt ?? new Date().toISOString().slice(0, 16).replace("T", " ")).trim();
      db.prepare(`
        UPDATE rfi_cycles
        SET status = 'In Progress', internal_assigned_to = ?, internal_scheduled_at = ?, internal_event_status = 'Scheduled'
        WHERE request_id = ? AND cycle_number = ?
      `).run(assignedTo, scheduledAt, requestId, cycleNum);
      const nextStatus = recomputeRequestAggregateStatus(db, requestId);
      logAudit(user.name, user.role, "RFI_INTERNAL_SCHEDULED", "rfi_cycle", `RFI #${requestId} C${cycleNum}`, `Inspector ${assignedTo} @ ${scheduledAt}`);
      return NextResponse.json({ ok: true, aggregate_status: nextStatus });
    }

    // 4. RECORD CHECKLIST RESPONSE PER PORTION (FR-010, FR-011)
    if (action === "record_checklist") {
      if (!isInternalQaqc(user.role)) {
        return NextResponse.json({ error: "Forbidden: Only Internal QA/QC can record internal checklist results" }, { status: 403 });
      }
      const requestId = Number(body.requestId);
      const portionId = Number(body.portionId);
      const items: { itemId: number; itemCode: string; itemDescription: string; isMandatory: number; result: string; measuredValue?: string; remarks?: string; evidenceRef?: string }[] =
        Array.isArray(body.items) ? body.items : [];

      const reqRow = db.prepare("SELECT * FROM rfi_requests WHERE id = ?").get(requestId) as Record<string, unknown> | undefined;
      if (!reqRow) return NextResponse.json({ error: "RFI not found" }, { status: 404 });
      const cycleNum = Number(reqRow.current_cycle || 1);

      const upsert = db.prepare(`
        INSERT INTO rfi_checklist_responses (
          request_id, cycle_number, portion_id, item_id, item_code, item_description,
          is_mandatory, result, measured_value, remarks, evidence_ref, recorded_by
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(request_id, cycle_number, portion_id, item_id) DO UPDATE SET
          result = excluded.result,
          measured_value = excluded.measured_value,
          remarks = excluded.remarks,
          evidence_ref = excluded.evidence_ref,
          recorded_by = excluded.recorded_by,
          recorded_at = datetime('now')
      `);

      db.exec("BEGIN");
      try {
        for (const it of items) {
          upsert.run(
            requestId,
            cycleNum,
            portionId,
            Number(it.itemId),
            String(it.itemCode),
            String(it.itemDescription),
            Number(it.isMandatory ? 1 : 0),
            String(it.result),
            it.measuredValue ? String(it.measuredValue) : null,
            it.remarks ? String(it.remarks) : null,
            it.evidenceRef ? String(it.evidenceRef) : null,
            user.name
          );
        }
        db.exec("COMMIT");
      } catch (err) {
        db.exec("ROLLBACK");
        throw err;
      }

      logAudit(user.name, user.role, "RFI_CHECKLIST_SAVED", "rfi_checklist", `RFI #${requestId} Portion #${portionId}`, `${items.length} item(s) saved`);
      return NextResponse.json({ ok: true });
    }

    // 5. RAISE OBSERVATION (FR-011 / FR-012)
    if (action === "raise_observation") {
      if (!isInternalQaqc(user.role) && user.role !== "CONSULTANT") {
        return NextResponse.json({ error: "Only QA/QC or Consultant can raise inspection observations" }, { status: 403 });
      }
      const requestId = Number(body.requestId);
      const portionId = Number(body.portionId);
      const description = String(body.description ?? "").trim();
      if (!description) return NextResponse.json({ error: "Observation description is required" }, { status: 400 });

      const reqRow = db.prepare("SELECT * FROM rfi_requests WHERE id = ?").get(requestId) as Record<string, unknown> | undefined;
      const portion = db.prepare("SELECT * FROM rfi_work_portions WHERE id = ? AND request_id = ?").get(portionId, requestId) as Record<string, unknown> | undefined;
      if (!reqRow || !portion) return NextResponse.json({ error: "RFI or work portion not found" }, { status: 404 });

      const cycleNum = Number(reqRow.current_cycle || 1);
      const res = db
        .prepare(`
          INSERT INTO rfi_observations (
            request_id, cycle_number, portion_id, portion_code, description, severity, status, due_date, raised_by
          ) VALUES (?, ?, ?, ?, ?, ?, 'Open', ?, ?)
        `)
        .run(
          requestId,
          cycleNum,
          portionId,
          String(portion.portion_code),
          description,
          String(body.severity ?? "Major"),
          body.dueDate ? String(body.dueDate) : null,
          user.name
        );

      db.prepare(`
        UPDATE rfi_work_portions
        SET internal_status = CASE WHEN ? = 'CONSULTANT' THEN internal_status ELSE 'Rectification' END,
            current_state = 'Rectification',
            release_state = 'Controlled',
            updated_at = datetime('now')
        WHERE id = ?
      `).run(user.role, portionId);

      recomputeRequestAggregateStatus(db, requestId);
      logAudit(user.name, user.role, "RFI_OBSERVATION_RAISED", "rfi_observation", `RFI #${requestId} (${portion.portion_code})`, description);
      return NextResponse.json({ ok: true, id: Number(res.lastInsertRowid) });
    }

    // 6. SITE ENGINEER SUBMITS RECTIFICATION (APPEND-ONLY FR-012)
    if (action === "submit_rectification") {
      if (user.role !== "SITE_ENGINEER" && user.role !== "PM") {
        return NextResponse.json({ error: "Only Site Engineer can submit rectification evidence" }, { status: 403 });
      }
      const observationId = Number(body.observationId);
      const actionTaken = String(body.actionTaken ?? "").trim();
      const evidenceNote = String(body.evidenceNote ?? "").trim();
      if (!actionTaken || !evidenceNote) {
        return NextResponse.json({ error: "Corrective action description and evidence reference are required" }, { status: 400 });
      }

      const obs = db.prepare("SELECT * FROM rfi_observations WHERE id = ?").get(observationId) as Record<string, unknown> | undefined;
      if (!obs) return NextResponse.json({ error: "Observation not found" }, { status: 404 });

      const prevCountRow = db
        .prepare("SELECT COALESCE(MAX(submission_number), 0) AS max_num FROM rfi_rectifications WHERE observation_id = ?")
        .get(observationId) as { max_num: number };
      const subNum = Number(prevCountRow.max_num || 0) + 1;

      db.prepare(`
        INSERT INTO rfi_rectifications (
          observation_id, submission_number, action_taken, evidence_note, submitted_by, verification_outcome
        ) VALUES (?, ?, ?, ?, ?, 'Pending')
      `).run(observationId, subNum, actionTaken, evidenceNote, user.name);

      db.prepare("UPDATE rfi_observations SET status = 'Submitted' WHERE id = ?").run(observationId);
      logAudit(user.name, user.role, "RFI_RECTIFICATION_SUBMITTED", "rfi_rectification", `RFI #${obs.request_id} (${obs.portion_code}) Sub #${subNum}`, actionTaken);
      return NextResponse.json({ ok: true, submission_number: subNum });
    }

    // 7. INTERNAL QA/QC VERIFIES OR RETURNS RECTIFICATION (Section 8.7)
    if (action === "verify_rectification") {
      if (!isInternalQaqc(user.role)) {
        return NextResponse.json({ error: "Only Internal QA/QC can verify or return rectifications" }, { status: 403 });
      }
      const rectificationId = Number(body.rectificationId);
      const outcome = String(body.outcome ?? "Verified"); // 'Verified' | 'Returned'
      const reason = String(body.reason ?? "").trim();
      if (outcome === "Returned" && !reason) {
        return NextResponse.json({ error: "A return reason is mandatory when rejecting rectification" }, { status: 400 });
      }

      const rec = db
        .prepare(`
          SELECT rec.*, obs.request_id, obs.portion_id, obs.portion_code
          FROM rfi_rectifications rec
          JOIN rfi_observations obs ON obs.id = rec.observation_id
          WHERE rec.id = ?
        `)
        .get(rectificationId) as Record<string, unknown> | undefined;
      if (!rec) return NextResponse.json({ error: "Rectification submission not found" }, { status: 404 });

      db.prepare(`
        UPDATE rfi_rectifications
        SET verification_outcome = ?, verification_reason = ?, verified_by = ?, verified_at = datetime('now')
        WHERE id = ?
      `).run(outcome, reason || null, user.name, rectificationId);

      db.prepare("UPDATE rfi_observations SET status = ? WHERE id = ?").run(
        outcome === "Verified" ? "Verified" : "Reopened",
        Number(rec.observation_id)
      );

      logAudit(user.name, user.role, `RFI_RECTIFICATION_${outcome.toUpperCase()}`, "rfi_rectification", `RFI #${rec.request_id} (${rec.portion_code})`, reason || "Verified cleanly");
      return NextResponse.json({ ok: true, outcome });
    }

    // 8. PORTION-LEVEL DECISION — INTERNAL QA/QC (FR-011, FR-015)
    if (action === "decide_portion_internal") {
      if (!isInternalQaqc(user.role)) {
        return NextResponse.json({ error: "Forbidden: Only Internal QA/QC can record internal portion decisions" }, { status: 403 });
      }
      const requestId = Number(body.requestId);
      const portionId = Number(body.portionId);
      const decision = String(body.decision ?? "Approved"); // 'Approved' | 'Rejected'
      const reason = String(body.reason ?? "").trim();

      const reqRow = db.prepare("SELECT * FROM rfi_requests WHERE id = ?").get(requestId) as Record<string, unknown> | undefined;
      const portion = db.prepare("SELECT * FROM rfi_work_portions WHERE id = ? AND request_id = ?").get(portionId, requestId) as Record<string, unknown> | undefined;
      if (!reqRow || !portion) return NextResponse.json({ error: "RFI or work portion not found" }, { status: 404 });
      const cycleNum = Number(reqRow.current_cycle || 1);

      if (decision === "Approved") {
        // FR-011: Check failed mandatory checklist items & open unverified observations on this portion
        const openObs = db
          .prepare("SELECT COUNT(*) c FROM rfi_observations WHERE request_id = ? AND portion_id = ? AND status != 'Verified'")
          .get(requestId, portionId) as { c: number };
        if (Number(openObs.c) > 0) {
          return NextResponse.json(
            { error: `FR-011 Block: Portion ${portion.portion_code} still has ${openObs.c} unverified observation(s). Rectify & verify before approval.` },
            { status: 400 }
          );
        }

        const failedNoObs = db
          .prepare(`
            SELECT COUNT(*) c FROM rfi_checklist_responses
            WHERE request_id = ? AND cycle_number = ? AND portion_id = ? AND is_mandatory = 1 AND result = 'Fail'
          `)
          .get(requestId, cycleNum, portionId) as { c: number };
        const totalObsForPortion = db
          .prepare("SELECT COUNT(*) c FROM rfi_observations WHERE request_id = ? AND portion_id = ?")
          .get(requestId, portionId) as { c: number };
        if (Number(failedNoObs.c) > 0 && Number(totalObsForPortion.c) === 0) {
          return NextResponse.json(
            { error: `FR-011 Block: Failed mandatory checklist items on ${portion.portion_code} require an observation/corrective action.` },
            { status: 400 }
          );
        }

        db.prepare(`
          UPDATE rfi_work_portions
          SET internal_status = 'Approved',
              consultant_status = 'Pending External',
              current_state = 'External Pending',
              release_state = 'Controlled',
              updated_at = datetime('now')
          WHERE id = ?
        `).run(portionId);

        db.prepare(`
          UPDATE rfi_cycles
          SET consultant_event_status = CASE WHEN consultant_event_status = 'Not Available' THEN 'Pending' ELSE consultant_event_status END
          WHERE request_id = ? AND cycle_number = ?
        `).run(requestId, cycleNum);
      } else {
        if (!reason) return NextResponse.json({ error: "Reason is required when rejecting a portion internally" }, { status: 400 });
        db.prepare(`
          UPDATE rfi_work_portions
          SET internal_status = 'Rejected', current_state = 'Rectification', release_state = 'Controlled', updated_at = datetime('now')
          WHERE id = ?
        `).run(portionId);
      }

      db.prepare(`
        INSERT INTO rfi_approvals (request_id, cycle_number, stage, portion_id, portion_code, decision, reason, decided_by, decided_role)
        VALUES (?, ?, 'INTERNAL_QAQC', ?, ?, ?, ?, ?, ?)
      `).run(requestId, cycleNum, portionId, String(portion.portion_code), decision, reason || null, user.name, user.role);

      const agg = recomputeRequestAggregateStatus(db, requestId);
      logAudit(user.name, user.role, `RFI_INTERNAL_${decision.toUpperCase()}`, "rfi_portion", `RFI #${requestId} (${portion.portion_code})`, reason || "Approved for Consultant review");
      return NextResponse.json({ ok: true, aggregate_status: agg });
    }

    // 9. CONSULTANT SCHEDULE & PORTION DECISION (FR-013, FR-014, FR-017)
    if (action === "consultant_schedule") {
      if (user.role !== "CONSULTANT") {
        return NextResponse.json({ error: "Forbidden: Only Consultant can schedule external inspections" }, { status: 403 });
      }
      const requestId = Number(body.requestId);
      const eligible = db
        .prepare("SELECT COUNT(*) c FROM rfi_work_portions WHERE request_id = ? AND internal_status = 'Approved'")
        .get(requestId) as { c: number };
      if (Number(eligible.c) === 0) {
        return NextResponse.json(
          { error: "Sequential Rule Block: No work portions have Internal QA/QC approval yet." },
          { status: 403 }
        );
      }
      const reqRow = db.prepare("SELECT current_cycle FROM rfi_requests WHERE id = ?").get(requestId) as { current_cycle: number };
      const scheduledAt = String(body.scheduledAt ?? new Date().toISOString().slice(0, 16).replace("T", " "));
      db.prepare(`
        UPDATE rfi_cycles
        SET consultant_assigned_to = ?, consultant_scheduled_at = ?, consultant_event_status = 'Scheduled'
        WHERE request_id = ? AND cycle_number = ?
      `).run(user.name, scheduledAt, requestId, reqRow.current_cycle);

      logAudit(user.name, user.role, "RFI_CONSULTANT_SCHEDULED", "rfi_cycle", `RFI #${requestId} C${reqRow.current_cycle}`, scheduledAt);
      return NextResponse.json({ ok: true });
    }

    if (action === "decide_portion_consultant") {
      if (user.role !== "CONSULTANT") {
        return NextResponse.json({ error: "Forbidden: Only Consultant can record external inspection decisions" }, { status: 403 });
      }
      const requestId = Number(body.requestId);
      const portionId = Number(body.portionId);
      const decision = String(body.decision ?? "Approved"); // 'Approved' | 'Rejected' | 'On Hold'
      const reason = String(body.reason ?? "").trim();

      const reqRow = db.prepare("SELECT * FROM rfi_requests WHERE id = ?").get(requestId) as Record<string, unknown> | undefined;
      const portion = db.prepare("SELECT * FROM rfi_work_portions WHERE id = ? AND request_id = ?").get(portionId, requestId) as Record<string, unknown> | undefined;
      if (!reqRow || !portion) return NextResponse.json({ error: "RFI or work portion not found" }, { status: 404 });

      // SEQUENTIAL GATE (FR-013 / FR-014)
      if (portion.internal_status !== "Approved") {
        return NextResponse.json(
          { error: `Sequential Governance Block: Portion ${portion.portion_code} has not been approved by Internal QA/QC yet.` },
          { status: 403 }
        );
      }

      if ((decision === "Rejected" || decision === "On Hold") && !reason) {
        return NextResponse.json({ error: "A reason is required for Consultant Rejection or On Hold" }, { status: 400 });
      }

      const cycleNum = Number(reqRow.current_cycle || 1);

      if (decision === "Approved") {
        db.prepare(`
          UPDATE rfi_work_portions
          SET consultant_status = 'Approved', current_state = 'Released', release_state = 'Released', updated_at = datetime('now')
          WHERE id = ?
        `).run(portionId);
      } else if (decision === "On Hold") {
        db.prepare(`
          UPDATE rfi_work_portions
          SET consultant_status = 'On Hold', current_state = 'On Hold', release_state = 'Controlled', updated_at = datetime('now')
          WHERE id = ?
        `).run(portionId);
      } else if (decision === "Rejected") {
        // FR-017: Consultant rejection resets internal_status so portion MUST repeat Internal QA/QC in a linked reinspection cycle!
        const nextCycle = cycleNum + 1;
        db.exec("BEGIN");
        try {
          db.prepare(`
            UPDATE rfi_work_portions
            SET internal_status = 'Pending',
                consultant_status = 'Rejected',
                current_state = 'Rectification',
                release_state = 'Controlled',
                current_cycle = ?,
                updated_at = datetime('now')
            WHERE id = ?
          `).run(nextCycle, portionId);

          db.prepare(`
            INSERT OR IGNORE INTO rfi_cycles (
              request_id, cycle_number, status, created_reason, internal_event_status, consultant_event_status
            ) VALUES (?, ?, 'Open', ?, 'Pending', 'Not Available')
          `).run(requestId, nextCycle, `Reinspection required after Consultant rejection of ${portion.portion_code}: ${reason}`);

          db.prepare(`
            INSERT INTO rfi_observations (
              request_id, cycle_number, portion_id, portion_code, description, severity, status, raised_by
            ) VALUES (?, ?, ?, ?, ?, 'Major', 'Open', ?)
          `).run(requestId, cycleNum, portionId, String(portion.portion_code), `Consultant Rejection: ${reason}`, user.name);

          db.prepare("UPDATE rfi_requests SET current_cycle = ?, updated_at = datetime('now') WHERE id = ?").run(nextCycle, requestId);
          db.exec("COMMIT");
        } catch (err) {
          db.exec("ROLLBACK");
          throw err;
        }
      }

      db.prepare(`
        INSERT INTO rfi_approvals (request_id, cycle_number, stage, portion_id, portion_code, decision, reason, decided_by, decided_role)
        VALUES (?, ?, 'CONSULTANT', ?, ?, ?, ?, ?, ?)
      `).run(requestId, cycleNum, portionId, String(portion.portion_code), decision, reason || null, user.name, user.role);

      const agg = recomputeRequestAggregateStatus(db, requestId);
      logAudit(user.name, user.role, `RFI_CONSULTANT_${decision.toUpperCase()}`, "rfi_portion", `RFI #${requestId} (${portion.portion_code})`, reason || "Released");
      return NextResponse.json({ ok: true, aggregate_status: agg });
    }

    // 10. CREATE LINKED REINSPECTION CYCLE MANUALLY (FR-016)
    if (action === "start_reinspection_cycle") {
      if (!isInternalQaqc(user.role) && user.role !== "SITE_ENGINEER") {
        return NextResponse.json({ error: "Not authorized to start reinspection cycle" }, { status: 403 });
      }
      const requestId = Number(body.requestId);
      const reqRow = db.prepare("SELECT * FROM rfi_requests WHERE id = ?").get(requestId) as Record<string, unknown> | undefined;
      if (!reqRow) return NextResponse.json({ error: "RFI not found" }, { status: 404 });

      const nextCycle = Number(reqRow.current_cycle || 1) + 1;
      const reason = String(body.reason ?? "Reinspection of unresolved / rectified work portions").trim();

      db.exec("BEGIN");
      try {
        db.prepare("UPDATE rfi_cycles SET status = 'Completed', completed_at = datetime('now') WHERE request_id = ? AND cycle_number = ?").run(
          requestId,
          Number(reqRow.current_cycle || 1)
        );
        db.prepare(`
          INSERT INTO rfi_cycles (request_id, cycle_number, status, created_reason, internal_event_status, consultant_event_status)
          VALUES (?, ?, 'Open', ?, 'Pending', 'Not Available')
        `).run(requestId, nextCycle, reason);

        // Carry forward ONLY non-released portions
        db.prepare(`
          UPDATE rfi_work_portions
          SET internal_status = CASE WHEN release_state = 'Released' THEN internal_status ELSE 'Pending' END,
              consultant_status = CASE WHEN release_state = 'Released' THEN consultant_status ELSE 'Not Available' END,
              current_state = CASE WHEN release_state = 'Released' THEN current_state ELSE 'Pending' END,
              current_cycle = CASE WHEN release_state = 'Released' THEN current_cycle ELSE ? END,
              updated_at = datetime('now')
          WHERE request_id = ? AND release_state != 'Released'
        `).run(nextCycle, requestId);

        db.prepare("UPDATE rfi_requests SET current_cycle = ?, updated_at = datetime('now') WHERE id = ?").run(nextCycle, requestId);
        db.exec("COMMIT");
      } catch (err) {
        db.exec("ROLLBACK");
        throw err;
      }

      const agg = recomputeRequestAggregateStatus(db, requestId);
      logAudit(user.name, user.role, "RFI_NEW_CYCLE", "rfi_cycle", `RFI #${requestId} Cycle ${nextCycle}`, reason);
      return NextResponse.json({ ok: true, cycle_number: nextCycle, aggregate_status: agg });
    }

    // 11. HOLD POINT RELEASE BY AUTHORISED QA/QC MANAGER ONLY (FR-019)
    if (action === "release_hold_point") {
      if (!isQaqcManager(user.role)) {
        return NextResponse.json(
          { error: "FR-019 Forbidden: Only an authorised QA/QC Manager (QAQC_MANAGER) may release a Hold Point." },
          { status: 403 }
        );
      }
      const requestId = Number(body.requestId);
      const reason = String(body.reason ?? "Hold Point verified & released by QA/QC Manager").trim();
      const reqRow = db.prepare("SELECT * FROM rfi_requests WHERE id = ?").get(requestId) as Record<string, unknown> | undefined;
      if (!reqRow || Number(reqRow.is_hold_point) !== 1) {
        return NextResponse.json({ error: "Hold Point request not found" }, { status: 404 });
      }

      db.prepare(`
        UPDATE rfi_requests
        SET hold_point_status = 'Released', hold_point_released_by = ?, hold_point_released_at = datetime('now'), updated_at = datetime('now')
        WHERE id = ?
      `).run(user.name, requestId);

      db.prepare(`
        INSERT INTO rfi_approvals (request_id, cycle_number, stage, decision, reason, decided_by, decided_role)
        VALUES (?, ?, 'HOLD_POINT', 'Released', ?, ?, ?)
      `).run(requestId, Number(reqRow.current_cycle || 1), reason, user.name, user.role);

      const agg = recomputeRequestAggregateStatus(db, requestId);
      logAudit(user.name, user.role, "RFI_HOLD_POINT_RELEASED", "rfi_hold_point", `RFI #${requestId}`, reason);
      return NextResponse.json({ ok: true, hold_point_status: "Released", aggregate_status: agg });
    }

    // 12. WITHDRAWAL REQUEST & QA/QC APPROVAL (FR-018)
    if (action === "request_withdrawal") {
      if (user.role !== "SITE_ENGINEER" && user.role !== "PM") {
        return NextResponse.json({ error: "Only Site Engineer can request withdrawal" }, { status: 403 });
      }
      const requestId = Number(body.requestId);
      const reason = String(body.reason ?? "").trim();
      if (!reason) return NextResponse.json({ error: "Withdrawal reason is required" }, { status: 400 });

      db.prepare("UPDATE rfi_requests SET withdrawal_status = 'Requested', withdrawal_reason = ?, updated_at = datetime('now') WHERE id = ?").run(
        reason,
        requestId
      );
      logAudit(user.name, user.role, "RFI_WITHDRAWAL_REQUESTED", "rfi_withdrawal", `RFI #${requestId}`, reason);
      return NextResponse.json({ ok: true, withdrawal_status: "Requested" });
    }

    if (action === "decide_withdrawal") {
      if (!isInternalQaqc(user.role)) {
        return NextResponse.json({ error: "Only QA/QC can approve or reject withdrawal requests" }, { status: 403 });
      }
      const requestId = Number(body.requestId);
      const decision = String(body.decision ?? "Approved"); // 'Approved' | 'Rejected'
      const reason = String(body.reason ?? "").trim();
      const reqRow = db.prepare("SELECT current_cycle FROM rfi_requests WHERE id = ?").get(requestId) as { current_cycle: number } | undefined;
      if (!reqRow) return NextResponse.json({ error: "RFI not found" }, { status: 404 });

      db.prepare("UPDATE rfi_requests SET withdrawal_status = ?, withdrawal_decision_reason = ?, updated_at = datetime('now') WHERE id = ?").run(
        decision,
        reason || null,
        requestId
      );
      db.prepare(`
        INSERT INTO rfi_approvals (request_id, cycle_number, stage, decision, reason, decided_by, decided_role)
        VALUES (?, ?, 'WITHDRAWAL', ?, ?, ?, ?)
      `).run(requestId, reqRow.current_cycle, decision, reason || null, user.name, user.role);

      const agg = recomputeRequestAggregateStatus(db, requestId);
      logAudit(user.name, user.role, `RFI_WITHDRAWAL_${decision.toUpperCase()}`, "rfi_withdrawal", `RFI #${requestId}`, reason || decision);
      return NextResponse.json({ ok: true, withdrawal_status: decision, aggregate_status: agg });
    }

    // 13. GENERATE IMMUTABLE CYCLE REPORT VERSION (FR-020, Section 11.1)
    if (action === "generate_cycle_report") {
      const requestId = Number(body.requestId);
      const reportType = String(body.reportType ?? "Consolidated");
      const detail = getRfiDetail(db, requestId, user);
      if (!detail) return NextResponse.json({ error: "RFI not found" }, { status: 404 });

      const cycleNum = Number(body.cycleNumber ?? detail.request.current_cycle ?? 1);
      const verRow = db
        .prepare("SELECT COALESCE(MAX(version), 0) AS max_v FROM rfi_cycle_reports WHERE request_id = ? AND cycle_number = ?")
        .get(requestId, cycleNum) as { max_v: number };
      const version = Number(verRow.max_v || 0) + 1;

      const releasedCount = detail.portions.filter((p) => p.release_state === "Released").length;
      const summaryText = `${detail.request.request_number || `Draft #${requestId}`} · Cycle ${cycleNum} · ${reportType} Report v${version} · Portions Released: ${releasedCount}/${detail.portions.length} · Aggregate Status: ${detail.request.aggregate_status}`;

      db.prepare(`
        INSERT INTO rfi_cycle_reports (request_id, cycle_number, report_type, version, summary_text, snapshot_json, generated_by)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `).run(requestId, cycleNum, reportType, version, summaryText, JSON.stringify(detail), user.name);

      logAudit(user.name, user.role, "RFI_REPORT_GENERATED", "rfi_report", `RFI #${requestId} C${cycleNum} v${version}`, reportType);
      return NextResponse.json({ ok: true, version, summaryText });
    }

    return NextResponse.json({ error: `Unsupported RFI action: ${action}` }, { status: 400 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to process RFI operation" },
      { status: 500 }
    );
  }
}
