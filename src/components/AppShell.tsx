"use client";

import React, { Suspense } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import {
  LayoutDashboard,
  FileSpreadsheet,
  TrendingUp,
  ShieldCheck,
  ClipboardEdit,
  Settings,
  RefreshCw,
  Lock,
  UserCheck,
  Layers,
  FilePlus2,
  ShieldAlert,
  FileText,
  Building2,
  GitBranch,
  FileCheck2,
} from "lucide-react";
import { useApp } from "./AppContext";
import type { InputTabKey, Role } from "@/lib/auth";

const DASHBOARD_LINKS = [
  { href: "/", label: "CXO Command Center", icon: LayoutDashboard },
  { href: "/design", label: "Design & Drawings", icon: FileSpreadsheet },
  { href: "/execution", label: "Schedule & Cost", icon: TrendingUp },
  { href: "/site", label: "QA/QC, HSE & Site", icon: ShieldCheck },
];

const INPUT_LINKS: { key: InputTabKey; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { key: "design", label: "Design & Drawings", icon: Layers },
  { key: "execution", label: "Schedule & Cost", icon: TrendingUp },
  { key: "daily_log", label: "Daily Site Log", icon: FilePlus2 },
  { key: "quality_safety", label: "Quality & Safety", icon: ShieldCheck },
  { key: "approvals", label: "PM Approvals", icon: ShieldAlert },
];

