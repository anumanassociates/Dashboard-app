# Product Requirements Document (PRD)
## SitePulse CXO & Inspection Management System (IMS)
**Version:** 2.0 (Master Unified Specification)  
**Status:** Approved & Implemented  
**Date:** November 2026  
**Authors:** DeepMind Engineering & Construction Operations Architecture Team  

---

## 1. Executive Summary & Vision

### 1.1 Problem Statement
In large-scale commercial real estate and infrastructure projects, project health data is heavily siloed across disparate tools:
- Design deliverables tracked in disjointed spreadsheets or Power BI reports.
- Schedule milestones and earned value progress managed in isolated Primavera/P6 schedules.
- Daily field logs and workforce numbers written in physical site diaries or WhatsApp groups.
- ISO/ITP Quality and Safety inspections managed through paperwork, leading to delayed consultant sign-offs, untracked rework, and unreleased hold points.

### 1.2 System Vision
**SitePulse CXO & IMS** is an enterprise-grade, dual-workspace construction platform providing:
1. **Executive CXO Command Center (Read-Only)**: Real-time project health across 6 domains, Schedule & Cost EVM S-Curves, PBIX-aligned drawing registers, safety metrics (LTIFR), and quality inspection bottlenecks.
2. **Operational Data Input & Governance Hub (`/input`)**: Role-based operational entry for Site Engineers, Design Leads, and QA/QC teams, strictly guarded by a Project Manager (PM) approval gate before entering executive dashboards.
3. **Enterprise Inspection Management System (RFI/WIR IMS)**: Work-portion granular inspection lifecycle compliant with ISO 9001 and high-integrity construction Inspection & Test Plans (ITP), featuring Hold Point control, sequential consultant gating, observation tracking, and reinspection cycles.
4. **Cloud Persistence & Spreadsheet Interchangeability**: Zero-friction Excel bulk import/export and dual-database persistence (PostgreSQL on Supabase for Vercel Serverless, with zero-config local SQLite fallback).

---

## 2. Target Personas & Role-Based Access Control (RBAC)

The system enforces 7 distinct operational roles across two separated workspaces:

| Role Code | Role Name | System Authority & Scope | Default Workspace |
| :--- | :--- | :--- | :--- |
| `CXO` | Chief Executive / Project Director | Read-only executive visibility across all dashboards, portfolio KPIs, and audit trails. Cannot enter field data. | `/` (Command Center) |
| `PM` | Project Manager | Full operational authority: can create/edit all data, review/approve/reject submissions, and override workflow gates. | `/input?tab=approvals` |
| `DESIGN` | Design & Engineering Lead | Authority over Drawing Register, Revision logs, and architectural/structural deliverables. | `/input?tab=design` |
| `SITE_ENGINEER` | Site & Execution Engineer | Daily site logs (manpower, equipment uptime, weather), WBS milestone actuals, and initial RFI raising. | `/input?tab=daily_log` |
| `QAQC_ENGINEER` | Quality Control Engineer | Conducts internal QA/QC checklist inspections, logs field observations, and submits RFIs to Consultant. | `/input?tab=quality_safety` |
| `QAQC_MANAGER` | Quality Manager / Head of QA | Overall quality governance, NCR sign-offs, and **exclusive Hold Point release authority** (FR-019). | `/input?tab=quality_safety` |
| `CONSULTANT` | Client / Supervising Consultant | Third-party inspection authority: signs off, comments, or rejects work-portions once internal QA/QC passes. | `/input?tab=quality_safety` |

---

## 3. System Architecture & Technical Stack

```mermaid
flowchart TD
    subgraph Frontend["Presentation Layer (Next.js 15 App Router)"]
        A[CXO Dashboard Pages: /, /design, /execution, /site]
        B[Operational Input Workspace: /input]
        C[RFI/WIR IMS Workspace: 4-Step Wizard & Detail Cockpit]
        D[Universal Excel Tools: SheetJS Import/Export]
    end

    subgraph API["Backend API Layer (Route Handlers)"]
        API1["/api/dashboard (Cached Aggregations)"]
        API2["/api/input & /api/approvals (PM Gate)"]
        API3["/api/rfi (Atomic Numbering & Work-Portion State Machine)"]
        API4["/api/import (Atomic Batch Ingestion)"]
    end

    subgraph DataLayer["Dual-Engine Data Access Layer (src/lib/db.ts)"]
        DL["Auto-detects DATABASE_URL"]
        PG[("Supabase PostgreSQL (Connection Pooling)")]
        SQLITE[("Local Dev SQLite (node:sqlite)")]
    end

    A --> API1
    B --> API2
    C --> API3
    D --> API4
    API1 & API2 & API3 & API4 --> DL
    DL -->|Production / Vercel| PG
    DL -->|Local Development| SQLITE
```

