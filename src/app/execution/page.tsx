"use client";

import React from "react";
import {
  ResponsiveContainer,
  ComposedChart,
  Bar,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from "recharts";
import { Download } from "lucide-react";
import { useApp } from "@/components/AppContext";
import { exportRowsToExcel } from "@/components/ExcelTools";

export default function ExecutionDashboardPage() {
  const { dashboard } = useApp();
  const exec = dashboard?.execution;

  if (!exec) {
    return <div className="py-16 text-center text-sm text-slate-500">Loading Schedule &amp; Cost Analytics...</div>;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Schedule &amp; Cost Analytics</h1>
          <p className="text-sm text-slate-500">
            Read-only Earned Value Management (SPI, CPI, EAC), IPC cash flow, and variation exposure.
          </p>
        </div>
        <button
          type="button"
          onClick={() => exportRowsToExcel(exec.milestones ?? [], "approved-milestones.xlsx", "Milestones")}
          className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800"
        >
          <Download className="h-3.5 w-3.5" /> Export Milestones (.xlsx)
        </button>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
        <div className="rounded-xl bg-white border border-slate-200 p-4">
          <div className="text-xs text-slate-500">SPI (Schedule)</div>
          <div className="mt-1 text-2xl font-bold text-slate-900">{exec.spi.toFixed(2)}</div>
        </div>
        <div className="rounded-xl bg-white border border-slate-200 p-4">
          <div className="text-xs text-slate-500">CPI (Cost)</div>
          <div className="mt-1 text-2xl font-bold text-slate-900">{exec.cpi.toFixed(2)}</div>
        </div>
        <div className="rounded-xl bg-white border border-slate-200 p-4">
          <div className="text-xs text-slate-500">Budget at Completion</div>
          <div className="mt-1 text-2xl font-bold text-slate-900">${exec.bac}M</div>
        </div>
        <div className="rounded-xl bg-white border border-slate-200 p-4">
          <div className="text-xs text-slate-500">Estimate at Completion</div>
          <div className="mt-1 text-2xl font-bold text-amber-600">${exec.eac}M</div>
          <div className="text-[11px] text-slate-400">
            {exec.eacVariancePct >= 0 ? "+" : ""}{exec.eacVariancePct}% vs BAC
          </div>
        </div>
        <div className="rounded-xl bg-white border border-slate-200 p-4">
          <div className="text-xs text-slate-500">Certified IPCs</div>
          <div className="mt-1 text-2xl font-bold text-blue-600">${exec.certifiedIpc}M</div>
        </div>
        <div className="rounded-xl bg-white border border-slate-200 p-4">
          <div className="text-xs text-slate-500">Approved Variations</div>
          <div className="mt-1 text-2xl font-bold text-slate-900">${exec.approvedVariationAmount}M</div>
          <div className="text-[11px] text-slate-400">{exec.variationPctOfBac}% of BAC</div>
        </div>
      </div>

      {/* Cash Flow & EVM Chart */}
      <div className="rounded-xl bg-white border border-slate-200 p-5">
        <h2 className="text-base font-semibold text-slate-900 mb-3">Cumulative Cost &amp; Earned Value Progression ($M)</h2>
        <div className="h-72">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={exec.sCurve}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="month" tick={{ fontSize: 12 }} />
              <YAxis tick={{ fontSize: 12 }} />
              <Tooltip formatter={(value: number) => `$${value}M`} />
              <Legend />
              <Bar dataKey="actual" name="Actual Paid (AC)" fill="#94a3b8" radius={[4, 4, 0, 0]} />
              <Line type="monotone" dataKey="planned" name="Planned Value (PV)" stroke="#0f172a" strokeWidth={2} />
              <Line type="monotone" dataKey="earned" name="Earned Value (EV)" stroke="#2563eb" strokeWidth={2.5} />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* WBS Milestones & Change Orders Read-Only Tables */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-xl bg-white border border-slate-200 p-5">
          <h2 className="text-base font-semibold text-slate-900 mb-3">
            Approved WBS Milestones ({(exec.milestones ?? []).length})
          </h2>
          <div className="overflow-x-auto max-h-80 overflow-y-auto">
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 text-slate-500 uppercase">
                <tr>
                  <th className="py-2 pr-3">Milestone</th>
                  <th className="py-2 px-2">Building</th>
                  <th className="py-2 px-2">Forecast</th>
                  <th className="py-2 px-2">Progress</th>
                  <th className="py-2 pl-2">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(exec.milestones ?? []).map((m: Record<string, unknown>) => (
                  <tr key={String(m.id)}>
                    <td className="py-2.5 pr-3 font-medium text-slate-900">{String(m.milestone_name)}</td>
                    <td className="py-2.5 px-2">{String(m.building)}</td>
                    <td className="py-2.5 px-2">{String(m.forecast_date)}</td>
                    <td className="py-2.5 px-2">{String(m.actual_pct)}%</td>
                    <td className="py-2.5 pl-2">
                      <span
                        className={`px-2 py-0.5 rounded-full font-medium ${
                          m.status === "Completed"
                            ? "bg-emerald-50 text-emerald-700"
                            : m.status === "Delayed"
                            ? "bg-rose-50 text-rose-700"
                            : "bg-blue-50 text-blue-700"
                        }`}
                      >
                        {String(m.status)}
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
            Approved Change Orders / Variations ({(exec.changeOrders ?? []).length})
          </h2>
          <div className="overflow-x-auto max-h-80 overflow-y-auto">
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 text-slate-500 uppercase">
                <tr>
                  <th className="py-2 pr-3">CO #</th>
                  <th className="py-2 px-2">Title</th>
                  <th className="py-2 px-2">Building</th>
                  <th className="py-2 px-2">Amount</th>
                  <th className="py-2 pl-2">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(exec.changeOrders ?? []).map((c: Record<string, unknown>) => (
                  <tr key={String(c.id)}>
                    <td className="py-2.5 pr-3 font-mono font-medium">{String(c.co_number)}</td>
                    <td className="py-2.5 px-2 font-medium text-slate-900">{String(c.title)}</td>
                    <td className="py-2.5 px-2">{String(c.building)}</td>
                    <td className="py-2.5 px-2 font-semibold">${Number(c.amount).toFixed(2)}M</td>
                    <td className="py-2.5 pl-2">
                      <span
                        className={`px-2 py-0.5 rounded-full font-medium ${
                          c.status === "Approved" ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700"
                        }`}
                      >
                        {String(c.status)}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Cost & IPC Breakdown Table */}
      <div className="rounded-xl bg-white border border-slate-200 p-5">
        <h2 className="text-base font-semibold text-slate-900 mb-3">
          Approved Cost Packages &amp; Cash Flow ({(exec.costItems ?? []).length})
        </h2>
        <div className="overflow-x-auto max-h-72 overflow-y-auto">
          <table className="w-full text-left text-xs">
            <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 text-slate-500 uppercase">
              <tr>
                <th className="py-2 pr-3">Month</th>
                <th className="py-2 px-2">Cost Code</th>
                <th className="py-2 px-2">Building</th>
                <th className="py-2 px-2">Category</th>
                <th className="py-2 px-2">BAC</th>
                <th className="py-2 px-2">IPC Certified</th>
                <th className="py-2 px-2">Actual Paid</th>
                <th className="py-2 pl-2">Earned Value</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(exec.costItems ?? []).map((c: Record<string, unknown>) => (
                <tr key={String(c.id)}>
                  <td className="py-2.5 pr-3 font-mono">{String(c.month_label)}</td>
                  <td className="py-2.5 px-2 font-semibold text-slate-900">{String(c.cost_code)}</td>
                  <td className="py-2.5 px-2">{String(c.building)}</td>
                  <td className="py-2.5 px-2">{String(c.category)}</td>
                  <td className="py-2.5 px-2">${Number(c.budget_bac).toFixed(2)}M</td>
                  <td className="py-2.5 px-2">${Number(c.certified_ipc).toFixed(2)}M</td>
                  <td className="py-2.5 px-2">${Number(c.actual_paid).toFixed(2)}M</td>
                  <td className="py-2.5 pl-2 font-semibold text-blue-700">${Number(c.earned_value).toFixed(2)}M</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
