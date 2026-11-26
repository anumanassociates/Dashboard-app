"use client";

import React, { useMemo, useState } from "react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from "recharts";
import { Download, ExternalLink, Search } from "lucide-react";
import { useApp } from "@/components/AppContext";
import { exportRowsToExcel } from "@/components/ExcelTools";
import type { ComputedDrawing } from "@/lib/kpis";

const STATUS_COLORS: Record<string, string> = {
  Received: "#10b981",
  Commented: "#3b82f6",
  Pending: "#f59e0b",
};

const TYPE_COLORS = ["#2563eb", "#0ea5e9", "#10b981", "#8b5cf6", "#f59e0b", "#64748b"];

export default function DesignDashboardPage() {
  const { dashboard, filters, setFilters } = useApp();
  const [search, setSearch] = useState("");

  const design = dashboard?.design;
  const drawings: ComputedDrawing[] = design?.drawings ?? [];

  const visibleDrawings = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return drawings;
    return drawings.filter(
      (d) =>
        d.title.toLowerCase().includes(q) ||
        (d.sheetNo && d.sheetNo.toLowerCase().includes(q)) ||
        d.discipline.toLowerCase().includes(q) ||
        d.location.toLowerCase().includes(q)
    );
  }, [drawings, search]);

  const handleExportExcel = () => {
    const rows = visibleDrawings.map((d) => ({
      sheet_no: d.sheetNo ?? "",
      title: d.title,
      discipline: d.discipline,
      location: d.location,
      category: d.category,
      level: d.level,
      drawing_type: d.drawingType,
      status: d.status,
      current_rev: d.currentRev ?? "",
      expected_date: d.expectedDate ?? "",
      latest_submitted_date: d.latestSubmittedDate ?? "",
      delay_days: d.delayDays ?? "",
      remark: d.currentRemark ?? "",
    }));
    exportRowsToExcel(rows, "approved-drawing-register.xlsx", "Drawings");
  };

  if (!design) {
    return <div className="py-16 text-center text-sm text-slate-500">Loading Design &amp; Drawing Analytics...</div>;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Design &amp; Drawing Analytics</h1>
          <p className="text-sm text-slate-500">
            Read-only PBIX-aligned engineering deliverable KPIs, LookUp horizon filter, and searchable register.
          </p>
        </div>
        <button
          type="button"
          onClick={handleExportExcel}
          className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800"
        >
          <Download className="h-3.5 w-3.5" />
          Export Excel ({visibleDrawings.length})
        </button>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
        <div className="rounded-xl bg-white border border-slate-200 p-4">
          <div className="text-xs text-slate-500">Total Drawings</div>
          <div className="mt-1 text-2xl font-bold text-slate-900">{design.totalDrawings}</div>
        </div>
        <div className="rounded-xl bg-white border border-slate-200 p-4">
          <div className="text-xs text-slate-500">Received</div>
          <div className="mt-1 text-2xl font-bold text-emerald-600">{design.receivedCount}</div>
        </div>
        <div className="rounded-xl bg-white border border-slate-200 p-4">
          <div className="text-xs text-slate-500">Commented</div>
          <div className="mt-1 text-2xl font-bold text-blue-600">{design.commentedCount}</div>
        </div>
        <div className="rounded-xl bg-white border border-slate-200 p-4">
          <div className="text-xs text-slate-500">Pending</div>
          <div className="mt-1 text-2xl font-bold text-amber-600">{design.pendingCount}</div>
        </div>
        <div className="rounded-xl bg-white border border-slate-200 p-4">
          <div className="text-xs text-slate-500">GFC Release %</div>
          <div className="mt-1 text-2xl font-bold text-slate-900">{design.gfcReleasePct}%</div>
        </div>
        <div className="rounded-xl bg-white border border-slate-200 p-4">
          <div className="text-xs text-slate-500">Delay (Min / Avg / Max)</div>
          <div className="mt-1 text-lg font-bold text-slate-900">
            {design.delayMin} / {design.delayAvg} / {design.delayMax}d
          </div>
          <div className="text-[11px] text-slate-400">Rework rate: {design.reworkRatePct}%</div>
        </div>
      </div>

      {/* Horizontal LookUp Filter Pills */}
      <div className="rounded-xl bg-white border border-slate-200 p-4">
        <div className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2.5">
          LookUp Filter Horizon
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setFilters((f) => ({ ...f, lookupBucket: "ALL" }))}
            className={`px-3 py-1.5 rounded-full text-xs font-medium border transition ${
              filters.lookupBucket === "ALL"
                ? "bg-slate-900 text-white border-slate-900"
                : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
            }`}
          >
            All Buckets
          </button>
          {(design.byLookupBucket ?? []).map((b: { bucket: string; count: number }) => (
            <button
              key={b.bucket}
              type="button"
              onClick={() => setFilters((f) => ({ ...f, lookupBucket: f.lookupBucket === b.bucket ? "ALL" : b.bucket }))}
              className={`px-3 py-1.5 rounded-full text-xs font-medium border transition ${
                filters.lookupBucket === b.bucket
                  ? "bg-blue-600 text-white border-blue-600"
                  : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
              }`}
            >
              {b.bucket} ({b.count})
            </button>
          ))}
        </div>
      </div>

      {/* Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="rounded-xl bg-white border border-slate-200 p-5">
          <h2 className="text-sm font-semibold text-slate-900 mb-3">DWG Status Mix</h2>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={design.byStatus} dataKey="value" nameKey="name" innerRadius={50} outerRadius={85} paddingAngle={3}>
                  {(design.byStatus ?? []).map((entry: { name: string }) => (
                    <Cell key={entry.name} fill={STATUS_COLORS[entry.name] ?? "#94a3b8"} />
                  ))}
                </Pie>
                <Tooltip />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-xl bg-white border border-slate-200 p-5">
          <h2 className="text-sm font-semibold text-slate-900 mb-3">DWG Type Distribution</h2>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={design.byType} dataKey="value" nameKey="name" outerRadius={85}>
                  {(design.byType ?? []).map((entry: { name: string }, i: number) => (
                    <Cell key={entry.name} fill={TYPE_COLORS[i % TYPE_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-xl bg-white border border-slate-200 p-5">
          <h2 className="text-sm font-semibold text-slate-900 mb-3">Schedule Variance Buckets</h2>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={design.byLookupBucket}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="bucket" tick={{ fontSize: 10 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="count" name="Drawings" fill="#2563eb" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Discipline Bottleneck Matrix */}
      <div className="rounded-xl bg-white border border-slate-200 p-5">
        <h2 className="text-base font-semibold text-slate-900 mb-3">Discipline Bottleneck Matrix</h2>
        <div className="h-72">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={design.byDiscipline}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="discipline" tick={{ fontSize: 12 }} />
              <YAxis tick={{ fontSize: 12 }} />
              <Tooltip />
              <Legend />
              <Bar dataKey="received" name="Received" stackId="a" fill="#10b981" />
              <Bar dataKey="commented" name="Commented" stackId="a" fill="#3b82f6" />
              <Bar dataKey="pending" name="Pending" stackId="a" fill="#f59e0b" />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Searchable Read-Only Approved Drawing Register */}
      <div className="rounded-xl bg-white border border-slate-200 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <h2 className="text-base font-semibold text-slate-900">Approved Drawing Register ({visibleDrawings.length})</h2>
          <div className="relative w-72">
            <Search className="h-4 w-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search title, sheet no, discipline..."
              className="w-full rounded-lg border border-slate-300 pl-9 pr-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
        </div>
        <div className="overflow-x-auto max-h-[460px] overflow-y-auto">
          <table className="w-full text-left text-xs">
            <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 text-slate-500 uppercase">
              <tr>
                <th className="py-2.5 px-3">Sheet No</th>
                <th className="py-2.5 px-3">Title</th>
                <th className="py-2.5 px-3">Discipline</th>
                <th className="py-2.5 px-3">Building</th>
                <th className="py-2.5 px-3">Level</th>
                <th className="py-2.5 px-3">Type</th>
                <th className="py-2.5 px-3">Rev</th>
                <th className="py-2.5 px-3">Status</th>
                <th className="py-2.5 px-3">Delay</th>
                <th className="py-2.5 px-3">Link</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {visibleDrawings.map((d) => (
                <tr key={d.id} className="hover:bg-slate-50">
                  <td className="py-2.5 px-3 font-mono text-slate-600">{d.sheetNo ?? "—"}</td>
                  <td className="py-2.5 px-3 font-medium text-slate-900 max-w-xs truncate" title={d.title}>
                    {d.title}
                  </td>
                  <td className="py-2.5 px-3">{d.discipline}</td>
                  <td className="py-2.5 px-3">{d.location}</td>
                  <td className="py-2.5 px-3">{d.level}</td>
                  <td className="py-2.5 px-3">{d.drawingType}</td>
                  <td className="py-2.5 px-3 font-semibold">{d.currentRev ?? "—"}</td>
                  <td className="py-2.5 px-3">
                    <span
                      className={`px-2 py-0.5 rounded-full font-medium ${
                        d.status === "Received"
                          ? "bg-emerald-50 text-emerald-700"
                          : d.status === "Commented"
                          ? "bg-blue-50 text-blue-700"
                          : "bg-amber-50 text-amber-700"
                      }`}
                    >
                      {d.status}
                    </span>
                  </td>
                  <td className="py-2.5 px-3">{d.delayDays !== null ? `${d.delayDays}d` : "—"}</td>
                  <td className="py-2.5 px-3">
                    {d.link ? (
                      <a href={d.link} target="_blank" rel="noreferrer" className="text-blue-600 hover:underline inline-flex items-center gap-1">
                        Open <ExternalLink className="h-3 w-3" />
                      </a>
                    ) : (
                      "—"
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Approved Revisions Log */}
      <div className="rounded-xl bg-white border border-slate-200 p-5">
        <h2 className="text-base font-semibold text-slate-900 mb-3">
          Approved Drawing Revisions Log ({(design.recentRevisions ?? []).length})
        </h2>
        <div className="overflow-x-auto max-h-72 overflow-y-auto">
          <table className="w-full text-left text-xs">
            <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 text-slate-500 uppercase">
              <tr>
                <th className="py-2 px-3">Drawing</th>
                <th className="py-2 px-2">Discipline / Building</th>
                <th className="py-2 px-2">Rev</th>
                <th className="py-2 px-2">Submitted Date</th>
                <th className="py-2 px-2">Remark</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(design.recentRevisions ?? []).map((r: Record<string, unknown>) => (
                <tr key={String(r.id)}>
                  <td className="py-2 px-3 font-medium text-slate-900">{String(r.drawing_title)}</td>
                  <td className="py-2 px-2">{String(r.discipline)} · {String(r.location)}</td>
                  <td className="py-2 px-2 font-mono font-semibold">{String(r.rev_code)}</td>
                  <td className="py-2 px-2 font-mono">{String(r.submitted_date ?? "—")}</td>
                  <td className="py-2 px-2 text-slate-600">{String(r.remark ?? "—")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
