"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { Lock, ArrowRight, ShieldCheck, Building2 } from "lucide-react";
import { useApp } from "@/components/AppContext";
import type { Role } from "@/lib/auth";

export default function LoginPage() {
  const router = useRouter();
  const { availableRoles, login } = useApp();
  const [selectedRole, setSelectedRole] = useState<Role>("PM");
  const [password, setPassword] = useState("••••••••");
  const [submitting, setSubmitting] = useState(false);

  const selectedUser = availableRoles.find((r) => r.role === selectedRole);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await login(selectedRole);
      router.push("/projects");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 flex items-center justify-center p-4">
      <div className="max-w-md w-full bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden">
        <div className="bg-gradient-to-r from-slate-900 via-blue-950 to-slate-900 p-6 text-white">
          <div className="flex items-center gap-3">
            <div className="h-11 w-11 rounded-xl bg-blue-600 flex items-center justify-center font-bold text-lg shadow-md">
              SP
            </div>
            <div>
              <h1 className="text-xl font-bold tracking-tight">SitePulse PMIS</h1>
              <p className="text-xs text-slate-300">Project-Based Construction Management Platform</p>
            </div>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
            <Lock className="h-3.5 w-3.5 text-blue-600" />
            <span>Workspace Sign In</span>
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-slate-700">Select User / Role</label>
            <select
              value={selectedRole}
              onChange={(e) => setSelectedRole(e.target.value as Role)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              {availableRoles.map((r) => (
                <option key={r.role} value={r.role}>
                  {r.name} — {r.title} ({r.role})
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-slate-700">Email</label>
            <input
              type="email"
              readOnly
              value={selectedUser?.email ?? "anita.verma@sitepulse.io"}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600"
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-slate-700">Password</label>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white py-2.5 text-sm font-semibold shadow-sm transition disabled:opacity-60"
          >
            <span>{submitting ? "Signing in..." : "Sign In to Projects"}</span>
            <ArrowRight className="h-4 w-4" />
          </button>

          <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
            <span className="inline-flex items-center gap-1">
              <Building2 className="h-3.5 w-3.5 text-slate-400" />
              Multi-Company Isolated
            </span>
            <span className="inline-flex items-center gap-1">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" />
              RBAC Protected
            </span>
          </div>
        </form>
      </div>
    </div>
  );
}
