"use client";

import React, { useEffect, useState } from "react";
import { Building2, Users, FolderKanban, Plus, Shield, CheckCircle2 } from "lucide-react";
import { useApp } from "@/components/AppContext";

interface Company {
  id: number;
  code: string;
  name: string;
  deployment_model: string;
  isolation_key: string;
  status: string;
}

interface Employee {
  id: number;
  emp_code: string;
  name: string;
  email: string;
  mobile: string | null;
  department: string;
  designation: string;
  status: string;
}

interface Project {
  id: number;
  code: string;
  name: string;
  client: string;
  location: string;
  pm_name: string;
  start_date: string;
  planned_end_date: string;
  currency: string;
  status: string;
}

export default function CompanyWorkspacePage() {
  const { user, refreshDashboard } = useApp();
  const [companies, setCompanies] = useState<Company[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [tab, setTab] = useState<"projects" | "employees" | "infra">("projects");
  const [msg, setMsg] = useState<string | null>(null);

  const [newProj, setNewProj] = useState({
    code: "",
    name: "",
    client: "",
    location: "",
    pmName: "Anita Verma",
    startDate: "2026-12-01",
    plannedEndDate: "2028-03-31",
    currency: "INR",
  });

  const [newEmp, setNewEmp] = useState({
    empCode: "",
    name: "",
    email: "",
    mobile: "",
    department: "Civil Execution",
    designation: "Site Engineer",
  });

  const load = async () => {
    const res = await fetch("/api/v12/company");
    if (res.ok) {
      const data = await res.json();
      setCompanies(data.companies ?? []);
      setEmployees(data.employees ?? []);
      setProjects(data.projects ?? []);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const createProject = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    const res = await fetch("/api/v12/company", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "create_project", ...newProj }),
    });
    const data = await res.json();
    if (!res.ok) {
      setMsg(`Error: ${data.error}`);
      return;
    }
    setMsg(`Project "${newProj.name}" (${newProj.currency}) created with isolated workspace!`);
    setNewProj({ ...newProj, code: "", name: "", client: "", location: "" });
    await load();
    await refreshDashboard();
  };

  const createEmployee = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    const res = await fetch("/api/v12/company", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "create_employee", ...newEmp }),
    });
    const data = await res.json();
    if (!res.ok) {
      setMsg(`Error: ${data.error}`);
      return;
    }
    setMsg(`Employee "${newEmp.name}" added to Company Directory.`);
    setNewEmp({ ...newEmp, empCode: "", name: "", email: "", mobile: "" });
    await load();
    await refreshDashboard();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Company Workspace &amp; Multi-Project Hub</h1>
          <p className="text-sm text-slate-500">
            PRD v1.2 Layer 1 — Central employee directory, multi-company isolation, and independent project workspaces.
          </p>
        </div>
        <div className="flex gap-2">
          {(["projects", "employees", "infra"] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTab(t)}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold capitalize transition ${
                tab === t ? "bg-slate-900 text-white" : "bg-white border border-slate-200 text-slate-700 hover:bg-slate-100"
              }`}
            >
              {t === "infra" ? "Hybrid Infrastructure" : t}
            </button>
          ))}
        </div>
      </div>

      {msg && (
        <div className="rounded-lg border border-blue-200 bg-blue-50 px-4 py-2.5 text-xs font-medium text-blue-800">
          {msg}
        </div>
      )}

      {tab === "infra" && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {companies.map((c) => (
            <div key={c.id} className="rounded-xl bg-white border border-slate-200 p-5 space-y-2 shadow-xs">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-2 font-bold text-slate-900">
                  <Building2 className="h-4 w-4 text-blue-600" />
                  {c.name}
                </span>
                <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                  {c.status}
                </span>
              </div>
              <div className="text-xs text-slate-600">
                <strong>Code:</strong> {c.code} · <strong>Isolation Key:</strong>{" "}
                <code className="bg-slate-100 px-1.5 py-0.5 rounded">{c.isolation_key}</code>
              </div>
              <div className="text-xs text-slate-600">
                <strong>Deployment Model:</strong> {c.deployment_model}
              </div>
            </div>
          ))}
          <div className="rounded-xl bg-slate-900 text-white p-5 space-y-2">
            <div className="flex items-center gap-2 font-semibold text-sm">
              <Shield className="h-4 w-4 text-emerald-400" />
              <span>Hybrid Multi-Company Isolation (PRD Sec 2.1)</span>
            </div>
            <p className="text-xs text-slate-300 leading-relaxed">
              Supports <strong>Model A (Dedicated Company Environment)</strong> and{" "}
              <strong>Model B (Shared Application with Isolated Databases)</strong>. No company can access another
              company&apos;s operational data.
            </p>
          </div>
        </div>
      )}

      {tab === "projects" && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 space-y-3">
            <div className="text-sm font-semibold text-slate-800 flex items-center gap-2">
              <FolderKanban className="h-4 w-4 text-blue-600" />
              <span>Active Project Workspaces ({projects.length})</span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {projects.map((p) => (
                <div key={p.id} className="rounded-xl bg-white border border-slate-200 p-4 shadow-xs space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="text-[11px] font-mono font-semibold text-blue-600">{p.code}</span>
                      <h3 className="font-bold text-slate-900 text-sm">{p.name}</h3>
                    </div>
                    <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-800 text-[11px] font-bold">
                      {p.currency}
                    </span>
                  </div>
                  <div className="text-xs text-slate-600 space-y-0.5">
                    <div>Client: <strong>{p.client}</strong></div>
                    <div>Location: {p.location} · PM: {p.pm_name}</div>
                    <div>Timeline: {p.start_date} → {p.planned_end_date}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <form onSubmit={createProject} className="rounded-xl bg-white border border-slate-200 p-5 shadow-xs space-y-3 h-fit">
            <div className="font-semibold text-sm text-slate-900 flex items-center gap-1.5">
              <Plus className="h-4 w-4 text-emerald-600" />
              <span>Create Independent Project</span>
            </div>
            <p className="text-[11px] text-slate-500">
              Active role: <strong>{user?.role}</strong> (Requires COMPANY_ADMIN, PROJECT_ADMIN, or PM)
            </p>
            <input
              required
              placeholder="Project Code (e.g. SP-MUM-03)"
              value={newProj.code}
              onChange={(e) => setNewProj({ ...newProj, code: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
            />
            <input
              required
              placeholder="Project Name"
              value={newProj.name}
              onChange={(e) => setNewProj({ ...newProj, name: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
            />
            <input
              required
              placeholder="Client Name"
              value={newProj.client}
              onChange={(e) => setNewProj({ ...newProj, client: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                required
                placeholder="Location"
                value={newProj.location}
                onChange={(e) => setNewProj({ ...newProj, location: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
              />
              <select
                value={newProj.currency}
                onChange={(e) => setNewProj({ ...newProj, currency: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
              >
                <option value="INR">INR (₹)</option>
                <option value="USD">USD ($)</option>
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="date"
                value={newProj.startDate}
                onChange={(e) => setNewProj({ ...newProj, startDate: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
              />
              <input
                type="date"
                value={newProj.plannedEndDate}
                onChange={(e) => setNewProj({ ...newProj, plannedEndDate: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
              />
            </div>
            <button
              type="submit"
              className="w-full rounded-lg bg-blue-600 hover:bg-blue-500 text-white py-2 text-xs font-semibold transition"
            >
              Create Project Workspace
            </button>
          </form>
        </div>
      )}

      {tab === "employees" && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 rounded-xl bg-white border border-slate-200 overflow-hidden shadow-xs">
            <div className="px-4 py-3 border-b border-slate-200 flex items-center gap-2 font-semibold text-sm text-slate-900">
              <Users className="h-4 w-4 text-blue-600" />
              <span>Company Employee Directory ({employees.length})</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200">
                  <tr>
                    <th className="p-3">ID</th>
                    <th className="p-3">Name</th>
                    <th className="p-3">Department</th>
                    <th className="p-3">Designation</th>
                    <th className="p-3">Contact</th>
                    <th className="p-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {employees.map((emp) => (
                    <tr key={emp.id} className="hover:bg-slate-50">
                      <td className="p-3 font-mono font-semibold text-blue-600">{emp.emp_code}</td>
                      <td className="p-3 font-medium text-slate-900">{emp.name}</td>
                      <td className="p-3 text-slate-600">{emp.department}</td>
                      <td className="p-3 text-slate-600">{emp.designation}</td>
                      <td className="p-3 text-slate-500">{emp.email}</td>
                      <td className="p-3">
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[11px] font-medium">
                          <CheckCircle2 className="h-3 w-3" /> {emp.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <form onSubmit={createEmployee} className="rounded-xl bg-white border border-slate-200 p-5 shadow-xs space-y-3 h-fit">
            <div className="font-semibold text-sm text-slate-900 flex items-center gap-1.5">
              <Plus className="h-4 w-4 text-emerald-600" />
              <span>Add Company Employee</span>
            </div>
            <input
              required
              placeholder="Employee ID (e.g. EMP-111)"
              value={newEmp.empCode}
              onChange={(e) => setNewEmp({ ...newEmp, empCode: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
            />
            <input
              required
              placeholder="Full Name"
              value={newEmp.name}
              onChange={(e) => setNewEmp({ ...newEmp, name: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
            />
            <input
              required
              type="email"
              placeholder="Email Address"
              value={newEmp.email}
              onChange={(e) => setNewEmp({ ...newEmp, email: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
            />
            <input
              placeholder="Mobile Number"
              value={newEmp.mobile}
              onChange={(e) => setNewEmp({ ...newEmp, mobile: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
            />
            <input
              required
              placeholder="Department"
              value={newEmp.department}
              onChange={(e) => setNewEmp({ ...newEmp, department: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
            />
            <input
              required
              placeholder="Designation"
              value={newEmp.designation}
              onChange={(e) => setNewEmp({ ...newEmp, designation: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
            />
            <button
              type="submit"
              className="w-full rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white py-2 text-xs font-semibold transition"
            >
              Add to Directory
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