### 3.1 Technology Matrix
- **Framework:** Next.js 15.2+ (App Router, Server-Side API routes, React 19 Client Components).
- **Styling:** Tailwind CSS with Lucide React iconography and responsive viewport containers.
- **Database Engine:** Dual-mode client abstraction (`DbClient` in `src/lib/db.ts`):
  - **Cloud:** PostgreSQL via `pg` connection pooler (optimized for Supabase Transaction Pooler port `6543`).
  - **Local:** Built-in `node:sqlite` for zero-setup, offline local development.
- **Data Ingestion:** SheetJS (`xlsx`) for client-side and server-side XLSX/CSV parsing and export.

---

## 4. Module Specifications

### 4.1 Module 1: Executive CXO Dashboard (Read-Only)
Designed for C-suite and project directors to evaluate project health in seconds. All metrics derive exclusively from **PM-approved master data**.

#### 1. Command Center (`/`)
- **6 Domain RAG Cards**:
  - `Design & Drawings`: Total drawings, Received vs. Commented vs. Pending, average submission delay.
  - `Schedule & Milestones`: Current SPI, baseline vs. actual milestone progression.
  - `Cost & EVM`: BAC ($24.8M), EAC, CPI, Certified IPCs vs. Pending Claims.
  - `Quality & ITP`: First-pass inspection rate %, open NCR count, rework cost estimate.
  - `HSE & Safety`: Safe man-hours (1.42M+), LTIFR (0.00), open hazard closure %.
  - `Workforce & Equipment`: Active headcount, average plant/equipment uptime %.
- **EVM S-Curve Visualizer**: Cumulative Planned Value (PV), Earned Value (EV), and Actual Cost (AC).
- **Building Health Scorecard**: Breakdown across AB Building, CD Building, EF Building, and Master Plan.

#### 2. Design & Drawings Analytics (`/design`)
- Built to match the 18 visuals of `Drawing_Dashboard.pbix` and 140 drawing rows from the 8 Google Sheet discipline tabs (`Architecture`, `Structure`, `Mechanical`, `Electrical`, `Plumbing`, `FireFighting`, `MEPF`, `Landscape`).
- **LookUp Filter Slicer**: Categorizes drawings into variance buckets (`On Time`, `+7 Days`, `+14 Days`, `Beyond 14 days`).
- **Discipline Bottleneck Matrix**: Highlights overdue deliverables and high-revision drawings.
- **Export**: Real-time export to Excel/CSV.

#### 3. Schedule & Cost Analytics (`/execution`)
- **Earned Value Management (EVM)**:
  - $\text{Schedule Performance Index (SPI)} = \frac{EV}{PV}$
  - $\text{Cost Performance Index (CPI)} = \frac{EV}{AC}$
  - $\text{Estimate at Completion (EAC)} = \frac{BAC}{CPI}$
- **Milestone Schedulers**: Critical path milestone tracking with baseline dates, actual finish dates, and delay calculations.
- **Cost Items & Variations**: Budget breakdown and registered change orders.

#### 4. QA/QC, Safety & Field Operations (`/site`)
- **Safety**: Safe man-hours, Lost Time Injury Frequency Rate (LTIFR), and open observation turnaround.
- **Quality**: NCR severity distribution, root cause tracking, and inspection first-pass yield.
- **Field Productivity**: Manpower breakdown by trade and equipment uptime.

---

### 4.2 Module 2: Operational Data Input Workspace (`/input`)

#### Sub-Navigation & Input Categories
The input workspace is bifurcated on the left sidebar and split into 5 core categories with multi-form top tabs:
1. **Design & Drawings**: Submit new drawing deliverables, revision history, and discipline metadata.
2. **Schedule & Cost**:
   - `Add WBS Milestone`: Baseline date, target date, completion status, weightage %.
   - `Add Change Order / Cost Item`: Variation claims, approved cost items.
3. **Daily Site Log**:
   - Daily shift logs: Trade manpower counts, active equipment, weather condition, delays.
4. **Quality & Safety**:
   - `Log HSE Observation`: Hazard reporting with priority and corrective actions.
   - `Issue QA/QC NCR`: Non-conformance reports with root cause and estimated rework cost.
   - `RFI / WIR Inspections (PRD)`: Full inspection management lifecycle.
