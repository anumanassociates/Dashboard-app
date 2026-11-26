"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Plus } from "lucide-react";
import { useApp } from "@/components/AppContext";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyRow = any;

export default function AdminLookupsPage() {
  const { user, refreshDashboard } = useApp();
  const [lookups, setLookups] = useState<AnyRow[]>([]);
  const [auditLogs, setAuditLogs] = useState<AnyRow[]>([]);
  const [kind, setKind] = useState("BUILDING");
  const [value, setValue] = useState("");
  const [msg, setMsg] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    const [lRes, iRes] = await Promise.all([
      fetch("/api/lookups", { cache: "no-store" }),
      fetch("/api/input", { cache: "no-store" }),
    ]);
    if (lRes.ok) {
      const l = await lRes.json();
      setLookups(l.lookups ?? []);
    }
    if (iRes.ok) {
      const i = await iRes.json();
      setAuditLogs(i.auditLogs ?? []);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const addLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    const res = await fetch("/api/lookups", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind, value }),
    });
    const json = await res.json();
    if (!res.ok) {
      setMsg(json.error || "Failed to add lookup value");
      return;
    }
    setValue("");
    setMsg(`Added ${kind}: ${json.value}`);
    await Promise.all([loadData(), refreshDashboard()]);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Lookup Master &amp; Audit Trail</h1>
        <p className="text-sm text-slate-500">
          Normalized project dimensions replacing Excel Inventory lookups, plus full immutable governance audit logs.
        </p>
      </div>

      {(user?.role === "PM" || user?.role === "DESIGN") && (
        <form onSubmit={addLookup} className="rounded-xl bg-white border border-slate-200 p-5 flex flex-wrap items-end gap-3">
          <label className="space-y-1 text-xs">
            <span className="font-medium text-slate-600">Dimension Kind</span>
            <select value={kind} onChange={(e) => setKind(e.target.value)} className="block rounded-lg border border-slate-300 px-3 py-2">
              <option value="BUILDING">BUILDING</option>
              <option value="DISCIPLINE">DISCIPLINE</option>
              <option value="DRAWING_TYPE">DRAWING_TYPE</option>
              <option value="CATEGORY">CATEGORY</option>
              <option value="LEVEL">LEVEL</option>
            </select>
          </label>
          <label className="space-y-1 text-xs flex-1 min-w-[220px]">
            <span className="font-medium text-slate-600">New Value</span>
            <input
              required
              value={value}
              onChange={(e) => setValue(e.target.value)}
              placeholder="e.g. GH Tower"
              className="w-full rounded-lg border border-slate-300 px-3 py-2"
            />
          </label>
          <button type="submit" className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800">
            <Plus className="h-3.5 w-3.5" /> Add Dimension Value
          </button>
          {msg && <span className="text-xs text-blue-700 font-medium">{msg}</span>}
        </form>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-xl bg-white border border-slate-200 p-5">
          <h2 className="text-base font-semibold text-slate-900 mb-3">Active Lookup Dimensions ({lookups.length})</h2>
          <div className="max-h-96 overflow-y-auto overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 text-slate-500 uppercase">
                <tr>
                  <th className="py-2 pr-3">Kind</th>
                  <th className="py-2 px-2">Value</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {lookups.map((l) => (
                  <tr key={l.id}>
                    <td className="py-2 pr-3 font-mono text-slate-500">{l.kind}</td>
                    <td className="py-2 px-2 font-medium text-slate-900">{l.value}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="rounded-xl bg-white border border-slate-200 p-5">
          <h2 className="text-base font-semibold text-slate-900 mb-3">Governance Audit Trail</h2>
          <div className="max-h-96 overflow-y-auto overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 text-slate-500 uppercase">
                <tr>
                  <th className="py-2 pr-2">Actor</th>
                  <th className="py-2 px-2">Action</th>
                  <th className="py-2 px-2">Entity</th>
                  <th className="py-2 pl-2">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {auditLogs.map((a) => (
                  <tr key={a.id}>
                    <td className="py-2 pr-2 font-medium text-slate-900">
                      {a.actor_name} <span className="text-slate-400">({a.actor_role})</span>
                    </td>
                    <td className="py-2 px-2 font-mono">{a.action}</td>
                    <td className="py-2 px-2">{a.entity_label}</td>
                    <td className="py-2 pl-2 text-slate-500">{a.details || "—"}</td>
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
