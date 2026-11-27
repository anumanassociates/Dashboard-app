"use client";

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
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
  Cpu,
  LogOut,
  ArrowLeft,
  X,
} from "lucide-react";
import { useApp } from "./AppContext";
import type { InputTabKey, Role } from "@/lib/auth";

const DASHBOARD_LINKS = [
  { href: "/", label: "CXO Command Center", icon: LayoutDashboard, mod: "overview" },
  { href: "/design", label: "Design & Drawings", icon: FileSpreadsheet, mod: "design" },
  { href: "/execution", label: "Schedule & Cost", icon: TrendingUp, mod: "execution" },
  { href: "/site", label: "QA/QC, HSE & Site", icon: ShieldCheck, mod: "quality_safety" },
];

const INPUT_LINKS: { key: InputTabKey; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { key: "design", label: "Design & Drawings", icon: Layers },
  { key: "execution", label: "Schedule & Cost", icon: TrendingUp },
  { key: "daily_log", label: "Daily Site Log", icon: FilePlus2 },
  { key: "quality_safety", label: "Quality & Safety", icon: ShieldCheck },
  { key: "approvals", label: "PM Approvals", icon: ShieldAlert },
];

const PLATFORM_CARDS = [
  {
    href: "/company",
    title: "Company & Projects",
    desc: "Multi-company isolation, employee directory, and project setup",
    icon: Building2,
    color: "text-amber-600 bg-amber-50 border-amber-200",
  },
  {
    href: "/wbs",
    title: "WBS & Schedule Engine",
    desc: "MSP / P6 import, hierarchical WBS rollup & leaf progress",
    icon: GitBranch,
    color: "text-emerald-600 bg-emerald-50 border-emerald-200",
  },
  {
    href: "/forms",
    title: "Dynamic Forms & PTW",
    desc: "Form builder, safety permits (PTW), conditional logic & approvals",
    icon: FileCheck2,
    color: "text-purple-600 bg-purple-50 border-purple-200",
  },
  {
    href: "/prd",
    title: "Master PRD Spec",
    desc: "Unified Product Requirements Document & architecture guide",
    icon: FileText,
    color: "text-blue-600 bg-blue-50 border-blue-200",
  },
];