5. **PM Approvals Cockpit**:
   - Centralized triage interface for the Project Manager.
   - Filter by status (`Pending PM Approval`, `Approved`, `Changes Requested`, `Rejected`).
   - One-click actions: **Approve**, **Request Changes**, **Reject** with mandatory PM remarks.
   - **Fix & Resubmit Workflow**: Submitting engineers can edit rejected or changes-requested items and resubmit directly back to the PM review queue.

---

### 4.3 Module 3: Inspection Management System (RFI / WIR IMS)

Complies with the 14-page construction PRD specification for Requests for Inspection (RFI) / Work Inspection Requests (WIR).

#### 1. 4-Step Interactive Creation Wizard
1. **Step 1: Location & Discipline**: Select Building, Level, Grid/Zone, Discipline (Civil, Structure, MEP, Finishes).
2. **Step 2: Activity & Details**: Select Activity, Sub-activity, Inspection Type (Hold Point vs Witness Point), Contractor.
3. **Step 3: Work-Portion Granularity**: Add one or multiple discrete work portions (e.g. `WP-01: Beam Reinforcement Grid A-C`, `WP-02: Column Starter Grid B1`), each with its own location, quantity, unit of measurement, and grid reference.
4. **Step 4: Drawing References & ITP Checklists**: Link approved drawing number, revision, and select standardized ITP checklist template.

#### 2. Atomic Server-Side Sequence Numbering
- Requests automatically receive an immutable reference: `RFI-SP-YYYY-NNNN` (e.g., `RFI-SP-2026-0004`).
- Concurrency-safe atomic increment via `rfi_sequences` table.

#### 3. Dual-Tier Work-Portion State Machine
Each work-portion moves through an independent dual-status state machine:

```mermaid
stateDiagram-v2
    [*] --> PENDING_INTERNAL: Site Engineer Submits
    PENDING_INTERNAL --> INTERNAL_REJECTED: QA/QC Fails Checklist
    PENDING_INTERNAL --> INTERNAL_APPROVED: QA/QC Passes Checklist
    INTERNAL_APPROVED --> CONSULTANT_PENDING: Submitted to Consultant
    CONSULTANT_PENDING --> CONSULTANT_APPROVED: Consultant Approves (Released)
    CONSULTANT_PENDING --> CONSULTANT_REJECTED: Consultant Rejects
    CONSULTANT_REJECTED --> REINSPECTION_CYCLE: Rolls over to C2 (Reset to Internal QA/QC)
```

- **Derived Aggregate Status**:
  - `Draft`: Not yet submitted.
  - `Submitted`: Awaiting internal QA/QC review.
  - `Active`: Under review or partially inspected.
  - `Partially Approved`: Some portions approved, others pending or requiring rectification.
  - `Closed`: 100% of work portions approved by Consultant and Hold Point released.
  - `Returned`: Returned to Site Engineer for revisions.
  - `Cancelled`: Withdrawn by contractor.

#### 4. Critical Business Rules Implemented
- **Sequential Approval Gate**: Third-party Consultant cannot inspect or approve until Internal QA/QC Engineer passes the portion.
- **Mandatory Observation Blocking (FR-011)**: If any checklist item fails, the system blocks approval until an open observation is created with description and corrective action.
- **Append-Only Rectification (FR-012)**: Engineers submit rectification notes and evidence. QA/QC must verify rectification before re-approving.
- **Hold Point Governance (FR-019)**: If marked as a Hold Point, downstream casting or closing of work is physically blocked until released exclusively by `QAQC_MANAGER`.
- **Reinspection Cycles (FR-016 & FR-017)**: Creating a new cycle (`C1 -> C2 -> C3`) automatically copies unresolved or rejected portions, resets consultant-rejected items to Internal QA/QC inspection, and archives the previous cycle.
- **Immutable Cycle Reports (FR-020)**: Generates timestamped, non-repudiable inspection summaries with export to Excel.

---

### 4.4 Module 4: Excel Import & Export Engine

- Built with SheetJS (`xlsx`) for bi-directional spreadsheet interchangeability.
- **Entities Supported for Bulk Import/Export**:
  1. `drawings` (Architecture, Structure, MEPF, etc.)
  2. `wbs_milestones` (Schedule & Progress)
  3. `cost_items` (Budgets & Certified IPCs)
  4. `change_orders` (Variations)
  5. `daily_site_logs` (Manpower & Site Events)
  6. `qaqc_ncrs` (Quality Non-Conformances)
  7. `hse_logs` (Safety Observations)
  8. `rfi_requests` (Inspection Registers)
- **Features**:
  - Download pre-formatted sample Excel template with validation constraints.
  - Client-side preview table before ingestion.
  - Server-side atomic batch processing via `/api/import` with row-by-row error reporting.

