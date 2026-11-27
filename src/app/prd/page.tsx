"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  FileText,
  Layers,
  ShieldCheck,
  TrendingUp,
  Database,
  FileSpreadsheet,
  CheckCircle2,
  AlertTriangle,
  Lock,
  ArrowRight,
  Printer,
  ChevronRight,
  ClipboardList,
  GitBranch,
  Server,
  KeyRound,
  ExternalLink,
} from "lucide-react";

export default function PrdMasterPage() {
  const [activeSection, setActiveSection] = useState<string>("summary");

  const scrollTo = (id: string) => {
    setActiveSection(id);
    const element = document.getElementById(id);
    if (element) {
      element.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  return (
    <div className="space-y-8 pb-16 print:p-0 print:space-y-4">
      {/* Top Banner / Document Header */}
      <div className="bg-gradient-to-r from-slate-900 via-blue-950 to-slate-900 text-white rounded-2xl p-6 md:p-8 shadow-sm border border-slate-800">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800/80 pb-6 mb-6">
          <div className="flex items-center gap-3">
            <div className="h-12 w-12 rounded-xl bg-blue-600 flex items-center justify-center font-bold text-xl text-white shadow-md">
              <FileText className="h-6 w-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold uppercase tracking-wider px-2 py-0.5 rounded bg-blue-500/20 text-blue-300 border border-blue-400/30">
                  Master Specification v2.0
                </span>
                <span className="text-xs font-semibold uppercase tracking-wider px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-400/30">
                  Production Implemented
                </span>
              </div>
              <h1 className="text-2xl md:text-3xl font-bold tracking-tight text-white mt-1">
                SitePulse CXO &amp; Inspection Management System (IMS)
              </h1>
              <p className="text-sm text-slate-400 mt-0.5">
                Comprehensive Product Requirements Document &amp; Architectural Blueprint
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 print:hidden">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium border border-slate-700 transition"
            >
              <Printer className="h-4 w-4" />
              Print / Save PDF
            </button>
            <Link
              href="/"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-medium transition shadow-sm"
            >
              Launch Dashboard
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>

        {/* Quick Nav Chips */}
        <div className="flex flex-wrap items-center gap-2 print:hidden">
          {[
            { id: "summary", label: "1. Executive Summary" },
            { id: "roles", label: "2. Roles & RBAC" },
            { id: "architecture", label: "3. Architecture & DB" },
            { id: "dashboard", label: "4. CXO Analytics" },
            { id: "input", label: "5. Input & PM Gate" },
            { id: "ims", label: "6. RFI/WIR IMS Workflow" },
            { id: "excel", label: "7. Excel Engine" },
            { id: "schema", label: "8. Data Dictionary" },
            { id: "supabase", label: "9. Cloud & Supabase Guide" },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => scrollTo(item.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition ${
                activeSection === item.id
                  ? "bg-blue-600 text-white"
                  : "bg-slate-800/80 text-slate-300 hover:bg-slate-700 hover:text-white"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {/* Section 1: Executive Summary */}
      <section id="summary" className="bg-white rounded-xl border border-slate-200 p-6 md:p-8 shadow-sm space-y-4">
        <div className="flex items-center gap-2 text-blue-600 font-semibold text-lg border-b border-slate-100 pb-3">
          <Layers className="h-5 w-5" />
          <span>1. Executive Summary &amp; Vision</span>
        </div>
        <p className="text-sm text-slate-700 leading-relaxed">
          <strong>SitePulse CXO &amp; IMS</strong> bridges executive-level decision making with ground-level construction execution. 
          Historically, construction projects suffer from fragmented data silos: design tracking in spreadsheets, 
          earned value and cost tracking in specialized scheduling tools, daily field progress on paper, and quality inspection 
          governance (ITP/RFI) in slow, manual paper cycles.
        </p>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2">
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
            <div className="text-xs font-semibold text-slate-500 uppercase tracking-wide">Pillar 1</div>
            <div className="text-base font-bold text-slate-900 mt-1">CXO Command Center</div>
            <p className="text-xs text-slate-600 mt-1">
              Read-only portfolio health, EVM S-Curves, LookAhead schedules, and PBIX-aligned drawing analytics.
            </p>
          </div>
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
            <div className="text-xs font-semibold text-slate-500 uppercase tracking-wide">Pillar 2</div>
            <div className="text-base font-bold text-slate-900 mt-1">PM Governed Inputs</div>
            <p className="text-xs text-slate-600 mt-1">
              Engineers enter data by discipline; Project Managers review, approve, reject, or request fixes before KPIs update.
            </p>
          </div>
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
            <div className="text-xs font-semibold text-slate-500 uppercase tracking-wide">Pillar 3</div>
            <div className="text-base font-bold text-slate-900 mt-1">High-Integrity IMS</div>
            <p className="text-xs text-slate-600 mt-1">
              Work-portion level RFI/WIR tracking, mandatory observation blocking, Hold Point release authority, and reinspection cycles.
            </p>
          </div>
        </div>
      </section>

      {/* Section 2: Roles & RBAC Matrix */}
      <section id="roles" className="bg-white rounded-xl border border-slate-200 p-6 md:p-8 shadow-sm space-y-4">
        <div className="flex items-center gap-2 text-emerald-600 font-semibold text-lg border-b border-slate-100 pb-3">
          <ShieldCheck className="h-5 w-5" />
          <span>2. Target Roles &amp; Role-Based Access Control (RBAC)</span>
        </div>
        <p className="text-sm text-slate-700">
          The system strictly enforces role-based workflows to maintain auditability and governance:
        </p>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border border-slate-200 rounded-lg overflow-hidden">
            <thead className="bg-slate-100 text-slate-700 font-semibold uppercase tracking-wider text-[11px]">
              <tr>
                <th className="p-3 border-b border-slate-200">Role</th>
                <th className="p-3 border-b border-slate-200">Designation</th>
                <th className="p-3 border-b border-slate-200">System Authority</th>
                <th className="p-3 border-b border-slate-200">Key Responsibilities</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-slate-700">
              <tr className="hover:bg-slate-50">
                <td className="p-3 font-semibold text-blue-600">CXO</td>
                <td className="p-3 font-medium">Chief Executive / Director</td>
                <td className="p-3"><span className="px-2 py-0.5 rounded bg-blue-100 text-blue-800 font-medium">Read-Only</span></td>
                <td className="p-3">High-level portfolio oversight, EVM curves, milestone health, risk evaluation.</td>
              </tr>
              <tr className="hover:bg-slate-50">
                <td className="p-3 font-semibold text-amber-600">PM</td>
                <td className="p-3 font-medium">Project Manager</td>
                <td className="p-3"><span className="px-2 py-0.5 rounded bg-amber-100 text-amber-800 font-medium">Approval &amp; Admin</span></td>
                <td className="p-3">Approve/Reject field submissions, change orders, budget variations, and overall delivery governance.</td>
              </tr>
              <tr className="hover:bg-slate-50">
                <td className="p-3 font-semibold text-purple-600">DESIGN</td>
                <td className="p-3 font-medium">Design &amp; Engineering Lead</td>
                <td className="p-3"><span className="px-2 py-0.5 rounded bg-purple-100 text-purple-800 font-medium">Design Submitter</span></td>
                <td className="p-3">Register new drawings, upload revision packages, log expected release dates and remarks.</td>
              </tr>
              <tr className="hover:bg-slate-50">
                <td className="p-3 font-semibold text-emerald-600">SITE_ENGINEER</td>
                <td className="p-3 font-medium">Site Execution Engineer</td>
                <td className="p-3"><span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 font-medium">Field Submitter</span></td>
                <td className="p-3">Log daily site manpower, equipment uptime, raise RFI requests, submit rectification evidence.</td>
              </tr>
              <tr className="hover:bg-slate-50">
                <td className="p-3 font-semibold text-teal-600">QAQC_ENGINEER</td>
                <td className="p-3 font-medium">Quality Control Engineer</td>
                <td className="p-3"><span className="px-2 py-0.5 rounded bg-teal-100 text-teal-800 font-medium">Internal Inspector</span></td>
                <td className="p-3">Inspect internal checklists, raise observations, verify contractor rectifications, submit RFIs to Consultant.</td>
              </tr>
              <tr className="hover:bg-slate-50">
                <td className="p-3 font-semibold text-rose-600">QAQC_MANAGER</td>
                <td className="p-3 font-medium">Quality Head</td>
                <td className="p-3"><span className="px-2 py-0.5 rounded bg-rose-100 text-rose-800 font-medium">Hold Point Authority</span></td>
                <td className="p-3">Sign off on critical quality non-conformances (NCRs) and execute <strong>Hold Point Releases</strong> (FR-019).</td>
              </tr>
              <tr className="hover:bg-slate-50">
                <td className="p-3 font-semibold text-indigo-600">CONSULTANT</td>
                <td className="p-3 font-medium">Supervising Consultant</td>
                <td className="p-3"><span className="px-2 py-0.5 rounded bg-indigo-100 text-indigo-800 font-medium">External Approver</span></td>
                <td className="p-3">Conduct independent inspection once internal QA/QC passes; approve or reject individual work-portions.</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      {/* Section 3: Architecture & Dual Database Layer */}
      <section id="architecture" className="bg-white rounded-xl border border-slate-200 p-6 md:p-8 shadow-sm space-y-4">
        <div className="flex items-center gap-2 text-indigo-600 font-semibold text-lg border-b border-slate-100 pb-3">
          <Server className="h-5 w-5" />
          <span>3. Architecture &amp; Dual Database Layer</span>
        </div>
        <p className="text-sm text-slate-700 leading-relaxed">
          The application implements an intelligent dual-engine persistence layer defined in <code className="text-blue-600 font-mono text-xs bg-blue-50 px-1 py-0.5 rounded">src/lib/db.ts</code>. 
          It allows local developers to work offline without setup, while production instances connect automatically to Supabase PostgreSQL:
        </p>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-2">
            <div className="flex items-center gap-2 font-semibold text-sm text-slate-900">
              <Database className="h-4 w-4 text-emerald-600" />
              <span>Production: Supabase PostgreSQL</span>
            </div>
            <p className="text-xs text-slate-600">
              When <code className="text-slate-800 font-mono">DATABASE_URL</code> is defined in Vercel or <code className="text-slate-800 font-mono">.env.local</code>, 
              the system connects using a connection pooler (<code className="text-slate-800 font-mono">pg</code> pool). 
              All tables and seed data auto-initialize on the first API request. Data remains permanent across serverless invocations.
            </p>
          </div>
          <div className="p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-2">
            <div className="flex items-center gap-2 font-semibold text-sm text-slate-900">
              <Server className="h-4 w-4 text-blue-600" />
              <span>Local Dev: Node.js SQLite Fallback</span>
            </div>
            <p className="text-xs text-slate-600">
              When <code className="text-slate-800 font-mono">DATABASE_URL</code> is absent, the system transparently creates a local SQLite database at 
              <code className="text-slate-800 font-mono"> data/dashboard.db</code> using Node 22&apos;s native <code className="text-slate-800 font-mono">node:sqlite</code> driver.
            </p>
          </div>
        </div>
      </section>

      {/* Section 4: CXO Analytics Dashboard */}
      <section id="dashboard" className="bg-white rounded-xl border border-slate-200 p-6 md:p-8 shadow-sm space-y-4">
        <div className="flex items-center gap-2 text-blue-600 font-semibold text-lg border-b border-slate-100 pb-3">
          <TrendingUp className="h-5 w-5" />
          <span>4. Executive CXO Analytics Dashboard (Read-Only)</span>
        </div>
        <p className="text-sm text-slate-700">
          Four dedicated pages provide multi-dimensional intelligence based exclusively on PM-approved records:
        </p>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
          <div className="p-4 rounded-lg border border-slate-200 bg-slate-50">
            <div className="font-bold text-slate-900 text-sm mb-1">Command Center (<code className="text-blue-600">/</code>)</div>
            <ul className="space-y-1 text-slate-600 list-disc list-inside">
              <li>6 Executive Domain RAG Health Cards</li>
              <li>EVM Cost S-Curve (BAC, EAC, PV, EV, AC)</li>
              <li>LookAhead Milestone Schedule Tracker</li>
              <li>Building Health Scorecards (AB, CD, EF, Master Plan)</li>
            </ul>
          </div>
          <div className="p-4 rounded-lg border border-slate-200 bg-slate-50">
            <div className="font-bold text-slate-900 text-sm mb-1">Design &amp; Drawings (<code className="text-blue-600">/design</code>)</div>
            <ul className="space-y-1 text-slate-600 list-disc list-inside">
              <li>140 Drawings across 8 Disciplines (Architecture, Structure, MEPF)</li>
              <li>LookUp Filter Variance Buckets (On Time, +7D, +14D, Beyond 14D)</li>
              <li>Discipline Bottleneck Matrix &amp; Revision Frequency</li>
              <li>Direct Excel &amp; CSV Register Export</li>
            </ul>
          </div>
          <div className="p-4 rounded-lg border border-slate-200 bg-slate-50">
            <div className="font-bold text-slate-900 text-sm mb-1">Schedule &amp; Cost (<code className="text-blue-600">/execution</code>)</div>
            <ul className="space-y-1 text-slate-600 list-disc list-inside">
              <li>Schedule Performance Index: <span className="font-mono text-slate-800">SPI = EV / PV</span></li>
              <li>Cost Performance Index: <span className="font-mono text-slate-800">CPI = EV / AC</span></li>
              <li>Estimate at Completion: <span className="font-mono text-slate-800">EAC = BAC / CPI</span></li>
              <li>Approved WBS Milestones, Change Orders &amp; Certified IPCs</li>
            </ul>
          </div>
          <div className="p-4 rounded-lg border border-slate-200 bg-slate-50">
            <div className="font-bold text-slate-900 text-sm mb-1">QA/QC, HSE &amp; Site Operations (<code className="text-blue-600">/site</code>)</div>
            <ul className="space-y-1 text-slate-600 list-disc list-inside">
              <li>Lost Time Injury Frequency Rate (<span className="font-mono text-slate-800">LTIFR = 0.00</span>)</li>
              <li>1.42M+ Safe Man-Hours &amp; Hazard Closure %</li>
              <li>First-Pass Inspection Pass Rate &amp; Open NCR Rework Cost</li>
              <li>Shift Manpower Distribution &amp; Equipment Uptime %</li>
            </ul>
          </div>
        </div>
      </section>

      {/* Section 5: Operational Input & PM Approvals */}
      <section id="input" className="bg-white rounded-xl border border-slate-200 p-6 md:p-8 shadow-sm space-y-4">
        <div className="flex items-center gap-2 text-emerald-600 font-semibold text-lg border-b border-slate-100 pb-3">
          <ClipboardList className="h-5 w-5" />
          <span>5. Operational Input Workspace &amp; PM Approval Gate</span>
        </div>
        <p className="text-sm text-slate-700 leading-relaxed">
          Operational data is protected by a two-stage governance gate. Junior engineers cannot push data straight into executive reports:
        </p>
        <div className="p-4 rounded-xl border border-emerald-200 bg-emerald-50/50 space-y-3">
          <div className="text-sm font-bold text-emerald-900">Governance Workflow Flowchart</div>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="px-3 py-1 rounded bg-white border border-slate-300 font-medium text-slate-800 shadow-xs">
              1. Engineer Inputs Data (or Excel Batch Import)
            </span>
            <ChevronRight className="h-4 w-4 text-emerald-600" />
            <span className="px-3 py-1 rounded bg-amber-100 border border-amber-300 font-semibold text-amber-900 shadow-xs">
              2. Stored as &quot;Pending PM Approval&quot;
            </span>
            <ChevronRight className="h-4 w-4 text-emerald-600" />
            <span className="px-3 py-1 rounded bg-blue-100 border border-blue-300 font-semibold text-blue-900 shadow-xs">
              3. PM Reviews in Approvals Cockpit
            </span>
            <ChevronRight className="h-4 w-4 text-emerald-600" />
            <span className="px-3 py-1 rounded bg-emerald-600 text-white font-semibold shadow-xs">
              4. Approved Data Reflects in CXO Dashboards
            </span>
          </div>
          <div className="pt-2 text-xs text-slate-600 border-t border-emerald-200/60">
            <strong>Interactive Fix &amp; Resubmit:</strong> If the PM requests changes or rejects a record, the original submitter sees the PM&apos;s comment in their submitted records table, clicks &quot;Fix &amp; Resubmit&quot;, updates the fields, and routes it directly back into the PM queue.
          </div>
        </div>
      </section>

      {/* Section 6: Inspection Management System (RFI/WIR IMS) */}
      <section id="ims" className="bg-white rounded-xl border border-slate-200 p-6 md:p-8 shadow-sm space-y-4">
        <div className="flex items-center gap-2 text-rose-600 font-semibold text-lg border-b border-slate-100 pb-3">
          <GitBranch className="h-5 w-5" />
          <span>6. Inspection Management System (RFI / WIR IMS)</span>
        </div>
        <p className="text-sm text-slate-700">
          Implemented strictly per the 14-page construction Inspection Management System PRD (v1.0):
        </p>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
          <div className="p-4 rounded-lg border border-slate-200 bg-slate-50 space-y-2">
            <div className="font-bold text-slate-900 text-sm">Key Functional Requirements (FR)</div>
            <ul className="space-y-1.5 text-slate-700">
              <li><strong>FR-001/002:</strong> 4-Step interactive request wizard (Location, Work Details, Multi Work-Portions, Drawings/ITP).</li>
              <li><strong>FR-004:</strong> Atomic project numbering: <code className="bg-slate-200 px-1 rounded font-mono">RFI-SP-YYYY-NNNN</code>.</li>
              <li><strong>FR-007:</strong> Work-portion granularity (each portion has its own grid ref, qty, UOM, and status).</li>
              <li><strong>FR-009:</strong> Sequential Approval Gate: Consultant cannot inspect until Internal QA/QC passes.</li>
              <li><strong>FR-011:</strong> Mandatory observation creation on checklist failure.</li>
              <li><strong>FR-012:</strong> Append-only rectification submissions with QA/QC verification.</li>
              <li><strong>FR-016/017:</strong> Reinspection cycles (<code className="bg-slate-200 px-1 rounded font-mono">C1, C2...</code>) resetting rejected portions to Internal QA/QC.</li>
              <li><strong>FR-019:</strong> Hold Point release locked exclusively to <code className="bg-slate-200 px-1 rounded font-mono">QAQC_MANAGER</code>.</li>
              <li><strong>FR-020:</strong> Immutable cycle snapshot reports with Excel export.</li>
            </ul>
          </div>

          <div className="p-4 rounded-lg border border-slate-200 bg-slate-50 space-y-2">
            <div className="font-bold text-slate-900 text-sm">Work-Portion State Machine</div>
            <div className="p-3 bg-white rounded border border-slate-200 font-mono text-[11px] space-y-1 text-slate-700">
              <div>[Site Engineer Submits]</div>
              <div className="text-amber-600 font-semibold">  ↳ PENDING_INTERNAL</div>
              <div>[Internal QA/QC Inspects]</div>
              <div className="text-rose-600">  ↳ INTERNAL_REJECTED (Checklist Failed)</div>
              <div className="text-teal-600 font-semibold">  ↳ INTERNAL_APPROVED (Passes Checklist)</div>
              <div>[Submitted to Third-Party Consultant]</div>
              <div className="text-blue-600">  ↳ CONSULTANT_PENDING</div>
              <div className="text-emerald-600 font-semibold">  ↳ CONSULTANT_APPROVED (Released)</div>
              <div className="text-rose-600">  ↳ CONSULTANT_REJECTED (Rolls to C2)</div>
            </div>
            <p className="text-[11px] text-slate-500">
              Aggregate Request Status derives automatically: Draft → Submitted → Active → Partially Approved → Closed.
            </p>
          </div>
        </div>
      </section>

      {/* Section 7: Excel Engine */}
      <section id="excel" className="bg-white rounded-xl border border-slate-200 p-6 md:p-8 shadow-sm space-y-4">
        <div className="flex items-center gap-2 text-teal-600 font-semibold text-lg border-b border-slate-100 pb-3">
          <FileSpreadsheet className="h-5 w-5" />
          <span>7. Universal Excel Import &amp; Export Engine</span>
        </div>
        <p className="text-sm text-slate-700">
          Every entity in the system supports seamless two-way spreadsheet interoperability powered by SheetJS (<code className="text-slate-800 font-mono">xlsx</code>):
        </p>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
          {[
            "1. Drawings Register",
            "2. WBS Milestones",
            "3. Cost Items & IPCs",
            "4. Change Orders",
            "5. Daily Site Logs",
            "6. QA/QC NCRs",
            "7. HSE Observations",
            "8. RFI Requests",
          ].map((entity) => (
            <div key={entity} className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 font-medium text-slate-700 flex items-center gap-2">
              <CheckCircle2 className="h-3.5 w-3.5 text-teal-600 shrink-0" />
              <span>{entity}</span>
            </div>
          ))}
        </div>
        <p className="text-xs text-slate-600">
          Features include: one-click sample template generator, in-browser file preview table with row counting, and atomic batch ingestion with error feedback.
        </p>
      </section>

      {/* Section 8: Relational Data Dictionary */}
      <section id="schema" className="bg-white rounded-xl border border-slate-200 p-6 md:p-8 shadow-sm space-y-4">
        <div className="flex items-center gap-2 text-slate-900 font-semibold text-lg border-b border-slate-100 pb-3">
          <Database className="h-5 w-5 text-blue-600" />
          <span>8. Relational Data Dictionary</span>
        </div>
        <p className="text-sm text-slate-700">
          Full relational model supporting ACID compliance, referential integrity, and cascading deletions:
        </p>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
          <div className="p-3 rounded-lg border border-slate-200 bg-slate-50">
            <span className="font-bold text-slate-900">drawings &amp; drawing_revisions</span>
            <p className="text-slate-600 text-[11px] mt-0.5">Sheet numbers, revision timeline (R0-R7), discipline, delays, status.</p>
          </div>
          <div className="p-3 rounded-lg border border-slate-200 bg-slate-50">
            <span className="font-bold text-slate-900">wbs_milestones &amp; cost_items</span>
            <p className="text-slate-600 text-[11px] mt-0.5">Baseline vs actual dates, weights, BAC budgets, certified IPCs, change orders.</p>
          </div>
          <div className="p-3 rounded-lg border border-slate-200 bg-slate-50">
            <span className="font-bold text-slate-900">daily_site_logs, qaqc_ncrs &amp; hse_logs</span>
            <p className="text-slate-600 text-[11px] mt-0.5">Trade manpower, equipment uptime %, NCR severity, rework cost, LTIFR metrics.</p>
          </div>
          <div className="p-3 rounded-lg border border-slate-200 bg-slate-50">
            <span className="font-bold text-slate-900">rfi_requests &amp; rfi_work_portions</span>
            <p className="text-slate-600 text-[11px] mt-0.5">Parent RFI records, Hold Point state, child work-portions with dual inspection states.</p>
          </div>
          <div className="p-3 rounded-lg border border-slate-200 bg-slate-50">
            <span className="font-bold text-slate-900">rfi_checklist_templates &amp; rfi_checklist_items</span>
            <p className="text-slate-600 text-[11px] mt-0.5">Reusable ITP inspection templates, tolerance criteria, Pass/Fail/NA responses.</p>
          </div>
          <div className="p-3 rounded-lg border border-slate-200 bg-slate-50">
            <span className="font-bold text-slate-900">rfi_observations, rectifications &amp; verifications</span>
            <p className="text-slate-600 text-[11px] mt-0.5">Non-conformance lifecycle, contractor rectification history, QA/QC verification sign-offs.</p>
          </div>
        </div>
      </section>

      {/* Section 9: Cloud Persistence & Supabase Guide */}
      <section id="supabase" className="bg-white rounded-xl border border-slate-200 p-6 md:p-8 shadow-sm space-y-4">
        <div className="flex items-center gap-2 text-amber-600 font-semibold text-lg border-b border-slate-100 pb-3">
          <KeyRound className="h-5 w-5" />
          <span>9. Cloud Persistence &amp; Supabase PostgreSQL Connection Guide</span>
        </div>
        <p className="text-sm text-slate-700 leading-relaxed">
          To ensure input data, PM approvals, and RFI cycles persist permanently on Vercel:
        </p>

        {/* Highlighted Warning Box for the Password Auth Error */}
        <div className="p-4 rounded-xl border border-amber-300 bg-amber-50 space-y-2">
          <div className="flex items-center gap-2 text-amber-900 font-bold text-xs uppercase tracking-wide">
            <AlertTriangle className="h-4 w-4 text-amber-600" />
            <span>Resolving &quot;password authentication failed for user &apos;postgres&apos;&quot;</span>
          </div>
          <p className="text-xs text-amber-800 leading-relaxed">
            If Vercel logs or your UI shows a password error, verify these two common root causes:
          </p>
          <ol className="text-xs text-amber-900 list-decimal list-inside space-y-1 pl-1">
            <li>
              <strong>Special Characters in Password:</strong> If your Supabase database password contains characters like <code className="bg-amber-100 px-1 rounded font-mono">@</code>, <code className="bg-amber-100 px-1 rounded font-mono">:</code>, <code className="bg-amber-100 px-1 rounded font-mono">/</code>, or <code className="bg-amber-100 px-1 rounded font-mono">#</code>, they must be URL-encoded (e.g. <code className="bg-amber-100 px-1 rounded font-mono">@</code> becomes <code className="bg-amber-100 px-1 rounded font-mono">%40</code>).
            </li>
            <li>
              <strong>Reset Password in Supabase:</strong> Open your Supabase project → <strong>Project Settings → Database → Reset Database Password</strong>. Set a clean alphanumeric password, copy the transaction pooler connection string, and paste it into Vercel&apos;s <code className="bg-amber-100 px-1 rounded font-mono">DATABASE_URL</code> environment variable.
            </li>
            <li>
              <strong>Use Transaction Pooler (Port 6543):</strong> In Supabase &gt; Connect, select <strong>Transaction Pooler (port 6543)</strong>, which is required for Vercel Serverless execution.
            </li>
          </ol>
        </div>

        <div className="p-4 rounded-lg bg-slate-900 text-slate-100 text-xs font-mono overflow-x-auto space-y-1">
          <div className="text-slate-400"># Format for Vercel Environment Variable (DATABASE_URL):</div>
          <div className="text-emerald-400">
            postgresql://postgres.[YOUR-PROJECT-REF]:[YOUR-PASSWORD]@aws-0-[REGION].pooler.supabase.com:6543/postgres
          </div>
        </div>
      </section>

      {/* Footer Acknowledgement */}
      <div className="text-center text-xs text-slate-400 pt-6 border-t border-slate-200">
        SitePulse CXO &amp; Inspection Management System · Product Requirements Document v2.0 · November 2026
      </div>
    </div>
  );
}
