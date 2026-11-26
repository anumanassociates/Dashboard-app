"use client";

import React, { useRef, useState } from "react";
import * as XLSX from "xlsx";
import { Download, FileSpreadsheet, Upload } from "lucide-react";

export type ExcelEntityType =
  | "drawings"
  | "milestones"
  | "cost_items"
  | "change_orders"
  | "daily_site_logs"
  | "qaqc_ncrs"
  | "qaqc_inspections"
  | "hse_logs";

export const EXCEL_TEMPLATES: Record<
  ExcelEntityType,
  { label: string; filename: string; headers: string[]; sampleRow: Record<string, string | number> }
> = {
  drawings: {
    label: "Drawings Register",
    filename: "drawings-template.xlsx",
    headers: [
      "discipline",
      "location",
      "category",
      "sheet_no",
      "title",
      "level",
      "drawing_type",
      "expected_date",
      "rev_code",
      "submitted_date",
      "remark",
      "link",
    ],
    sampleRow: {
      discipline: "Architecture",
      location: "AB Building",
      category: "Floor Plan",
      sheet_no: "A-301",
      title: "Sample Typical Floor Layout",
      level: "Third Floor",
      drawing_type: "GFC",
      expected_date: "2026-04-01",
      rev_code: "R0",
      submitted_date: "2026-03-28",
      remark: "Issued for Construction",
      link: "",
    },
  },
  milestones: {
    label: "WBS Milestones",
    filename: "milestones-template.xlsx",
    headers: [
      "building",
      "discipline",
      "milestone_name",
      "baseline_date",
      "forecast_date",
      "planned_pct",
      "actual_pct",
      "planned_value",
      "earned_value",
      "is_critical",
      "status",
    ],
    sampleRow: {
      building: "AB Building",
      discipline: "Structure",
      milestone_name: "Level 5 Roof Slab Pour",
      baseline_date: "2026-04-15",
      forecast_date: "2026-04-15",
      planned_pct: 60,
      actual_pct: 55,
      planned_value: 8.5,
      earned_value: 7.9,
      is_critical: "true",
      status: "In Progress",
    },
  },
  cost_items: {
    label: "Cost & IPCs",
    filename: "cost-items-template.xlsx",
    headers: [
      "building",
      "cost_code",
      "category",
      "month_label",
      "budget_bac",
      "committed_po",
      "certified_ipc",
      "actual_paid",
      "earned_value",
    ],
    sampleRow: {
      building: "AB Building",
      cost_code: "MEP-04",
      category: "MEPF Packages",
      month_label: "2026-04",
      budget_bac: 12.0,
      committed_po: 11.2,
      certified_ipc: 9.5,
      actual_paid: 9.1,
      earned_value: 9.4,
    },
  },
  change_orders: {
    label: "Change Orders",
    filename: "change-orders-template.xlsx",
    headers: ["building", "co_number", "title", "amount", "status", "submitted_date", "reason"],
    sampleRow: {
      building: "CD Building",
      co_number: "VO-031",
      title: "Facade Louver Acoustic Baffle Upgrade",
      amount: 0.42,
      status: "Pending",
      submitted_date: "2026-03-15",
      reason: "Client Acoustic Revision",
    },
  },
  daily_site_logs: {
    label: "Daily Site Logs",
    filename: "daily-site-logs-template.xlsx",
    headers: [
      "log_date",
      "building",
      "trade",
      "planned_manpower",
      "actual_manpower",
      "equipment_name",
      "equipment_scheduled_hrs",
      "equipment_active_hrs",
      "work_summary",
    ],
    sampleRow: {
      log_date: "2026-03-10",
      building: "AB Building",
      trade: "Civil & Concreting",
      planned_manpower: 150,
      actual_manpower: 146,
      equipment_name: "Tower Crane TC-01",
      equipment_scheduled_hrs: 10,
      equipment_active_hrs: 9.5,
      work_summary: "Level 4 column concreting complete",
    },
  },
  qaqc_ncrs: {
    label: "QA/QC NCRs",
    filename: "qaqc-ncrs-template.xlsx",
    headers: ["building", "discipline", "ncr_no", "title", "severity", "status", "raised_date", "rework_cost"],
    sampleRow: {
      building: "AB Building",
      discipline: "Structure",
      ncr_no: "NCR-AB-099",
      title: "Cover block displacement on East core",
      severity: "Major",
      status: "Open",
      raised_date: "2026-03-10",
      rework_cost: 0.04,
    },
  },
  qaqc_inspections: {
    label: "WIR Inspections",
    filename: "qaqc-inspections-template.xlsx",
    headers: [
      "building",
      "discipline",
      "inspection_date",
      "total_inspections",
      "first_pass_approved",
      "snags_raised",
      "snags_closed",
    ],
    sampleRow: {
      building: "CD Building",
      discipline: "Architecture",
      inspection_date: "2026-03-10",
      total_inspections: 30,
      first_pass_approved: 27,
      snags_raised: 8,
      snags_closed: 7,
    },
  },
  hse_logs: {
    label: "HSE Safety Shift Logs",
    filename: "hse-logs-template.xlsx",
    headers: [
      "building",
      "log_date",
      "man_hours",
      "lti_count",
      "recordable_count",
      "near_misses",
      "unsafe_acts_raised",
      "unsafe_acts_closed",
      "permit_compliance_pct",
    ],
    sampleRow: {
      building: "AB Building",
      log_date: "2026-03-10",
      man_hours: 21500,
      lti_count: 0,
      recordable_count: 0,
      near_misses: 1,
      unsafe_acts_raised: 5,
      unsafe_acts_closed: 5,
      permit_compliance_pct: 98.5,
    },
  },
};

