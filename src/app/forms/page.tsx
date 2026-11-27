"use client";

import React, { useEffect, useState } from "react";
import { Plus, FileCheck2, ShieldAlert, CheckCircle2, Clock, X } from "lucide-react";
import { useApp } from "@/components/AppContext";
import type { DynamicFormSchema } from "@/lib/v12";

interface DynamicForm {
  id: number;
  category: string;
  form_group: string;
  name: string;
  code: string;
  version: number;
  status: string;
  target_approver_role: string;
  schema_json: string;
}

interface FormSubmission {
  id: number;
  form_name: string;
  category: string;
  form_version: number;
  data_json: string;
  approval_status: string;
  target_approver_role: string;
  reviewer_comment: string | null;
  submitted_by: string;
  reviewed_by: string | null;
  created_at: string;
}

const CATEGORIES = [
  "Project Forms",
  "Construction Forms",
  "Quality Forms",
  "Safety Forms",
  "Cost Forms",
  "Workorder Forms",
  "Procurement",
  "Inventory Forms",
  "Drawing Management Forms",
  "Invoice Forms",
];

export default function DynamicFormsPortalPage() {
  const { user, activeProjectId, refreshDashboard } = useApp();
  const [forms, setForms] = useState<DynamicForm[]>([]);
  const [submissions, setSubmissions] = useState<FormSubmission[]>([]);
  const [activeCategory, setActiveCategory] = useState<string>("Project Forms");
  const [activeGroup, setActiveGroup] = useState<string>("ALL");
  const [selectedForm, setSelectedForm] = useState<DynamicForm | null>(null);
  const [formValues, setFormValues] = useState<Record<string, string | boolean>>({});
  const [builderOpen, setBuilderOpen] = useState(false);
  const [newForm, setNewForm] = useState({
    category: "Project Forms",
    formGroup: "HSE - PTW",
    name: "",
    code: "",
    targetApproverRole: "SAFETY_HEAD",
  });
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const load = async () => {
    const res = await fetch(`/api/v12/forms?projectId=${activeProjectId}`);
    if (res.ok) {
      const data = await res.json();
      setForms(data.forms ?? []);
      setSubmissions(data.submissions ?? []);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const catForms = forms.filter((f) => f.category === activeCategory);
  const groups = Array.from(new Set(catForms.map((f) => f.form_group)));
  const visibleForms = activeGroup === "ALL" ? catForms : catForms.filter((f) => f.form_group === activeGroup);

  const openSubmitModal = (f: DynamicForm) => {
    setSelectedForm(f);
    setFormValues({ work_area_safe: "Yes", mtc_attached: "Yes" });
    setErr(null);
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedForm) return;
    setMsg(null);
    setErr(null);
    const res = await fetch("/api/v12/forms", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "submit_form",
        projectId: 1,
        formId: selectedForm.id,
        data: formValues,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setErr(data.error);
      return;
    }
    setMsg(`Submitted "${selectedForm.name}" (v${selectedForm.version}) to ${selectedForm.target_approver_role} for approval.`);
    setSelectedForm(null);
    await load();
    await refreshDashboard();
  };

  const handleCreateTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    const defaultSchema: DynamicFormSchema = {
      sections: [
        {
          id: "sec-1",
          title: "General Information",
          fields: [
            { id: "location", label: "Work Location", type: "location_selector", required: true },
            { id: "work_area_safe", label: "Is the work area safe?", type: "yes_no", required: true },
            {
              id: "hazard_desc",
              label: "Hazard Description & Corrective Action",
              type: "long_text",
              required: true,
              conditionalOn: { fieldId: "work_area_safe", operator: "equals", value: "No" },
            },
            { id: "remarks", label: "Additional Remarks", type: "long_text" },
          ],
        },
      ],
    };

    const res = await fetch("/api/v12/forms", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "create_form",
        projectId: 1,
        ...newForm,
        schema: defaultSchema,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setErr(data.error);
      return;
    }
    setMsg(`Published Form Template "${newForm.name}" v${data.version}!`);
    setBuilderOpen(false);
    setNewForm({ ...newForm, name: "", code: "" });
    await load();
  };

  const reviewSubmission = async (id: number, decision: "Approved" | "Rejected") => {
    setErr(null);
    setMsg(null);
    const comment = decision === "Approved" ? "Verified and approved" : window.prompt("Rejection reason:") || "Rejected";
    const res = await fetch("/api/v12/forms", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "review_submission", id, decision, comment }),
    });
    const data = await res.json();
    if (!res.ok) {
      setErr(data.error);
      return;
    }
    setMsg(`Submission #${id} ${decision}. Dashboard KPIs updated!`);
    await load();
    await refreshDashboard();
  };

  const parsedSchema: DynamicFormSchema | null = selectedForm
    ? (() => {
        try {
          return JSON.parse(selectedForm.schema_json);
        } catch {
          return null;
        }
      })()
    : null;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Universal Dynamic Forms &amp; PTW Portal</h1>
          <p className="text-sm text-slate-500">
            PRD v1.2 Sections 6, 7 &amp; 14 — Configurable construction forms, safety permits (PTW), conditional logic, and role-routed approvals.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setBuilderOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 px-4 py-2 text-xs font-bold shadow-xs"
        >
          <Plus className="h-4 w-4" />
          Create Form Template
        </button>
      </div>

      {msg && <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-800">{msg}</div>}
      {err && <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-medium text-rose-800">{err}</div>}

      {/* Top Category Tabs (matching Reference UI) */}
      <div className="flex flex-wrap gap-1 border-b border-slate-200 pb-2">
        {CATEGORIES.map((c) => (
          <button
            key={c}
            type="button"
            onClick={() => {
              setActiveCategory(c);
              setActiveGroup("ALL");
            }}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
              activeCategory === c
                ? "bg-blue-600 text-white"
                : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
            }`}
          >
            {c}
          </button>
        ))}
      </div>

      {/* Left Form Groups + Right Form Cards Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
        <div className="rounded-xl bg-white border border-slate-200 p-3 space-y-1 h-fit">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 px-2 py-1">
            Form Groups
          </div>
          <button
            type="button"
            onClick={() => setActiveGroup("ALL")}
            className={`w-full text-left px-3 py-2 rounded-lg text-xs font-medium ${
              activeGroup === "ALL" ? "bg-slate-900 text-white" : "text-slate-700 hover:bg-slate-100"
            }`}
          >
            All {activeCategory} ({catForms.length})
          </button>
          {groups.map((g) => (
            <button
              key={g}
              type="button"
              onClick={() => setActiveGroup(g)}
              className={`w-full text-left px-3 py-2 rounded-lg text-xs font-medium ${
                activeGroup === g ? "bg-amber-50 border border-amber-300 text-amber-900 font-semibold" : "text-slate-700 hover:bg-slate-100"
              }`}
            >
              {g}
            </button>
          ))}
        </div>

        <div className="lg:col-span-3 grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4 h-fit">
          {visibleForms.length === 0 ? (
            <div className="col-span-full rounded-xl bg-white border border-dashed border-slate-300 p-8 text-center text-xs text-slate-500">
              No templates in {activeCategory} yet. Click &quot;+ Create Form Template&quot; to build one.
            </div>
          ) : (
            visibleForms.map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => openSubmitModal(f)}
                className="text-left rounded-xl bg-white border border-slate-200 p-4 shadow-xs hover:border-blue-400 hover:shadow-sm transition flex flex-col justify-between gap-3"
              >
                <div className="flex items-start gap-3">
                  <div className="h-9 w-9 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
                    <FileCheck2 className="h-5 w-5" />
                  </div>
                  <div>
                    <div className="text-xs font-bold text-slate-900 leading-snug">{f.name}</div>
                    <div className="text-[11px] text-slate-500 mt-0.5">{f.form_group}</div>
                  </div>
                </div>
                <div className="flex items-center justify-between text-[10px] text-slate-500 border-t border-slate-100 pt-2">
                  <span>v{f.version} · {f.code}</span>
                  <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 font-semibold">
                    Approver: {f.target_approver_role}
                  </span>
                </div>
              </button>
            ))
          )}
        </div>
      </div>

      {/* Submissions & Role-Based Approval Table */}
      <div className="rounded-xl bg-white border border-slate-200 overflow-hidden shadow-xs">
        <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
          <span className="font-semibold text-sm text-slate-900">Recent Form &amp; Permit Submissions</span>
          <span className="text-[11px] text-slate-500">
            Active Role: <strong>{user?.role}</strong> (Safety Head approves PTWs, Quality Head approves Quality)
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200">
              <tr>
                <th className="p-3">Form / Permit</th>
                <th className="p-3">Category</th>
                <th className="p-3">Submitted By</th>
                <th className="p-3">Approver Role</th>
                <th className="p-3">Status</th>
                <th className="p-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {submissions.map((s) => (
                <tr key={s.id} className="hover:bg-slate-50">
                  <td className="p-3 font-semibold text-slate-900">
                    {s.form_name} <span className="text-[10px] text-slate-400">v{s.form_version}</span>
                  </td>
                  <td className="p-3 text-slate-600">{s.category}</td>
                  <td className="p-3 text-slate-600">{s.submitted_by}</td>
                  <td className="p-3">
                    <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-mono text-[11px]">
                      {s.target_approver_role}
                    </span>
                  </td>
                  <td className="p-3">
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                        s.approval_status === "Approved"
                          ? "bg-emerald-50 text-emerald-700"
                          : s.approval_status === "Pending Approval"
                          ? "bg-amber-50 text-amber-700"
                          : "bg-rose-50 text-rose-700"
                      }`}
                    >
                      {s.approval_status === "Approved" ? <CheckCircle2 className="h-3 w-3" /> : <Clock className="h-3 w-3" />}
                      {s.approval_status}
                    </span>
                  </td>
                  <td className="p-3 text-right">
                    {s.approval_status === "Pending Approval" && (
                      <div className="inline-flex gap-1.5">
                        <button
                          type="button"
                          onClick={() => reviewSubmission(s.id, "Approved")}
                          className="px-2.5 py-1 rounded bg-emerald-600 text-white text-[11px] font-semibold hover:bg-emerald-500"
                        >
                          Approve
                        </button>
                        <button
                          type="button"
                          onClick={() => reviewSubmission(s.id, "Rejected")}
                          className="px-2.5 py-1 rounded bg-rose-600 text-white text-[11px] font-semibold hover:bg-rose-500"
                        >
                          Reject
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

      {/* Dynamic Form Submission Modal (with Conditional Logic!) */}
      {selectedForm && parsedSchema && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <form
            onSubmit={handleFormSubmit}
            className="bg-white rounded-2xl max-w-lg w-full p-6 space-y-4 shadow-xl border border-slate-200 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-start justify-between border-b border-slate-100 pb-3">
              <div>
                <span className="text-[10px] font-semibold uppercase tracking-wider text-blue-600">
                  {selectedForm.form_group} · v{selectedForm.version}
                </span>
                <h3 className="text-lg font-bold text-slate-900">{selectedForm.name}</h3>
              </div>
              <button type="button" onClick={() => setSelectedForm(null)} className="text-slate-400 hover:text-slate-700">
                <X className="h-5 w-5" />
              </button>
            </div>

            {parsedSchema.sections.map((sec) => (
              <div key={sec.id} className="space-y-3">
                <div className="text-xs font-bold uppercase tracking-wider text-slate-500">{sec.title}</div>
                {sec.fields.map((field) => {
                  // Conditional visibility check (PRD Sec 6.5)
                  if (field.conditionalOn) {
                    const targetVal = String(formValues[field.conditionalOn.fieldId] ?? "");
                    if (field.conditionalOn.operator === "equals" && targetVal !== field.conditionalOn.value) {
                      return null;
                    }
                  }
                  return (
                    <div key={field.id} className="space-y-1">
                      <label className="block text-xs font-medium text-slate-700">
                        {field.label} {field.required && <span className="text-rose-500">*</span>}
                      </label>
                      {field.type === "yes_no" ? (
                        <select
                          value={String(formValues[field.id] ?? "Yes")}
                          onChange={(e) => setFormValues({ ...formValues, [field.id]: e.target.value })}
                          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                        >
                          <option value="Yes">Yes</option>
                          <option value="No">No</option>
                        </select>
                      ) : field.type === "long_text" ? (
                        <textarea
                          required={field.required}
                          rows={2}
                          value={String(formValues[field.id] ?? "")}
                          onChange={(e) => setFormValues({ ...formValues, [field.id]: e.target.value })}
                          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                        />
                      ) : field.type === "checkbox" ? (
                        <label className="flex items-center gap-2 text-xs text-slate-700">
                          <input
                            type="checkbox"
                            required={field.required}
                            checked={Boolean(formValues[field.id])}
                            onChange={(e) => setFormValues({ ...formValues, [field.id]: e.target.checked })}
                          />
                          Confirmed &amp; Verified
                        </label>
                      ) : (
                        <input
                          required={field.required}
                          type={field.type === "date" ? "date" : field.type === "number" || field.type === "quantity" ? "number" : "text"}
                          value={String(formValues[field.id] ?? "")}
                          onChange={(e) => setFormValues({ ...formValues, [field.id]: e.target.value })}
                          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                        />
                      )}
                    </div>
                  );
                })}
              </div>
            ))}

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
              <button type="button" onClick={() => setSelectedForm(null)} className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-semibold">
                Cancel
              </button>
              <button type="submit" className="px-4 py-2 rounded-lg bg-blue-600 text-white text-xs font-semibold hover:bg-blue-500">
                Submit for {selectedForm.target_approver_role} Approval
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Create Form Template Modal */}
      {builderOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <form onSubmit={handleCreateTemplate} className="bg-white rounded-2xl max-w-md w-full p-6 space-y-3 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2">
              <h3 className="font-bold text-slate-900">Create / Version Form Template</h3>
              <button type="button" onClick={() => setBuilderOpen(false)}><X className="h-4 w-4" /></button>
            </div>
            <select
              value={newForm.category}
              onChange={(e) => setNewForm({ ...newForm, category: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
            >
              {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
            <input
              required
              placeholder="Form Group (e.g. HSE - PTW)"
              value={newForm.formGroup}
              onChange={(e) => setNewForm({ ...newForm, formGroup: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
            />
            <input
              required
              placeholder="Form Name (e.g. SCAFFOLDING INSPECTION)"
              value={newForm.name}
              onChange={(e) => setNewForm({ ...newForm, name: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                required
                placeholder="Code (e.g. PTW-SCAF)"
                value={newForm.code}
                onChange={(e) => setNewForm({ ...newForm, code: e.target.value })}
                className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
              />
              <select
                value={newForm.targetApproverRole}
                onChange={(e) => setNewForm({ ...newForm, targetApproverRole: e.target.value })}
                className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
              >
                <option value="SAFETY_HEAD">Safety Head</option>
                <option value="QAQC_MANAGER">Quality Head</option>
                <option value="PM">Project Manager</option>
              </select>
            </div>
            <p className="text-[11px] text-slate-500">
              Includes conditional safety logic (If Safe = No → Hazard Description). Publishing an existing code auto-increments version.
            </p>
            <button type="submit" className="w-full rounded-lg bg-amber-500 text-slate-950 py-2 text-xs font-bold">
              Publish Form Template
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
