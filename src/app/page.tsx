"use client";

import React from "react";
import Link from "next/link";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from "recharts";
import { AlertTriangle, ArrowUpRight, CheckCircle2, Clock } from "lucide-react";
import { useApp } from "@/components/AppContext";

function ragClasses(rag: string) {
  if (rag === "Green") return "bg-emerald-50 text-emerald-700 border-emerald-200";
  if (rag === "Amber") return "bg-amber-50 text-amber-700 border-amber-200";
  return "bg-rose-50 text-rose-700 border-rose-200";
}

function ragDot(rag: string) {
  if (rag === "Green") return "bg-emerald-500";
  if (rag === "Amber") return "bg-amber-500";
  return "bg-rose-500";
}

export default function CxoCommandCenterPage() {
  const { dashboard, loading } = useApp();

  if (loading && !dashboard) {
    return <div className="py-16 text-center text-sm text-slate-500">Loading CXO Command Center...</div>;
  }

  const healthCards = dashboard?.healthCards ?? [];
  const scorecard = dashboard?.buildingScorecard ?? [];
  const risks = dashboard?.executiveRisks ?? [];
  const sCurve = dashboard?.execution?.sCurve ?? [];
  const lookahead = dashboard?.design?.byLookupBucket ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">CXO Portfolio Command Center</h1>
          <p className="text-sm text-slate-500">
            Cross-domain executive health synthesized exclusively from PM-approved site, cost, design, QA/QC, and HSE records.
          </p>
        </div>
        {dashboard?.pendingApprovalsCount > 0 && (
          <Link
            href="/input"
            className="inline-flex items-center gap-2 rounded-lg bg-amber-50 border border-amber-200 px-3.5 py-2 text-xs font-medium text-amber-800 hover:bg-amber-100"
          >
            <Clock className="h-3.5 w-3.5" />
            <span>{dashboard.pendingApprovalsCount} submission(s) awaiting PM approval in Input Option</span>
          </Link>
        )}
      </div>

      {/* 6 Domain Health Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {healthCards.map((card: { key: string; label: string; value: string; subtext: string; rag: string; href: string }) => (
          <Link
            key={card.key}
            href={card.href}
            className="group rounded-xl bg-white border border-slate-200 p-5 shadow-xs hover:border-blue-300 hover:shadow-sm transition"
          >
            <div className="flex items-start justify-between gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">{card.label}</span>
              <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${ragClasses(card.rag)}`}>
                <span className={`h-1.5 w-1.5 rounded-full ${ragDot(card.rag)}`} />
                {card.rag}
              </span>
            </div>
            <div className="mt-3 flex items-baseline justify-between">
              <div className="text-3xl font-bold text-slate-900">{card.value}</div>
              <ArrowUpRight className="h-4 w-4 text-slate-400 group-hover:text-blue-600 transition" />
            </div>
            <div className="mt-1 text-xs text-slate-500">{card.subtext}</div>
          </Link>
        ))}
      </div>

      {/* PRD v1.2 Activity, PTW & Workforce KPI Strip */}
      {dashboard?.v12 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <Link href="/wbs" className="rounded-xl bg-slate-900 text-white p-4 shadow-xs hover:bg-slate-800 transition">
            <div className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold">WBS Leaf Rollup Progress</div>
            <div className="text-2xl font-bold mt-1">{dashboard.v12.wbsOverallPct}%</div>
            <div className="text-xs text-slate-300 mt-1">
              {dashboard.v12.completedWbsCount}/{dashboard.v12.totalLeafActivities} activities · {dashboard.v12.delayedWbsCount} delayed
            </div>
          </Link>
          <Link href="/forms" className="rounded-xl bg-white border border-slate-200 p-4 shadow-xs hover:border-blue-300 transition">
            <div className="text-[11px] uppercase tracking-wider text-slate-500 font-semibold">Active Safety Permits (PTW)</div>
            <div className="text-2xl font-bold text-slate-900 mt-1">{dashboard.v12.activePermitsCount}</div>
            <div className="text-xs text-slate-500 mt-1">
              {dashboard.v12.pendingPermitsCount} pending Safety Head approval
            </div>
          </Link>
          <Link href="/forms" className="rounded-xl bg-white border border-slate-200 p-4 shadow-xs hover:border-blue-300 transition">
            <div className="text-[11px] uppercase tracking-wider text-slate-500 font-semibold">Dynamic Form Submissions</div>
            <div className="text-2xl font-bold text-slate-900 mt-1">{dashboard.v12.approvedFormsCount}</div>
            <div className="text-xs text-slate-500 mt-1">
              {dashboard.v12.pendingFormsCount} awaiting role-based sign-off
            </div>
          </Link>
          <Link href="/company" className="rounded-xl bg-white border border-slate-200 p-4 shadow-xs hover:border-blue-300 transition">
            <div className="text-[11px] uppercase tracking-wider text-slate-500 font-semibold">Company Staff &amp; Alerts</div>
            <div className="text-2xl font-bold text-slate-900 mt-1">{dashboard.v12.totalCompanyEmployees}</div>
            <div className="text-xs text-slate-500 mt-1">
              {dashboard.v12.overProgressCount > 0 ? `${dashboard.v12.overProgressCount} over-progress flags` : "No over-progress alerts"}
            </div>
          </Link>
        </div>
      )}

      {/* Charts Row: Cost vs EV S-Curve + Design Schedule Lookahead */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-xl bg-white border border-slate-200 p-5 shadow-xs">
          <div className="mb-4">
            <h2 className="text-base font-semibold text-slate-900">Cost vs Earned Value S-Curve ($M)</h2>
            <p className="text-xs text-slate-500">Cumulative planned baseline, earned value, and actual cost paid</p>
          </div>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={sCurve}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="month" tick={{ fontSize: 12 }} />
                <YAxis tick={{ fontSize: 12 }} />
                <Tooltip formatter={(value: number) => `$${value}M`} />
                <Legend />
                <Area type="monotone" dataKey="planned" name="Planned (PV)" stroke="#64748b" fill="#cbd5e1" fillOpacity={0.35} />
                <Area type="monotone" dataKey="earned" name="Earned (EV)" stroke="#2563eb" fill="#3b82f6" fillOpacity={0.25} />
                <Area type="monotone" dataKey="actual" name="Actual (AC)" stroke="#f59e0b" fill="#fbbf24" fillOpacity={0.18} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-xl bg-white border border-slate-200 p-5 shadow-xs">
          <div className="mb-4">
            <h2 className="text-base font-semibold text-slate-900">Design Schedule Lookahead</h2>
            <p className="text-xs text-slate-500">Drawing delivery variance across schedule horizon buckets</p>
          </div>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={lookahead}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="bucket" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 12 }} />
                <Tooltip />
                <Bar dataKey="count" name="Drawings" fill="#2563eb" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Building Health Scorecard & Executive Risks */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 rounded-xl bg-white border border-slate-200 p-5 shadow-xs">
          <h2 className="text-base font-semibold text-slate-900 mb-3">Building / Zone Health Scorecard</h2>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 text-xs uppercase text-slate-500">
                <tr>
                  <th className="py-2.5 pr-4">Building / Zone</th>
                  <th className="py-2.5 px-3">SPI</th>
                  <th className="py-2.5 px-3">CPI</th>
                  <th className="py-2.5 px-3">Design Rel %</th>
                  <th className="py-2.5 px-3">Open NCRs</th>
                  <th className="py-2.5 px-3">HSE Obs %</th>
                  <th className="py-2.5 pl-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {scorecard.map(
                  (row: {
                    building: string;
                    spi: number;
                    cpi: number;
                    designReleasePct: number;
                    openNcrs: number;
                    hseClosurePct: number;
                    rag: string;
                  }) => (
                    <tr key={row.building} className="hover:bg-slate-50">
                      <td className="py-3 pr-4 font-medium text-slate-900">{row.building}</td>
                      <td className="py-3 px-3">{row.spi.toFixed(2)}</td>
                      <td className="py-3 px-3">{row.cpi.toFixed(2)}</td>
                      <td className="py-3 px-3">{row.designReleasePct}%</td>
                      <td className="py-3 px-3">{row.openNcrs}</td>
                      <td className="py-3 px-3">{row.hseClosurePct}%</td>
                      <td className="py-3 pl-3">
                        <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-medium ${ragClasses(row.rag)}`}>
                          {row.rag}
                        </span>
                      </td>
                    </tr>
                  )
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="rounded-xl bg-white border border-slate-200 p-5 shadow-xs">
          <h2 className="text-base font-semibold text-slate-900 mb-3">Top Executive Risks</h2>
          <div className="space-y-3">
            {risks.length === 0 ? (
              <div className="flex items-center gap-2 text-sm text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg p-3">
                <CheckCircle2 className="h-4 w-4" />
                <span>No critical cross-domain risks flagged.</span>
              </div>
            ) : (
              risks.map((risk: { id: string; severity: string; domain: string; title: string; impact: string }) => (
                <div key={risk.id} className="rounded-lg border border-slate-200 p-3 bg-slate-50/70">
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">{risk.domain}</span>
                    <span
                      className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full ${
                        risk.severity === "High" ? "bg-rose-100 text-rose-700" : "bg-amber-100 text-amber-800"
                      }`}
                    >
                      <AlertTriangle className="h-3 w-3" />
                      {risk.severity}
                    </span>
                  </div>
                  <div className="text-sm font-medium text-slate-900">{risk.title}</div>
                  <div className="text-xs text-slate-500 mt-0.5">{risk.impact}</div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
