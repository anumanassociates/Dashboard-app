"use client";

import React from "react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from "recharts";
import { Download } from "lucide-react";
import { useApp } from "@/components/AppContext";
import { exportRowsToExcel } from "@/components/ExcelTools";

export default function SiteAnalyticsDashboardPage() {
  const { dashboard } = useApp();
  const site = dashboard?.site;

  if (!site) {
    return <div className="py-16 text-center text-sm text-slate-500">Loading QA/QC, HSE &amp; Site Analytics...</div>;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">QA/QC, Safety (HSE) &amp; Workforce Analytics</h1>
          <p className="text-sm text-slate-500">
            Read-only site execution telemetry compiled from PM-approved HSE shift logs, QA/QC NCRs, WIR inspections, and daily manpower logs.
          </p>
        </div>
        <button
          type="button"
          onClick={() => exportRowsToExcel(site.hseLogs ?? [], "approved-hse-logs.xlsx", "HSE Logs")}
          className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800"
        >
          <Download className="h-3.5 w-3.5" /> Export HSE (.xlsx)
        </button>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
        <div className="rounded-xl bg-white border border-slate-200 p-4">
          <div className="text-xs text-slate-500">LTIFR</div>
          <div className="mt-1 text-2xl font-bold text-emerald-600">{site.ltifr.toFixed(2)}</div>
          <div className="text-[11px] text-slate-400">{(site.totalManHours / 1000).toFixed(1)}k safe hrs</div>
        </div>
        <div className="rounded-xl bg-white border border-slate-200 p-4">
          <div className="text-xs text-slate-500">HSE Obs Closure</div>
          <div className="mt-1 text-2xl font-bold text-slate-900">{site.hseObsClosurePct}%</div>
          <div className="text-[11px] text-slate-400">PTW compliance {site.permitComplianceAvg}%</div>
        </div>
        <div className="rounded-xl bg-white border border-slate-200 p-4">
          <div className="text-xs text-slate-500">Open NCRs</div>
          <div className="mt-1 text-2xl font-bold text-rose-600">{site.openNcrCount}</div>
          <div className="text-[11px] text-slate-400">Rework ${site.totalReworkCost}M</div>
        </div>
        <div className="rounded-xl bg-white border border-slate-200 p-4">
          <div className="text-xs text-slate-500">1st-Pass WIR</div>
          <div className="mt-1 text-2xl font-bold text-blue-600">{site.firstPassWirPct}%</div>
          <div className="text-[11px] text-slate-400">Snags closed {site.snagClosurePct}%</div>
        </div>
        <div className="rounded-xl bg-white border border-slate-200 p-4">
          <div className="text-xs text-slate-500">Manpower Mobilized</div>
          <div className="mt-1 text-2xl font-bold text-slate-900">{site.manpowerFulfillmentPct}%</div>
        </div>
        <div className="rounded-xl bg-white border border-slate-200 p-4">
          <div className="text-xs text-slate-500">Equipment Uptime</div>
          <div className="mt-1 text-2xl font-bold text-slate-900">{site.equipmentUptimeAvg}%</div>
        </div>
      </div>

      {/* Manpower Chart */}
      <div className="rounded-xl bg-white border border-slate-200 p-5">
        <h2 className="text-base font-semibold text-slate-900 mb-3">Planned vs Actual Site Manpower (Approved Logs)</h2>
        <div className="h-72">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={site.manpowerSeries}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="date" tick={{ fontSize: 12 }} />
              <YAxis tick={{ fontSize: 12 }} />
              <Tooltip />
              <Legend />
              <Bar dataKey="planned" name="Planned Manpower" fill="#94a3b8" radius={[4, 4, 0, 0]} />
              <Bar dataKey="actual" name="Actual Manpower" fill="#2563eb" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* RFI / WIR Lifecycle Analytics (Read-Only IMS Summary) */}
      {site.rfiSummary && (
        <div className="rounded-xl bg-white border border-slate-200 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                RFI / WIR Lifecycle Bottlenecks &amp; Status ({(site.rfiRequests ?? []).length})
              </h2>
              <p className="text-xs text-slate-500">
                Live work-portion release tracking across Internal QA/QC, Consultant approvals, Hold Points &amp; Observations.
              </p>
            </div>
            <div className="flex flex-wrap gap-2 text-xs">
              <span className="px-2.5 py-1 rounded-full bg-blue-50 text-blue-700 font-semibold">
                Portions Released: {site.rfiSummary.releasedPortions}/{site.rfiSummary.totalPortions} ({site.rfiSummary.portionPassRatePct}% Internal Pass)
              </span>
              <span className="px-2.5 py-1 rounded-full bg-indigo-50 text-indigo-700 font-semibold">
                Consultant Eligible: {site.rfiSummary.consultantEligibleCount} Portions
              </span>
              <span className="px-2.5 py-1 rounded-full bg-rose-50 text-rose-700 font-semibold">
                Open Obs: {site.rfiSummary.openObservationsCount} · Hold Points: {site.rfiSummary.holdPointsPending}
              </span>
            </div>
          </div>

          <div className="overflow-x-auto max-h-72 overflow-y-auto">
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 text-slate-500 uppercase">
                <tr>
                  <th className="py-2 pr-3">RFI #</th>
                  <th className="py-2 px-2">Building / Location</th>
                  <th className="py-2 px-2">Discipline / Activity</th>
                  <th className="py-2 px-2">Cycle</th>
                  <th className="py-2 px-2">Portions</th>
                  <th className="py-2 px-2">Hold Point</th>
                  <th className="py-2 pl-2">Aggregate Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(site.rfiRequests ?? []).map((r: Record<string, unknown>) => (
                  <tr key={String(r.id)}>
                    <td className="py-2.5 pr-3 font-mono font-semibold text-slate-900">
                      {String(r.request_number || `Draft #${r.id}`)}
                    </td>
                    <td className="py-2.5 px-2">{String(r.building)} · {String(r.floor_level)}</td>
                    <td className="py-2.5 px-2">{String(r.discipline)} — {String(r.activity)}</td>
                    <td className="py-2.5 px-2 font-mono">C{String(r.current_cycle)}</td>
                    <td className="py-2.5 px-2 font-medium">{String(r.released_count)}/{String(r.portion_count)} Released</td>
                    <td className="py-2.5 px-2">{Number(r.is_hold_point) === 1 ? String(r.hold_point_status) : "—"}</td>
                    <td className="py-2.5 pl-2 font-semibold">{String(r.aggregate_status)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Approved HSE Safety Logs & Approved WIR Inspections */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-xl bg-white border border-slate-200 p-5">
          <h2 className="text-base font-semibold text-slate-900 mb-3">
            Approved HSE Safety Shift Logs ({(site.hseLogs ?? []).length})
          </h2>
          <div className="overflow-x-auto max-h-80 overflow-y-auto">
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 text-slate-500 uppercase">
                <tr>
                  <th className="py-2 pr-3">Date</th>
                  <th className="py-2 px-2">Building</th>
                  <th className="py-2 px-2">Safe Hrs</th>
                  <th className="py-2 px-2">LTI / Near Miss</th>
                  <th className="py-2 px-2">Obs Closed</th>
                  <th className="py-2 pl-2">PTW %</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(site.hseLogs ?? []).map((h: Record<string, unknown>) => (
                  <tr key={String(h.id)}>
                    <td className="py-2.5 pr-3 font-mono">{String(h.log_date)}</td>
                    <td className="py-2.5 px-2 font-medium text-slate-900">{String(h.building)}</td>
                    <td className="py-2.5 px-2">{Number(h.man_hours).toLocaleString()}</td>
                    <td className="py-2.5 px-2">{String(h.lti_count)} / {String(h.near_misses)}</td>
                    <td className="py-2.5 px-2">{String(h.unsafe_acts_closed)} / {String(h.unsafe_acts_raised)}</td>
                    <td className="py-2.5 pl-2 font-medium text-emerald-700">{String(h.permit_compliance_pct)}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="rounded-xl bg-white border border-slate-200 p-5">
          <h2 className="text-base font-semibold text-slate-900 mb-3">
            Approved WIR &amp; Snag Inspections ({(site.inspections ?? []).length})
          </h2>
          <div className="overflow-x-auto max-h-80 overflow-y-auto">
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 text-slate-500 uppercase">
                <tr>
                  <th className="py-2 pr-3">Date</th>
                  <th className="py-2 px-2">Building / Discipline</th>
                  <th className="py-2 px-2">1st-Pass WIR</th>
                  <th className="py-2 pl-2">Snags Closed</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(site.inspections ?? []).map((i: Record<string, unknown>) => (
                  <tr key={String(i.id)}>
                    <td className="py-2.5 pr-3 font-mono">{String(i.inspection_date)}</td>
                    <td className="py-2.5 px-2 font-medium text-slate-900">{String(i.building)} · {String(i.discipline)}</td>
                    <td className="py-2.5 px-2">{String(i.first_pass_approved)} / {String(i.total_inspections)}</td>
                    <td className="py-2.5 pl-2">{String(i.snags_closed)} / {String(i.snags_raised)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Approved NCRs & Daily Site Logs */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-xl bg-white border border-slate-200 p-5">
          <h2 className="text-base font-semibold text-slate-900 mb-3">
            Approved Non-Conformance Reports (NCRs) ({(site.ncrs ?? []).length})
          </h2>
          <div className="overflow-x-auto max-h-80 overflow-y-auto">
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 text-slate-500 uppercase">
                <tr>
                  <th className="py-2 pr-3">NCR No</th>
                  <th className="py-2 px-2">Title</th>
                  <th className="py-2 px-2">Building</th>
                  <th className="py-2 px-2">Severity</th>
                  <th className="py-2 pl-2">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(site.ncrs ?? []).map((n: Record<string, unknown>) => (
                  <tr key={String(n.id)}>
                    <td className="py-2.5 pr-3 font-mono font-medium">{String(n.ncr_no)}</td>
                    <td className="py-2.5 px-2 text-slate-900">{String(n.title)}</td>
                    <td className="py-2.5 px-2">{String(n.building)}</td>
                    <td className="py-2.5 px-2">{String(n.severity)}</td>
                    <td className="py-2.5 pl-2">
                      <span
                        className={`px-2 py-0.5 rounded-full font-medium ${
                          n.status === "Closed" ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-700"
                        }`}
                      >
                        {String(n.status)}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="rounded-xl bg-white border border-slate-200 p-5">
          <h2 className="text-base font-semibold text-slate-900 mb-3">
            Approved Daily Site Logs ({(site.dailyLogs ?? []).length})
          </h2>
          <div className="overflow-x-auto max-h-80 overflow-y-auto">
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 text-slate-500 uppercase">
                <tr>
                  <th className="py-2 pr-3">Date</th>
                  <th className="py-2 px-2">Building / Trade</th>
                  <th className="py-2 px-2">Manpower</th>
                  <th className="py-2 pl-2">Summary</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(site.dailyLogs ?? []).map((l: Record<string, unknown>) => (
                  <tr key={String(l.id)}>
                    <td className="py-2.5 pr-3 font-mono">{String(l.log_date)}</td>
                    <td className="py-2.5 px-2">
                      <div className="font-medium text-slate-900">{String(l.building)}</div>
                      <div className="text-slate-500">{String(l.trade)}</div>
                    </td>
                    <td className="py-2.5 px-2 font-medium">
                      {String(l.actual_manpower)} / {String(l.planned_manpower)}
                    </td>
                    <td className="py-2.5 pl-2 text-slate-600">{String(l.work_summary ?? "—")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