function SidebarContent({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const searchParams = useSearchParams();
  const { loggedIn, logout, user, availableRoles, switchRole, filters, setFilters, dashboard, loading, refreshDashboard } = useApp();
  const [engineOpen, setEngineOpen] = useState(false);

  useEffect(() => {
    if (loggedIn === false && pathname !== "/login") {
      router.replace("/login");
    }
  }, [loggedIn, pathname, router]);

  if (pathname === "/login") {
    return <>{children}</>;
  }

  if (loggedIn === null || loggedIn === false) {
    return <div className="min-h-screen flex items-center justify-center bg-slate-50 text-sm text-slate-500">Checking session...</div>;
  }

  const isHubOrPlatform =
    pathname === "/projects" ||
    pathname === "/company" ||
    pathname === "/wbs" ||
    pathname === "/forms" ||
    pathname === "/prd";

  const isInputWorkspace = pathname.startsWith("/input") || pathname.startsWith("/admin");
  const pendingCount = Number(dashboard?.pendingApprovalsCount ?? 0);
  const buildings: string[] = dashboard?.filterOptions?.BUILDING ?? [];
  const disciplines: string[] = dashboard?.filterOptions?.DISCIPLINE ?? [];
  const activeProject = dashboard?.v12?.activeProject;
  const enabledModules: string[] = (() => {
    try {
      return activeProject?.enabled_modules_json
        ? JSON.parse(activeProject.enabled_modules_json)
        : ["design", "execution", "daily_log", "quality_safety"];
    } catch {
      return ["design", "execution", "daily_log", "quality_safety"];
    }
  })();

  const allowedInputTabs = (user?.allowedInputTabs ?? []).filter(
    (t) => t === "approvals" || enabledModules.includes(t)
  );
  const defaultInputTab = allowedInputTabs[0] ?? "design";
  const currentInputTab = (searchParams.get("tab") as InputTabKey | null) ?? defaultInputTab;

  const handleLogout = async () => {
    await logout();
    router.push("/login");
  };

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900">
      {/* Left Sidebar: Shown ONLY inside an Open Project */}
      {!isHubOrPlatform && (
        <aside className="w-72 shrink-0 bg-slate-950 text-slate-100 flex flex-col border-r border-slate-800">
          <div className="px-5 py-4 border-b border-slate-800 space-y-2.5">
            <div className="flex items-center justify-between">
              <Link
                href="/projects"
                className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-400 hover:text-white transition"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>All Projects</span>
              </Link>
              {activeProject?.currency && (
                <span className="px-2 py-0.5 rounded bg-blue-600/20 text-blue-300 border border-blue-500/30 text-[10px] font-bold">
                  {activeProject.currency}
                </span>
              )}
            </div>
            <div>
              <div className="font-semibold text-sm tracking-tight text-white truncate">
                {activeProject?.name ?? "SitePulse Project"}
              </div>
              <div className="text-[11px] text-slate-400 truncate">
                {activeProject?.code ?? "SP"} · {activeProject?.location ?? "Project Workspace"}
              </div>
            </div>
          </div>

          {/* Two Primary Bifurcated Workspace Tabs */}
          <div className="p-3 space-y-2 border-b border-slate-800">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 px-2">
              Project Workspaces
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

          {/* Sub-Navigation Tabs */}
          <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
            {!isInputWorkspace ? (
              <>
                <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 px-2 py-1">
                  Dashboard Views
                </div>
                {DASHBOARD_LINKS.filter((d) => d.mod === "overview" || enabledModules.includes(d.mod)).map((item) => {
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
                  Dashboard KPIs show records approved for this project.
                </div>
              </>
            ) : (
              <>
                <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 px-2 py-1">
                  Input Categories ({user?.role ?? "CXO"})
                </div>
                {user?.role === "CXO" ? (
                  <div className="mx-2 p-3 rounded-lg bg-slate-900 border border-slate-800 text-xs text-slate-400">
                    CXO is Read-Only. Switch role below to enter data.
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
          </div>
        </aside>
      )}

      {/* Main Content Column */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-slate-200 px-6 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            {isHubOrPlatform && pathname !== "/projects" && (
              <Link
                href="/projects"
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Projects
              </Link>
            )}
            <div>
              <div className="text-xs font-medium text-slate-500 uppercase tracking-wider">
                {isHubOrPlatform
                  ? "SitePulse Construction PMIS"
                  : isInputWorkspace
                  ? "Input Option Workspace"
                  : "CXO Executive Dashboard (Read-Only)"}
              </div>
              <div className="text-sm font-semibold text-slate-900">
                {pathname === "/projects"
                  ? "Projects Hub"
                  : pathname === "/company"
                  ? "Company Workspace & Employee Directory"
                  : pathname === "/wbs"
                  ? "WBS Hierarchy & MSP/P6 Schedule Engine"
                  : pathname === "/forms"
                  ? "Universal Dynamic Forms & PTW Portal"
                  : pathname === "/prd"
                  ? "Master Product Requirements Document (PRD)"
                  : activeProject?.name ?? "Project Workspace"}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {!isHubOrPlatform && !isInputWorkspace && (
              <>
                <select
                  aria-label="Filter Building"
                  value={filters.building}
                  onChange={(e) => setFilters((f) => ({ ...f, building: e.target.value }))}
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700"
                >
                  <option value="ALL">All Buildings</option>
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
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700"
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
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
                </button>
              </>
            )}

            {/* Top-Right Corner: Platform Engine Button */}
            <button
              type="button"
              onClick={() => setEngineOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white px-3.5 py-1.5 text-xs font-semibold shadow-xs transition"
            >
              <Cpu className="h-3.5 w-3.5 text-amber-400" />
              <span>Platform Engine</span>
            </button>

            <button
              type="button"
              onClick={handleLogout}
              title="Sign Out"
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white hover:bg-rose-50 hover:text-rose-600 hover:border-rose-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 transition"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Logout</span>
            </button>
          </div>
        </header>

        <main className="flex-1 p-6 max-w-[1440px] w-full mx-auto">{children}</main>
      </div>

      {/* Platform Engine Cards Modal */}
      {engineOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4"
          onClick={() => setEngineOpen(false)}
        >
          <div
            className="bg-white rounded-2xl max-w-2xl w-full p-6 shadow-2xl border border-slate-200 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <Cpu className="h-5 w-5 text-amber-500" />
                <div>
                  <h2 className="text-lg font-bold text-slate-900">Platform Engine</h2>
                  <p className="text-xs text-slate-500">Global company templates, WBS, dynamic forms &amp; specification</p>
                </div>
              </div>
              <button type="button" onClick={() => setEngineOpen(false)} className="text-slate-400 hover:text-slate-700">
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {PLATFORM_CARDS.map((card) => {
                const Icon = card.icon;
                return (
                  <Link
                    key={card.href}
                    href={card.href}
                    onClick={() => setEngineOpen(false)}
                    className="group rounded-xl border border-slate-200 p-4 hover:border-blue-400 hover:shadow-sm transition flex items-start gap-3 bg-white"
                  >
                    <div className={`h-10 w-10 rounded-xl border flex items-center justify-center shrink-0 ${card.color}`}>
                      <Icon className="h-5 w-5" />
                    </div>
                    <div>
                      <div className="font-bold text-sm text-slate-900 group-hover:text-blue-600 transition">
                        {card.title}
                      </div>
                      <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">{card.desc}</p>
                    </div>
                  </Link>
                );
              })}
            </div>
          </div>
        </div>
      )}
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