function SidebarContent({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { user, availableRoles, switchRole, filters, setFilters, dashboard, loading, refreshDashboard } = useApp();

  const isPrd = pathname === "/prd";
  const isInputWorkspace = pathname.startsWith("/input") || pathname.startsWith("/admin");
  const pendingCount = Number(dashboard?.pendingApprovalsCount ?? 0);
  const buildings: string[] = dashboard?.filterOptions?.BUILDING ?? ["AB Building", "CD Building", "EF Building", "Master Plan"];
  const disciplines: string[] = dashboard?.filterOptions?.DISCIPLINE ?? [];

  const allowedInputTabs = user?.allowedInputTabs ?? [];
  const defaultInputTab = allowedInputTabs[0] ?? "design";
  const currentInputTab = (searchParams.get("tab") as InputTabKey | null) ?? defaultInputTab;

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900">
      {/* Left Sidebar: Bifurcated 2-Workspace Navigation */}
      <aside className="w-72 shrink-0 bg-slate-950 text-slate-100 flex flex-col border-r border-slate-800">
        <div className="px-5 py-5 border-b border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-lg bg-blue-600 flex items-center justify-center font-bold text-white shadow-sm">
              SP
            </div>
            <div>
              <div className="font-semibold text-base tracking-tight text-white">SitePulse CXO</div>
              <div className="text-xs text-slate-400">Executive Control &amp; Input Hub</div>
            </div>
          </div>
        </div>

        {/* Two Primary Bifurcated Workspace Tabs */}
        <div className="p-3 space-y-2 border-b border-slate-800">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 px-2">
            Workspaces
          </div>
          <Link
            href="/"
            className={`flex items-center justify-between px-3 py-2.5 rounded-lg text-sm font-medium transition ${
              !isInputWorkspace
                ? "bg-blue-600 text-white shadow-sm"
                : "bg-slate-900/70 text-slate-300 hover:bg-slate-800 hover:text-white"
            }`}
          >
            <span className="flex items-center gap-2.5">
              <LayoutDashboard className="h-4 w-4" />
              <span>1. Dashboard</span>
            </span>
            <span className="text-[10px] uppercase tracking-wide px-1.5 py-0.5 rounded bg-slate-800/80 text-slate-200">
              Read-Only
            </span>
          </Link>

          <Link
            href={`/input?tab=${defaultInputTab}`}
            className={`flex items-center justify-between px-3 py-2.5 rounded-lg text-sm font-medium transition ${
              isInputWorkspace
                ? "bg-emerald-600 text-white shadow-sm"
                : "bg-slate-900/70 text-slate-300 hover:bg-slate-800 hover:text-white"
            }`}
          >
            <span className="flex items-center gap-2.5">
              <ClipboardEdit className="h-4 w-4" />
              <span>2. Input Option</span>
            </span>
            {pendingCount > 0 && (
              <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-amber-400 text-slate-950">
                {pendingCount}
              </span>
            )}
          </Link>
        </div>

        {/* Bifurcated Sub-Navigation Tabs on Left Sidebar */}
        <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
          {!isInputWorkspace ? (
            <>
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 px-2 py-1">
                Dashboard Views
              </div>
              {DASHBOARD_LINKS.map((item) => {
                const Icon = item.icon;
                const active = pathname === item.href;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm transition ${
                      active
                        ? "bg-slate-800 text-white font-medium"
                        : "text-slate-300 hover:bg-slate-900 hover:text-white"
                    }`}
                  >
                    <Icon className="h-4 w-4 text-slate-400" />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
              <div className="mt-4 mx-2 p-3 rounded-lg bg-slate-900 border border-slate-800 text-xs text-slate-400">
                <div className="flex items-center gap-1.5 text-slate-200 font-medium mb-1">
                  <Lock className="h-3.5 w-3.5 text-blue-400" />
                  <span>Approved Data Only</span>
                </div>
                Dashboard KPIs and tables show records approved by the Project Manager.
              </div>
            </>
          ) : (
            <>
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 px-2 py-1">
                Input Categories ({user?.role ?? "CXO"})
              </div>
              {user?.role === "CXO" ? (
                <div className="mx-2 p-3 rounded-lg bg-slate-900 border border-slate-800 text-xs text-slate-400">
                  CXO is Read-Only. Switch role below to <strong className="text-slate-200">PM</strong>,{" "}
                  <strong className="text-slate-200">DESIGN</strong>, or{" "}
                  <strong className="text-slate-200">SITE_ENGINEER</strong> to enter data.
                </div>
              ) : (
                INPUT_LINKS.filter((l) => allowedInputTabs.includes(l.key)).map((item) => {
                  const Icon = item.icon;
                  const active = pathname === "/input" && currentInputTab === item.key;
                  return (
                    <Link
                      key={item.key}
                      href={`/input?tab=${item.key}`}
                      className={`flex items-center justify-between px-3 py-2 rounded-lg text-sm transition ${
                        active
                          ? "bg-slate-800 text-white font-medium"
                          : "text-slate-300 hover:bg-slate-900 hover:text-white"
                      }`}
                    >
                      <span className="flex items-center gap-2.5">
                        <Icon className="h-4 w-4 text-emerald-400" />
                        <span>{item.label}</span>
                      </span>
                      {item.key === "approvals" && pendingCount > 0 && (
                        <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-amber-400 text-slate-950">
                          {pendingCount}
                        </span>
                      )}
                    </Link>
                  );
                })
              )}

              <div className="pt-3 mt-3 border-t border-slate-800/80">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 px-2 py-1">
                  Governance
                </div>
                <Link
                  href="/admin"
                  className={`flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm transition ${
                    pathname === "/admin"
                      ? "bg-slate-800 text-white font-medium"
                      : "text-slate-300 hover:bg-slate-900 hover:text-white"
                  }`}
                >
                  <Settings className="h-4 w-4 text-slate-400" />
                  <span>Lookups &amp; Audit Log</span>
                </Link>
              </div>
            </>
          )}

          <div className="pt-3 mt-3 border-t border-slate-800/80 space-y-1">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 px-2 py-1">
              Platform v1.2 Engines
            </div>
            <Link
              href="/company"
              className={`flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm transition ${
                pathname === "/company"
                  ? "bg-slate-800 text-white font-medium"
                  : "text-slate-300 hover:bg-slate-900 hover:text-white"
              }`}
            >
              <Building2 className="h-4 w-4 text-amber-400" />
              <span>Company &amp; Projects</span>
            </Link>
            <Link
              href="/wbs"
              className={`flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm transition ${
                pathname === "/wbs"
                  ? "bg-slate-800 text-white font-medium"
                  : "text-slate-300 hover:bg-slate-900 hover:text-white"
              }`}
            >
              <GitBranch className="h-4 w-4 text-emerald-400" />
              <span>WBS &amp; Leaf Progress</span>
            </Link>
            <Link
              href="/forms"
              className={`flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm transition ${
                pathname === "/forms"
                  ? "bg-slate-800 text-white font-medium"
                  : "text-slate-300 hover:bg-slate-900 hover:text-white"
              }`}
            >
              <FileCheck2 className="h-4 w-4 text-purple-400" />
              <span>Dynamic Forms &amp; PTW</span>
            </Link>
          </div>

          <div className="pt-3 mt-3 border-t border-slate-800/80">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 px-2 py-1">
              Documentation
            </div>
            <Link
              href="/prd"
              className={`flex items-center justify-between px-3 py-2 rounded-lg text-sm transition ${
                pathname === "/prd"
                  ? "bg-blue-600 text-white font-medium shadow-sm"
                  : "text-slate-300 hover:bg-slate-900 hover:text-white"
              }`}
            >
              <span className="flex items-center gap-2.5">
                <FileText className="h-4 w-4 text-blue-400" />
                <span>Master PRD Spec</span>
              </span>
              <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-blue-900/80 text-blue-300 border border-blue-700/50">
                v2.0
              </span>
            </Link>
          </div>
        </nav>

        {/* Active Role Switcher */}
        <div className="p-4 border-t border-slate-800 bg-slate-900/60">
          <div className="flex items-center gap-2 text-xs text-slate-400 mb-2">
            <UserCheck className="h-3.5 w-3.5 text-emerald-400" />
            <span>Active Session Role</span>
          </div>
          <select
            aria-label="Active Role"
            value={user?.role ?? "CXO"}
            onChange={(e) => switchRole(e.target.value as Role)}
            className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            {availableRoles.map((r) => (
              <option key={r.role} value={r.role}>
                {r.role} — {r.name}
              </option>
            ))}
          </select>
          {user && (
            <div className="mt-2 text-[11px] text-slate-400">
              <span className="text-slate-200 font-medium">{user.title}</span> ·{" "}
              {user.role === "CXO"
                ? "Read-Only Executive"
                : user.role === "PM"
                ? "Full Input & Approval Authority"
                : `${user.allowedInputTabs.length} Input Category(s)`}
            </div>
          )}
        </div>
      </aside>

      {/* Main Content Column */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-20 bg-white/95 backdrop-blur border-b border-slate-200 px-6 py-3 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-xs font-medium text-slate-500 uppercase tracking-wider">
              {isPrd
                ? "System Documentation & Specification"
                : isInputWorkspace
                ? "Input Option Workspace"
                : "CXO Executive Dashboard (Read-Only)"}
            </div>
            <div className="text-sm font-semibold text-slate-900">
              {isPrd
                ? "Unified Product Requirements Document (PRD v2.0)"
                : isInputWorkspace
                ? "Category Inputs, Excel Import/Export, Submitted Records & PM Approvals"
                : "Portfolio Health · Approved Master Data"}
            </div>
          </div>

          {!isInputWorkspace && !isPrd && (
            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Filter Building"
                value={filters.building}
                onChange={(e) => setFilters((f) => ({ ...f, building: e.target.value }))}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700"
              >
                <option value="ALL">All Buildings / Zones</option>
                {buildings.map((b) => (
                  <option key={b} value={b}>
                    {b}
                  </option>
                ))}
              </select>

              <select
                aria-label="Filter Discipline"
                value={filters.discipline}
                onChange={(e) => setFilters((f) => ({ ...f, discipline: e.target.value }))}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700"
              >
                <option value="ALL">All Disciplines</option>
                {disciplines.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={() => refreshDashboard()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
                Refresh
              </button>
            </div>
          )}
        </header>

        <main className="flex-1 p-6 max-w-[1440px] w-full mx-auto">{children}</main>
      </div>
    </div>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<div className="p-8 text-sm text-slate-500">Loading workspace...</div>}>
      <SidebarContent>{children}</SidebarContent>
    </Suspense>
  );
}
