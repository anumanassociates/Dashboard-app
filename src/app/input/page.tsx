"use client";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  AlertCircle,
  CheckCircle2,
  ClipboardCheck,
  FilePlus2,
  FileSpreadsheet,
  HardHat,
  Layers,
  RotateCcw,
  Send,
  ShieldAlert,
  TrendingUp,
  XCircle,
} from "lucide-react";
import { useApp } from "@/components/AppContext";
import { ExcelImportExportCard, type ExcelEntityType } from "@/components/ExcelTools";
import { RfiWorkspace } from "@/components/RfiWorkspace";
import type { InputTabKey, Role } from "@/lib/auth";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type InputPayload = any;

function StatusPill({ status }: { status: string }) {
  if (status === "Approved") {
    return <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-emerald-50 text-emerald-700 border border-emerald-200">Approved</span>;
  }
  if (status === "Pending Approval") {
    return <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-amber-50 text-amber-800 border border-amber-200">Pending Approval</span>;
  }
  if (status === "Changes Requested") {
    return <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-orange-50 text-orange-700 border border-orange-200">Changes Requested</span>;
  }
  return <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-rose-50 text-rose-700 border border-rose-200">Rejected</span>;
}

function SubNav({
  items,
  active,
  onChange,
}: {
  items: { key: string; label: string; count?: number }[];
  active: string;
  onChange: (key: string) => void;
}) {
  return (
    <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
      {items.map((item) => {
        const isActive = active === item.key;
        return (
          <button
            key={item.key}
            type="button"
            onClick={() => onChange(item.key)}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
              isActive
                ? "bg-slate-900 text-white shadow-xs"
                : "bg-white border border-slate-200 text-slate-700 hover:bg-slate-100"
            }`}
          >
            <span>{item.label}</span>
            {item.count !== undefined && (
              <span
                className={`px-1.5 py-0.5 rounded-full text-[10px] ${
                  isActive ? "bg-slate-700 text-slate-100" : "bg-slate-100 text-slate-600"
                }`}
              >
                {item.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

function InputWorkspaceInner() {
  const { user, switchRole, refreshDashboard } = useApp();
  const searchParams = useSearchParams();
  const [data, setData] = useState<InputPayload | null>(null);
  const [queueItems, setQueueItems] = useState<InputPayload[]>([]);
  const [banner, setBanner] = useState<{ type: "ok" | "err"; msg: string } | null>(null);
  const [busy, setBusy] = useState(false);

  // Top sub-nav states per category
  const [designSub, setDesignSub] = useState<"new_drawing" | "revision" | "excel">("new_drawing");
  const [execSub, setExecSub] = useState<"milestones" | "costs" | "change_orders" | "excel">("milestones");
  const [dailySub, setDailySub] = useState<"entry" | "excel">("entry");
  const [qsSub, setQsSub] = useState<"rfi" | "ncr" | "wir" | "hse" | "excel">("rfi");
  const [appSub, setAppSub] = useState<"queue" | "audit">("queue");
  const [execExcelType, setExecExcelType] = useState<ExcelEntityType>("milestones");
  const [qsExcelType, setQsExcelType] = useState<ExcelEntityType>("hse_logs");

  const [pmComments, setPmComments] = useState<Record<string, string>>({});

  // Fix & Resubmit states
  const [editingHse, setEditingHse] = useState<InputPayload | null>(null);
  const [editingDaily, setEditingDaily] = useState<InputPayload | null>(null);
  const [editingNcr, setEditingNcr] = useState<InputPayload | null>(null);
  const [editingInsp, setEditingInsp] = useState<InputPayload | null>(null);
  const [editingDrawing, setEditingDrawing] = useState<InputPayload | null>(null);
  const [editingRevision, setEditingRevision] = useState<InputPayload | null>(null);
  const [editingMilestone, setEditingMilestone] = useState<InputPayload | null>(null);

  const todayStr = new Date().toISOString().slice(0, 10);
  const monthStr = todayStr.slice(0, 7);

  // Forms
  const [dwgForm, setDwgForm] = useState({
    discipline: "Architecture",
    location: "AB Building",
    category: "Floor Plan",
    sheetNo: "",
    title: "",
    level: "Ground Floor",
    drawingType: "GFC",
    expectedDate: todayStr,
    revCode: "R0",
    submittedDate: todayStr,
    remark: "",
  });
  const [revForm, setRevForm] = useState({
    drawingId: "",
    revCode: "R1",
    submittedDate: todayStr,
    remark: "",
  });
  const [msForm, setMsForm] = useState({
    building: "AB Building",
    discipline: "Structure",
    milestoneName: "",
    baselineDate: todayStr,
    forecastDate: todayStr,
    plannedPct: "50",
    actualPct: "45",
    plannedValue: "5.0",
    earnedValue: "4.6",
    isCritical: false,
    status: "In Progress",
  });
  const [costForm, setCostForm] = useState({
    building: "AB Building",
    costCode: "",
    category: "Civil & Structure",
    monthLabel: monthStr,
    budgetBac: "10.0",
    committedPo: "9.2",
    certifiedIpc: "7.5",
    actualPaid: "7.2",
    earnedValue: "7.6",
  });
  const [coForm, setCoForm] = useState({
    building: "AB Building",
    coNumber: "",
    title: "",
    amount: "0.45",
    status: "Pending",
    submittedDate: todayStr,
    reason: "",
  });
  const [dailyForm, setDailyForm] = useState({
    logDate: todayStr,
    building: "AB Building",
    trade: "Civil & Concreting",
    plannedManpower: "140",
    actualManpower: "132",
    equipmentName: "Tower Crane TC-01",
    equipmentScheduledHrs: "10",
    equipmentActiveHrs: "9.2",
    workSummary: "",
  });
  const [ncrForm, setNcrForm] = useState({
    building: "AB Building",
    discipline: "Structure",
    ncrNo: "",
    title: "",
    severity: "Major",
    raisedDate: todayStr,
    reworkCost: "0.05",
  });
  const [inspForm, setInspForm] = useState({
    building: "AB Building",
    discipline: "Structure",
    inspectionDate: todayStr,
    totalInspections: "20",
    firstPassApproved: "18",
    snagsRaised: "5",
    snagsClosed: "4",
  });
  const [hseForm, setHseForm] = useState({
    building: "AB Building",
    logDate: todayStr,
    manHours: "18500",
    ltiCount: "0",
    recordableCount: "0",
    nearMisses: "1",
    unsafeActsRaised: "6",
    unsafeActsClosed: "5",
    permitCompliancePct: "97",
  });

  const loadInputWorkspace = useCallback(async () => {
    const [inRes, appRes] = await Promise.all([
      fetch("/api/input", { cache: "no-store" }),
      fetch("/api/approvals", { cache: "no-store" }),
    ]);
    if (inRes.ok) {
      setData(await inRes.json());
    }
    if (appRes.ok) {
      const appData = await appRes.json();
      setQueueItems(appData.items ?? []);
    }
  }, []);

  useEffect(() => {
    loadInputWorkspace();
  }, [loadInputWorkspace]);

  const notify = (type: "ok" | "err", msg: string) => setBanner({ type, msg });

  async function submitJson(url: string, body: Record<string, unknown>, successMsg: string) {
    setBusy(true);
    setBanner(null);
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const json = await res.json();
      if (!res.ok) {
        notify("err", json.error || "Operation failed");
        return false;
      }
      notify("ok", successMsg);
      await Promise.all([loadInputWorkspace(), refreshDashboard()]);
      return true;
    } catch (e) {
      notify("err", e instanceof Error ? e.message : "Network error");
      return false;
    } finally {
      setBusy(false);
    }
  }

  const handlePmDecision = async (
    entityType: string,
    id: number,
    decision: "Approved" | "Changes Requested" | "Rejected"
  ) => {
    const key = `${entityType}:${id}`;
    const comment = (pmComments[key] || "").trim();
    if ((decision === "Changes Requested" || decision === "Rejected") && !comment) {
      notify("err", "Please enter a PM comment explaining why this submission is sent back or rejected.");
      return;
    }
    const ok = await submitJson(
      "/api/approvals",
      { entityType, id, decision, comment },
      `Marked ${entityType} #${id} as ${decision}. Dashboard and category records updated.`
    );
    if (ok) {
      setPmComments((prev) => ({ ...prev, [key]: "" }));
    }
  };

  if (!user) {
    return <div className="py-16 text-center text-sm text-slate-500">Loading Input Option Workspace...</div>;
  }

  if (user.role === "CXO") {
    return (
      <div className="rounded-xl bg-white border border-slate-200 p-8 text-center max-w-2xl mx-auto mt-8">
        <ShieldAlert className="h-10 w-10 text-amber-500 mx-auto mb-3" />
        <h1 className="text-xl font-bold text-slate-900">Read-Only Executive Role (CXO)</h1>
        <p className="mt-2 text-sm text-slate-600">
          As <strong>{user.name} (CXO)</strong>, your profile is scoped to read-only executive views on{" "}
          <strong>1. Dashboard</strong>. Switch to a contributor or Project Manager role to add inputs or review approvals:
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          {(["PM", "DESIGN", "SITE_ENGINEER"] as Role[]).map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => switchRole(r)}
              className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-600 transition"
            >
              Switch to {r}
            </button>
          ))}
        </div>
      </div>
    );
  }

  const requestedTab = searchParams.get("tab") as InputTabKey | null;
  const activeTab: InputTabKey =
    requestedTab && user.allowedInputTabs.includes(requestedTab)
      ? requestedTab
      : user.allowedInputTabs[0] ?? "design";

  const buildings: string[] = data?.filterOptions?.BUILDING ?? ["AB Building", "CD Building", "EF Building", "Master Plan"];
  const disciplines: string[] = data?.filterOptions?.DISCIPLINE ?? [
    "Architecture",
    "Structure",
    "Mechanical",
    "Electrical",
    "Plumbing",
    "FireFighting",
    "MEPF",
    "Landscape",
  ];
  const drawingTypes: string[] = data?.filterOptions?.DRAWING_TYPE ?? ["GFC", "Working", "Concept", "Tender"];

  const tabHeadingMap: Record<InputTabKey, { title: string; desc: string; icon: React.ComponentType<{ className?: string }> }> = {
    design: {
      title: "Design & Drawings Input",
      desc: "Register drawings, submit revisions, track PM sign-off, or bulk import/export via Excel.",
      icon: Layers,
    },
    execution: {
      title: "Schedule & Cost Input",
      desc: "Manage WBS milestones, monthly cost/IPC packages, change orders, and Excel bulk uploads.",
      icon: TrendingUp,
    },
    daily_log: {
      title: "Daily Site Log Input",
      desc: "Log daily manpower mobilization, equipment utilization, and progress summaries.",
      icon: FilePlus2,
    },
    quality_safety: {
      title: "Quality & Safety (QA/QC & HSE) Input",
      desc: "Raise QA/QC NCRs, log WIR snag inspections, submit HSE safety shift logs, or import Excel logs.",
      icon: HardHat,
    },
    approvals: {
      title: "Project Manager Approvals Gate",
      desc: "Approve entries to publish them live onto the Dashboard, or Send Back / Reject with mandatory comments.",
      icon: ClipboardCheck,
    },
  };

  const head = tabHeadingMap[activeTab];
  const HeadIcon = head.icon;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="h-10 w-10 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-center shrink-0">
            <HeadIcon className="h-5 w-5 text-emerald-700" />
          </div>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">{head.title}</h1>
            <p className="text-sm text-slate-500">
              {head.desc} (Role: <strong>{user.role}</strong>)
            </p>
          </div>
        </div>
      </div>

      {banner && (
        <div
          className={`flex items-center gap-2 rounded-lg border px-4 py-3 text-sm ${
            banner.type === "ok"
              ? "bg-emerald-50 border-emerald-200 text-emerald-800"
              : "bg-rose-50 border-rose-200 text-rose-800"
          }`}
        >
          {banner.type === "ok" ? <CheckCircle2 className="h-4 w-4 shrink-0" /> : <AlertCircle className="h-4 w-4 shrink-0" />}
          <span>{banner.msg}</span>
        </div>
      )}

      {/* ===================================================================== */}
      {/* CATEGORY 1: DESIGN & DRAWINGS (TOP NAV FOR MULTIPLE FORMS + EXCEL)    */}
      {/* ===================================================================== */}
      {activeTab === "design" && (
        <div className="space-y-6">
          <SubNav
            active={designSub}
            onChange={(k) => setDesignSub(k as typeof designSub)}
            items={[
              { key: "new_drawing", label: "New Drawing", count: (data?.drawings ?? []).length },
              { key: "revision", label: "Drawing Revisions", count: (data?.revisions ?? []).length },
              { key: "excel", label: "Excel Import / Export" },
            ]}
          />

          {designSub === "new_drawing" && (
            <div className="space-y-6">
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const ok = await submitJson(
                    "/api/drawings",
                    { action: "create", ...dwgForm },
                    "Drawing submitted cleanly."
                  );
                  if (ok) setDwgForm((f) => ({ ...f, sheetNo: "", title: "", remark: "" }));
                }}
                className="rounded-xl bg-white border border-slate-200 p-5 space-y-3"
              >
                <h2 className="text-base font-semibold text-slate-900">Register New Drawing</h2>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
                  <label className="space-y-1">
                    <span className="text-slate-600 font-medium">Discipline</span>
                    <select value={dwgForm.discipline} onChange={(e) => setDwgForm({ ...dwgForm, discipline: e.target.value })} className="w-full rounded-lg border border-slate-300 px-2.5 py-2">
                      {disciplines.map((d) => <option key={d} value={d}>{d}</option>)}
                    </select>
                  </label>
                  <label className="space-y-1">
                    <span className="text-slate-600 font-medium">Building / Location</span>
                    <select value={dwgForm.location} onChange={(e) => setDwgForm({ ...dwgForm, location: e.target.value })} className="w-full rounded-lg border border-slate-300 px-2.5 py-2">
                      {buildings.map((b) => <option key={b} value={b}>{b}</option>)}
                    </select>
                  </label>
                  <label className="space-y-1">
                    <span className="text-slate-600 font-medium">Sheet No</span>
                    <input value={dwgForm.sheetNo} onChange={(e) => setDwgForm({ ...dwgForm, sheetNo: e.target.value })} placeholder="e.g. A-201" className="w-full rounded-lg border border-slate-300 px-2.5 py-2" />
                  </label>
                  <label className="space-y-1">
                    <span className="text-slate-600 font-medium">Drawing Type</span>
                    <select value={dwgForm.drawingType} onChange={(e) => setDwgForm({ ...dwgForm, drawingType: e.target.value })} className="w-full rounded-lg border border-slate-300 px-2.5 py-2">
                      {drawingTypes.map((t) => <option key={t} value={t}>{t}</option>)}
                    </select>
                  </label>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-4 gap-3 text-xs">
                  <label className="md:col-span-2 space-y-1">
                    <span className="text-slate-600 font-medium">Drawing Title *</span>
                    <input required value={dwgForm.title} onChange={(e) => setDwgForm({ ...dwgForm, title: e.target.value })} placeholder="Ground Floor Reflected Ceiling Plan" className="w-full rounded-lg border border-slate-300 px-2.5 py-2" />
                  </label>
                  <label className="space-y-1">
                    <span className="text-slate-600 font-medium">Expected Date</span>
                    <input type="date" value={dwgForm.expectedDate} onChange={(e) => setDwgForm({ ...dwgForm, expectedDate: e.target.value })} className="w-full rounded-lg border border-slate-300 px-2.5 py-2" />
                  </label>
                  <label className="space-y-1">
                    <span className="text-slate-600 font-medium">Initial Rev</span>
                    <input value={dwgForm.revCode} onChange={(e) => setDwgForm({ ...dwgForm, revCode: e.target.value })} className="w-full rounded-lg border border-slate-300 px-2.5 py-2" />
                  </label>
                </div>
                <button type="submit" disabled={busy} className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50">
                  <Send className="h-3.5 w-3.5" /> Submit Drawing
                </button>
              </form>

              {editingDrawing && (
                <div className="rounded-xl border-2 border-amber-300 bg-amber-50 p-4 space-y-3">
                  <div className="text-sm font-semibold text-amber-900">Fix &amp; Resubmit Drawing #{editingDrawing.id}</div>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                    <input value={editingDrawing.title} onChange={(e) => setEditingDrawing({ ...editingDrawing, title: e.target.value })} className="rounded-lg border border-amber-300 bg-white px-2.5 py-2" />
                    <input value={editingDrawing.drawing_type} onChange={(e) => setEditingDrawing({ ...editingDrawing, drawing_type: e.target.value })} className="rounded-lg border border-amber-300 bg-white px-2.5 py-2" />
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={async () => {
                          const ok = await submitJson(
                            "/api/drawings",
                            { action: "resubmit_drawing", id: editingDrawing.id, title: editingDrawing.title, drawingType: editingDrawing.drawing_type },
                            "Drawing resubmitted for PM approval."
                          );
                          if (ok) setEditingDrawing(null);
                        }}
                        className="rounded-lg bg-amber-700 px-3 py-2 text-xs font-semibold text-white"
                      >
                        Resubmit
                      </button>
                      <button type="button" onClick={() => setEditingDrawing(null)} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs">
                        Cancel
                      </button>
                    </div>
                  </div>
                </div>
              )}

              <div className="rounded-xl bg-white border border-slate-200 p-5">
                <h2 className="text-base font-semibold text-slate-900 mb-3">Drawing Records ({(data?.drawings ?? []).length})</h2>
                <div className="overflow-x-auto max-h-96 overflow-y-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 text-slate-500 uppercase">
                      <tr>
                        <th className="py-2 px-3">Title</th>
                        <th className="py-2 px-2">Discipline / Building</th>
                        <th className="py-2 px-2">Type</th>
                        <th className="py-2 px-2">Latest Rev</th>
                        <th className="py-2 px-2">Approval</th>
                        <th className="py-2 px-2">PM Comment</th>
                        <th className="py-2 px-2">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {(data?.drawings ?? []).map((d: InputPayload) => (
                        <tr key={d.id}>
                          <td className="py-2.5 px-3 font-medium text-slate-900">{d.title}</td>
                          <td className="py-2.5 px-2">{d.discipline} · {d.location}</td>
                          <td className="py-2.5 px-2">{d.drawing_type}</td>
                          <td className="py-2.5 px-2 font-mono">{d.latest_rev || "—"}</td>
                          <td className="py-2.5 px-2"><StatusPill status={d.approval_status} /></td>
                          <td className="py-2.5 px-2 text-slate-600">{d.pm_comment || "—"}</td>
                          <td className="py-2.5 px-2">
                            {(d.approval_status === "Changes Requested" || d.approval_status === "Rejected") && (
                              <button type="button" onClick={() => setEditingDrawing(d)} className="inline-flex items-center gap-1 text-amber-700 font-semibold hover:underline">
                                <RotateCcw className="h-3 w-3" /> Fix &amp; Resubmit
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {designSub === "revision" && (
            <div className="space-y-6">
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!revForm.drawingId) {
                    notify("err", "Please select a drawing first.");
                    return;
                  }
                  await submitJson("/api/drawings", { action: "add_revision", ...revForm }, "Drawing revision logged.");
                }}
                className="rounded-xl bg-white border border-slate-200 p-5 space-y-3"
              >
                <h2 className="text-base font-semibold text-slate-900">Submit Revision for Existing Drawing</h2>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                  <label className="md:col-span-2 space-y-1">
                    <span className="text-slate-600 font-medium">Target Drawing *</span>
                    <select required value={revForm.drawingId} onChange={(e) => setRevForm({ ...revForm, drawingId: e.target.value })} className="w-full rounded-lg border border-slate-300 px-2.5 py-2">
                      <option value="">-- Select drawing --</option>
                      {(data?.drawings ?? []).map((d: InputPayload) => (
                        <option key={d.id} value={d.id}>
                          {d.sheet_no ? `[${d.sheet_no}] ` : ""}{d.title} ({d.discipline})
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="space-y-1">
                    <span className="text-slate-600 font-medium">Revision Code</span>
                    <input value={revForm.revCode} onChange={(e) => setRevForm({ ...revForm, revCode: e.target.value })} className="w-full rounded-lg border border-slate-300 px-2.5 py-2" />
                  </label>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                  <label className="space-y-1">
                    <span className="text-slate-600 font-medium">Submission Date</span>
                    <input type="date" value={revForm.submittedDate} onChange={(e) => setRevForm({ ...revForm, submittedDate: e.target.value })} className="w-full rounded-lg border border-slate-300 px-2.5 py-2" />
                  </label>
                  <label className="md:col-span-2 space-y-1">
                    <span className="text-slate-600 font-medium">Revision Comment / Reason</span>
                    <input value={revForm.remark} onChange={(e) => setRevForm({ ...revForm, remark: e.target.value })} placeholder="Issued for construction / MEP coordination" className="w-full rounded-lg border border-slate-300 px-2.5 py-2" />
                  </label>
                </div>
                <button type="submit" disabled={busy} className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50">
                  <Send className="h-3.5 w-3.5" /> Log Revision
                </button>
              </form>

              {editingRevision && (
                <div className="rounded-xl border-2 border-amber-300 bg-amber-50 p-4 space-y-3">
                  <div className="text-sm font-semibold text-amber-900">Fix &amp; Resubmit Revision #{editingRevision.id}</div>
                  <div className="flex flex-wrap gap-3 text-xs">
                    <input value={editingRevision.rev_code} onChange={(e) => setEditingRevision({ ...editingRevision, rev_code: e.target.value })} className="rounded-lg border border-amber-300 bg-white px-2.5 py-2" />
                    <input value={editingRevision.remark || ""} onChange={(e) => setEditingRevision({ ...editingRevision, remark: e.target.value })} placeholder="Revision remark" className="flex-1 rounded-lg border border-amber-300 bg-white px-2.5 py-2" />
                    <button
                      type="button"
                      onClick={async () => {
                        const ok = await submitJson(
                          "/api/drawings",
                          { action: "resubmit_revision", id: editingRevision.id, revCode: editingRevision.rev_code, remark: editingRevision.remark },
                          "Revision resubmitted for PM approval."
                        );
                        if (ok) setEditingRevision(null);
                      }}
                      className="rounded-lg bg-amber-700 px-3 py-2 font-semibold text-white"
                    >
                      Resubmit
                    </button>
                    <button type="button" onClick={() => setEditingRevision(null)} className="rounded-lg border border-slate-300 bg-white px-3 py-2">
                      Cancel
                    </button>
                  </div>
                </div>
              )}

              <div className="rounded-xl bg-white border border-slate-200 p-5">
                <h2 className="text-base font-semibold text-slate-900 mb-3">Drawing Revision Records ({(data?.revisions ?? []).length})</h2>
                <div className="overflow-x-auto max-h-96 overflow-y-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 text-slate-500 uppercase">
                      <tr>
                        <th className="py-2 px-3">Drawing</th>
                        <th className="py-2 px-2">Rev</th>
                        <th className="py-2 px-2">Date</th>
                        <th className="py-2 px-2">Remark</th>
                        <th className="py-2 px-2">Approval</th>
                        <th className="py-2 px-2">PM Comment</th>
                        <th className="py-2 px-2">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {(data?.revisions ?? []).map((r: InputPayload) => (
                        <tr key={r.id}>
                          <td className="py-2 px-3 font-medium text-slate-900">{r.drawing_title}</td>
                          <td className="py-2 px-2 font-mono font-semibold">{r.rev_code}</td>
                          <td className="py-2 px-2 font-mono">{r.submitted_date || "—"}</td>
                          <td className="py-2 px-2">{r.remark || "—"}</td>
                          <td className="py-2 px-2"><StatusPill status={r.approval_status} /></td>
                          <td className="py-2 px-2 text-slate-600">{r.pm_comment || "—"}</td>
                          <td className="py-2 px-2">
                            {(r.approval_status === "Changes Requested" || r.approval_status === "Rejected") && (
                              <button type="button" onClick={() => setEditingRevision(r)} className="text-amber-700 font-semibold hover:underline">
                                Fix &amp; Resubmit
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {designSub === "excel" && (
            <ExcelImportExportCard
              entityType="drawings"
              existingRows={data?.drawings ?? []}
              onImported={async (msg) => {
                notify("ok", msg);
                await Promise.all([loadInputWorkspace(), refreshDashboard()]);
              }}
              onError={(msg) => notify("err", msg)}
            />
          )}
        </div>
      )}

      {/* ===================================================================== */}
      {/* CATEGORY 2: SCHEDULE & COST (TOP NAV FOR MULTIPLE FORMS + EXCEL)      */}
      {/* ===================================================================== */}
      {activeTab === "execution" && (
        <div className="space-y-6">
          <SubNav
            active={execSub}
            onChange={(k) => setExecSub(k as typeof execSub)}
            items={[
              { key: "milestones", label: "WBS Milestones", count: (data?.milestones ?? []).length },
              { key: "costs", label: "Cost & IPCs", count: (data?.costItems ?? []).length },
              { key: "change_orders", label: "Change Orders", count: (data?.changeOrders ?? []).length },
              { key: "excel", label: "Excel Import / Export" },
            ]}
          />

          {execSub === "milestones" && (
            <div className="space-y-6">
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const ok = await submitJson("/api/execution", { kind: "milestone", ...msForm }, "WBS Milestone saved.");
                  if (ok) setMsForm((m) => ({ ...m, milestoneName: "" }));
                }}
                className="rounded-xl bg-white border border-slate-200 p-5 space-y-3"
              >
                <h2 className="text-base font-semibold text-slate-900">Add WBS Milestone</h2>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
                  <label className="space-y-1">
                    <span className="font-medium text-slate-600">Building</span>
                    <select value={msForm.building} onChange={(e) => setMsForm({ ...msForm, building: e.target.value })} className="w-full rounded-lg border border-slate-300 px-2.5 py-2">
                      {buildings.map((b) => <option key={b} value={b}>{b}</option>)}
                    </select>
                  </label>
                  <label className="space-y-1">
                    <span className="font-medium text-slate-600">Discipline</span>
                    <select value={msForm.discipline} onChange={(e) => setMsForm({ ...msForm, discipline: e.target.value })} className="w-full rounded-lg border border-slate-300 px-2.5 py-2">
                      {disciplines.map((d) => <option key={d} value={d}>{d}</option>)}
                    </select>
                  </label>
                  <label className="md:col-span-2 space-y-1">
                    <span className="font-medium text-slate-600">Milestone Name *</span>
                    <input required value={msForm.milestoneName} onChange={(e) => setMsForm({ ...msForm, milestoneName: e.target.value })} placeholder="Level 4 Roof Slab Pour" className="w-full rounded-lg border border-slate-300 px-2.5 py-2" />
                  </label>
                </div>
                <div className="grid grid-cols-2 md:grid-cols-5 gap-3 text-xs">
                  <label className="space-y-1">
                    <span className="font-medium text-slate-600">Baseline</span>
                    <input type="date" value={msForm.baselineDate} onChange={(e) => setMsForm({ ...msForm, baselineDate: e.target.value })} className="w-full rounded-lg border border-slate-300 px-2.5 py-2" />
                  </label>
                  <label className="space-y-1">
                    <span className="font-medium text-slate-600">Forecast</span>
                    <input type="date" value={msForm.forecastDate} onChange={(e) => setMsForm({ ...msForm, forecastDate: e.target.value })} className="w-full rounded-lg border border-slate-300 px-2.5 py-2" />
                  </label>
                  <label className="space-y-1">
                    <span className="font-medium text-slate-600">Actual %</span>
                    <input type="number" value={msForm.actualPct} onChange={(e) => setMsForm({ ...msForm, actualPct: e.target.value })} className="w-full rounded-lg border border-slate-300 px-2.5 py-2" />
                  </label>
                  <label className="space-y-1">
                    <span className="font-medium text-slate-600">PV ($M)</span>
                    <input type="number" step="0.1" value={msForm.plannedValue} onChange={(e) => setMsForm({ ...msForm, plannedValue: e.target.value })} className="w-full rounded-lg border border-slate-300 px-2.5 py-2" />
                  </label>
                  <label className="space-y-1">
                    <span className="font-medium text-slate-600">EV ($M)</span>
                    <input type="number" step="0.1" value={msForm.earnedValue} onChange={(e) => setMsForm({ ...msForm, earnedValue: e.target.value })} className="w-full rounded-lg border border-slate-300 px-2.5 py-2" />
                  </label>
                </div>
                <button type="submit" disabled={busy} className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700">
                  Save Milestone
                </button>
              </form>

              {editingMilestone && (
                <div className="rounded-xl border-2 border-blue-300 bg-blue-50 p-4 space-y-3">
                  <div className="text-sm font-semibold text-blue-900">Update Milestone: {editingMilestone.milestone_name}</div>
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
                    <label className="space-y-1">
                      <span>Actual %</span>
                      <input type="number" value={editingMilestone.actual_pct} onChange={(e) => setEditingMilestone({ ...editingMilestone, actual_pct: e.target.value })} className="w-full rounded border border-blue-300 bg-white px-2.5 py-1.5" />
                    </label>
                    <label className="space-y-1">
                      <span>Earned Value ($M)</span>
                      <input type="number" step="0.1" value={editingMilestone.earned_value} onChange={(e) => setEditingMilestone({ ...editingMilestone, earned_value: e.target.value })} className="w-full rounded border border-blue-300 bg-white px-2.5 py-1.5" />
                    </label>
                    <label className="space-y-1">
                      <span>Status</span>
                      <select value={editingMilestone.status} onChange={(e) => setEditingMilestone({ ...editingMilestone, status: e.target.value })} className="w-full rounded border border-blue-300 bg-white px-2.5 py-1.5">
                        <option value="In Progress">In Progress</option>
                        <option value="On Track">On Track</option>
                        <option value="Delayed">Delayed</option>
                        <option value="Completed">Completed</option>
                      </select>
                    </label>
                    <div className="flex items-end gap-2">
                      <button
                        type="button"
                        onClick={async () => {
                          const ok = await submitJson(
                            "/api/execution",
                            {
                              kind: "update_milestone",
                              id: editingMilestone.id,
                              actualPct: editingMilestone.actual_pct,
                              earnedValue: editingMilestone.earned_value,
                              status: editingMilestone.status,
                            },
                            "Milestone progress updated."
                          );
                          if (ok) setEditingMilestone(null);
                        }}
                        className="rounded bg-blue-700 px-3 py-1.5 font-semibold text-white"
                      >
                        Save Update
                      </button>
                      <button type="button" onClick={() => setEditingMilestone(null)} className="rounded border border-slate-300 bg-white px-3 py-1.5">
                        Cancel
                      </button>
                    </div>
                  </div>
                </div>
              )}

              <div className="rounded-xl bg-white border border-slate-200 p-5">
                <h2 className="text-base font-semibold text-slate-900 mb-3">WBS Milestone Records ({(data?.milestones ?? []).length})</h2>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-slate-200 text-slate-500 uppercase">
                      <tr>
                        <th className="py-2 pr-3">Milestone</th>
                        <th className="py-2 px-2">Building</th>
                        <th className="py-2 px-2">PV / EV ($M)</th>
                        <th className="py-2 px-2">Execution Status</th>
                        <th className="py-2 px-2">Approval</th>
                        <th className="py-2 pl-2">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {(data?.milestones ?? []).map((m: InputPayload) => (
                        <tr key={m.id}>
                          <td className="py-2.5 pr-3 font-medium text-slate-900">{m.milestone_name}</td>
                          <td className="py-2.5 px-2">{m.building}</td>
                          <td className="py-2.5 px-2">${m.planned_value}M / ${m.earned_value}M</td>
                          <td className="py-2.5 px-2">{m.status} ({m.actual_pct}%)</td>
                          <td className="py-2.5 px-2"><StatusPill status={m.approval_status} /></td>
                          <td className="py-2.5 pl-2">
                            <button type="button" onClick={() => setEditingMilestone(m)} className="text-blue-600 font-semibold hover:underline">
                              Update Progress
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {execSub === "costs" && (
            <div className="space-y-6">
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const ok = await submitJson("/api/execution", { kind: "cost", ...costForm }, "Cost / IPC package saved.");
                  if (ok) setCostForm((c) => ({ ...c, costCode: "" }));
                }}
                className="rounded-xl bg-white border border-slate-200 p-5 space-y-3"
              >
                <h2 className="text-base font-semibold text-slate-900">Add Cost Package / Monthly IPC Entry</h2>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
                  <label className="space-y-1">
                    <span className="font-medium text-slate-600">Building</span>
                    <select value={costForm.building} onChange={(e) => setCostForm({ ...costForm, building: e.target.value })} className="w-full rounded-lg border border-slate-300 px-2.5 py-2">
                      {buildings.map((b) => <option key={b} value={b}>{b}</option>)}
                    </select>
                  </label>
                  <label className="space-y-1">
                    <span className="font-medium text-slate-600">Cost Code *</span>
                    <input required value={costForm.costCode} onChange={(e) => setCostForm({ ...costForm, costCode: e.target.value })} placeholder="STR-04" className="w-full rounded-lg border border-slate-300 px-2.5 py-2" />
                  </label>
                  <label className="space-y-1">
                    <span className="font-medium text-slate-600">Category</span>
                    <input value={costForm.category} onChange={(e) => setCostForm({ ...costForm, category: e.target.value })} className="w-full rounded-lg border border-slate-300 px-2.5 py-2" />
                  </label>
                  <label className="space-y-1">
                    <span className="font-medium text-slate-600">Month (YYYY-MM)</span>
                    <input value={costForm.monthLabel} onChange={(e) => setCostForm({ ...costForm, monthLabel: e.target.value })} className="w-full rounded-lg border border-slate-300 px-2.5 py-2" />
                  </label>
                </div>
                <div className="grid grid-cols-2 md:grid-cols-5 gap-3 text-xs">
                  <label className="space-y-1">
                    <span className="font-medium text-slate-600">BAC ($M)</span>
                    <input type="number" step="0.01" value={costForm.budgetBac} onChange={(e) => setCostForm({ ...costForm, budgetBac: e.target.value })} className="w-full rounded-lg border border-slate-300 px-2.5 py-2" />
                  </label>
                  <label className="space-y-1">
                    <span className="font-medium text-slate-600">Committed PO ($M)</span>
                    <input type="number" step="0.01" value={costForm.committedPo} onChange={(e) => setCostForm({ ...costForm, committedPo: e.target.value })} className="w-full rounded-lg border border-slate-300 px-2.5 py-2" />
                  </label>
                  <label className="space-y-1">
                    <span className="font-medium text-slate-600">Certified IPC ($M)</span>
                    <input type="number" step="0.01" value={costForm.certifiedIpc} onChange={(e) => setCostForm({ ...costForm, certifiedIpc: e.target.value })} className="w-full rounded-lg border border-slate-300 px-2.5 py-2" />
                  </label>
                  <label className="space-y-1">
                    <span className="font-medium text-slate-600">Actual Paid ($M)</span>
                    <input type="number" step="0.01" value={costForm.actualPaid} onChange={(e) => setCostForm({ ...costForm, actualPaid: e.target.value })} className="w-full rounded-lg border border-slate-300 px-2.5 py-2" />
                  </label>
                  <label className="space-y-1">
                    <span className="font-medium text-slate-600">Earned Value ($M)</span>
                    <input type="number" step="0.01" value={costForm.earnedValue} onChange={(e) => setCostForm({ ...costForm, earnedValue: e.target.value })} className="w-full rounded-lg border border-slate-300 px-2.5 py-2" />
                  </label>
                </div>
                <button type="submit" disabled={busy} className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700">
                  Save Cost Entry
                </button>
              </form>

              <div className="rounded-xl bg-white border border-slate-200 p-5">
                <h2 className="text-base font-semibold text-slate-900 mb-3">Cost &amp; IPC Records ({(data?.costItems ?? []).length})</h2>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-slate-200 text-slate-500 uppercase">
                      <tr>
                        <th className="py-2 pr-3">Month</th>
                        <th className="py-2 px-2">Cost Code</th>
                        <th className="py-2 px-2">Building</th>
                        <th className="py-2 px-2">BAC / IPC / Paid</th>
                        <th className="py-2 pl-2">Approval</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {(data?.costItems ?? []).map((c: InputPayload) => (
                        <tr key={c.id}>
                          <td className="py-2.5 pr-3 font-mono">{c.month_label}</td>
                          <td className="py-2.5 px-2 font-semibold text-slate-900">{c.cost_code} ({c.category})</td>
                          <td className="py-2.5 px-2">{c.building}</td>
                          <td className="py-2.5 px-2">${c.budget_bac}M / ${c.certified_ipc}M / ${c.actual_paid}M</td>
                          <td className="py-2.5 pl-2"><StatusPill status={c.approval_status} /></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {execSub === "change_orders" && (
            <div className="space-y-6">
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const ok = await submitJson("/api/execution", { kind: "change_order", ...coForm }, "Change order saved.");
                  if (ok) setCoForm((c) => ({ ...c, coNumber: "", title: "", reason: "" }));
                }}
                className="rounded-xl bg-white border border-slate-200 p-5 space-y-3"
              >
                <h2 className="text-base font-semibold text-slate-900">Log Change Order / Variation</h2>
                <div className="grid grid-cols-1 md:grid-cols-4 gap-3 text-xs">
                  <label className="space-y-1">
                    <span className="font-medium text-slate-600">Building</span>
                    <select value={coForm.building} onChange={(e) => setCoForm({ ...coForm, building: e.target.value })} className="w-full rounded-lg border border-slate-300 px-2.5 py-2">
                      {buildings.map((b) => <option key={b} value={b}>{b}</option>)}
                    </select>
                  </label>
                  <label className="space-y-1">
                    <span className="font-medium text-slate-600">CO Number *</span>
                    <input required value={coForm.coNumber} onChange={(e) => setCoForm({ ...coForm, coNumber: e.target.value })} placeholder="VO-029" className="w-full rounded-lg border border-slate-300 px-2.5 py-2" />
                  </label>
                  <label className="space-y-1">
                    <span className="font-medium text-slate-600">Amount ($M)</span>
                    <input type="number" step="0.01" value={coForm.amount} onChange={(e) => setCoForm({ ...coForm, amount: e.target.value })} className="w-full rounded-lg border border-slate-300 px-2.5 py-2" />
                  </label>
                  <label className="space-y-1">
                    <span className="font-medium text-slate-600">Commercial Status</span>
                    <select value={coForm.status} onChange={(e) => setCoForm({ ...coForm, status: e.target.value })} className="w-full rounded-lg border border-slate-300 px-2.5 py-2">
                      <option value="Pending">Pending</option>
                      <option value="Approved">Approved</option>
                    </select>
                  </label>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                  <label className="space-y-1">
                    <span className="font-medium text-slate-600">Variation Title *</span>
                    <input required value={coForm.title} onChange={(e) => setCoForm({ ...coForm, title: e.target.value })} className="w-full rounded-lg border border-slate-300 px-2.5 py-2" />
                  </label>
                  <label className="space-y-1">
                    <span className="font-medium text-slate-600">Commercial Justification</span>
                    <input value={coForm.reason} onChange={(e) => setCoForm({ ...coForm, reason: e.target.value })} className="w-full rounded-lg border border-slate-300 px-2.5 py-2" />
                  </label>
                </div>
                <button type="submit" disabled={busy} className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800">
                  Save Change Order
                </button>
              </form>

              <div className="rounded-xl bg-white border border-slate-200 p-5">
                <h2 className="text-base font-semibold text-slate-900 mb-3">Change Order Records ({(data?.changeOrders ?? []).length})</h2>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-slate-200 text-slate-500 uppercase">
                      <tr>
                        <th className="py-2 pr-3">CO #</th>
                        <th className="py-2 px-2">Title</th>
                        <th className="py-2 px-2">Building</th>
                        <th className="py-2 px-2">Amount</th>
                        <th className="py-2 px-2">Commercial Status</th>
                        <th className="py-2 px-2">Approval</th>
                        <th className="py-2 pl-2">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {(data?.changeOrders ?? []).map((c: InputPayload) => (
                        <tr key={c.id}>
                          <td className="py-2.5 pr-3 font-mono font-semibold">{c.co_number}</td>
                          <td className="py-2.5 px-2 text-slate-900">{c.title}</td>
                          <td className="py-2.5 px-2">{c.building}</td>
                          <td className="py-2.5 px-2 font-semibold">${Number(c.amount).toFixed(2)}M</td>
                          <td className="py-2.5 px-2">{c.status}</td>
                          <td className="py-2.5 px-2"><StatusPill status={c.approval_status} /></td>
                          <td className="py-2.5 pl-2">
                            {c.status !== "Approved" && (
                              <button
                                type="button"
                                onClick={() => submitJson("/api/execution", { kind: "update_co_status", id: c.id, status: "Approved" }, `CO ${c.co_number} marked Approved.`)}
                                className="text-emerald-700 font-semibold hover:underline"
                              >
                                Approve CO
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {execSub === "excel" && (
            <div className="space-y-4">
              <div className="rounded-xl bg-white border border-slate-200 p-4 flex flex-wrap items-center gap-3">
                <span className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
                  <FileSpreadsheet className="h-4 w-4 text-emerald-600" /> Select Schedule/Cost Excel Sheet Type:
                </span>
                {(["milestones", "cost_items", "change_orders"] as ExcelEntityType[]).map((et) => (
                  <button
                    key={et}
                    type="button"
                    onClick={() => setExecExcelType(et)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium border ${
                      execExcelType === et ? "bg-emerald-600 text-white border-emerald-600" : "bg-slate-50 text-slate-700 border-slate-200"
                    }`}
                  >
                    {et === "milestones" ? "WBS Milestones" : et === "cost_items" ? "Cost & IPCs" : "Change Orders"}
                  </button>
                ))}
              </div>
              <ExcelImportExportCard
                entityType={execExcelType}
                existingRows={
                  execExcelType === "milestones"
                    ? data?.milestones ?? []
                    : execExcelType === "cost_items"
                    ? data?.costItems ?? []
                    : data?.changeOrders ?? []
                }
                onImported={async (msg) => {
                  notify("ok", msg);
                  await Promise.all([loadInputWorkspace(), refreshDashboard()]);
                }}
                onError={(msg) => notify("err", msg)}
              />
            </div>
          )}
        </div>
      )}

      {/* ===================================================================== */}
      {/* CATEGORY 3: DAILY SITE LOG                                            */}
      {/* ===================================================================== */}
      {activeTab === "daily_log" && (
        <div className="space-y-6">
          <SubNav
            active={dailySub}
            onChange={(k) => setDailySub(k as typeof dailySub)}
            items={[
              { key: "entry", label: "Daily Log Entry & Records", count: (data?.dailyLogs ?? []).length },
              { key: "excel", label: "Excel Import / Export" },
            ]}
          />

          {dailySub === "entry" && (
            <div className="space-y-6">
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const ok = await submitJson("/api/site", { kind: "daily_log", ...dailyForm }, "Daily site log submitted.");
                  if (ok) setDailyForm((f) => ({ ...f, workSummary: "" }));
                }}
                className="rounded-xl bg-white border border-slate-200 p-5 space-y-4"
              >
                <h2 className="text-base font-semibold text-slate-900">Submit Daily Manpower, Equipment &amp; Progress Log</h2>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
                  <label className="space-y-1">
                    <span className="font-medium text-slate-600">Date</span>
                    <input type="date" value={dailyForm.logDate} onChange={(e) => setDailyForm({ ...dailyForm, logDate: e.target.value })} className="w-full rounded-lg border border-slate-300 px-2.5 py-2" />
                  </label>
                  <label className="space-y-1">
                    <span className="font-medium text-slate-600">Building</span>
                    <select value={dailyForm.building} onChange={(e) => setDailyForm({ ...dailyForm, building: e.target.value })} className="w-full rounded-lg border border-slate-300 px-2.5 py-2">
                      {buildings.map((b) => <option key={b} value={b}>{b}</option>)}
                    </select>
                  </label>
                  <label className="space-y-1">
                    <span className="font-medium text-slate-600">Trade</span>
                    <input value={dailyForm.trade} onChange={(e) => setDailyForm({ ...dailyForm, trade: e.target.value })} className="w-full rounded-lg border border-slate-300 px-2.5 py-2" />
                  </label>
                  <label className="space-y-1">
                    <span className="font-medium text-slate-600">Equipment Name</span>
                    <input value={dailyForm.equipmentName} onChange={(e) => setDailyForm({ ...dailyForm, equipmentName: e.target.value })} className="w-full rounded-lg border border-slate-300 px-2.5 py-2" />
                  </label>
                  <label className="space-y-1">
                    <span className="font-medium text-slate-600">Planned Manpower</span>
                    <input type="number" value={dailyForm.plannedManpower} onChange={(e) => setDailyForm({ ...dailyForm, plannedManpower: e.target.value })} className="w-full rounded-lg border border-slate-300 px-2.5 py-2" />
                  </label>
                  <label className="space-y-1">
                    <span className="font-medium text-slate-600">Actual Manpower</span>
                    <input type="number" value={dailyForm.actualManpower} onChange={(e) => setDailyForm({ ...dailyForm, actualManpower: e.target.value })} className="w-full rounded-lg border border-slate-300 px-2.5 py-2" />
                  </label>
                  <label className="space-y-1">
                    <span className="font-medium text-slate-600">Equip Scheduled Hrs</span>
                    <input type="number" step="0.5" value={dailyForm.equipmentScheduledHrs} onChange={(e) => setDailyForm({ ...dailyForm, equipmentScheduledHrs: e.target.value })} className="w-full rounded-lg border border-slate-300 px-2.5 py-2" />
                  </label>
                  <label className="space-y-1">
                    <span className="font-medium text-slate-600">Equip Active Hrs</span>
                    <input type="number" step="0.5" value={dailyForm.equipmentActiveHrs} onChange={(e) => setDailyForm({ ...dailyForm, equipmentActiveHrs: e.target.value })} className="w-full rounded-lg border border-slate-300 px-2.5 py-2" />
                  </label>
                </div>
                <label className="block space-y-1 text-xs">
                  <span className="font-medium text-slate-600">Work Summary</span>
                  <input value={dailyForm.workSummary} onChange={(e) => setDailyForm({ ...dailyForm, workSummary: e.target.value })} placeholder="Slab rebar & MEP sleeves inspection passed" className="w-full rounded-lg border border-slate-300 px-2.5 py-2" />
                </label>
                <button type="submit" disabled={busy} className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700">
                  <Send className="h-3.5 w-3.5" /> Submit Daily Log
                </button>
              </form>

              {editingDaily && (
                <div className="rounded-xl border-2 border-amber-300 bg-amber-50 p-4 space-y-3">
                  <div className="text-sm font-semibold text-amber-900">Fix &amp; Resubmit Daily Log #{editingDaily.id}</div>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                    <input type="number" value={editingDaily.actual_manpower} onChange={(e) => setEditingDaily({ ...editingDaily, actual_manpower: e.target.value })} className="rounded-lg border border-amber-300 bg-white px-2.5 py-2" />
                    <input value={editingDaily.work_summary || ""} onChange={(e) => setEditingDaily({ ...editingDaily, work_summary: e.target.value })} className="rounded-lg border border-amber-300 bg-white px-2.5 py-2" />
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={async () => {
                          const ok = await submitJson(
                            "/api/site",
                            { kind: "resubmit_daily_log", id: editingDaily.id, actualManpower: editingDaily.actual_manpower, workSummary: editingDaily.work_summary },
                            "Daily site log resubmitted for PM approval."
                          );
                          if (ok) setEditingDaily(null);
                        }}
                        className="rounded-lg bg-amber-700 px-3 py-2 text-xs font-semibold text-white"
                      >
                        Resubmit
                      </button>
                      <button type="button" onClick={() => setEditingDaily(null)} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs">
                        Cancel
                      </button>
                    </div>
                  </div>
                </div>
              )}

              <div className="rounded-xl bg-white border border-slate-200 p-5">
                <h2 className="text-base font-semibold text-slate-900 mb-3">Daily Site Log Records ({(data?.dailyLogs ?? []).length})</h2>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-slate-200 text-slate-500 uppercase">
                      <tr>
                        <th className="py-2 pr-3">Date</th>
                        <th className="py-2 px-2">Building &amp; Trade</th>
                        <th className="py-2 px-2">Manpower</th>
                        <th className="py-2 px-2">Summary</th>
                        <th className="py-2 px-2">Status</th>
                        <th className="py-2 px-2">PM Comment</th>
                        <th className="py-2 pl-2">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {(data?.dailyLogs ?? []).map((l: InputPayload) => (
                        <tr key={l.id}>
                          <td className="py-2.5 pr-3 font-mono">{l.log_date}</td>
                          <td className="py-2.5 px-2 font-medium text-slate-900">{l.building} · {l.trade}</td>
                          <td className="py-2.5 px-2">{l.actual_manpower} / {l.planned_manpower}</td>
                          <td className="py-2.5 px-2 text-slate-600">{l.work_summary || "—"}</td>
                          <td className="py-2.5 px-2"><StatusPill status={l.approval_status} /></td>
                          <td className="py-2.5 px-2 text-slate-600">{l.pm_comment || "—"}</td>
                          <td className="py-2.5 pl-2">
                            {(l.approval_status === "Changes Requested" || l.approval_status === "Rejected") && (
                              <button type="button" onClick={() => setEditingDaily(l)} className="text-amber-700 font-semibold hover:underline">
                                Fix &amp; Resubmit
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {dailySub === "excel" && (
            <ExcelImportExportCard
              entityType="daily_site_logs"
              existingRows={data?.dailyLogs ?? []}
              onImported={async (msg) => {
                notify("ok", msg);
                await Promise.all([loadInputWorkspace(), refreshDashboard()]);
              }}
              onError={(msg) => notify("err", msg)}
            />
          )}
        </div>
      )}

      {/* ===================================================================== */}
      {/* CATEGORY 4: QUALITY & SAFETY (TOP NAV FOR NCR / WIR / HSE / EXCEL)    */}
      {/* ===================================================================== */}
      {activeTab === "quality_safety" && (
        <div className="space-y-6">
          <SubNav
            active={qsSub}
            onChange={(k) => setQsSub(k as typeof qsSub)}
            items={[
              { key: "rfi", label: "RFI / WIR Workflow (IMS)" },
              { key: "ncr", label: "QA/QC NCRs", count: (data?.ncrs ?? []).length },
              { key: "wir", label: "Daily WIR Summary", count: (data?.inspections ?? []).length },
              { key: "hse", label: "HSE Safety Shift Log", count: (data?.hseLogs ?? []).length },
              { key: "excel", label: "Excel Import / Export" },
            ]}
          />

          {/* SUB-TAB 0: RFI / WIR WORKFLOW (IMS PRD) */}
          {qsSub === "rfi" && (
            <RfiWorkspace
              buildings={buildings}
              disciplines={disciplines}
              onNotify={(type, msg) => notify(type, msg)}
            />
          )}

          {/* SUB-TAB A: QA/QC NCRs */}
          {qsSub === "ncr" && (
            <div className="space-y-6">
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const ok = await submitJson("/api/site", { kind: "ncr", ...ncrForm }, "NCR submitted.");
                  if (ok) setNcrForm((f) => ({ ...f, ncrNo: "", title: "" }));
                }}
                className="rounded-xl bg-white border border-slate-200 p-5 space-y-3"
              >
                <h2 className="text-base font-semibold text-slate-900">Raise Non-Conformance Report (NCR)</h2>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
                  <label className="space-y-1">
                    <span className="font-medium text-slate-600">Building</span>
                    <select value={ncrForm.building} onChange={(e) => setNcrForm({ ...ncrForm, building: e.target.value })} className="w-full rounded-lg border border-slate-300 px-2.5 py-2">
                      {buildings.map((b) => <option key={b} value={b}>{b}</option>)}
                    </select>
                  </label>
                  <label className="space-y-1">
                    <span className="font-medium text-slate-600">Discipline</span>
                    <select value={ncrForm.discipline} onChange={(e) => setNcrForm({ ...ncrForm, discipline: e.target.value })} className="w-full rounded-lg border border-slate-300 px-2.5 py-2">
                      {disciplines.map((d) => <option key={d} value={d}>{d}</option>)}
                    </select>
                  </label>
                  <label className="space-y-1">
                    <span className="font-medium text-slate-600">NCR No *</span>
                    <input required value={ncrForm.ncrNo} onChange={(e) => setNcrForm({ ...ncrForm, ncrNo: e.target.value })} placeholder="NCR-AB-024" className="w-full rounded-lg border border-slate-300 px-2.5 py-2" />
                  </label>
                  <label className="space-y-1">
                    <span className="font-medium text-slate-600">Severity</span>
                    <select value={ncrForm.severity} onChange={(e) => setNcrForm({ ...ncrForm, severity: e.target.value })} className="w-full rounded-lg border border-slate-300 px-2.5 py-2">
                      <option value="Critical">Critical</option>
                      <option value="Major">Major</option>
                      <option value="Minor">Minor</option>
                    </select>
                  </label>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-4 gap-3 text-xs">
                  <label className="md:col-span-3 space-y-1">
                    <span className="font-medium text-slate-600">Description *</span>
                    <input required value={ncrForm.title} onChange={(e) => setNcrForm({ ...ncrForm, title: e.target.value })} className="w-full rounded-lg border border-slate-300 px-2.5 py-2" />
                  </label>
                  <label className="space-y-1">
                    <span className="font-medium text-slate-600">Rework Cost ($M)</span>
                    <input type="number" step="0.01" value={ncrForm.reworkCost} onChange={(e) => setNcrForm({ ...ncrForm, reworkCost: e.target.value })} className="w-full rounded-lg border border-slate-300 px-2.5 py-2" />
                  </label>
                </div>
                <button type="submit" disabled={busy} className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700">
                  Submit NCR
                </button>
              </form>

              {editingNcr && (
                <div className="rounded-xl border-2 border-amber-300 bg-amber-50 p-4 space-y-3">
                  <div className="text-sm font-semibold text-amber-900">Fix &amp; Resubmit NCR {editingNcr.ncr_no}</div>
                  <div className="flex flex-wrap gap-3 text-xs">
                    <input value={editingNcr.title} onChange={(e) => setEditingNcr({ ...editingNcr, title: e.target.value })} className="flex-1 min-w-[240px] rounded-lg border border-amber-300 bg-white px-2.5 py-2" />
                    <button
                      type="button"
                      onClick={async () => {
                        const ok = await submitJson("/api/site", { kind: "resubmit_ncr", id: editingNcr.id, title: editingNcr.title }, "NCR resubmitted for PM approval.");
                        if (ok) setEditingNcr(null);
                      }}
                      className="rounded-lg bg-amber-700 px-3 py-2 font-semibold text-white"
                    >
                      Resubmit
                    </button>
                    <button type="button" onClick={() => setEditingNcr(null)} className="rounded-lg border border-slate-300 bg-white px-3 py-2">
                      Cancel
                    </button>
                  </div>
                </div>
              )}

              <div className="rounded-xl bg-white border border-slate-200 p-5">
                <h2 className="text-base font-semibold text-slate-900 mb-3">QA/QC NCR Records ({(data?.ncrs ?? []).length})</h2>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-slate-200 text-slate-500 uppercase">
                      <tr>
                        <th className="py-2 pr-3">NCR No</th>
                        <th className="py-2 px-2">Title</th>
                        <th className="py-2 px-2">Building</th>
                        <th className="py-2 px-2">NCR Status</th>
                        <th className="py-2 px-2">Approval</th>
                        <th className="py-2 px-2">PM Comment</th>
                        <th className="py-2 pl-2">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {(data?.ncrs ?? []).map((n: InputPayload) => (
                        <tr key={n.id}>
                          <td className="py-2.5 pr-3 font-mono font-medium">{n.ncr_no}</td>
                          <td className="py-2.5 px-2 text-slate-900">{n.title}</td>
                          <td className="py-2.5 px-2">{n.building}</td>
                          <td className="py-2.5 px-2">{n.status}</td>
                          <td className="py-2.5 px-2"><StatusPill status={n.approval_status} /></td>
                          <td className="py-2.5 px-2 text-slate-600">{n.pm_comment || "—"}</td>
                          <td className="py-2.5 pl-2 space-x-2">
                            {n.status !== "Closed" && n.approval_status === "Approved" && (
                              <button
                                type="button"
                                onClick={() => submitJson("/api/site", { kind: "close_ncr", id: n.id }, `NCR ${n.ncr_no} closed.`)}
                                className="text-emerald-700 font-semibold hover:underline"
                              >
                                Close NCR
                              </button>
                            )}
                            {(n.approval_status === "Changes Requested" || n.approval_status === "Rejected") && (
                              <button type="button" onClick={() => setEditingNcr(n)} className="text-amber-700 font-semibold hover:underline">
                                Fix &amp; Resubmit
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* SUB-TAB B: WIR & SNAG INSPECTIONS */}
          {qsSub === "wir" && (
            <div className="space-y-6">
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  await submitJson("/api/site", { kind: "inspection", ...inspForm }, "WIR Inspection batch submitted.");
                }}
                className="rounded-xl bg-white border border-slate-200 p-5 space-y-3"
              >
                <h2 className="text-base font-semibold text-slate-900">Log Daily WIR &amp; Snag Inspections</h2>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
                  <label className="space-y-1">
                    <span className="font-medium text-slate-600">Building</span>
                    <select value={inspForm.building} onChange={(e) => setInspForm({ ...inspForm, building: e.target.value })} className="w-full rounded-lg border border-slate-300 px-2.5 py-2">
                      {buildings.map((b) => <option key={b} value={b}>{b}</option>)}
                    </select>
                  </label>
                  <label className="space-y-1">
                    <span className="font-medium text-slate-600">Discipline</span>
                    <select value={inspForm.discipline} onChange={(e) => setInspForm({ ...inspForm, discipline: e.target.value })} className="w-full rounded-lg border border-slate-300 px-2.5 py-2">
                      {disciplines.map((d) => <option key={d} value={d}>{d}</option>)}
                    </select>
                  </label>
                  <label className="space-y-1">
                    <span className="font-medium text-slate-600">Inspection Date</span>
                    <input type="date" value={inspForm.inspectionDate} onChange={(e) => setInspForm({ ...inspForm, inspectionDate: e.target.value })} className="w-full rounded-lg border border-slate-300 px-2.5 py-2" />
                  </label>
                  <label className="space-y-1">
                    <span className="font-medium text-slate-600">Total WIRs</span>
                    <input type="number" value={inspForm.totalInspections} onChange={(e) => setInspForm({ ...inspForm, totalInspections: e.target.value })} className="w-full rounded-lg border border-slate-300 px-2.5 py-2" />
                  </label>
                  <label className="space-y-1">
                    <span className="font-medium text-slate-600">1st-Pass Approved</span>
                    <input type="number" value={inspForm.firstPassApproved} onChange={(e) => setInspForm({ ...inspForm, firstPassApproved: e.target.value })} className="w-full rounded-lg border border-slate-300 px-2.5 py-2" />
                  </label>
                  <label className="space-y-1">
                    <span className="font-medium text-slate-600">Snags Raised</span>
                    <input type="number" value={inspForm.snagsRaised} onChange={(e) => setInspForm({ ...inspForm, snagsRaised: e.target.value })} className="w-full rounded-lg border border-slate-300 px-2.5 py-2" />
                  </label>
                  <label className="space-y-1">
                    <span className="font-medium text-slate-600">Snags Closed</span>
                    <input type="number" value={inspForm.snagsClosed} onChange={(e) => setInspForm({ ...inspForm, snagsClosed: e.target.value })} className="w-full rounded-lg border border-slate-300 px-2.5 py-2" />
                  </label>
                </div>
                <button type="submit" disabled={busy} className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800">
                  Submit WIR Batch
                </button>
              </form>

              {editingInsp && (
                <div className="rounded-xl border-2 border-amber-300 bg-amber-50 p-4 space-y-3">
                  <div className="text-sm font-semibold text-amber-900">Fix &amp; Resubmit WIR Batch #{editingInsp.id}</div>
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
                    <label className="space-y-1">
                      <span>Total WIRs</span>
                      <input type="number" value={editingInsp.total_inspections} onChange={(e) => setEditingInsp({ ...editingInsp, total_inspections: e.target.value })} className="w-full rounded border border-amber-300 bg-white px-2.5 py-1.5" />
                    </label>
                    <label className="space-y-1">
                      <span>1st-Pass Approved</span>
                      <input type="number" value={editingInsp.first_pass_approved} onChange={(e) => setEditingInsp({ ...editingInsp, first_pass_approved: e.target.value })} className="w-full rounded border border-amber-300 bg-white px-2.5 py-1.5" />
                    </label>
                    <div className="flex items-end gap-2 col-span-2">
                      <button
                        type="button"
                        onClick={async () => {
                          const ok = await submitJson(
                            "/api/site",
                            {
                              kind: "resubmit_inspection",
                              id: editingInsp.id,
                              totalInspections: editingInsp.total_inspections,
                              firstPassApproved: editingInsp.first_pass_approved,
                            },
                            "Inspection batch resubmitted for PM approval."
                          );
                          if (ok) setEditingInsp(null);
                        }}
                        className="rounded bg-amber-700 px-3 py-1.5 font-semibold text-white"
                      >
                        Resubmit
                      </button>
                      <button type="button" onClick={() => setEditingInsp(null)} className="rounded border border-slate-300 bg-white px-3 py-1.5">
                        Cancel
                      </button>
                    </div>
                  </div>
                </div>
              )}

              <div className="rounded-xl bg-white border border-slate-200 p-5">
                <h2 className="text-base font-semibold text-slate-900 mb-3">WIR &amp; Snag Inspection Records ({(data?.inspections ?? []).length})</h2>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-slate-200 text-slate-500 uppercase">
                      <tr>
                        <th className="py-2 pr-3">Date</th>
                        <th className="py-2 px-2">Building / Discipline</th>
                        <th className="py-2 px-2">1st-Pass WIR</th>
                        <th className="py-2 px-2">Snags Closed</th>
                        <th className="py-2 px-2">Approval</th>
                        <th className="py-2 px-2">PM Comment</th>
                        <th className="py-2 pl-2">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {(data?.inspections ?? []).map((i: InputPayload) => (
                        <tr key={i.id}>
                          <td className="py-2.5 pr-3 font-mono">{i.inspection_date}</td>
                          <td className="py-2.5 px-2 font-medium text-slate-900">{i.building} · {i.discipline}</td>
                          <td className="py-2.5 px-2">{i.first_pass_approved} / {i.total_inspections}</td>
                          <td className="py-2.5 px-2">{i.snags_closed} / {i.snags_raised}</td>
                          <td className="py-2.5 px-2"><StatusPill status={i.approval_status} /></td>
                          <td className="py-2.5 px-2 text-slate-600">{i.pm_comment || "—"}</td>
                          <td className="py-2.5 pl-2">
                            {(i.approval_status === "Changes Requested" || i.approval_status === "Rejected") && (
                              <button type="button" onClick={() => setEditingInsp(i)} className="text-amber-700 font-semibold hover:underline">
                                Fix &amp; Resubmit
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* SUB-TAB C: HSE SAFETY SHIFT LOG */}
          {qsSub === "hse" && (
            <div className="space-y-6">
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  await submitJson("/api/site", { kind: "hse", ...hseForm }, "HSE shift log submitted.");
                }}
                className="rounded-xl bg-white border border-slate-200 p-5 space-y-4"
              >
                <h2 className="text-base font-semibold text-slate-900">Submit HSE Safety Shift Log</h2>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
                  <label className="space-y-1">
                    <span className="font-medium text-slate-600">Building</span>
                    <select value={hseForm.building} onChange={(e) => setHseForm({ ...hseForm, building: e.target.value })} className="w-full rounded-lg border border-slate-300 px-2.5 py-2">
                      {buildings.map((b) => <option key={b} value={b}>{b}</option>)}
                    </select>
                  </label>
                  <label className="space-y-1">
                    <span className="font-medium text-slate-600">Log Date</span>
                    <input type="date" value={hseForm.logDate} onChange={(e) => setHseForm({ ...hseForm, logDate: e.target.value })} className="w-full rounded-lg border border-slate-300 px-2.5 py-2" />
                  </label>
                  <label className="space-y-1">
                    <span className="font-medium text-slate-600">Safe Man-Hours</span>
                    <input type="number" value={hseForm.manHours} onChange={(e) => setHseForm({ ...hseForm, manHours: e.target.value })} className="w-full rounded-lg border border-slate-300 px-2.5 py-2" />
                  </label>
                  <label className="space-y-1">
                    <span className="font-medium text-slate-600">LTI Count</span>
                    <input type="number" value={hseForm.ltiCount} onChange={(e) => setHseForm({ ...hseForm, ltiCount: e.target.value })} className="w-full rounded-lg border border-slate-300 px-2.5 py-2" />
                  </label>
                  <label className="space-y-1">
                    <span className="font-medium text-slate-600">Near Misses</span>
                    <input type="number" value={hseForm.nearMisses} onChange={(e) => setHseForm({ ...hseForm, nearMisses: e.target.value })} className="w-full rounded-lg border border-slate-300 px-2.5 py-2" />
                  </label>
                  <label className="space-y-1">
                    <span className="font-medium text-slate-600">Unsafe Acts Raised</span>
                    <input type="number" value={hseForm.unsafeActsRaised} onChange={(e) => setHseForm({ ...hseForm, unsafeActsRaised: e.target.value })} className="w-full rounded-lg border border-slate-300 px-2.5 py-2" />
                  </label>
                  <label className="space-y-1">
                    <span className="font-medium text-slate-600">Unsafe Acts Closed</span>
                    <input type="number" value={hseForm.unsafeActsClosed} onChange={(e) => setHseForm({ ...hseForm, unsafeActsClosed: e.target.value })} className="w-full rounded-lg border border-slate-300 px-2.5 py-2" />
                  </label>
                  <label className="space-y-1">
                    <span className="font-medium text-slate-600">PTW Compliance %</span>
                    <input type="number" step="0.5" value={hseForm.permitCompliancePct} onChange={(e) => setHseForm({ ...hseForm, permitCompliancePct: e.target.value })} className="w-full rounded-lg border border-slate-300 px-2.5 py-2" />
                  </label>
                </div>
                <button type="submit" disabled={busy} className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700">
                  <Send className="h-3.5 w-3.5" /> Submit HSE Log
                </button>
              </form>

              {editingHse && (
                <div className="rounded-xl border-2 border-amber-300 bg-amber-50 p-4 space-y-3">
                  <div className="text-sm font-semibold text-amber-900">Fix &amp; Resubmit HSE Log #{editingHse.id} ({editingHse.building})</div>
                  <div className="text-xs text-amber-800">PM Comment: {editingHse.pm_comment || "Correction required"}</div>
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
                    <label className="space-y-1">
                      <span className="font-medium">Unsafe Acts Closed</span>
                      <input type="number" value={editingHse.unsafe_acts_closed} onChange={(e) => setEditingHse({ ...editingHse, unsafe_acts_closed: e.target.value })} className="w-full rounded-lg border border-amber-300 bg-white px-2.5 py-2" />
                    </label>
                    <label className="space-y-1">
                      <span className="font-medium">PTW Compliance %</span>
                      <input type="number" value={editingHse.permit_compliance_pct} onChange={(e) => setEditingHse({ ...editingHse, permit_compliance_pct: e.target.value })} className="w-full rounded-lg border border-amber-300 bg-white px-2.5 py-2" />
                    </label>
                    <div className="flex items-end gap-2 col-span-2">
                      <button
                        type="button"
                        onClick={async () => {
                          const ok = await submitJson(
                            "/api/site",
                            { kind: "resubmit_hse", id: editingHse.id, unsafeActsClosed: editingHse.unsafe_acts_closed, permitCompliancePct: editingHse.permit_compliance_pct },
                            "HSE shift log resubmitted for PM approval."
                          );
                          if (ok) setEditingHse(null);
                        }}
                        className="rounded-lg bg-amber-700 px-3.5 py-2 font-semibold text-white"
                      >
                        Resubmit for Approval
                      </button>
                      <button type="button" onClick={() => setEditingHse(null)} className="rounded-lg border border-slate-300 bg-white px-3.5 py-2">
                        Cancel
                      </button>
                    </div>
                  </div>
                </div>
              )}

              <div className="rounded-xl bg-white border border-slate-200 p-5">
                <h2 className="text-base font-semibold text-slate-900 mb-3">HSE Shift Records ({(data?.hseLogs ?? []).length})</h2>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-slate-200 text-slate-500 uppercase">
                      <tr>
                        <th className="py-2 pr-3">Date</th>
                        <th className="py-2 px-2">Building</th>
                        <th className="py-2 px-2">Man-Hrs</th>
                        <th className="py-2 px-2">Obs Closed</th>
                        <th className="py-2 px-2">PTW %</th>
                        <th className="py-2 px-2">Approval Status</th>
                        <th className="py-2 px-2">PM Comment</th>
                        <th className="py-2 pl-2">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {(data?.hseLogs ?? []).map((h: InputPayload) => (
                        <tr key={h.id}>
                          <td className="py-2.5 pr-3 font-mono">{h.log_date}</td>
                          <td className="py-2.5 px-2 font-medium text-slate-900">{h.building}</td>
                          <td className="py-2.5 px-2">{Number(h.man_hours).toLocaleString()}</td>
                          <td className="py-2.5 px-2">{h.unsafe_acts_closed} / {h.unsafe_acts_raised}</td>
                          <td className="py-2.5 px-2">{h.permit_compliance_pct}%</td>
                          <td className="py-2.5 px-2"><StatusPill status={h.approval_status} /></td>
                          <td className="py-2.5 px-2 text-slate-600 max-w-xs">{h.pm_comment || "—"}</td>
                          <td className="py-2.5 pl-2">
                            {(h.approval_status === "Changes Requested" || h.approval_status === "Rejected") && (
                              <button type="button" onClick={() => setEditingHse(h)} className="inline-flex items-center gap-1 text-amber-700 font-semibold hover:underline">
                                <RotateCcw className="h-3 w-3" /> Fix &amp; Resubmit
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* SUB-TAB D: QUALITY & SAFETY EXCEL IMPORT / EXPORT */}
          {qsSub === "excel" && (
            <div className="space-y-4">
              <div className="rounded-xl bg-white border border-slate-200 p-4 flex flex-wrap items-center gap-3">
                <span className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
                  <FileSpreadsheet className="h-4 w-4 text-emerald-600" /> Select Quality / Safety Excel Sheet Type:
                </span>
                {(["qaqc_ncrs", "qaqc_inspections", "hse_logs"] as ExcelEntityType[]).map((et) => (
                  <button
                    key={et}
                    type="button"
                    onClick={() => setQsExcelType(et)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium border ${
                      qsExcelType === et ? "bg-emerald-600 text-white border-emerald-600" : "bg-slate-50 text-slate-700 border-slate-200"
                    }`}
                  >
                    {et === "qaqc_ncrs" ? "QA/QC NCRs" : et === "qaqc_inspections" ? "WIR Inspections" : "HSE Safety Logs"}
                  </button>
                ))}
              </div>
              <ExcelImportExportCard
                entityType={qsExcelType}
                existingRows={
                  qsExcelType === "qaqc_ncrs"
                    ? data?.ncrs ?? []
                    : qsExcelType === "qaqc_inspections"
                    ? data?.inspections ?? []
                    : data?.hseLogs ?? []
                }
                onImported={async (msg) => {
                  notify("ok", msg);
                  await Promise.all([loadInputWorkspace(), refreshDashboard()]);
                }}
                onError={(msg) => notify("err", msg)}
              />
            </div>
          )}
        </div>
      )}

      {/* ===================================================================== */}
      {/* CATEGORY 5: PM APPROVALS                                              */}
      {/* ===================================================================== */}
      {activeTab === "approvals" && user.role === "PM" && (
        <div className="space-y-6">
          <SubNav
            active={appSub}
            onChange={(k) => setAppSub(k as typeof appSub)}
            items={[
              { key: "queue", label: "Pending Review Queue", count: queueItems.length },
              { key: "audit", label: "Recent Approval Decisions", count: (data?.auditLogs ?? []).length },
            ]}
          />

          {appSub === "queue" && (
            <div className="rounded-xl bg-white border border-slate-200 p-5 space-y-4">
              {queueItems.length === 0 ? (
                <div className="rounded-lg bg-emerald-50 border border-emerald-200 p-4 text-sm text-emerald-800 flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4" />
                  <span>All submissions have been reviewed!</span>
                </div>
              ) : (
                <div className="space-y-3">
                  {queueItems.map((item) => {
                    const key = `${item.entity_type}:${item.id}`;
                    return (
                      <div key={key} className="rounded-xl border border-slate-200 p-4 bg-slate-50/70 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <span className="text-[11px] font-semibold uppercase tracking-wider text-blue-700 bg-blue-50 px-2 py-0.5 rounded mr-2">
                              {item.entity_type}
                            </span>
                            <span className="text-sm font-semibold text-slate-900">
                              {item.display_label} #{item.id}
                            </span>
                            <span className="ml-2 text-xs text-slate-500">
                              by {item.updated_by || item.created_by || "Contributor"}
                            </span>
                          </div>
                          <StatusPill status={item.approval_status} />
                        </div>

                        <div className="text-xs text-slate-600">
                          {item.log_date ? `Date: ${item.log_date} · ` : ""}
                          {item.building ? `Building: ${item.building} · ` : ""}
                          {item.location ? `Location: ${item.location} · ` : ""}
                          {item.title ? `${item.title} · ` : ""}
                          {item.work_summary ? `${item.work_summary} · ` : ""}
                          {item.pm_comment ? `Previous PM Note: "${item.pm_comment}"` : ""}
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <input
                            type="text"
                            value={pmComments[key] ?? ""}
                            onChange={(e) => setPmComments((p) => ({ ...p, [key]: e.target.value }))}
                            placeholder="PM review comment (required for Send Back / Reject)..."
                            className="flex-1 min-w-[260px] rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                          />
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handlePmDecision(item.entity_type, item.id, "Approved")}
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" /> Approve
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handlePmDecision(item.entity_type, item.id, "Changes Requested")}
                            className="inline-flex items-center gap-1 rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-700"
                          >
                            <RotateCcw className="h-3.5 w-3.5" /> Send Back
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handlePmDecision(item.entity_type, item.id, "Rejected")}
                            className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-700"
                          >
                            <XCircle className="h-3.5 w-3.5" /> Reject
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {appSub === "audit" && (
            <div className="rounded-xl bg-white border border-slate-200 p-5">
              <div className="overflow-x-auto max-h-96 overflow-y-auto">
                <table className="w-full text-left text-xs">
                  <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 text-slate-500 uppercase">
                    <tr>
                      <th className="py-2 pr-3">Actor</th>
                      <th className="py-2 px-2">Action</th>
                      <th className="py-2 px-2">Entity</th>
                      <th className="py-2 px-2">Details</th>
                      <th className="py-2 pl-2">Time</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {(data?.auditLogs ?? []).map((a: InputPayload) => (
                      <tr key={a.id}>
                        <td className="py-2 pr-3 font-medium text-slate-900">{a.actor_name} ({a.actor_role})</td>
                        <td className="py-2 px-2 font-mono">{a.action}</td>
                        <td className="py-2 px-2">{a.entity_type}: {a.entity_label}</td>
                        <td className="py-2 px-2 text-slate-600">{a.details || "—"}</td>
                        <td className="py-2 pl-2 font-mono text-slate-400">{a.created_at}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default function InputWorkspacePage() {
  return (
    <Suspense fallback={<div className="py-16 text-center text-sm text-slate-500">Loading Input Option...</div>}>
      <InputWorkspaceInner />
    </Suspense>
  );
}
