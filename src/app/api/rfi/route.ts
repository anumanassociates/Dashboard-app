import { NextRequest, NextResponse } from "next/server";
import { canAccessInputTab, getSessionUser, isInternalQaqc, isQaqcManager } from "@/lib/auth";
import { getDb, logAudit, nowUtc } from "@/lib/db";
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
    const db = await getDb();
    const idParam = req.nextUrl.searchParams.get("id");

    if (idParam) {
      const detail = await getRfiDetail(db, Number(idParam), user);
      if (!detail) {
        return NextResponse.json({ error: "RFI request not found" }, { status: 404 });
      }
      return NextResponse.json(detail);
    }

    const overview = await getRfiOverviewPayload(db);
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
    const db = await getDb();
    const nowStr = nowUtc();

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

      const tpl = await db.queryOne<{ id: number; version: string; itp_ref: string }>(
        "SELECT id, version, itp_ref FROM rfi_checklist_templates WHERE discipline = ? AND activity = ? AND is_active = 1 LIMIT 1",
        [discipline, activity]
      );

      const templateId = body.checklistTemplateId ? Number(body.checklistTemplateId) : tpl?.id ?? null;
      const templateVersion = tpl?.version ?? (body.checklistVersion ? String(body.checklistVersion) : "v1.0");
      const itpRef = String(body.itpRef ?? tpl?.itp_ref ?? "ITP-GEN-01").trim();

      let requestNumber: string | null = null;
      let requestId = 0;

      await db.transaction(async (tx) => {
        if (submitNow) {
          requestNumber = await allocateNextRfiNumber(tx, "SP-CXO");
        }
        requestId = await tx.insert(
          `INSERT INTO rfi_requests (
            project_code, request_number, building, floor_level, zone_grid, discipline,
            activity, sub_activity, inspection_stage, is_hold_point, hold_point_status,
            contractor, work_description, drawing_ref, drawing_rev, itp_ref,
            checklist_template_id, checklist_version, preferred_date, remarks, attachment_note,
            current_cycle, aggregate_status, created_by, submitted_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?)`,
          [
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
            submitNow ? new Date().toISOString() : null,
          ]
        );

        const seenCodes = new Set<string>();
        for (const p of portions) {
          const code = String(p.code ?? "").trim().toUpperCase();
          const desc = String(p.description ?? code).trim();
          if (!code || seenCodes.has(code)) continue;
          seenCodes.add(code);
          await tx.run(
            `INSERT INTO rfi_work_portions (
              request_id, portion_code, description, internal_status, consultant_status, current_state, release_state, current_cycle
            ) VALUES (?, ?, ?, 'Pending', 'Not Available', 'Pending', 'Controlled', 1)`,
            [requestId, code, desc]
          );
        }

        if (submitNow) {
          await tx.run(
            `INSERT INTO rfi_cycles (request_id, cycle_number, status, created_reason, internal_event_status, consultant_event_status)
             VALUES (?, 1, 'Open', 'Initial Inspection Cycle', 'Pending', 'Not Available')`,
            [requestId]
          );
        }
      });

      await logAudit(
        user.name,
        user.role,
        submitNow ? "RFI_SUBMITTED" : "RFI_DRAFT_SAVED",
        "rfi_request",
        `RFI #${requestId} (${requestNumber ?? "Draft"})`,
        `${building} · ${discipline} · ${portions.length} portion(s)`
      );
      return NextResponse.json({ ok: true, id: requestId, request_number: requestNumber, status: submitNow ? "Submitted" : "Draft" });
    }

    if (action === "submit_request") {
      if (user.role !== "SITE_ENGINEER" && user.role !== "PM") {
        return NextResponse.json({ error: "Only Site Engineer can submit or resubmit requests" }, { status: 403 });
      }
      const requestId = Number(body.requestId);
      const existing = await db.queryOne<Record<string, unknown>>("SELECT * FROM rfi_requests WHERE id = ?", [requestId]);
      if (!existing) return NextResponse.json({ error: "RFI request not found" }, { status: 404 });
      if (existing.aggregate_status !== "Draft" && existing.aggregate_status !== "Returned") {
        return NextResponse.json({ error: "Only Draft or Returned requests can be submitted" }, { status: 400 });
      }

      let reqNum = existing.request_number ? String(existing.request_number) : null;
      await db.transaction(async (tx) => {
        if (!reqNum) {
          reqNum = await allocateNextRfiNumber(tx, String(existing.project_code || "SP-CXO"));
        }
        await tx.run(
          `UPDATE rfi_requests
           SET request_number = ?, work_description = ?, preferred_date = ?, remarks = ?,
               aggregate_status = 'Submitted', return_reason = NULL,
               submitted_at = COALESCE(submitted_at, ?), updated_at = ?
           WHERE id = ?`,
          [
            reqNum,
            body.workDescription ? String(body.workDescription).trim() : existing.work_description,
            body.preferredDate !== undefined ? body.preferredDate : existing.preferred_date,
            body.remarks !== undefined ? body.remarks : existing.remarks,
            nowStr,
            nowStr,
            requestId,
          ]
        );
        await tx.run(
          `INSERT INTO rfi_cycles (request_id, cycle_number, status, created_reason, internal_event_status, consultant_event_status)
           VALUES (?, ?, 'Open', 'Initial Inspection Cycle', 'Pending', 'Not Available')
           ON CONFLICT (request_id, cycle_number) DO NOTHING`,
          [requestId, Number(existing.current_cycle || 1)]
        );
      });

      await logAudit(user.name, user.role, "RFI_SUBMITTED", "rfi_request", `RFI #${requestId} (${reqNum})`, "Submitted for QA/QC review");
      return NextResponse.json({ ok: true, request_number: reqNum, aggregate_status: "Submitted" });
    }

    if (action === "validate_or_schedule") {
      if (!isInternalQaqc(user.role)) {
        return NextResponse.json({ error: "Forbidden: Only Internal QA/QC can validate, return, or schedule internal inspections" }, { status: 403 });
      }
      const requestId = Number(body.requestId);
      const outcome = String(body.outcome ?? "Accept");
      const reqRow = await db.queryOne<Record<string, unknown>>("SELECT * FROM rfi_requests WHERE id = ?", [requestId]);
      if (!reqRow) return NextResponse.json({ error: "RFI request not found" }, { status: 404 });

      const cycleNum = Number(reqRow.current_cycle || 1);
      if (outcome === "Return") {
        const reason = String(body.reason ?? "").trim();
        if (!reason) return NextResponse.json({ error: "A return reason is mandatory (FR-007)" }, { status: 400 });
        await db.run(
          "UPDATE rfi_requests SET aggregate_status = 'Returned', return_reason = ?, updated_at = ? WHERE id = ?",
          [reason, nowStr, requestId]
        );
        await db.run(
          `INSERT INTO rfi_approvals (request_id, cycle_number, stage, decision, reason, decided_by, decided_role)
           VALUES (?, ?, 'INTERNAL_QAQC', 'Returned', ?, ?, ?)`,
          [requestId, cycleNum, reason, user.name, user.role]
        );
        await logAudit(user.name, user.role, "RFI_RETURNED", "rfi_request", `RFI #${requestId}`, reason);
        return NextResponse.json({ ok: true, aggregate_status: "Returned" });
      }

      const assignedTo = String(body.assignedTo ?? user.name).trim();
      const scheduledAt = String(body.scheduledAt ?? new Date().toISOString().slice(0, 16).replace("T", " ")).trim();
      await db.run(
        `UPDATE rfi_cycles
         SET status = 'In Progress', internal_assigned_to = ?, internal_scheduled_at = ?, internal_event_status = 'Scheduled'
         WHERE request_id = ? AND cycle_number = ?`,
        [assignedTo, scheduledAt, requestId, cycleNum]
      );
      const nextStatus = await recomputeRequestAggregateStatus(db, requestId);
      await logAudit(user.name, user.role, "RFI_INTERNAL_SCHEDULED", "rfi_cycle", `RFI #${requestId} C${cycleNum}`, `Inspector ${assignedTo} @ ${scheduledAt}`);
      return NextResponse.json({ ok: true, aggregate_status: nextStatus });
    }

    if (action === "record_checklist") {
      if (!isInternalQaqc(user.role)) {
        return NextResponse.json({ error: "Forbidden: Only Internal QA/QC can record internal checklist results" }, { status: 403 });
      }
      const requestId = Number(body.requestId);
      const portionId = Number(body.portionId);
      const items: { itemId: number; itemCode: string; itemDescription: string; isMandatory: number; result: string; measuredValue?: string; remarks?: string; evidenceRef?: string }[] =
        Array.isArray(body.items) ? body.items : [];

      const reqRow = await db.queryOne<Record<string, unknown>>("SELECT * FROM rfi_requests WHERE id = ?", [requestId]);
      if (!reqRow) return NextResponse.json({ error: "RFI not found" }, { status: 404 });
      const cycleNum = Number(reqRow.current_cycle || 1);

      await db.transaction(async (tx) => {
        for (const it of items) {
          await tx.run(
            `INSERT INTO rfi_checklist_responses (
              request_id, cycle_number, portion_id, item_id, item_code, item_description,
              is_mandatory, result, measured_value, remarks, evidence_ref, recorded_by, recorded_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(request_id, cycle_number, portion_id, item_id) DO UPDATE SET
              result = excluded.result,
              measured_value = excluded.measured_value,
              remarks = excluded.remarks,
              evidence_ref = excluded.evidence_ref,
              recorded_by = excluded.recorded_by,
              recorded_at = excluded.recorded_at`,
            [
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
              user.name,
              nowStr,
            ]
          );
        }
      });

      await logAudit(user.name, user.role, "RFI_CHECKLIST_SAVED", "rfi_checklist", `RFI #${requestId} Portion #${portionId}`, `${items.length} item(s) saved`);
      return NextResponse.json({ ok: true });
    }

    if (action === "raise_observation") {
      if (!isInternalQaqc(user.role) && user.role !== "CONSULTANT") {
        return NextResponse.json({ error: "Only QA/QC or Consultant can raise inspection observations" }, { status: 403 });
      }
      const requestId = Number(body.requestId);
      const portionId = Number(body.portionId);
      const description = String(body.description ?? "").trim();
      if (!description) return NextResponse.json({ error: "Observation description is required" }, { status: 400 });

      const reqRow = await db.queryOne<Record<string, unknown>>("SELECT * FROM rfi_requests WHERE id = ?", [requestId]);
      const portion = await db.queryOne<Record<string, unknown>>("SELECT * FROM rfi_work_portions WHERE id = ? AND request_id = ?", [portionId, requestId]);
      if (!reqRow || !portion) return NextResponse.json({ error: "RFI or work portion not found" }, { status: 404 });

      const cycleNum = Number(reqRow.current_cycle || 1);
      const obsId = await db.insert(
        `INSERT INTO rfi_observations (
          request_id, cycle_number, portion_id, portion_code, description, severity, status, due_date, raised_by
        ) VALUES (?, ?, ?, ?, ?, ?, 'Open', ?, ?)`,
        [
          requestId,
          cycleNum,
          portionId,
          String(portion.portion_code),
          description,
          String(body.severity ?? "Major"),
          body.dueDate ? String(body.dueDate) : null,
          user.name,
        ]
      );

      await db.run(
        `UPDATE rfi_work_portions
         SET internal_status = CASE WHEN ? = 'CONSULTANT' THEN internal_status ELSE 'Rectification' END,
             current_state = 'Rectification',
             release_state = 'Controlled',
             updated_at = ?
         WHERE id = ?`,
        [user.role, nowStr, portionId]
      );

      await recomputeRequestAggregateStatus(db, requestId);
      await logAudit(user.name, user.role, "RFI_OBSERVATION_RAISED", "rfi_observation", `RFI #${requestId} (${portion.portion_code})`, description);
      return NextResponse.json({ ok: true, id: obsId });
    }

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

      const obs = await db.queryOne<Record<string, unknown>>("SELECT * FROM rfi_observations WHERE id = ?", [observationId]);
      if (!obs) return NextResponse.json({ error: "Observation not found" }, { status: 404 });

      const prevCountRow = await db.queryOne<{ max_num: number | string }>(
        "SELECT COALESCE(MAX(submission_number), 0) AS max_num FROM rfi_rectifications WHERE observation_id = ?",
        [observationId]
      );
      const subNum = Number(prevCountRow?.max_num || 0) + 1;

      await db.run(
        `INSERT INTO rfi_rectifications (
          observation_id, submission_number, action_taken, evidence_note, submitted_by, verification_outcome
        ) VALUES (?, ?, ?, ?, ?, 'Pending')`,
        [observationId, subNum, actionTaken, evidenceNote, user.name]
      );

      await db.run("UPDATE rfi_observations SET status = 'Submitted' WHERE id = ?", [observationId]);
      await logAudit(user.name, user.role, "RFI_RECTIFICATION_SUBMITTED", "rfi_rectification", `RFI #${obs.request_id} (${obs.portion_code}) Sub #${subNum}`, actionTaken);
      return NextResponse.json({ ok: true, submission_number: subNum });
    }

    if (action === "verify_rectification") {
      if (!isInternalQaqc(user.role)) {
        return NextResponse.json({ error: "Only Internal QA/QC can verify or return rectifications" }, { status: 403 });
      }
      const rectificationId = Number(body.rectificationId);
      const outcome = String(body.outcome ?? "Verified");
      const reason = String(body.reason ?? "").trim();
      if (outcome === "Returned" && !reason) {
        return NextResponse.json({ error: "A return reason is mandatory when rejecting rectification" }, { status: 400 });
      }

      const rec = await db.queryOne<Record<string, unknown>>(
        `SELECT rec.*, obs.request_id, obs.portion_id, obs.portion_code
         FROM rfi_rectifications rec
         JOIN rfi_observations obs ON obs.id = rec.observation_id
         WHERE rec.id = ?`,
        [rectificationId]
      );
      if (!rec) return NextResponse.json({ error: "Rectification submission not found" }, { status: 404 });

      await db.run(
        `UPDATE rfi_rectifications
         SET verification_outcome = ?, verification_reason = ?, verified_by = ?, verified_at = ?
         WHERE id = ?`,
        [outcome, reason || null, user.name, nowStr, rectificationId]
      );

      await db.run("UPDATE rfi_observations SET status = ? WHERE id = ?", [
        outcome === "Verified" ? "Verified" : "Reopened",
        Number(rec.observation_id),
      ]);

      await logAudit(user.name, user.role, `RFI_RECTIFICATION_${outcome.toUpperCase()}`, "rfi_rectification", `RFI #${rec.request_id} (${rec.portion_code})`, reason || "Verified cleanly");
      return NextResponse.json({ ok: true, outcome });
    }

    if (action === "decide_portion_internal") {
      if (!isInternalQaqc(user.role)) {
        return NextResponse.json({ error: "Forbidden: Only Internal QA/QC can record internal portion decisions" }, { status: 403 });
      }
      const requestId = Number(body.requestId);
      const portionId = Number(body.portionId);
      const decision = String(body.decision ?? "Approved");
      const reason = String(body.reason ?? "").trim();

      const reqRow = await db.queryOne<Record<string, unknown>>("SELECT * FROM rfi_requests WHERE id = ?", [requestId]);
      const portion = await db.queryOne<Record<string, unknown>>("SELECT * FROM rfi_work_portions WHERE id = ? AND request_id = ?", [portionId, requestId]);
      if (!reqRow || !portion) return NextResponse.json({ error: "RFI or work portion not found" }, { status: 404 });
      const cycleNum = Number(reqRow.current_cycle || 1);

      if (decision === "Approved") {
        const openObs = await db.queryOne<{ c: number | string }>(
          "SELECT COUNT(*) AS c FROM rfi_observations WHERE request_id = ? AND portion_id = ? AND status != 'Verified'",
          [requestId, portionId]
        );
        if (Number(openObs?.c ?? 0) > 0) {
          return NextResponse.json(
            { error: `FR-011 Block: Portion ${portion.portion_code} still has ${openObs?.c} unverified observation(s). Rectify & verify before approval.` },
            { status: 400 }
          );
        }

        const failedNoObs = await db.queryOne<{ c: number | string }>(
          `SELECT COUNT(*) AS c FROM rfi_checklist_responses
           WHERE request_id = ? AND cycle_number = ? AND portion_id = ? AND is_mandatory = 1 AND result = 'Fail'`,
          [requestId, cycleNum, portionId]
        );
        const totalObsForPortion = await db.queryOne<{ c: number | string }>(
          "SELECT COUNT(*) AS c FROM rfi_observations WHERE request_id = ? AND portion_id = ?",
          [requestId, portionId]
        );
        if (Number(failedNoObs?.c ?? 0) > 0 && Number(totalObsForPortion?.c ?? 0) === 0) {
          return NextResponse.json(
            { error: `FR-011 Block: Failed mandatory checklist items on ${portion.portion_code} require an observation/corrective action.` },
            { status: 400 }
          );
        }

        await db.run(
          `UPDATE rfi_work_portions
           SET internal_status = 'Approved',
               consultant_status = 'Pending External',
               current_state = 'External Pending',
               release_state = 'Controlled',
               updated_at = ?
           WHERE id = ?`,
          [nowStr, portionId]
        );

        await db.run(
          `UPDATE rfi_cycles
           SET consultant_event_status = CASE WHEN consultant_event_status = 'Not Available' THEN 'Pending' ELSE consultant_event_status END
           WHERE request_id = ? AND cycle_number = ?`,
          [requestId, cycleNum]
        );
      } else {
        if (!reason) return NextResponse.json({ error: "Reason is required when rejecting a portion internally" }, { status: 400 });
        await db.run(
          `UPDATE rfi_work_portions
           SET internal_status = 'Rejected', current_state = 'Rectification', release_state = 'Controlled', updated_at = ?
           WHERE id = ?`,
          [nowStr, portionId]
        );
      }

      await db.run(
        `INSERT INTO rfi_approvals (request_id, cycle_number, stage, portion_id, portion_code, decision, reason, decided_by, decided_role)
         VALUES (?, ?, 'INTERNAL_QAQC', ?, ?, ?, ?, ?, ?)`,
        [requestId, cycleNum, portionId, String(portion.portion_code), decision, reason || null, user.name, user.role]
      );

      const agg = await recomputeRequestAggregateStatus(db, requestId);
      await logAudit(user.name, user.role, `RFI_INTERNAL_${decision.toUpperCase()}`, "rfi_portion", `RFI #${requestId} (${portion.portion_code})`, reason || "Approved for Consultant review");
      return NextResponse.json({ ok: true, aggregate_status: agg });
    }

    if (action === "consultant_schedule") {
      if (user.role !== "CONSULTANT") {
        return NextResponse.json({ error: "Forbidden: Only Consultant can schedule external inspections" }, { status: 403 });
      }
      const requestId = Number(body.requestId);
      const eligible = await db.queryOne<{ c: number | string }>(
        "SELECT COUNT(*) AS c FROM rfi_work_portions WHERE request_id = ? AND internal_status = 'Approved'",
        [requestId]
      );
      if (Number(eligible?.c ?? 0) === 0) {
        return NextResponse.json(
          { error: "Sequential Rule Block: No work portions have Internal QA/QC approval yet." },
          { status: 403 }
        );
      }
      const reqRow = await db.queryOne<{ current_cycle: number }>("SELECT current_cycle FROM rfi_requests WHERE id = ?", [requestId]);
      const scheduledAt = String(body.scheduledAt ?? new Date().toISOString().slice(0, 16).replace("T", " "));
      await db.run(
        `UPDATE rfi_cycles
         SET consultant_assigned_to = ?, consultant_scheduled_at = ?, consultant_event_status = 'Scheduled'
         WHERE request_id = ? AND cycle_number = ?`,
        [user.name, scheduledAt, requestId, Number(reqRow?.current_cycle ?? 1)]
      );

      await logAudit(user.name, user.role, "RFI_CONSULTANT_SCHEDULED", "rfi_cycle", `RFI #${requestId} C${reqRow?.current_cycle ?? 1}`, scheduledAt);
      return NextResponse.json({ ok: true });
    }

    if (action === "decide_portion_consultant") {
      if (user.role !== "CONSULTANT") {
        return NextResponse.json({ error: "Forbidden: Only Consultant can record external inspection decisions" }, { status: 403 });
      }
      const requestId = Number(body.requestId);
      const portionId = Number(body.portionId);
      const decision = String(body.decision ?? "Approved");
      const reason = String(body.reason ?? "").trim();

      const reqRow = await db.queryOne<Record<string, unknown>>("SELECT * FROM rfi_requests WHERE id = ?", [requestId]);
      const portion = await db.queryOne<Record<string, unknown>>("SELECT * FROM rfi_work_portions WHERE id = ? AND request_id = ?", [portionId, requestId]);
      if (!reqRow || !portion) return NextResponse.json({ error: "RFI or work portion not found" }, { status: 404 });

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
        await db.run(
          `UPDATE rfi_work_portions
           SET consultant_status = 'Approved', current_state = 'Released', release_state = 'Released', updated_at = ?
           WHERE id = ?`,
          [nowStr, portionId]
        );
      } else if (decision === "On Hold") {
        await db.run(
          `UPDATE rfi_work_portions
           SET consultant_status = 'On Hold', current_state = 'On Hold', release_state = 'Controlled', updated_at = ?
           WHERE id = ?`,
          [nowStr, portionId]
        );
      } else if (decision === "Rejected") {
        const nextCycle = cycleNum + 1;
        await db.transaction(async (tx) => {
          await tx.run(
            `UPDATE rfi_work_portions
             SET internal_status = 'Pending',
                 consultant_status = 'Rejected',
                 current_state = 'Rectification',
                 release_state = 'Controlled',
                 current_cycle = ?,
                 updated_at = ?
             WHERE id = ?`,
            [nextCycle, nowStr, portionId]
          );

          await tx.run(
            `INSERT INTO rfi_cycles (
              request_id, cycle_number, status, created_reason, internal_event_status, consultant_event_status
            ) VALUES (?, ?, 'Open', ?, 'Pending', 'Not Available')
            ON CONFLICT (request_id, cycle_number) DO NOTHING`,
            [requestId, nextCycle, `Reinspection required after Consultant rejection of ${portion.portion_code}: ${reason}`]
          );

          await tx.run(
            `INSERT INTO rfi_observations (
              request_id, cycle_number, portion_id, portion_code, description, severity, status, raised_by
            ) VALUES (?, ?, ?, ?, ?, 'Major', 'Open', ?)`,
            [requestId, cycleNum, portionId, String(portion.portion_code), `Consultant Rejection: ${reason}`, user.name]
          );

          await tx.run("UPDATE rfi_requests SET current_cycle = ?, updated_at = ? WHERE id = ?", [nextCycle, nowStr, requestId]);
        });
      }

      await db.run(
        `INSERT INTO rfi_approvals (request_id, cycle_number, stage, portion_id, portion_code, decision, reason, decided_by, decided_role)
         VALUES (?, ?, 'CONSULTANT', ?, ?, ?, ?, ?, ?)`,
        [requestId, cycleNum, portionId, String(portion.portion_code), decision, reason || null, user.name, user.role]
      );

      const agg = await recomputeRequestAggregateStatus(db, requestId);
      await logAudit(user.name, user.role, `RFI_CONSULTANT_${decision.toUpperCase()}`, "rfi_portion", `RFI #${requestId} (${portion.portion_code})`, reason || "Released");
      return NextResponse.json({ ok: true, aggregate_status: agg });
    }

    if (action === "start_reinspection_cycle") {
      if (!isInternalQaqc(user.role) && user.role !== "SITE_ENGINEER") {
        return NextResponse.json({ error: "Not authorized to start reinspection cycle" }, { status: 403 });
      }
      const requestId = Number(body.requestId);
      const reqRow = await db.queryOne<Record<string, unknown>>("SELECT * FROM rfi_requests WHERE id = ?", [requestId]);
      if (!reqRow) return NextResponse.json({ error: "RFI not found" }, { status: 404 });

      const nextCycle = Number(reqRow.current_cycle || 1) + 1;
      const reason = String(body.reason ?? "Reinspection of unresolved / rectified work portions").trim();

      await db.transaction(async (tx) => {
        await tx.run(
          "UPDATE rfi_cycles SET status = 'Completed', completed_at = ? WHERE request_id = ? AND cycle_number = ?",
          [nowStr, requestId, Number(reqRow.current_cycle || 1)]
        );
        await tx.run(
          `INSERT INTO rfi_cycles (request_id, cycle_number, status, created_reason, internal_event_status, consultant_event_status)
           VALUES (?, ?, 'Open', ?, 'Pending', 'Not Available')`,
          [requestId, nextCycle, reason]
        );
        await tx.run(
          `UPDATE rfi_work_portions
           SET internal_status = CASE WHEN release_state = 'Released' THEN internal_status ELSE 'Pending' END,
               consultant_status = CASE WHEN release_state = 'Released' THEN consultant_status ELSE 'Not Available' END,
               current_state = CASE WHEN release_state = 'Released' THEN current_state ELSE 'Pending' END,
               current_cycle = CASE WHEN release_state = 'Released' THEN current_cycle ELSE ? END,
               updated_at = ?
           WHERE request_id = ? AND release_state != 'Released'`,
          [nextCycle, nowStr, requestId]
        );
        await tx.run("UPDATE rfi_requests SET current_cycle = ?, updated_at = ? WHERE id = ?", [nextCycle, nowStr, requestId]);
      });

      const agg = await recomputeRequestAggregateStatus(db, requestId);
      await logAudit(user.name, user.role, "RFI_NEW_CYCLE", "rfi_cycle", `RFI #${requestId} Cycle ${nextCycle}`, reason);
      return NextResponse.json({ ok: true, cycle_number: nextCycle, aggregate_status: agg });
    }

    if (action === "release_hold_point") {
      if (!isQaqcManager(user.role)) {
        return NextResponse.json(
          { error: "FR-019 Forbidden: Only an authorised QA/QC Manager (QAQC_MANAGER) may release a Hold Point." },
          { status: 403 }
        );
      }
      const requestId = Number(body.requestId);
      const reason = String(body.reason ?? "Hold Point verified & released by QA/QC Manager").trim();
      const reqRow = await db.queryOne<Record<string, unknown>>("SELECT * FROM rfi_requests WHERE id = ?", [requestId]);
      if (!reqRow || Number(reqRow.is_hold_point) !== 1) {
        return NextResponse.json({ error: "Hold Point request not found" }, { status: 404 });
      }

      await db.run(
        `UPDATE rfi_requests
         SET hold_point_status = 'Released', hold_point_released_by = ?, hold_point_released_at = ?, updated_at = ?
         WHERE id = ?`,
        [user.name, nowStr, nowStr, requestId]
      );

      await db.run(
        `INSERT INTO rfi_approvals (request_id, cycle_number, stage, decision, reason, decided_by, decided_role)
         VALUES (?, ?, 'HOLD_POINT', 'Released', ?, ?, ?)`,
        [requestId, Number(reqRow.current_cycle || 1), reason, user.name, user.role]
      );

      const agg = await recomputeRequestAggregateStatus(db, requestId);
      await logAudit(user.name, user.role, "RFI_HOLD_POINT_RELEASED", "rfi_hold_point", `RFI #${requestId}`, reason);
      return NextResponse.json({ ok: true, hold_point_status: "Released", aggregate_status: agg });
    }

    if (action === "request_withdrawal") {
      if (user.role !== "SITE_ENGINEER" && user.role !== "PM") {
        return NextResponse.json({ error: "Only Site Engineer can request withdrawal" }, { status: 403 });
      }
      const requestId = Number(body.requestId);
      const reason = String(body.reason ?? "").trim();
      if (!reason) return NextResponse.json({ error: "Withdrawal reason is required" }, { status: 400 });

      await db.run(
        "UPDATE rfi_requests SET withdrawal_status = 'Requested', withdrawal_reason = ?, updated_at = ? WHERE id = ?",
        [reason, nowStr, requestId]
      );
      await logAudit(user.name, user.role, "RFI_WITHDRAWAL_REQUESTED", "rfi_withdrawal", `RFI #${requestId}`, reason);
      return NextResponse.json({ ok: true, withdrawal_status: "Requested" });
    }

    if (action === "decide_withdrawal") {
      if (!isInternalQaqc(user.role)) {
        return NextResponse.json({ error: "Only QA/QC can approve or reject withdrawal requests" }, { status: 403 });
      }
      const requestId = Number(body.requestId);
      const decision = String(body.decision ?? "Approved");
      const reason = String(body.reason ?? "").trim();
      const reqRow = await db.queryOne<{ current_cycle: number }>("SELECT current_cycle FROM rfi_requests WHERE id = ?", [requestId]);
      if (!reqRow) return NextResponse.json({ error: "RFI not found" }, { status: 404 });

      await db.run(
        "UPDATE rfi_requests SET withdrawal_status = ?, withdrawal_decision_reason = ?, updated_at = ? WHERE id = ?",
        [decision, reason || null, nowStr, requestId]
      );
      await db.run(
        `INSERT INTO rfi_approvals (request_id, cycle_number, stage, decision, reason, decided_by, decided_role)
         VALUES (?, ?, 'WITHDRAWAL', ?, ?, ?, ?)`,
        [requestId, Number(reqRow.current_cycle), decision, reason || null, user.name, user.role]
      );

      const agg = await recomputeRequestAggregateStatus(db, requestId);
      await logAudit(user.name, user.role, `RFI_WITHDRAWAL_${decision.toUpperCase()}`, "rfi_withdrawal", `RFI #${requestId}`, reason || decision);
      return NextResponse.json({ ok: true, withdrawal_status: decision, aggregate_status: agg });
    }

    if (action === "generate_cycle_report") {
      const requestId = Number(body.requestId);
      const reportType = String(body.reportType ?? "Consolidated");
      const detail = await getRfiDetail(db, requestId, user);
      if (!detail) return NextResponse.json({ error: "RFI not found" }, { status: 404 });

      const cycleNum = Number(body.cycleNumber ?? detail.request.current_cycle ?? 1);
      const verRow = await db.queryOne<{ max_v: number | string }>(
        "SELECT COALESCE(MAX(version), 0) AS max_v FROM rfi_cycle_reports WHERE request_id = ? AND cycle_number = ?",
        [requestId, cycleNum]
      );
      const version = Number(verRow?.max_v || 0) + 1;

      const releasedCount = detail.portions.filter((p) => p.release_state === "Released").length;
      const summaryText = `${detail.request.request_number || `Draft #${requestId}`} · Cycle ${cycleNum} · ${reportType} Report v${version} · Portions Released: ${releasedCount}/${detail.portions.length} · Aggregate Status: ${detail.request.aggregate_status}`;

      await db.run(
        `INSERT INTO rfi_cycle_reports (request_id, cycle_number, report_type, version, summary_text, snapshot_json, generated_by)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [requestId, cycleNum, reportType, version, summaryText, JSON.stringify(detail), user.name]
      );

      await logAudit(user.name, user.role, "RFI_REPORT_GENERATED", "rfi_report", `RFI #${requestId} C${cycleNum} v${version}`, reportType);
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
