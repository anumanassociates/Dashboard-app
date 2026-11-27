"use client";

import React, { useEffect, useState } from "react";
import {
  GitBranch,
  Upload,
  CheckCircle2,
  AlertTriangle,
  Plus,
  ChevronRight,
  ChevronDown,
  Clock,
} from "lucide-react";
import { useApp } from "@/components/AppContext";

interface WbsNode {
  id: number;
  parent_id: number | null;
  wbs_code: string;
  node_name: string;
  node_type: "WBS Group" | "Executable Activity";
  source_activity_id: string | null;
  hierarchy_level: number;
  discipline: string;
  location: string;
  planned_start: string | null;
  planned_finish: string | null;
  planned_qty: number;
  unit: string;
  approved_qty: number;
  pending_qty: number;
  remaining_qty: number;
  completion_pct: number;
  status: string;
}

interface ScheduleVersion {
  id: number;
  version_no: number;
  label: string;
  source_format: string;
  source_filename: string | null;
  uploaded_by: string;
  is_active: number;
  created_at: string;
}

interface ProgressLog {
  id: number;
  wbs_code: string;
  node_name: string;
  log_date: string;
  location: string;
  daily_qty: number;
  unit: string;
  daily_pct: number;
  is_over_progress: number;
  approval_status: string;
  pm_comment: string | null;
  submitted_by: string;
}

