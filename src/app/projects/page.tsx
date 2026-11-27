"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  FolderKanban,
  Plus,
  Trash2,
  ArrowRight,
  Calendar,
  MapPin,
  UserCheck,
  X,
  CheckSquare,
} from "lucide-react";
import { useApp } from "@/components/AppContext";

interface ProjectItem {
  id: number;
  code: string;
  name: string;
  client: string;
  location: string;
  pm_name: string;
  start_date: string;
  planned_end_date: string;
  currency: string;
  enabled_modules_json?: string;
  schedule_source?: string;
  status: string;
}

interface DynamicFormItem {
  id: number;
  name: string;
  category: string;
  form_group: string;
}

const MODULE_OPTIONS = [
  { key: "design", label: "Design & Drawings" },
  { key: "execution", label: "Schedule & Cost (EVM)" },
  { key: "daily_log", label: "Daily Site Log & Workforce" },
  { key: "quality_safety", label: "Quality, Safety & RFI/WIR" },
];

export default function ProjectsHubPage() {
  const router = useRouter();
  const { selectProject, activeProjectId } = useApp();
  const [projects, setProjects] = useState<ProjectItem[]>([]);
  const [forms, setForms] = useState<DynamicFormItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [createOpen, setCreateOpen] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const [newProj, setNewProj] = useState({
    code: "",
    name: "",
    client: "",
    location: "",
    pmName: "Anita Verma",
    startDate: new Date().toISOString().slice(0, 10),
    plannedEndDate: "2028-03-31",
    currency: "INR",
    scheduleSource: "Blank WBS",
    enabledModules: ["design", "execution", "daily_log", "quality_safety"],
    selectedFormIds: [] as number[],
  });

  const load = async () => {
    setLoading(true);
    try {
      const [compRes, formsRes] = await Promise.all([
        fetch("/api/v12/company", { cache: "no-store" }),
        fetch("/api/v12/forms", { cache: "no-store" }),
      ]);
      if (compRes.ok) {
        const d = await compRes.json();
        setProjects(d.projects ?? []);
      }
      if (formsRes.ok) {
        const f = await formsRes.json();
        setForms(f.forms ?? []);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleOpenProject = async (projectId: number) => {
    await selectProject(projectId);
    router.push("/");
  };

  const handleDeleteProject = async (p: ProjectItem) => {
    if (!window.confirm(`Delete project "${p.name}" and all its data? This cannot be undone.`)) {
      return;
    }
    setErr(null);
    setMsg(null);
    const res = await fetch("/api/v12/company", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "delete_project", projectId: p.id }),
    });
    const data = await res.json();
    if (!res.ok) {
      setErr(data.error || "Failed to delete project");
      return;
    }
    setMsg(`Deleted project "${p.name}".`);
    await load();
  };

  const toggleModule = (key: string) => {
    setNewProj((prev) => ({
      ...prev,
      enabledModules: prev.enabledModules.includes(key)
        ? prev.enabledModules.filter((m) => m !== key)
        : [...prev.enabledModules, key],
    }));
  };

  const toggleForm = (fid: number) => {
    setNewProj((prev) => ({
      ...prev,
      selectedFormIds: prev.selectedFormIds.includes(fid)
        ? prev.selectedFormIds.filter((x) => x !== fid)
        : [...prev.selectedFormIds, fid],
    }));
  };

  const handleCreateProject = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    const res = await fetch("/api/v12/company", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "create_project", ...newProj }),
    });
    const data = await res.json();
    if (!res.ok) {
      setErr(data.error || "Failed to create project");
      return;
    }
    setCreateOpen(false);
    await selectProject(Number(data.id));
    router.push("/");
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Your Construction Projects</h1>
          <p className="text-sm text-slate-500">
            Select an existing project workspace or create a new blank project with custom forms and schedule.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setCreateOpen(true)}
          className="inline-flex items-center gap-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white px-4 py-2.5 text-xs font-semibold shadow-sm transition"
        >
          <Plus className="h-4 w-4" />
          Create New Project
        </button>
      </div>

      {msg && <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-800">{msg}</div>}
      {err && <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-medium text-rose-800">{err}</div>}

      {loading ? (
        <div className="py-12 text-center text-sm text-slate-500">Loading projects...</div>
      ) : projects.length === 0 ? (
        <div className="rounded-2xl bg-white border border-dashed border-slate-300 p-12 text-center space-y-3">
          <FolderKanban className="h-10 w-10 text-slate-400 mx-auto" />
          <div className="text-base font-semibold text-slate-800">No Projects Found</div>
          <p className="text-xs text-slate-500">Click &quot;Create New Project&quot; to set up your first project workspace.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {projects.map((p) => {
            const mods: string[] = (() => {
              try {
                return JSON.parse(p.enabled_modules_json || "[]");
              } catch {
                return [];
              }
            })();
            const isActive = p.id === activeProjectId;
            return (
              <div
                key={p.id}
                className={`rounded-2xl bg-white border p-5 shadow-xs flex flex-col justify-between gap-4 transition ${
                  isActive ? "border-blue-400 ring-1 ring-blue-100" : "border-slate-200 hover:border-slate-300"
                }`}
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-[11px] font-mono font-bold text-blue-600">{p.code}</span>
                        {p.id === 1 && (
                          <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800">
                            Sample Data
                          </span>
                        )}
                      </div>
                      <h2 className="text-base font-bold text-slate-900 mt-0.5">{p.name}</h2>
                    </div>
                    <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-800 text-[11px] font-bold">
                      {p.currency}
                    </span>
                  </div>

                  <div className="space-y-1 text-xs text-slate-600">
                    <div className="flex items-center gap-1.5">
                      <MapPin className="h-3.5 w-3.5 text-slate-400" />
                      <span>{p.location} · {p.client}</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <UserCheck className="h-3.5 w-3.5 text-slate-400" />
                      <span>PM: {p.pm_name}</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Calendar className="h-3.5 w-3.5 text-slate-400" />
                      <span>{p.start_date} → {p.planned_end_date}</span>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-1 pt-1">
                    <span className="text-[10px] px-2 py-0.5 rounded bg-blue-50 text-blue-700 font-medium">
                      Schedule: {p.schedule_source || "Blank WBS"}
                    </span>
                    {mods.map((m) => (
                      <span key={m} className="text-[10px] px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-medium capitalize">
                        {m.replace("_", " ")}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="flex items-center justify-between pt-3 border-t border-slate-100 gap-2">
                  <button
                    type="button"
                    onClick={() => handleOpenProject(p.id)}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-slate-900 hover:bg-blue-600 text-white py-2 text-xs font-semibold transition"
                  >
                    <span>Open Project</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteProject(p)}
                    title="Delete Project"
                    className="inline-flex items-center justify-center rounded-xl border border-rose-200 text-rose-600 hover:bg-rose-50 p-2 transition"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Create New Project Modal */}
      {createOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateProject}
            className="bg-white rounded-2xl max-w-2xl w-full p-6 space-y-4 shadow-2xl border border-slate-200 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-lg font-bold text-slate-900">Create New Blank Project</h3>
                <p className="text-xs text-slate-500">
                  Starts with empty dashboards &amp; zero records. Data populates as you submit &amp; approve entries.
                </p>
              </div>
              <button type="button" onClick={() => setCreateOpen(false)} className="text-slate-400 hover:text-slate-700">
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                required
                placeholder="Project Code (e.g. PRJ-02)"
                value={newProj.code}
                onChange={(e) => setNewProj({ ...newProj, code: e.target.value })}
                className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
              />
              <input
                required
                placeholder="Project Name"
                value={newProj.name}
                onChange={(e) => setNewProj({ ...newProj, name: e.target.value })}
                className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
              />
              <input
                required
                placeholder="Client Name"
                value={newProj.client}
                onChange={(e) => setNewProj({ ...newProj, client: e.target.value })}
                className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
              />
              <input
                required
                placeholder="Location"
                value={newProj.location}
                onChange={(e) => setNewProj({ ...newProj, location: e.target.value })}
                className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
              />
              <select
                value={newProj.currency}
                onChange={(e) => setNewProj({ ...newProj, currency: e.target.value })}
                className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
              >
                <option value="INR">Currency: INR (₹)</option>
                <option value="USD">Currency: USD ($)</option>
              </select>
              <select
                value={newProj.scheduleSource}
                onChange={(e) => setNewProj({ ...newProj, scheduleSource: e.target.value })}
                className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
              >
                <option value="Blank WBS">Schedule: Blank WBS (Start Empty)</option>
                <option value="Company WBS Template">Schedule: Company WBS Template</option>
                <option value="MSP / P6 Import">Schedule: MSP / Primavera P6 Import</option>
              </select>
              <input
                type="date"
                value={newProj.startDate}
                onChange={(e) => setNewProj({ ...newProj, startDate: e.target.value })}
                className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
              />
              <input
                type="date"
                value={newProj.plannedEndDate}
                onChange={(e) => setNewProj({ ...newProj, plannedEndDate: e.target.value })}
                className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
              />
            </div>

            <div className="space-y-2 pt-2 border-t border-slate-100">
              <div className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                <CheckSquare className="h-3.5 w-3.5 text-blue-600" />
                <span>Select Dashboard &amp; Input Modules for this Project</span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {MODULE_OPTIONS.map((m) => (
                  <label
                    key={m.key}
                    className="flex items-center gap-2 p-2.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 cursor-pointer hover:bg-slate-50"
                  >
                    <input
                      type="checkbox"
                      checked={newProj.enabledModules.includes(m.key)}
                      onChange={() => toggleModule(m.key)}
                    />
                    <span>{m.label}</span>
                  </label>
                ))}
              </div>
            </div>

            {forms.length > 0 && (
              <div className="space-y-2 pt-2 border-t border-slate-100">
                <div className="text-xs font-bold text-slate-800">Assign Company Forms &amp; Safety Permits (Optional)</div>
                <div className="max-h-36 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-1.5 border border-slate-200 rounded-lg p-2 bg-slate-50">
                  {forms.map((f) => (
                    <label key={f.id} className="flex items-center gap-2 text-[11px] text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={newProj.selectedFormIds.includes(f.id)}
                        onChange={() => toggleForm(f.id)}
                      />
                      <span className="truncate">{f.name}</span>
                    </label>
                  ))}
                </div>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
              <button type="button" onClick={() => setCreateOpen(false)} className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-semibold">
                Cancel
              </button>
              <button type="submit" className="px-5 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold">
                Create Blank Project &amp; Open
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
