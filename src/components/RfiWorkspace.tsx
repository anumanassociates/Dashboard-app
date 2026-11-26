"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  Download,
  FileText,
  Lock,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  ShieldAlert,
  Trash2,
  Unlock,
  XCircle,
} from "lucide-react";
import { useApp } from "@/components/AppContext";
import { exportRowsToExcel } from "@/components/ExcelTools";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyRec = any;

function aggBadgeClass(status: string) {
  switch (status) {
    case "Closed":
      return "bg-emerald-50 text-emerald-700 border-emerald-200";
    case "Partially Approved":
      return "bg-blue-50 text-blue-700 border-blue-200";
    case "Active":
      return "bg-indigo-50 text-indigo-700 border-indigo-200";
    case "Submitted":
      return "bg-amber-50 text-amber-800 border-amber-200";
    case "Returned":
      return "bg-orange-50 text-orange-700 border-orange-200";
    case "Cancelled":
      return "bg-rose-50 text-rose-700 border-rose-200";
    default:
      return "bg-slate-100 text-slate-700 border-slate-300";
  }
}

export function RfiWorkspace({
  buildings,
  disciplines,
  onNotify,
}: {
  buildings: string[];
  disciplines: string[];
  onNotify: (type: "ok" | "err", msg: string) => void;
}) {
  const { user, refreshDashboard } = useApp();
  const [overview, setOverview] = useState<AnyRec | null>(null);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [detail, setDetail] = useState<AnyRec | null>(null);
  const [detailTab, setDetailTab] = useState<
    "overview" | "portions" | "checklist" | "rectification" | "approvals" | "reports"
  >("overview");
  const [creating, setCreating] = useState(false);
  const [busy, setBusy] = useState(false);
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [search, setSearch] = useState("");

  // Guided Create Form State
  const [createForm, setCreateForm] = useState({
    building: buildings[0] || "AB Building",
    floorLevel: "Third Floor",
    zoneGrid: "Zone A",
    discipline: "Structure",
    activity: "Reinforcement & Rebar Inspection",
    subActivity: "",
    inspectionStage: "Witness Point",
    contractor: "Larsen Structural Works",
    workDescription: "",
    drawingRef: "",
    drawingRev: "R0",
    itpRef: "ITP-STR-04",
    preferredDate: new Date().toISOString().slice(0, 10),
    remarks: "",
    attachmentNote: "",
  });
  const [portionsDraft, setPortionsDraft] = useState<{ code: string; description: string }[]>([
    { code: "C1", description: "Work Portion C1" },
    { code: "C2", description: "Work Portion C2" },
  ]);

  // Action states inside detail workspace
  const [returnReason, setReturnReason] = useState("");
  const [assignInspector, setAssignInspector] = useState("Meera Iyer");
  const [scheduleTime, setScheduleTime] = useState(() => new Date().toISOString().slice(0, 16).replace("T", " "));
  const [portionReasonMap, setPortionReasonMap] = useState<Record<number, string>>({});
  const [activePortionId, setActivePortionId] = useState<number | null>(null);
  const [checklistEdits, setChecklistEdits] = useState<
    Record<number, { result: string; measuredValue: string; remarks: string; evidenceRef: string }>
  >({});
  const [obsForm, setObsForm] = useState({
    portionId: "",
    description: "",
    severity: "Major",
    dueDate: new Date(Date.now() + 86_400_000 * 2).toISOString().slice(0, 10),
  });
  const [rectFormMap, setRectFormMap] = useState<Record<number, { actionTaken: string; evidenceNote: string }>>({});
  const [verifyReasonMap, setVerifyReasonMap] = useState<Record<number, string>>({});
  const [holdPointReason, setHoldPointReason] = useState("All Hold Point criteria verified cleanly on site");
  const [withdrawReason, setWithdrawReason] = useState("");
  const [withdrawDecisionReason, setWithdrawDecisionReason] = useState("");
  const [reportType, setReportType] = useState<"Internal" | "External" | "Consolidated">("Consolidated");

  const loadOverview = useCallback(async () => {
    const res = await fetch("/api/rfi", { cache: "no-store" });
    if (res.ok) {
      setOverview(await res.json());
    }
  }, []);

  const loadDetail = useCallback(async (id: number) => {
    const res = await fetch(`/api/rfi?id=${id}`, { cache: "no-store" });
    if (res.ok) {
      const d = await res.json();
      setDetail(d);
      if (d.portions?.length > 0) {
        setActivePortionId((prev) =>
          prev && d.portions.some((p: AnyRec) => p.id === prev) ? prev : d.portions[0].id
        );
      }
    }
  }, []);

  useEffect(() => {
    loadOverview();
  }, [loadOverview, user?.role]);

  useEffect(() => {
    if (selectedId !== null) {
      loadDetail(selectedId);
    }
  }, [selectedId, loadDetail, user?.role]);

  // Pre-fill checklistEdits when activePortionId or detail changes
  useEffect(() => {
    if (!detail || !activePortionId) return;
    const cycle = Number(detail.request?.current_cycle || 1);
    const items: AnyRec[] = detail.checklistItems ?? [];
    const responses: AnyRec[] = detail.responses ?? [];
    const nextEdits: Record<number, { result: string; measuredValue: string; remarks: string; evidenceRef: string }> = {};
    for (const it of items) {
      const found = responses.find(
        (r) => Number(r.portion_id) === Number(activePortionId) && Number(r.cycle_number) === cycle && Number(r.item_id) === Number(it.id)
      );
      nextEdits[it.id] = {
        result: found?.result ?? "Pass",
        measuredValue: found?.measured_value ?? "",
        remarks: found?.remarks ?? "",
        evidenceRef: found?.evidence_ref ?? "",
      };
    }
    setChecklistEdits(nextEdits);
  }, [detail, activePortionId]);

  const templates: AnyRec[] = overview?.templates ?? [];
  const filteredTemplates = useMemo(
    () => templates.filter((t) => t.discipline === createForm.discipline),
    [templates, createForm.discipline]
  );

  const callRfiAction = async (payload: Record<string, unknown>, okMsg: string) => {
    setBusy(true);
    try {
      const res = await fetch("/api/rfi", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) {
        onNotify("err", json.error || "RFI action failed");
        return null;
      }
      onNotify("ok", okMsg);
      await Promise.all([loadOverview(), refreshDashboard()]);
      if (selectedId !== null) {
        await loadDetail(selectedId);
      }
      return json;
    } catch (e) {
      onNotify("err", e instanceof Error ? e.message : "Network error");
      return null;
    } finally {
      setBusy(false);
    }
  };

  const requests: AnyRec[] = overview?.requests ?? [];
  const summary = overview?.summary ?? {};

  const visibleRequests = useMemo(() => {
    const q = search.trim().toLowerCase();
    return requests.filter((r) => {
      if (statusFilter !== "ALL" && r.aggregate_status !== statusFilter) return false;
      if (!q) return true;
      return (
        String(r.request_number || "draft").toLowerCase().includes(q) ||
        String(r.building).toLowerCase().includes(q) ||
        String(r.discipline).toLowerCase().includes(q) ||
        String(r.activity).toLowerCase().includes(q)
      );
    });
  }, [requests, statusFilter, search]);

  const role = user?.role ?? "CXO";
  const isSiteEng = role === "SITE_ENGINEER" || role === "PM";
  const isInternal = role === "QAQC_ENGINEER" || role === "QAQC_MANAGER";
  const isQaqcMgr = role === "QAQC_MANAGER";
  const isConsultant = role === "CONSULTANT";

  // =========================================================================
  // VIEW 1: SELECTED RFI DETAIL WORKSPACE (Section 8.3)
  // =========================================================================
  if (selectedId !== null && detail) {
    const r = detail.request;
    const portions: AnyRec[] = detail.portions ?? [];
    const cycles: AnyRec[] = detail.cycles ?? [];
    const checklistItems: AnyRec[] = detail.checklistItems ?? [];
    const observations: AnyRec[] = detail.observations ?? [];
    const rectifications: AnyRec[] = detail.rectifications ?? [];
    const approvals: AnyRec[] = detail.approvals ?? [];
    const reports: AnyRec[] = detail.reports ?? [];
    const auditLogs: AnyRec[] = detail.auditLogs ?? [];

    return (
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => {
              setSelectedId(null);
              setDetail(null);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Back to RFI Register
          </button>
          <button
            type="button"
            onClick={() => loadDetail(selectedId)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw className="h-3.5 w-3.5" /> Refresh State
          </button>
        </div>

        {/* Common Request Header */}
        <div className="rounded-xl bg-white border border-slate-200 p-5 space-y-3">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-base font-bold text-slate-900">
                  {r.request_number || `DRAFT #${r.id}`}
                </span>
                <span className={`px-2.5 py-0.5 rounded-full text-xs font-semibold border ${aggBadgeClass(r.aggregate_status)}`}>
                  {r.aggregate_status}
                </span>
                <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-slate-100 text-slate-700">
                  Cycle {r.current_cycle}
                </span>
                {Number(r.is_hold_point) === 1 && (
                  <span
                    className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold border ${
                      r.hold_point_status === "Released"
                        ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                        : "bg-rose-50 text-rose-700 border-rose-200"
                    }`}
                  >
                    {r.hold_point_status === "Released" ? <Unlock className="h-3 w-3" /> : <Lock className="h-3 w-3" />}
                    Hold Point: {r.hold_point_status}
                  </span>
                )}
              </div>
              <div className="mt-1 text-sm font-medium text-slate-800">
                {r.building} · {r.floor_level} · {r.zone_grid} — {r.discipline} / {r.activity}
              </div>
              <div className="mt-1 text-xs text-slate-500">
                Drawing: <strong>{r.drawing_ref || "—"}</strong> ({r.drawing_rev || "—"}) · ITP:{" "}
                <strong>{r.itp_ref || "—"}</strong> · Checklist: <strong>{r.checklist_version || "v1.0"}</strong> · Contractor:{" "}
                <strong>{r.contractor}</strong>
              </div>
            </div>

            <div className="text-right text-xs text-slate-500">
              <div>Requested by: <strong>{r.created_by}</strong></div>
              <div>Preferred Date: <strong>{r.preferred_date || "—"}</strong></div>
              {r.withdrawal_status !== "None" && (
                <div className="mt-1 text-amber-700 font-semibold">Withdrawal: {r.withdrawal_status}</div>
              )}
            </div>
          </div>

          {r.return_reason && (
            <div className="rounded-lg bg-orange-50 border border-orange-200 px-3 py-2 text-xs text-orange-800">
              <strong>Returned by QA/QC:</strong> {r.return_reason}
            </div>
          )}
        </div>

        {/* Section 8.3 Detail Workspace Tabs */}
        <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
          {[
            { key: "overview", label: "Overview & Scheduling" },
            { key: "portions", label: `Work Portions (${portions.length})` },
            { key: "checklist", label: `Checklist Execution (${checklistItems.length})` },
            { key: "rectification", label: `Observations & Rectification (${observations.length})` },
            { key: "approvals", label: `Approvals & Hold Point (${approvals.length})` },
            { key: "reports", label: `Cycle Reports & Audit (${reports.length})` },
          ].map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setDetailTab(t.key as typeof detailTab)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                detailTab === t.key
                  ? "bg-slate-900 text-white"
                  : "bg-white border border-slate-200 text-slate-700 hover:bg-slate-100"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* DETAIL TAB 1: OVERVIEW & SCHEDULING */}
        {detailTab === "overview" && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="rounded-xl bg-white border border-slate-200 p-5 space-y-4">
              <h3 className="text-sm font-semibold text-slate-900">Role Actions ({role})</h3>

              {isSiteEng && (r.aggregate_status === "Draft" || r.aggregate_status === "Returned") && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    callRfiAction({ action: "submit_request", requestId: r.id }, "Request submitted and RFI number allocated.")
                  }
                  className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
                >
                  <Send className="h-3.5 w-3.5" /> Submit / Resubmit RFI
                </button>
              )}

              {isInternal && r.aggregate_status !== "Draft" && r.aggregate_status !== "Closed" && r.aggregate_status !== "Cancelled" && (
                <div className="space-y-3 border-t border-slate-100 pt-3">
                  <div className="text-xs font-semibold text-slate-700">Internal QA/QC Validation &amp; Scheduling</div>
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <input
                      value={assignInspector}
                      onChange={(e) => setAssignInspector(e.target.value)}
                      placeholder="Inspector Name"
                      className="rounded-lg border border-slate-300 px-2.5 py-2"
                    />
                    <input
                      value={scheduleTime}
                      onChange={(e) => setScheduleTime(e.target.value)}
                      placeholder="YYYY-MM-DD HH:MM"
                      className="rounded-lg border border-slate-300 px-2.5 py-2"
                    />
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        callRfiAction(
                          { action: "validate_or_schedule", requestId: r.id, outcome: "Accept", assignedTo: assignInspector, scheduledAt: scheduleTime },
                          "Internal inspection scheduled."
                        )
                      }
                      className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                    >
                      <CalendarClock className="h-3.5 w-3.5" /> Accept &amp; Schedule Internal Inspection
                    </button>
                  </div>
                  <div className="flex gap-2 pt-2">
                    <input
                      value={returnReason}
                      onChange={(e) => setReturnReason(e.target.value)}
                      placeholder="Return reason (mandatory if returning)..."
                      className="flex-1 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                    />
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        callRfiAction(
                          { action: "validate_or_schedule", requestId: r.id, outcome: "Return", reason: returnReason },
                          "Request returned to Site Engineer."
                        )
                      }
                      className="rounded-lg bg-orange-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-orange-700"
                    >
                      Return Request
                    </button>
                  </div>
                </div>
              )}

              {isConsultant && (
                <div className="space-y-3 border-t border-slate-100 pt-3">
                  <div className="text-xs font-semibold text-slate-700">Consultant External Inspection Scheduling</div>
                  <div className="flex gap-2">
                    <input
                      value={scheduleTime}
                      onChange={(e) => setScheduleTime(e.target.value)}
                      className="flex-1 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                    />
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        callRfiAction(
                          { action: "consultant_schedule", requestId: r.id, scheduledAt: scheduleTime },
                          "Consultant external inspection scheduled."
                        )
                      }
                      className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
                    >
                      <CalendarClock className="h-3.5 w-3.5" /> Schedule External Inspection
                    </button>
                  </div>
                </div>
              )}

              {/* Withdrawal Controls (FR-018) */}
              {isSiteEng && r.aggregate_status !== "Closed" && r.aggregate_status !== "Cancelled" && r.withdrawal_status === "None" && (
                <div className="border-t border-slate-100 pt-3 space-y-2">
                  <div className="text-xs font-semibold text-slate-700">Request Withdrawal (Requires QA/QC Approval)</div>
                  <div className="flex gap-2">
                    <input
                      value={withdrawReason}
                      onChange={(e) => setWithdrawReason(e.target.value)}
                      placeholder="Reason for withdrawing inspection request..."
                      className="flex-1 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                    />
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        callRfiAction({ action: "request_withdrawal", requestId: r.id, reason: withdrawReason }, "Withdrawal requested.")
                      }
                      className="rounded-lg border border-rose-300 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700"
                    >
                      Request Withdrawal
                    </button>
                  </div>
                </div>
              )}

              {isInternal && r.withdrawal_status === "Requested" && (
                <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 space-y-2">
                  <div className="text-xs font-semibold text-amber-900">
                    Withdrawal Requested: &ldquo;{r.withdrawal_reason}&rdquo;
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <input
                      value={withdrawDecisionReason}
                      onChange={(e) => setWithdrawDecisionReason(e.target.value)}
                      placeholder="QA/QC decision note..."
                      className="flex-1 rounded border border-amber-300 bg-white px-2.5 py-1 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        callRfiAction(
                          { action: "decide_withdrawal", requestId: r.id, decision: "Approved", reason: withdrawDecisionReason },
                          "Withdrawal approved; request cancelled."
                        )
                      }
                      className="rounded bg-rose-600 px-3 py-1 text-xs font-semibold text-white"
                    >
                      Approve Withdrawal
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        callRfiAction(
                          { action: "decide_withdrawal", requestId: r.id, decision: "Rejected", reason: withdrawDecisionReason },
                          "Withdrawal rejected."
                        )
                      }
                      className="rounded border border-slate-300 bg-white px-3 py-1 text-xs font-semibold"
                    >
                      Reject
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Inspection Cycles History */}
            <div className="rounded-xl bg-white border border-slate-200 p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-slate-900">Inspection Cycles ({cycles.length})</h3>
                {(isInternal || isSiteEng) && r.aggregate_status !== "Closed" && r.aggregate_status !== "Cancelled" && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      callRfiAction(
                        { action: "start_reinspection_cycle", requestId: r.id, reason: "Reinspection cycle started for unresolved portions" },
                        "Linked reinspection cycle opened."
                      )
                    }
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <RotateCcw className="h-3 w-3" /> Start Next Reinspection Cycle
                  </button>
                )}
              </div>
              <div className="space-y-2 text-xs">
                {cycles.map((c) => (
                  <div key={c.id} className="rounded-lg border border-slate-200 bg-slate-50 p-3 space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-slate-900">Cycle #{c.cycle_number} — {c.status}</span>
                      <span className="text-slate-500">{c.opened_at}</span>
                    </div>
                    <div className="text-slate-600">{c.created_reason}</div>
                    <div className="text-slate-500">
                      Internal: <strong>{c.internal_assigned_to || "Unassigned"}</strong> ({c.internal_event_status} {c.internal_scheduled_at ? `@ ${c.internal_scheduled_at}` : ""})
                    </div>
                    <div className="text-slate-500">
                      Consultant: <strong>{c.consultant_assigned_to || "Pending Internal"}</strong> ({c.consultant_event_status} {c.consultant_scheduled_at ? `@ ${c.consultant_scheduled_at}` : ""})
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* DETAIL TAB 2: WORK PORTIONS (FR-015, FR-017) */}
        {detailTab === "portions" && (
          <div className="rounded-xl bg-white border border-slate-200 p-5 space-y-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Work-Portion Control &amp; Sequential Approval Gate
              </h3>
              <p className="text-xs text-slate-500">
                Each portion is tracked independently. Internal QA/QC approval is mandatory before Consultant review. Consultant rejection routes only that portion to Cycle {Number(r.current_cycle) + 1} (requiring Internal QA/QC again).
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 text-slate-500 uppercase">
                  <tr>
                    <th className="py-2 pr-3">Portion</th>
                    <th className="py-2 px-2">Description</th>
                    <th className="py-2 px-2">Cycle</th>
                    <th className="py-2 px-2">Internal QA/QC</th>
                    <th className="py-2 px-2">Consultant</th>
                    <th className="py-2 px-2">Release State</th>
                    <th className="py-2 pl-2">Decision Controls</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {portions.map((p) => (
                    <tr key={p.id}>
                      <td className="py-3 pr-3 font-mono font-bold text-slate-900">{p.portion_code}</td>
                      <td className="py-3 px-2 text-slate-700">{p.description}</td>
                      <td className="py-3 px-2 font-mono">C{p.current_cycle}</td>
                      <td className="py-3 px-2">
                        <span
                          className={`px-2 py-0.5 rounded-full font-medium ${
                            p.internal_status === "Approved"
                              ? "bg-emerald-50 text-emerald-700"
                              : p.internal_status === "Rectification" || p.internal_status === "Rejected"
                              ? "bg-rose-50 text-rose-700"
                              : "bg-amber-50 text-amber-800"
                          }`}
                        >
                          {p.internal_status}
                        </span>
                      </td>
                      <td className="py-3 px-2">
                        <span
                          className={`px-2 py-0.5 rounded-full font-medium ${
                            p.consultant_status === "Approved"
                              ? "bg-emerald-50 text-emerald-700"
                              : p.consultant_status === "Rejected"
                              ? "bg-rose-50 text-rose-700"
                              : p.consultant_status === "Pending External"
                              ? "bg-blue-50 text-blue-700"
                              : "bg-slate-100 text-slate-500"
                          }`}
                        >
                          {p.consultant_status}
                        </span>
                      </td>
                      <td className="py-3 px-2 font-semibold">{p.release_state}</td>
                      <td className="py-3 pl-2">
                        {p.release_state !== "Released" && (
                          <div className="flex flex-wrap items-center gap-1.5">
                            <input
                              value={portionReasonMap[p.id] ?? ""}
                              onChange={(e) => setPortionReasonMap((m) => ({ ...m, [p.id]: e.target.value }))}
                              placeholder="Note / rejection reason..."
                              className="w-36 rounded border border-slate-300 px-2 py-1 text-[11px]"
                            />
                            {isInternal && p.internal_status !== "Approved" && (
                              <>
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() =>
                                    callRfiAction(
                                      { action: "decide_portion_internal", requestId: r.id, portionId: p.id, decision: "Approved", reason: portionReasonMap[p.id] },
                                      `Portion ${p.portion_code} internally approved for Consultant.`
                                    )
                                  }
                                  className="rounded bg-emerald-600 px-2 py-1 text-[11px] font-semibold text-white"
                                >
                                  QA/QC Approve
                                </button>
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() =>
                                    callRfiAction(
                                      { action: "decide_portion_internal", requestId: r.id, portionId: p.id, decision: "Rejected", reason: portionReasonMap[p.id] },
                                      `Portion ${p.portion_code} rejected internally.`
                                    )
                                  }
                                  className="rounded bg-rose-600 px-2 py-1 text-[11px] font-semibold text-white"
                                >
                                  Reject
                                </button>
                              </>
                            )}
                            {isConsultant && p.internal_status === "Approved" && (
                              <>
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() =>
                                    callRfiAction(
                                      { action: "decide_portion_consultant", requestId: r.id, portionId: p.id, decision: "Approved", reason: portionReasonMap[p.id] },
                                      `Portion ${p.portion_code} Consultant Approved & Released.`
                                    )
                                  }
                                  className="rounded bg-blue-600 px-2 py-1 text-[11px] font-semibold text-white"
                                >
                                  Consultant Approve
                                </button>
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() =>
                                    callRfiAction(
                                      { action: "decide_portion_consultant", requestId: r.id, portionId: p.id, decision: "On Hold", reason: portionReasonMap[p.id] },
                                      `Portion ${p.portion_code} placed On Hold.`
                                    )
                                  }
                                  className="rounded bg-amber-600 px-2 py-1 text-[11px] font-semibold text-white"
                                >
                                  Hold
                                </button>
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() =>
                                    callRfiAction(
                                      { action: "decide_portion_consultant", requestId: r.id, portionId: p.id, decision: "Rejected", reason: portionReasonMap[p.id] },
                                      `Portion ${p.portion_code} rejected by Consultant; Cycle ${Number(r.current_cycle) + 1} initiated.`
                                    )
                                  }
                                  className="rounded bg-rose-600 px-2 py-1 text-[11px] font-semibold text-white"
                                >
                                  Reject (Re-Cycle)
                                </button>
                              </>
                            )}
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* DETAIL TAB 3: CHECKLIST EXECUTION (Section 8.5, FR-010, FR-011) */}
        {detailTab === "checklist" && (
          <div className="rounded-xl bg-white border border-slate-200 p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  ITP Checklist Execution ({r.itp_ref} · {r.checklist_version})
                </h3>
                <p className="text-xs text-slate-500">
                  Mobile-ready checklist execution per Work Portion. Mandatory items marked Fail require raising an Observation before portion approval (FR-011).
                </p>
              </div>
              <select
                value={activePortionId ?? ""}
                onChange={(e) => setActivePortionId(Number(e.target.value))}
                className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold"
              >
                {portions.map((p) => (
                  <option key={p.id} value={p.id}>
                    Portion {p.portion_code} ({p.current_state})
                  </option>
                ))}
              </select>
            </div>

            {checklistItems.length === 0 ? (
              <div className="text-xs text-slate-500">No checklist template items mapped for this activity.</div>
            ) : (
              <div className="space-y-3">
                {checklistItems.map((it) => {
                  const val = checklistEdits[it.id] ?? { result: "Pass", measuredValue: "", remarks: "", evidenceRef: "" };
                  return (
                    <div key={it.id} className="rounded-lg border border-slate-200 p-3 bg-slate-50/70 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="text-xs font-semibold text-slate-900">
                          <span className="font-mono text-blue-700 mr-2">{it.item_code}</span>
                          {it.description}
                          {Number(it.is_mandatory) === 1 && (
                            <span className="ml-2 text-[10px] uppercase bg-rose-100 text-rose-700 px-1.5 py-0.5 rounded">Mandatory</span>
                          )}
                        </div>
                        <span className="text-[11px] text-slate-500">Tolerance: {it.tolerance_spec || "As per ITP"}</span>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-4 gap-2 text-xs">
                        <select
                          disabled={!isInternal}
                          value={val.result}
                          onChange={(e) =>
                            setChecklistEdits((prev) => ({ ...prev, [it.id]: { ...val, result: e.target.value } }))
                          }
                          className="rounded border border-slate-300 bg-white px-2 py-1.5 font-medium"
                        >
                          <option value="Pass">Pass</option>
                          <option value="Fail">Fail</option>
                          <option value="Not Applicable">Not Applicable</option>
                          <option value="Not Verified">Not Verified</option>
                        </select>
                        <input
                          disabled={!isInternal}
                          value={val.measuredValue}
                          onChange={(e) =>
                            setChecklistEdits((prev) => ({ ...prev, [it.id]: { ...val, measuredValue: e.target.value } }))
                          }
                          placeholder="Measured value / reading..."
                          className="rounded border border-slate-300 bg-white px-2 py-1.5"
                        />
                        <input
                          disabled={!isInternal}
                          value={val.remarks}
                          onChange={(e) =>
                            setChecklistEdits((prev) => ({ ...prev, [it.id]: { ...val, remarks: e.target.value } }))
                          }
                          placeholder="Inspector remarks..."
                          className="rounded border border-slate-300 bg-white px-2 py-1.5"
                        />
                        <input
                          disabled={!isInternal}
                          value={val.evidenceRef}
                          onChange={(e) =>
                            setChecklistEdits((prev) => ({ ...prev, [it.id]: { ...val, evidenceRef: e.target.value } }))
                          }
                          placeholder="Photo / file reference..."
                          className="rounded border border-slate-300 bg-white px-2 py-1.5"
                        />
                      </div>
                    </div>
                  );
                })}

                {isInternal && activePortionId && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      callRfiAction(
                        {
                          action: "record_checklist",
                          requestId: r.id,
                          portionId: activePortionId,
                          items: checklistItems.map((it) => ({
                            itemId: it.id,
                            itemCode: it.item_code,
                            itemDescription: it.description,
                            isMandatory: it.is_mandatory,
                            ...(checklistEdits[it.id] ?? { result: "Pass" }),
                          })),
                        },
                        "Checklist responses saved cleanly."
                      )
                    }
                    className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
                  >
                    Save Checklist Responses
                  </button>
                )}
              </div>
            )}
          </div>
        )}

        {/* DETAIL TAB 4: OBSERVATIONS & RECTIFICATION (Section 8.7, FR-012) */}
        {detailTab === "rectification" && (
          <div className="space-y-6">
            {(isInternal || isConsultant) && (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const pid = obsForm.portionId || (portions[0]?.id ? String(portions[0].id) : "");
                  if (!pid) return;
                  const ok = await callRfiAction(
                    {
                      action: "raise_observation",
                      requestId: r.id,
                      portionId: Number(pid),
                      description: obsForm.description,
                      severity: obsForm.severity,
                      dueDate: obsForm.dueDate,
                    },
                    "Observation raised against portion."
                  );
                  if (ok) setObsForm((f) => ({ ...f, description: "" }));
                }}
                className="rounded-xl bg-white border border-slate-200 p-5 space-y-3"
              >
                <h3 className="text-sm font-semibold text-slate-900">Raise Quality Observation / Defect</h3>
                <div className="grid grid-cols-1 md:grid-cols-4 gap-3 text-xs">
                  <select
                    value={obsForm.portionId || (portions[0]?.id ? String(portions[0].id) : "")}
                    onChange={(e) => setObsForm({ ...obsForm, portionId: e.target.value })}
                    className="rounded-lg border border-slate-300 px-2.5 py-2"
                  >
                    {portions.map((p) => (
                      <option key={p.id} value={p.id}>Portion {p.portion_code}</option>
                    ))}
                  </select>
                  <select
                    value={obsForm.severity}
                    onChange={(e) => setObsForm({ ...obsForm, severity: e.target.value })}
                    className="rounded-lg border border-slate-300 px-2.5 py-2"
                  >
                    <option value="Critical">Critical</option>
                    <option value="Major">Major</option>
                    <option value="Minor">Minor</option>
                  </select>
                  <input
                    type="date"
                    value={obsForm.dueDate}
                    onChange={(e) => setObsForm({ ...obsForm, dueDate: e.target.value })}
                    className="rounded-lg border border-slate-300 px-2.5 py-2"
                  />
                  <button type="submit" disabled={busy} className="rounded-lg bg-rose-600 px-3 py-2 font-semibold text-white hover:bg-rose-700">
                    Raise Observation
                  </button>
                </div>
                <input
                  required
                  value={obsForm.description}
                  onChange={(e) => setObsForm({ ...obsForm, description: e.target.value })}
                  placeholder="Describe non-conformance, acceptance criteria & required corrective action..."
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                />
              </form>
            )}

            <div className="space-y-4">
              {observations.length === 0 ? (
                <div className="rounded-xl bg-white border border-slate-200 p-5 text-xs text-slate-500">
                  No observations raised on this RFI.
                </div>
              ) : (
                observations.map((obs) => {
                  const obsRecs = rectifications.filter((rec) => Number(rec.observation_id) === Number(obs.id));
                  const rf = rectFormMap[obs.id] ?? { actionTaken: "", evidenceNote: "" };
                  return (
                    <div key={obs.id} className="rounded-xl bg-white border border-slate-200 p-5 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs font-bold bg-slate-900 text-white px-2 py-0.5 rounded">
                            {obs.portion_code}
                          </span>
                          <span className="text-xs font-semibold text-rose-700">{obs.severity}</span>
                          <span className="text-xs text-slate-500">Raised by {obs.raised_by} · Due {obs.due_date || "—"}</span>
                        </div>
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                            obs.status === "Verified"
                              ? "bg-emerald-50 text-emerald-700"
                              : obs.status === "Submitted"
                              ? "bg-blue-50 text-blue-700"
                              : "bg-amber-50 text-amber-800"
                          }`}
                        >
                          {obs.status}
                        </span>
                      </div>
                      <div className="text-sm font-medium text-slate-900">{obs.description}</div>

                      {/* Append-only Rectification History */}
                      {obsRecs.length > 0 && (
                        <div className="space-y-2 border-t border-slate-100 pt-3">
                          <div className="text-xs font-semibold text-slate-600">Rectification Submissions (Append-Only):</div>
                          {obsRecs.map((rec) => (
                            <div key={rec.id} className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs space-y-2">
                              <div className="flex items-center justify-between">
                                <span className="font-semibold">
                                  Submission #{rec.submission_number} by {rec.submitted_by}
                                </span>
                                <span
                                  className={`px-2 py-0.5 rounded font-semibold ${
                                    rec.verification_outcome === "Verified"
                                      ? "bg-emerald-100 text-emerald-700"
                                      : rec.verification_outcome === "Returned"
                                      ? "bg-rose-100 text-rose-700"
                                      : "bg-amber-100 text-amber-800"
                                  }`}
                                >
                                  {rec.verification_outcome}
                                </span>
                              </div>
                              <div>{rec.action_taken}</div>
                              <div className="text-slate-500">Evidence: {rec.evidence_note}</div>
                              {rec.verification_reason && (
                                <div className="text-rose-700">QA/QC Return Reason: {rec.verification_reason}</div>
                              )}
                              {isInternal && rec.verification_outcome === "Pending" && (
                                <div className="flex flex-wrap gap-2 pt-1">
                                  <input
                                    value={verifyReasonMap[rec.id] ?? ""}
                                    onChange={(e) => setVerifyReasonMap((m) => ({ ...m, [rec.id]: e.target.value }))}
                                    placeholder="Verification / return comment..."
                                    className="flex-1 rounded border border-slate-300 bg-white px-2.5 py-1 text-xs"
                                  />
                                  <button
                                    type="button"
                                    onClick={() =>
                                      callRfiAction(
                                        { action: "verify_rectification", rectificationId: rec.id, outcome: "Verified", reason: verifyReasonMap[rec.id] },
                                        "Rectification verified cleanly."
                                      )
                                    }
                                    className="rounded bg-emerald-600 px-3 py-1 font-semibold text-white"
                                  >
                                    Verify Closure
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      callRfiAction(
                                        { action: "verify_rectification", rectificationId: rec.id, outcome: "Returned", reason: verifyReasonMap[rec.id] },
                                        "Rectification returned with comment."
                                      )
                                    }
                                    className="rounded bg-orange-600 px-3 py-1 font-semibold text-white"
                                  >
                                    Return
                                  </button>
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      )}

                      {isSiteEng && obs.status !== "Verified" && (
                        <div className="border-t border-slate-100 pt-3 flex flex-wrap gap-2 text-xs">
                          <input
                            value={rf.actionTaken}
                            onChange={(e) => setRectFormMap((m) => ({ ...m, [obs.id]: { ...rf, actionTaken: e.target.value } }))}
                            placeholder="Corrective action taken..."
                            className="flex-1 min-w-[200px] rounded border border-slate-300 px-2.5 py-1.5"
                          />
                          <input
                            value={rf.evidenceNote}
                            onChange={(e) => setRectFormMap((m) => ({ ...m, [obs.id]: { ...rf, evidenceNote: e.target.value } }))}
                            placeholder="Photo / evidence filename..."
                            className="w-52 rounded border border-slate-300 px-2.5 py-1.5"
                          />
                          <button
                            type="button"
                            disabled={busy}
                            onClick={async () => {
                              const ok = await callRfiAction(
                                { action: "submit_rectification", observationId: obs.id, actionTaken: rf.actionTaken, evidenceNote: rf.evidenceNote },
                                "Rectification evidence submitted."
                              );
                              if (ok) setRectFormMap((m) => ({ ...m, [obs.id]: { actionTaken: "", evidenceNote: "" } }));
                            }}
                            className="rounded bg-blue-600 px-3 py-1.5 font-semibold text-white"
                          >
                            Submit Rectification
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}

        {/* DETAIL TAB 5: APPROVALS & HOLD POINT RELEASE (FR-019) */}
        {detailTab === "approvals" && (
          <div className="space-y-6">
            {Number(r.is_hold_point) === 1 && (
              <div className="rounded-xl bg-white border border-slate-200 p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900">Hold Point Release Governance (FR-019)</h3>
                    <p className="text-xs text-slate-500">
                      Only an authorised <strong>QA/QC Manager (QAQC_MANAGER)</strong> may release a Hold Point. Current status:{" "}
                      <strong>{r.hold_point_status}</strong> {r.hold_point_released_by ? `by ${r.hold_point_released_by}` : ""}.
                    </p>
                  </div>
                </div>
                {r.hold_point_status !== "Released" && (
                  <div className="flex flex-wrap gap-2">
                    <input
                      value={holdPointReason}
                      onChange={(e) => setHoldPointReason(e.target.value)}
                      className="flex-1 min-w-[240px] rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                    />
                    <button
                      type="button"
                      disabled={busy || !isQaqcMgr}
                      onClick={() =>
                        callRfiAction({ action: "release_hold_point", requestId: r.id, reason: holdPointReason }, "Hold Point released cleanly.")
                      }
                      className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-1.5 text-xs font-semibold text-white ${
                        isQaqcMgr ? "bg-emerald-600 hover:bg-emerald-700" : "bg-slate-300 cursor-not-allowed"
                      }`}
                    >
                      <Unlock className="h-3.5 w-3.5" />
                      {isQaqcMgr ? "Release Hold Point" : "QAQC_MANAGER Required to Release"}
                    </button>
                  </div>
                )}
              </div>
            )}

            <div className="rounded-xl bg-white border border-slate-200 p-5">
              <h3 className="text-sm font-semibold text-slate-900 mb-3">Immutable Decision &amp; Approval History</h3>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 text-slate-500 uppercase">
                    <tr>
                      <th className="py-2 pr-2">Cycle</th>
                      <th className="py-2 px-2">Stage</th>
                      <th className="py-2 px-2">Portion</th>
                      <th className="py-2 px-2">Decision</th>
                      <th className="py-2 px-2">Actor (Role)</th>
                      <th className="py-2 px-2">Reason</th>
                      <th className="py-2 pl-2">Timestamp</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {approvals.map((a) => (
                      <tr key={a.id}>
                        <td className="py-2 pr-2 font-mono">C{a.cycle_number}</td>
                        <td className="py-2 px-2 font-mono">{a.stage}</td>
                        <td className="py-2 px-2 font-mono font-semibold">{a.portion_code || "Request"}</td>
                        <td className="py-2 px-2 font-semibold">{a.decision}</td>
                        <td className="py-2 px-2">{a.decided_by} ({a.decided_role})</td>
                        <td className="py-2 px-2 text-slate-600">{a.reason || "—"}</td>
                        <td className="py-2 pl-2 font-mono text-slate-400">{a.decided_at}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* DETAIL TAB 6: CYCLE REPORTS & AUDIT TRAIL (FR-020, FR-021) */}
        {detailTab === "reports" && (
          <div className="space-y-6">
            <div className="rounded-xl bg-white border border-slate-200 p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">Cycle Reports (Retained Historical Versions)</h3>
                  <p className="text-xs text-slate-500">
                    Each report generation creates an immutable versioned snapshot without overwriting earlier issued reports (Section 11.1).
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <select
                    value={reportType}
                    onChange={(e) => setReportType(e.target.value as typeof reportType)}
                    className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                  >
                    <option value="Internal">Internal Cycle Report</option>
                    <option value="External">External Cycle Report</option>
                    <option value="Consolidated">Consolidated Cycle Report</option>
                  </select>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      callRfiAction(
                        { action: "generate_cycle_report", requestId: r.id, cycleNumber: r.current_cycle, reportType },
                        `${reportType} cycle report generated.`
                      )
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
                  >
                    <FileText className="h-3.5 w-3.5" /> Generate Report
                  </button>
                </div>
              </div>

              <div className="space-y-2 text-xs">
                {reports.map((rep) => (
                  <div key={rep.id} className="rounded-lg border border-slate-200 bg-slate-50 p-3 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="font-semibold text-slate-900">
                        Cycle {rep.cycle_number} · {rep.report_type} Report v{rep.version}
                      </div>
                      <div className="text-slate-600">{rep.summary_text}</div>
                      <div className="text-slate-400">Generated by {rep.generated_by} @ {rep.generated_at}</div>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        exportRowsToExcel(
                          portions.map((p) => ({
                            request_number: r.request_number,
                            cycle: rep.cycle_number,
                            report_version: rep.version,
                            portion_code: p.portion_code,
                            description: p.description,
                            internal_status: p.internal_status,
                            consultant_status: p.consultant_status,
                            release_state: p.release_state,
                          })),
                          `${r.request_number || `rfi-${r.id}`}-cycle-${rep.cycle_number}-v${rep.version}.xlsx`,
                          "CycleReport"
                        )
                      }
                      className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1 font-medium text-slate-700 hover:bg-slate-100"
                    >
                      <Download className="h-3 w-3" /> Export Excel
                    </button>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-xl bg-white border border-slate-200 p-5">
              <h3 className="text-sm font-semibold text-slate-900 mb-3">RFI Audit Timeline ({auditLogs.length})</h3>
              <div className="space-y-2 text-xs">
                {auditLogs.map((a) => (
                  <div key={a.id} className="flex flex-wrap justify-between border-b border-slate-100 pb-2">
                    <div>
                      <span className="font-mono font-semibold text-blue-700 mr-2">{a.action}</span>
                      <span className="font-medium text-slate-900">{a.actor_name} ({a.actor_role})</span> — {a.details || a.entity_label}
                    </div>
                    <span className="font-mono text-slate-400">{a.created_at}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // =========================================================================
  // VIEW 2: CREATE NEW RFI REQUEST (4-STEP FORM PER SECTION 8.2)
  // =========================================================================
  if (creating) {
    return (
      <div className="rounded-xl bg-white border border-slate-200 p-6 space-y-5">
        <div className="flex items-center justify-between border-b border-slate-200 pb-3">
          <div>
            <h2 className="text-base font-bold text-slate-900">Create Request for Inspection (RFI / WIR)</h2>
            <p className="text-xs text-slate-500">
              4-step structured request with atomic RFI numbering on submit and portion-level control.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setCreating(false)}
            className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700"
          >
            Cancel
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
          <label className="space-y-1">
            <span className="font-semibold text-slate-700">1. Building / Tower *</span>
            <select
              value={createForm.building}
              onChange={(e) => setCreateForm({ ...createForm, building: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-2.5 py-2"
            >
              {buildings.map((b) => <option key={b} value={b}>{b}</option>)}
            </select>
          </label>
          <label className="space-y-1">
            <span className="font-semibold text-slate-700">Floor / Level *</span>
            <input
              value={createForm.floorLevel}
              onChange={(e) => setCreateForm({ ...createForm, floorLevel: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-2.5 py-2"
            />
          </label>
          <label className="space-y-1">
            <span className="font-semibold text-slate-700">Zone / Grid / Area *</span>
            <input
              value={createForm.zoneGrid}
              onChange={(e) => setCreateForm({ ...createForm, zoneGrid: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-2.5 py-2"
            />
          </label>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 text-xs">
          <label className="space-y-1">
            <span className="font-semibold text-slate-700">2. Discipline *</span>
            <select
              value={createForm.discipline}
              onChange={(e) => {
                const disc = e.target.value;
                const firstTpl = templates.find((t) => t.discipline === disc);
                setCreateForm({
                  ...createForm,
                  discipline: disc,
                  activity: firstTpl?.activity ?? "General Quality Inspection",
                  itpRef: firstTpl?.itp_ref ?? "ITP-GEN-01",
                });
              }}
              className="w-full rounded-lg border border-slate-300 px-2.5 py-2"
            >
              {disciplines.map((d) => <option key={d} value={d}>{d}</option>)}
            </select>
          </label>
          <label className="space-y-1">
            <span className="font-semibold text-slate-700">Activity / Checklist *</span>
            {filteredTemplates.length > 0 ? (
              <select
                value={createForm.activity}
                onChange={(e) => {
                  const found = filteredTemplates.find((t) => t.activity === e.target.value);
                  setCreateForm({ ...createForm, activity: e.target.value, itpRef: found?.itp_ref ?? createForm.itpRef });
                }}
                className="w-full rounded-lg border border-slate-300 px-2.5 py-2"
              >
                {filteredTemplates.map((t) => (
                  <option key={t.id} value={t.activity}>{t.activity} ({t.version})</option>
                ))}
              </select>
            ) : (
              <input
                value={createForm.activity}
                onChange={(e) => setCreateForm({ ...createForm, activity: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-2.5 py-2"
              />
            )}
          </label>
          <label className="space-y-1">
            <span className="font-semibold text-slate-700">Inspection Stage</span>
            <select
              value={createForm.inspectionStage}
              onChange={(e) => setCreateForm({ ...createForm, inspectionStage: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-2.5 py-2"
            >
              <option value="Witness Point">Witness Point</option>
              <option value="Hold Point">Hold Point (QAQC_MANAGER Release)</option>
              <option value="Surveillance">Surveillance</option>
            </select>
          </label>
          <label className="space-y-1">
            <span className="font-semibold text-slate-700">Contractor</span>
            <input
              value={createForm.contractor}
              onChange={(e) => setCreateForm({ ...createForm, contractor: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-2.5 py-2"
            />
          </label>
        </div>

        <label className="block space-y-1 text-xs">
          <span className="font-semibold text-slate-700">Work Description *</span>
          <input
            required
            value={createForm.workDescription}
            onChange={(e) => setCreateForm({ ...createForm, workDescription: e.target.value })}
            placeholder="Describe exact scope ready for inspection..."
            className="w-full rounded-lg border border-slate-300 px-3 py-2"
          />
        </label>

        {/* Step 3: Multi-Portion Builder */}
        <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div className="text-xs font-semibold text-slate-800">3. Work Portions (Independent Partial Approval Units)</div>
            <button
              type="button"
              onClick={() =>
                setPortionsDraft((p) => [...p, { code: `P${p.length + 1}`, description: `Work Portion P${p.length + 1}` }])
              }
              className="inline-flex items-center gap-1 rounded bg-slate-900 px-2.5 py-1 text-[11px] font-semibold text-white"
            >
              <Plus className="h-3 w-3" /> Add Portion
            </button>
          </div>
          <div className="space-y-2">
            {portionsDraft.map((p, idx) => (
              <div key={idx} className="flex flex-wrap items-center gap-2 text-xs">
                <input
                  value={p.code}
                  onChange={(e) =>
                    setPortionsDraft((arr) => arr.map((x, i) => (i === idx ? { ...x, code: e.target.value } : x)))
                  }
                  placeholder="Code (e.g. C1)"
                  className="w-28 rounded border border-slate-300 bg-white px-2.5 py-1.5 font-mono"
                />
                <input
                  value={p.description}
                  onChange={(e) =>
                    setPortionsDraft((arr) => arr.map((x, i) => (i === idx ? { ...x, description: e.target.value } : x)))
                  }
                  placeholder="Portion location / grid description"
                  className="flex-1 rounded border border-slate-300 bg-white px-2.5 py-1.5"
                />
                {portionsDraft.length > 1 && (
                  <button
                    type="button"
                    onClick={() => setPortionsDraft((arr) => arr.filter((_, i) => i !== idx))}
                    className="p-1.5 text-rose-600 hover:bg-rose-50 rounded"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Step 4: Drawing Rev & Submission */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
          <label className="space-y-1">
            <span className="font-semibold text-slate-700">4. Drawing Ref</span>
            <input value={createForm.drawingRef} onChange={(e) => setCreateForm({ ...createForm, drawingRef: e.target.value })} placeholder="e.g. S-302" className="w-full rounded-lg border border-slate-300 px-2.5 py-2" />
          </label>
          <label className="space-y-1">
            <span className="font-semibold text-slate-700">Drawing Rev</span>
            <input value={createForm.drawingRev} onChange={(e) => setCreateForm({ ...createForm, drawingRev: e.target.value })} className="w-full rounded-lg border border-slate-300 px-2.5 py-2" />
          </label>
          <label className="space-y-1">
            <span className="font-semibold text-slate-700">ITP Ref</span>
            <input value={createForm.itpRef} onChange={(e) => setCreateForm({ ...createForm, itpRef: e.target.value })} className="w-full rounded-lg border border-slate-300 px-2.5 py-2" />
          </label>
          <label className="space-y-1">
            <span className="font-semibold text-slate-700">Preferred Inspection Date</span>
            <input type="date" value={createForm.preferredDate} onChange={(e) => setCreateForm({ ...createForm, preferredDate: e.target.value })} className="w-full rounded-lg border border-slate-300 px-2.5 py-2" />
          </label>
        </div>

        <div className="flex flex-wrap gap-3 pt-2">
          <button
            type="button"
            disabled={busy}
            onClick={async () => {
              const res = await callRfiAction(
                { action: "create_request", ...createForm, portions: portionsDraft, submitNow: false },
                "RFI draft saved."
              );
              if (res) {
                setCreating(false);
                setSelectedId(res.id);
              }
            }}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            Save Draft
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={async () => {
              const res = await callRfiAction(
                { action: "create_request", ...createForm, portions: portionsDraft, submitNow: true },
                "RFI submitted and sequence number assigned."
              );
              if (res) {
                setCreating(false);
                setSelectedId(res.id);
              }
            }}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
          >
            <Send className="h-3.5 w-3.5" /> Submit RFI Request
          </button>
        </div>
      </div>
    );
  }

  // =========================================================================
  // VIEW 3: ROLE-BASED RFI INBOX & REGISTER (Section 8.1, 8.4, 8.6)
  // =========================================================================
  return (
    <div className="space-y-5">
      {/* Role Banner */}
      <div className="rounded-xl bg-slate-900 text-white p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="text-xs uppercase tracking-wider text-emerald-400 font-semibold">
            Inspection Management System (IMS) · Active Role: {role}
          </div>
          <div className="text-xs text-slate-300 mt-0.5">
            {isConsultant
              ? "Consultant Portal: Showing only work portions with Internal QA/QC approval (sequential gate enforced)."
              : isQaqcMgr
              ? "QA/QC Manager Desk: Validate, execute checklists, verify rectifications, and release Hold Points."
              : isInternal
              ? "Internal QA/QC Desk: Accept/return requests, schedule inspections, run checklists, and approve portions."
              : "Site Engineer Desk: Create/submit multi-portion RFIs, rectify observations, and track release status."}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() =>
              exportRowsToExcel(
                visibleRequests.map((r) => ({
                  request_number: r.request_number || `Draft #${r.id}`,
                  building: r.building,
                  floor_level: r.floor_level,
                  zone_grid: r.zone_grid,
                  discipline: r.discipline,
                  activity: r.activity,
                  stage: r.inspection_stage,
                  hold_point_status: r.hold_point_status,
                  cycle: r.current_cycle,
                  portions_released: `${r.released_count}/${r.portion_count}`,
                  open_observations: r.open_observations_count,
                  aggregate_status: r.aggregate_status,
                })),
                "rfi-wir-register.xlsx",
                "RFI Register"
              )
            }
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-700"
          >
            <Download className="h-3.5 w-3.5" /> Export RFI (.xlsx)
          </button>
          {isSiteEng && (
            <button
              type="button"
              onClick={() => setCreating(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3.5 py-1.5 text-xs font-semibold text-slate-950 hover:bg-emerald-400"
            >
              <Plus className="h-3.5 w-3.5" /> New RFI Request
            </button>
          )}
        </div>
      </div>

      {/* Role Summary Counters */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
        <div className="rounded-xl bg-white border border-slate-200 p-3.5">
          <div className="text-[11px] text-slate-500">Total Requests</div>
          <div className="text-xl font-bold text-slate-900 mt-0.5">{summary.totalRequests ?? 0}</div>
        </div>
        <div className="rounded-xl bg-white border border-slate-200 p-3.5">
          <div className="text-[11px] text-slate-500">Submitted / Internal Queue</div>
          <div className="text-xl font-bold text-amber-600 mt-0.5">{(summary.submittedCount ?? 0) + (summary.activeCount ?? 0)}</div>
        </div>
        <div className="rounded-xl bg-white border border-slate-200 p-3.5">
          <div className="text-[11px] text-slate-500">Partially Approved</div>
          <div className="text-xl font-bold text-blue-600 mt-0.5">{summary.partiallyApprovedCount ?? 0}</div>
        </div>
        <div className="rounded-xl bg-white border border-slate-200 p-3.5">
          <div className="text-[11px] text-slate-500">Consultant Eligible Portions</div>
          <div className="text-xl font-bold text-indigo-600 mt-0.5">{summary.consultantEligibleCount ?? 0}</div>
        </div>
        <div className="rounded-xl bg-white border border-slate-200 p-3.5">
          <div className="text-[11px] text-slate-500">Open Observations</div>
          <div className="text-xl font-bold text-rose-600 mt-0.5">{summary.openObservationsCount ?? 0}</div>
        </div>
        <div className="rounded-xl bg-white border border-slate-200 p-3.5">
          <div className="text-[11px] text-slate-500">Hold Points Pending</div>
          <div className="text-xl font-bold text-slate-900 mt-0.5">{summary.holdPointsPending ?? 0}</div>
        </div>
      </div>

      {/* Filter & Register Table */}
      <div className="rounded-xl bg-white border border-slate-200 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {["ALL", "Draft", "Submitted", "Returned", "Active", "Partially Approved", "Closed", "Cancelled"].map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-2.5 py-1 rounded-full text-xs font-medium border ${
                  statusFilter === st
                    ? "bg-slate-900 text-white border-slate-900"
                    : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
                }`}
              >
                {st}
              </button>
            ))}
          </div>
          <div className="relative w-64">
            <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-2.5" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search RFI #, building, activity..."
              className="w-full rounded-lg border border-slate-300 pl-8 pr-3 py-1.5 text-xs"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 text-slate-500 uppercase">
              <tr>
                <th className="py-2 pr-3">RFI Number</th>
                <th className="py-2 px-2">Location</th>
                <th className="py-2 px-2">Discipline &amp; Activity</th>
                <th className="py-2 px-2">Stage</th>
                <th className="py-2 px-2">Cycle</th>
                <th className="py-2 px-2">Portions</th>
                <th className="py-2 px-2">Obs</th>
                <th className="py-2 px-2">Status</th>
                <th className="py-2 pl-2">Workspace</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {visibleRequests.map((r) => (
                <tr key={r.id} className="hover:bg-slate-50">
                  <td className="py-3 pr-3 font-mono font-bold text-slate-900">
                    {r.request_number || <span className="text-slate-400">DRAFT #{r.id}</span>}
                  </td>
                  <td className="py-3 px-2">
                    <div className="font-medium text-slate-900">{r.building}</div>
                    <div className="text-slate-500">{r.floor_level} · {r.zone_grid}</div>
                  </td>
                  <td className="py-3 px-2">
                    <div className="font-medium text-slate-900">{r.activity}</div>
                    <div className="text-slate-500">{r.discipline} · {r.drawing_ref || "—"}</div>
                  </td>
                  <td className="py-3 px-2">
                    {Number(r.is_hold_point) === 1 ? (
                      <span className="inline-flex items-center gap-1 text-rose-700 font-semibold">
                        {r.hold_point_status === "Released" ? <CheckCircle2 className="h-3 w-3 text-emerald-600" /> : <AlertTriangle className="h-3 w-3" />}
                        Hold ({r.hold_point_status})
                      </span>
                    ) : (
                      r.inspection_stage
                    )}
                  </td>
                  <td className="py-3 px-2 font-mono">C{r.current_cycle}</td>
                  <td className="py-3 px-2 font-medium">
                    {r.released_count}/{r.portion_count} Released
                  </td>
                  <td className="py-3 px-2">
                    {Number(r.open_observations_count) > 0 ? (
                      <span className="font-semibold text-rose-600">{r.open_observations_count} Open</span>
                    ) : (
                      <span className="text-emerald-600">0</span>
                    )}
                  </td>
                  <td className="py-3 px-2">
                    <span className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border ${aggBadgeClass(r.aggregate_status)}`}>
                      {r.aggregate_status}
                    </span>
                  </td>
                  <td className="py-3 pl-2">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedId(r.id);
                        setDetailTab("overview");
                      }}
                      className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-blue-600"
                    >
                      <ClipboardCheck className="h-3 w-3" /> Open
                    </button>
                  </td>
                </tr>
              ))}
              {visibleRequests.length === 0 && (
                <tr>
                  <td colSpan={9} className="py-8 text-center text-xs text-slate-400">
                    No inspection requests match this role inbox / filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