export default function WbsSchedulePage() {
  const { user, activeProjectId, refreshDashboard } = useApp();
  const [nodes, setNodes] = useState<WbsNode[]>([]);
  const [versions, setVersions] = useState<ScheduleVersion[]>([]);
  const [activeVersionId, setActiveVersionId] = useState<number | null>(null);
  const [progressLogs, setProgressLogs] = useState<ProgressLog[]>([]);
  const [collapsed, setCollapsed] = useState<Record<number, boolean>>({});
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  // Daily progress form (Leaf Activities ONLY)
  const [progForm, setProgForm] = useState({
    wbsNodeId: "",
    logDate: new Date().toISOString().slice(0, 10),
    location: "AB Building",
    subLocation: "Level 5",
    dailyQty: "",
    remarks: "",
    adjustmentAuthorized: false,
  });

  // MSP / P6 Schedule Importer
  const [importOpen, setImportOpen] = useState(false);
  const [importFormat, setImportFormat] = useState("CSV");
  const [importLabel, setImportLabel] = useState("Version 2 – Revised Schedule");
  const [importContent, setImportContent] = useState(
    `1,Tower A Revised,WBS Group,ACT-1,Structure,AB Building,2026-06-01,2026-12-31,0,m3,50\n1.1,Column Concrete M45,Executable Activity,A1010,Structure,AB Building,2026-06-01,2026-08-15,120,m3,25\n1.2,Transfer Girder Pour,Executable Activity,A1040,Structure,AB Building,2026-09-01,2026-11-30,95,m3,25`
  );
  const [importDiff, setImportDiff] = useState<{ newCount: number; matchedCount: number; deletedCount: number } | null>(null);

  const load = async (verId?: number) => {
    const q = verId ? `?projectId=${activeProjectId}&versionId=${verId}` : `?projectId=${activeProjectId}`;
    const res = await fetch(`/api/v12/wbs${q}`);
    if (res.ok) {
      const data = await res.json();
      setNodes(data.nodes ?? []);
      setVersions(data.versions ?? []);
      setActiveVersionId(data.activeVersionId ?? null);
      setProgressLogs(data.progressLogs ?? []);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const leafActivities = nodes.filter((n) => n.node_type === "Executable Activity");
  const selectedLeaf = leafActivities.find((l) => String(l.id) === progForm.wbsNodeId);
  const overProgressWarning =
    selectedLeaf &&
    selectedLeaf.planned_qty > 0 &&
    selectedLeaf.approved_qty + Number(progForm.dailyQty || 0) > selectedLeaf.planned_qty;

  const submitProgress = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    setErr(null);
    const res = await fetch("/api/v12/progress", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "submit",
        ...progForm,
        dailyQty: Number(progForm.dailyQty),
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setErr(data.error);
      return;
    }
    setMsg("Daily leaf-activity progress submitted for PM approval.");
    setProgForm({ ...progForm, dailyQty: "", remarks: "", adjustmentAuthorized: false });
    await load();
    await refreshDashboard();
  };

  const reviewProgress = async (id: number, decision: "Approved" | "Rejected" | "Changes Requested") => {
    setMsg(null);
    setErr(null);
    const comment = decision === "Approved" ? "Verified & Approved" : window.prompt(`Enter reason for ${decision}:`) || "";
    const res = await fetch("/api/v12/progress", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "review", id, decision, comment }),
    });
    const data = await res.json();
    if (!res.ok) {
      setErr(data.error);
      return;
    }
    setMsg(`Progress entry #${id} marked as ${decision}. Parent WBS & Dashboard KPIs updated!`);
    await load();
    await refreshDashboard();
  };

  const previewScheduleImport = async () => {
    setErr(null);
    const res = await fetch("/api/v12/wbs", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "import_schedule",
        projectId: 1,
        sourceFormat: importFormat,
        content: importContent,
        previewOnly: true,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setErr(data.error);
      return;
    }
    setImportDiff(data.diff);
  };

  const confirmScheduleImport = async () => {
    setErr(null);
    const res = await fetch("/api/v12/wbs", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "import_schedule",
        projectId: 1,
        sourceFormat: importFormat,
        label: importLabel,
        filename: `import.${importFormat.toLowerCase()}`,
        content: importContent,
        previewOnly: false,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setErr(data.error);
      return;
    }
    setMsg(`Schedule Version ${data.versionNo} activated (${data.count} WBS/activity nodes). Previous version preserved!`);
    setImportOpen(false);
    setImportDiff(null);
    await load();
    await refreshDashboard();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Hierarchical WBS &amp; Leaf-Activity Progress</h1>
          <p className="text-sm text-slate-500">
            PRD v1.2 Sections 8–12 — Variable-depth WBS, MSP/P6 schedule versioning, leaf-only daily progress, and automatic parent rollup.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={activeVersionId ?? ""}
            onChange={(e) => load(Number(e.target.value))}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700"
          >
            {versions.map((v) => (
              <option key={v.id} value={v.id}>
                {v.label} ({v.source_format}) {v.is_active ? "· Active" : ""}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => setImportOpen((o) => !o)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white px-3.5 py-2 text-xs font-semibold"
          >
            <Upload className="h-3.5 w-3.5" />
            Import MSP / P6 / CSV Schedule
          </button>
        </div>
      </div>

      {msg && <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-800">{msg}</div>}
      {err && <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-medium text-rose-800">{err}</div>}

      {importOpen && (
        <div className="rounded-xl bg-white border border-slate-200 p-5 shadow-xs space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-bold text-sm text-slate-900">Schedule Conversion Engine (MSP XML / Primavera P6 XER / CSV)</h2>
            <span className="text-[11px] text-slate-500">Preserves previous versions &amp; historical progress</span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <select
              value={importFormat}
              onChange={(e) => setImportFormat(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
            >
              <option value="CSV">Excel / CSV Template</option>
              <option value="MSP XML">Microsoft Project XML</option>
              <option value="Primavera P6 XER">Primavera P6 XER</option>
            </select>
            <input
              value={importLabel}
              onChange={(e) => setImportLabel(e.target.value)}
              placeholder="Schedule Version Label"
              className="md:col-span-2 rounded-lg border border-slate-300 px-3 py-2 text-xs"
            />
          </div>
          <textarea
            rows={5}
            value={importContent}
            onChange={(e) => setImportContent(e.target.value)}
            className="w-full rounded-lg border border-slate-300 p-3 font-mono text-xs"
          />
          {importDiff && (
            <div className="flex flex-wrap items-center gap-4 text-xs bg-blue-50 border border-blue-200 rounded-lg p-3 text-blue-900">
              <span><strong>Schedule Comparison Preview:</strong></span>
              <span className="text-emerald-700 font-semibold">+{importDiff.newCount} New</span>
              <span className="text-blue-700 font-semibold">{importDiff.matchedCount} Matched</span>
              <span className="text-rose-700 font-semibold">{importDiff.deletedCount} Deleted</span>
            </div>
          )}
          <div className="flex gap-2">
            <button type="button" onClick={previewScheduleImport} className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-semibold hover:bg-slate-50">
              Preview &amp; Compare Diff
            </button>
            <button type="button" onClick={confirmScheduleImport} className="px-4 py-2 rounded-lg bg-blue-600 text-white text-xs font-semibold hover:bg-blue-500">
              Create New Schedule Version
            </button>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* WBS Tree Table */}
        <div className="lg:col-span-2 rounded-xl bg-white border border-slate-200 overflow-hidden shadow-xs">
          <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
            <span className="font-semibold text-sm text-slate-900 flex items-center gap-2">
              <GitBranch className="h-4 w-4 text-blue-600" />
              <span>WBS Hierarchy &amp; Automatic Parent Rollup</span>
            </span>
            <span className="text-[11px] text-slate-500">{nodes.length} nodes</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200">
                <tr>
                  <th className="p-3">WBS / Activity</th>
                  <th className="p-3">Type</th>
                  <th className="p-3">Discipline</th>
                  <th className="p-3 text-right">Planned</th>
                  <th className="p-3 text-right">Approved</th>
                  <th className="p-3 text-right">Rollup %</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {nodes.map((n) => {
                  const isGroup = n.node_type === "WBS Group";
                  const indent = (n.hierarchy_level - 1) * 16;
                  return (
                    <tr key={n.id} className={isGroup ? "bg-slate-50/70 font-semibold" : "hover:bg-slate-50"}>
                      <td className="p-3">
                        <div className="flex items-center gap-1.5" style={{ paddingLeft: `${indent}px` }}>
                          {isGroup ? (
                            <button
                              type="button"
                              onClick={() => setCollapsed((c) => ({ ...c, [n.id]: !c[n.id] }))}
                              className="text-slate-500"
                            >
                              {collapsed[n.id] ? <ChevronRight className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                            </button>
                          ) : (
                            <span className="w-3.5" />
                          )}
                          <span className="font-mono text-blue-600">{n.wbs_code}</span>
                          <span className="text-slate-900">{n.node_name}</span>
                        </div>
                      </td>
                      <td className="p-3">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-semibold ${
                            isGroup ? "bg-slate-200 text-slate-700" : "bg-emerald-50 text-emerald-700 border border-emerald-200"
                          }`}
                        >
                          {isGroup ? "WBS Group" : "Leaf Activity"}
                        </span>
                      </td>
                      <td className="p-3 text-slate-600">{n.discipline}</td>
                      <td className="p-3 text-right font-mono">
                        {n.planned_qty > 0 ? `${n.planned_qty} ${n.unit}` : "—"}
                      </td>
                      <td className="p-3 text-right font-mono text-emerald-700">
                        {n.approved_qty > 0 ? `${n.approved_qty} ${n.unit}` : "0"}
                      </td>
                      <td className="p-3 text-right">
                        <div className="inline-flex items-center gap-2">
                          <div className="w-16 h-1.5 bg-slate-200 rounded-full overflow-hidden">
                            <div className="h-full bg-blue-600" style={{ width: `${n.completion_pct}%` }} />
                          </div>
                          <span className="font-bold text-slate-900 w-10 text-right">{n.completion_pct}%</span>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* Leaf-Only Daily Progress Entry */}
        <form onSubmit={submitProgress} className="rounded-xl bg-white border border-slate-200 p-5 shadow-xs space-y-3 h-fit">
          <div className="font-semibold text-sm text-slate-900 flex items-center gap-1.5">
            <Plus className="h-4 w-4 text-emerald-600" />
            <span>Submit Daily Progress (Leaf Only)</span>
          </div>
          <p className="text-[11px] text-slate-500">
            Per PRD Sec 12.1, only leaf-level executable activities appear here. Parent WBS nodes auto-calculate.
          </p>

          <select
            required
            value={progForm.wbsNodeId}
            onChange={(e) => setProgForm({ ...progForm, wbsNodeId: e.target.value })}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
          >
            <option value="">Select Executable Leaf Activity...</option>
            {leafActivities.map((a) => (
              <option key={a.id} value={a.id}>
                {a.wbs_code} — {a.node_name} (Rem: {a.remaining_qty} {a.unit})
              </option>
            ))}
          </select>

          <div className="grid grid-cols-2 gap-2">
            <input
              type="date"
              value={progForm.logDate}
              onChange={(e) => setProgForm({ ...progForm, logDate: e.target.value })}
              className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
            />
            <input
              required
              type="number"
              step="0.01"
              placeholder={selectedLeaf ? `Qty (${selectedLeaf.unit})` : "Daily Qty"}
              value={progForm.dailyQty}
              onChange={(e) => setProgForm({ ...progForm, dailyQty: e.target.value })}
              className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
            />
          </div>

          {overProgressWarning && (
            <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-300 text-[11px] text-amber-900 space-y-1.5">
              <div className="flex items-center gap-1.5 font-bold">
                <AlertTriangle className="h-3.5 w-3.5 text-amber-600" />
                <span>Over-Progress Validation Triggered!</span>
              </div>
              <p>Cumulative quantity exceeds planned ({selectedLeaf?.planned_qty} {selectedLeaf?.unit}).</p>
              <label className="flex items-center gap-1.5 font-medium">
                <input
                  type="checkbox"
                  checked={progForm.adjustmentAuthorized}
                  onChange={(e) => setProgForm({ ...progForm, adjustmentAuthorized: e.target.checked })}
                />
                Flag as Controlled Adjustment
              </label>
            </div>
          )}

          <input
            placeholder="Sub-location / Grid (e.g. Level 5 Grid A1-B4)"
            value={progForm.subLocation}
            onChange={(e) => setProgForm({ ...progForm, subLocation: e.target.value })}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
          />
          <textarea
            rows={2}
            placeholder="Remarks / Evidence reference..."
            value={progForm.remarks}
            onChange={(e) => setProgForm({ ...progForm, remarks: e.target.value })}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
          />
          <button
            type="submit"
            className="w-full rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white py-2 text-xs font-semibold"
          >
            Submit to PM ({user?.role})
          </button>
        </form>
      </div>

      {/* Progress Submissions & PM Approval Table */}
      <div className="rounded-xl bg-white border border-slate-200 overflow-hidden shadow-xs">
        <div className="px-4 py-3 border-b border-slate-200 font-semibold text-sm text-slate-900">
          Daily Progress Submissions &amp; PM Approval Queue
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200">
              <tr>
                <th className="p-3">Date</th>
                <th className="p-3">Activity</th>
                <th className="p-3 text-right">Daily Qty</th>
                <th className="p-3">Submitted By</th>
                <th className="p-3">Status</th>
                <th className="p-3 text-right">PM Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {progressLogs.map((log) => (
                <tr key={log.id} className="hover:bg-slate-50">
                  <td className="p-3 text-slate-600">{log.log_date}</td>
                  <td className="p-3">
                    <span className="font-mono text-blue-600 mr-1.5">{log.wbs_code}</span>
                    <span className="font-medium text-slate-900">{log.node_name}</span>
                  </td>
                  <td className="p-3 text-right font-mono font-semibold">
                    {log.daily_qty} {log.unit}
                  </td>
                  <td className="p-3 text-slate-600">{log.submitted_by}</td>
                  <td className="p-3">
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                        log.approval_status === "Approved"
                          ? "bg-emerald-50 text-emerald-700"
                          : log.approval_status === "Pending Approval"
                          ? "bg-amber-50 text-amber-700"
                          : "bg-rose-50 text-rose-700"
                      }`}
                    >
                      {log.approval_status === "Approved" ? <CheckCircle2 className="h-3 w-3" /> : <Clock className="h-3 w-3" />}
                      {log.approval_status}
                    </span>
                  </td>
                  <td className="p-3 text-right">
                    {log.approval_status === "Pending Approval" && (
                      <div className="inline-flex gap-1.5">
                        <button
                          type="button"
                          onClick={() => reviewProgress(log.id, "Approved")}
                          className="px-2 py-1 rounded bg-emerald-600 text-white text-[11px] font-semibold hover:bg-emerald-500"
                        >
                          Approve
                        </button>
                        <button
                          type="button"
                          onClick={() => reviewProgress(log.id, "Changes Requested")}
                          className="px-2 py-1 rounded bg-amber-500 text-white text-[11px] font-semibold hover:bg-amber-400"
                        >
                          Return
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