---

## 5. Database Schema Reference

The system employs a relational schema supporting both PostgreSQL and SQLite:

### Core Tables
1. `drawings`: Document metadata, sheet numbers, disciplines, submission/expected dates, current revision, status (`Received`, `Commented`, `Pending`), delay days, approval status.
2. `drawing_revisions`: Child revision tracking (`R0` through `R7`) with dates and review remarks.
3. `wbs_milestones`: Work Breakdown Structure schedule, baseline start/finish, actual finish, weightage %, status.
4. `cost_items`: Cost codes, budget BAC, certified amounts, claims.
5. `change_orders`: Scope changes, cost impact, approval status.
6. `daily_site_logs`: Log date, building, shift, civil/mep/finishing manpower, equipment uptime %, weather.
7. `qaqc_ncrs`: Non-conformance reports, severity (`Major`, `Minor`, `Critical`), root cause, rework cost, status.
8. `hse_logs`: Safety incidents, observation types, priority, LTIFR relevance, closure date.
9. `audit_logs`: Timestamped, immutable log of every status change, approval, and rejection across the system.
10. `lookup_values`: Configurable dropdown dictionaries for buildings, disciplines, levels, and trades.

### RFI / WIR IMS Tables
11. `rfi_sequences`: Atomic sequence counters for project numbers.
12. `rfi_checklist_templates`: Standardized inspection templates with ITP references.
13. `rfi_checklist_items`: Items with order, tolerance criteria, and mandatory flags.
14. `rfi_requests`: Master RFI records, location, cycle counter, aggregate status, hold point state.
15. `rfi_work_portions`: Granular work-portion records with internal and consultant statuses.
16. `rfi_cycles`: Versioned inspection cycles (`C1, C2...`).
17. `rfi_checklist_responses`: Item-by-item Pass/Fail/NA records per cycle.
18. `rfi_observations`: Non-conformance observations linked to checklist failures.
19. `rfi_rectifications`: Append-only rectification submissions from site engineers.
20. `rfi_verifications`: QA/QC sign-off on rectification actions.
21. `rfi_cycle_reports`: Immutable historical cycle snapshot reports.

---

## 6. Cloud Persistence & Supabase Integration

### 6.1 Architecture
The application runs on Vercel Serverless. To ensure zero data loss during serverless container restarts:
- When `DATABASE_URL` is configured in Vercel environment variables, the system connects directly to **Supabase PostgreSQL** with connection pooling.
- Schema creation and seed data execution occur idempotently on startup.
- Offline local development automatically falls back to SQLite (`data/dashboard.db`).

### 6.2 Resolving `password authentication failed for user "postgres"`
When connecting Supabase to Vercel:
1. **Password Special Characters**: If your database password contains characters like `@`, `#`, `:`, or `/`, they must be percent-encoded (e.g. `@` becomes `%40`).
2. **Transaction Pooler Connection**: Use Supabase port `6543` with the pooler URL:
   `postgresql://postgres.[REF]:[ENCODED_PASSWORD]@aws-0-[REGION].pooler.supabase.com:6543/postgres`
3. **Password Reset**: If authentication fails, go to **Supabase Dashboard → Project Settings → Database → Reset Database Password**, update the password, and update `DATABASE_URL` in Vercel.

---

## 7. Verification & Acceptance Criteria

| ID | Test Scenario | Acceptance Criteria | Implemented |
| :--- | :--- | :--- | :--- |
| **AC-01** | Executive Dashboard Isolation | CXO role cannot edit, delete, or submit operational data. | Yes |
| **AC-02** | PM Approval Gate | Data submitted by engineers does not appear in CXO KPIs until approved by PM. | Yes |
| **AC-03** | Fix & Resubmit | Rejected or Changes Requested items can be edited and resubmitted without recreating. | Yes |
| **AC-04** | Sequential Inspection Gate | Consultant cannot approve an RFI work-portion until Internal QA/QC passes it. | Yes |
| **AC-05** | Mandatory Observation Blocking | Failing a checklist item without logging an observation blocks submission. | Yes |
| **AC-06** | Hold Point Authority | Only `QAQC_MANAGER` can sign off and release Hold Points. | Yes |
| **AC-07** | Reinspection Cycle Rollover | Initiating Cycle 2 carries forward rejected portions and resets them to Internal QA/QC. | Yes |
| **AC-08** | Excel Interoperability | All 8 operational entities can be exported and imported in bulk via XLSX templates. | Yes |
| **AC-09** | Dual-Database Fallback | System functions seamlessly on SQLite locally and on Supabase PostgreSQL in production. | Yes |