export function exportRowsToExcel(rows: Record<string, unknown>[], filename: string, sheetName = "Data") {
  const safeRows = rows.length > 0 ? rows : [{ Info: "No records available" }];
  const ws = XLSX.utils.json_to_sheet(safeRows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, sheetName.slice(0, 31));
  XLSX.writeFile(wb, filename);
}

interface ExcelImportExportProps {
  entityType: ExcelEntityType;
  existingRows: Record<string, unknown>[];
  onImported: (msg: string) => Promise<void> | void;
  onError: (msg: string) => void;
}

export function ExcelImportExportCard({ entityType, existingRows, onImported, onError }: ExcelImportExportProps) {
  const tpl = EXCEL_TEMPLATES[entityType];
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [previewRows, setPreviewRows] = useState<Record<string, unknown>[]>([]);
  const [fileName, setFileName] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);

  const downloadTemplate = () => {
    const ws = XLSX.utils.json_to_sheet([tpl.sampleRow], { header: tpl.headers });
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, tpl.label.slice(0, 31));
    XLSX.writeFile(wb, tpl.filename);
  };

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, { type: "array", cellDates: true });
      const firstSheet = wb.SheetNames[0];
      if (!firstSheet) {
        onError("Uploaded workbook has no sheets.");
        return;
      }
      const ws = wb.Sheets[firstSheet];
      const raw = XLSX.utils.sheet_to_json<Record<string, unknown>>(ws, { defval: "" });
      const cleaned = raw.map((row) => {
        const out: Record<string, unknown> = {};
        for (const [k, v] of Object.entries(row)) {
          out[k] = v instanceof Date ? v.toISOString().slice(0, 10) : v;
        }
        return out;
      });
      setFileName(file.name);
      setPreviewRows(cleaned);
    } catch (err) {
      onError(err instanceof Error ? err.message : "Could not read Excel file");
    }
  };

  const commitImport = async () => {
    if (previewRows.length === 0) return;
    setImporting(true);
    try {
      const res = await fetch("/api/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ entityType, rows: previewRows }),
      });
      const json = await res.json();
      if (!res.ok) {
        onError(json.error || "Excel import failed");
        return;
      }
      setPreviewRows([]);
      setFileName(null);
      if (fileRef.current) fileRef.current.value = "";
      await onImported(
        `Imported ${json.inserted} ${tpl.label} row(s) (${json.approval_status}).`
      );
    } catch (err) {
      onError(err instanceof Error ? err.message : "Network error during import");
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="rounded-xl bg-white border border-slate-200 p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
            <FileSpreadsheet className="h-4 w-4 text-emerald-600" />
            Excel Import &amp; Export — {tpl.label}
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Download the Excel template, fill rows in Excel (`.xlsx` / `.xls` / `.csv`), or export existing records.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={downloadTemplate}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <Download className="h-3.5 w-3.5 text-blue-600" />
            Download Template (.xlsx)
          </button>
          <button
            type="button"
            onClick={() => exportRowsToExcel(existingRows, `${entityType}-export.xlsx`, tpl.label)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <Download className="h-3.5 w-3.5 text-emerald-600" />
            Export Records ({existingRows.length})
          </button>
          <label className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 cursor-pointer">
            <Upload className="h-3.5 w-3.5" />
            <span>Choose Excel File</span>
            <input
              ref={fileRef}
              type="file"
              accept=".xlsx,.xls,.csv"
              onChange={handleFile}
              className="hidden"
            />
          </label>
        </div>
      </div>

      <div className="text-[11px] text-slate-500 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2">
        <strong>Template Columns:</strong> {tpl.headers.join(", ")}
      </div>

      {previewRows.length > 0 && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50/50 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs font-semibold text-emerald-900">
              Ready to import <strong>{previewRows.length}</strong> row(s) from <span className="underline">{fileName}</span>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={importing}
                onClick={commitImport}
                className="rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
              >
                {importing ? "Importing..." : `Confirm Import (${previewRows.length} Rows)`}
              </button>
              <button
                type="button"
                onClick={() => {
                  setPreviewRows([]);
                  setFileName(null);
                  if (fileRef.current) fileRef.current.value = "";
                }}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
              >
                Clear
              </button>
            </div>
          </div>
          <div className="overflow-x-auto max-h-48 overflow-y-auto bg-white rounded border border-emerald-100">
            <table className="w-full text-left text-[11px]">
              <thead className="bg-slate-50 border-b border-slate-200">
                <tr>
                  {Object.keys(previewRows[0]).slice(0, 8).map((col) => (
                    <th key={col} className="py-1.5 px-2 font-semibold text-slate-600">
                      {col}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {previewRows.slice(0, 5).map((row, idx) => (
                  <tr key={idx}>
                    {Object.keys(previewRows[0]).slice(0, 8).map((col) => (
                      <td key={col} className="py-1.5 px-2 text-slate-700 truncate max-w-[160px]">
                        {String(row[col] ?? "")}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
