import { getDb, type ApprovalStatus, type DbClient } from "./db";
import { getRfiOverviewPayload } from "./rfi";
import { getComputedWbsNodes } from "./v12";

export interface DashboardFilters {
  projectId?: number;
  building?: string;
  discipline?: string;
  lookupBucket?: string;
  status?: string;
}

export interface ComputedDrawing {
  id: number;
  discipline: string;
  location: string;
  category: string;
  sheetNo: string | null;
  title: string;
  level: string;
  drawingType: string;
  expectedDate: string | null;
  link: string | null;
  currentRev: string | null;
  currentRemark: string | null;
  latestSubmittedDate: string | null;
  revisionCount: number;
  status: "Commented" | "Received" | "Pending";
  delayDays: number | null;
  lookupBucket: string;
  approvalStatus: ApprovalStatus;
  pmComment: string | null;
  createdBy: string;
}

const LOOKUP_BUCKET_ORDER = [
  "14 days Ahead",
  "On Time",
  "+7 Days",
  "+14 Days",
  "Beyond 14 days",
  "-7 Days",
  "-14 Days",
];

function diffDays(aIso: string, bIso: string): number {
  const a = Date.parse(`${aIso}T00:00:00Z`);
  const b = Date.parse(`${bIso}T00:00:00Z`);
  return Math.round((a - b) / 86_400_000);
}

function classifyLookupBucket(delayDays: number | null, status: string): string {
  if (delayDays === null) {
    return status === "Pending" ? "Beyond 14 days" : "On Time";
  }
  if (delayDays <= -14) return "14 days Ahead";
  if (delayDays <= -7) return "-14 Days";
  if (delayDays < 0) return "-7 Days";
  if (delayDays === 0) return "On Time";
  if (delayDays <= 7) return "+7 Days";
  if (delayDays <= 14) return "+14 Days";
  return "Beyond 14 days";
}

async function getAllLookups(db: DbClient) {
  const rows = await db.query<{ kind: string; value: string }>(
    "SELECT kind, value FROM lookup_values WHERE is_active = 1 ORDER BY sort_order ASC, value ASC"
  );

  const grouped: Record<string, string[]> = {};
  for (const r of rows) {
    if (!grouped[r.kind]) grouped[r.kind] = [];
    if (!grouped[r.kind].includes(r.value)) grouped[r.kind].push(r.value);
  }
  return grouped;
}

export async function getPendingApprovalsCount(projectId = 1): Promise<number> {
  const db = await getDb();
  const tables = [
    "drawings",
    "wbs_milestones",
    "cost_items",
    "change_orders",
    "qaqc_ncrs",
    "qaqc_inspections",
    "hse_logs",
    "daily_site_logs",
    "activity_progress",
    "dynamic_form_submissions",
  ];
  let total = 0;
  for (const tbl of tables) {
    const row = await db.queryOne<{ cnt: number | string }>(
      `SELECT COUNT(*) as cnt FROM ${tbl} WHERE project_id = ? AND approval_status = 'Pending Approval'`,
      [projectId]
    );
    total += Number(row?.cnt || 0);
  }
  const revRow = await db.queryOne<{ cnt: number | string }>(
    `SELECT COUNT(*) as cnt FROM drawing_revisions r JOIN drawings d ON d.id = r.drawing_id WHERE d.project_id = ? AND r.approval_status = 'Pending Approval'`,
    [projectId]
  );
  total += Number(revRow?.cnt || 0);
  return total;
}

export async function computeDashboardPayload(filters: DashboardFilters = {}) {
  const db = await getDb();
  const projectId = filters.projectId ?? 1;
  const todayIso = new Date().toISOString().slice(0, 10);

  // Dashboard analytics STRICTLY read PM-Approved records for the active project
  const rawDrawings = await db.query<Record<string, unknown>>(
    "SELECT * FROM drawings WHERE project_id = ? AND approval_status = 'Approved' ORDER BY id DESC",
    [projectId]
  );

  const rawRevs = await db.query<Record<string, unknown>>(
    `SELECT r.* FROM drawing_revisions r
     JOIN drawings d ON d.id = r.drawing_id
     WHERE d.project_id = ? AND r.approval_status = 'Approved'
     ORDER BY r.rev_num ASC, r.id ASC`,
    [projectId]
  );

  const approvedRevisionsLog = await db.query<Record<string, unknown>>(
    `SELECT r.*, d.title AS drawing_title, d.sheet_no, d.discipline, d.location
     FROM drawing_revisions r
     JOIN drawings d ON d.id = r.drawing_id
     WHERE d.project_id = ? AND r.approval_status = 'Approved' AND d.approval_status = 'Approved'
     ORDER BY r.id DESC
     LIMIT 100`,
    [projectId]
  );

  const revByDrawing = new Map<number, Record<string, unknown>[]>();
  for (const rev of rawRevs) {
    const did = Number(rev.drawing_id);
    if (!revByDrawing.has(did)) revByDrawing.set(did, []);
    revByDrawing.get(did)!.push(rev);
  }

  const allComputedDrawings: ComputedDrawing[] = rawDrawings.map((d) => {
    const id = Number(d.id);
    const revs = revByDrawing.get(id) ?? [];
    const latest = revs.length > 0 ? revs[revs.length - 1] : null;
    const currentRev = latest ? (latest.rev_code as string) : null;
    const currentRemark = latest && latest.remark ? String(latest.remark).trim() : null;
    const latestSubmittedDate = latest && latest.submitted_date ? String(latest.submitted_date) : null;

    let status: "Commented" | "Received" | "Pending" = "Pending";
    if (currentRev && currentRemark) status = "Commented";
    else if (currentRev) status = "Received";

    const expectedDate = d.expected_date ? String(d.expected_date) : null;
    let delayDays: number | null = null;
    if (expectedDate) {
      if (latestSubmittedDate) {
        delayDays = diffDays(latestSubmittedDate, expectedDate);
      } else if (status === "Pending") {
        delayDays = diffDays(todayIso, expectedDate);
      }
    }

    const lookupBucket = classifyLookupBucket(delayDays, status);

    return {
      id,
      discipline: String(d.discipline),
      location: String(d.location),
      category: String(d.category),
      sheetNo: d.sheet_no ? String(d.sheet_no) : null,
      title: String(d.title),
      level: String(d.level),
      drawingType: String(d.drawing_type),
      expectedDate,
      link: d.link ? String(d.link) : null,
      currentRev,
      currentRemark,
      latestSubmittedDate,
      revisionCount: revs.length,
      status,
      delayDays,
      lookupBucket,
      approvalStatus: String(d.approval_status) as ApprovalStatus,
      pmComment: d.pm_comment ? String(d.pm_comment) : null,
      createdBy: String(d.created_by || "Google Sheet Import"),
    };
  });

  const filteredDrawings = allComputedDrawings.filter((d) => {
    if (filters.building && filters.building !== "ALL" && d.location !== filters.building) return false;
    if (filters.discipline && filters.discipline !== "ALL" && d.discipline !== filters.discipline) return false;
    if (filters.lookupBucket && filters.lookupBucket !== "ALL" && d.lookupBucket !== filters.lookupBucket) return false;
    if (filters.status && filters.status !== "ALL" && d.status !== filters.status) return false;
    return true;
  });

  const totalDrawings = filteredDrawings.length;
  const receivedCount = filteredDrawings.filter((d) => d.status === "Received").length;
  const commentedCount = filteredDrawings.filter((d) => d.status === "Commented").length;
  const pendingCount = filteredDrawings.filter((d) => d.status === "Pending").length;
  const gfcDrawings = filteredDrawings.filter((d) => d.drawingType.toUpperCase() === "GFC");
  const gfcReleased = gfcDrawings.filter((d) => d.status !== "Pending").length;
  const gfcReleasePct = gfcDrawings.length > 0
    ? Number(((gfcReleased / gfcDrawings.length) * 100).toFixed(1))
    : totalDrawings > 0
    ? Number((((receivedCount + commentedCount) / totalDrawings) * 100).toFixed(1))
    : 0;

  const reworkCount = filteredDrawings.filter((d) => d.revisionCount >= 2).length;
  const reworkRatePct = totalDrawings > 0 ? Number(((reworkCount / totalDrawings) * 100).toFixed(1)) : 0;

  const delays = filteredDrawings.map((d) => d.delayDays).filter((x): x is number => x !== null);
  const delayMin = delays.length ? Math.min(...delays) : 0;
  const delayMax = delays.length ? Math.max(...delays) : 0;
  const delayAvg = delays.length ? Number((delays.reduce((s, x) => s + x, 0) / delays.length).toFixed(1)) : 0;

  const byDisciplineMap = new Map<
    string,
    { discipline: string; total: number; received: number; commented: number; pending: number; avgDelaySum: number; delaySamples: number }
  >();
  const byLocationMap = new Map<string, { location: string; total: number; released: number; pending: number }>();
  const byTypeMap = new Map<string, number>();
  const byLookupMap = new Map<string, number>();

  for (const b of LOOKUP_BUCKET_ORDER) byLookupMap.set(b, 0);

  for (const d of filteredDrawings) {
    if (!byDisciplineMap.has(d.discipline)) {
      byDisciplineMap.set(d.discipline, {
        discipline: d.discipline,
        total: 0,
        received: 0,
        commented: 0,
        pending: 0,
        avgDelaySum: 0,
        delaySamples: 0,
      });
    }
    const dm = byDisciplineMap.get(d.discipline)!;
    dm.total += 1;
    if (d.status === "Received") dm.received += 1;
    else if (d.status === "Commented") dm.commented += 1;
    else dm.pending += 1;
    if (d.delayDays !== null) {
      dm.avgDelaySum += d.delayDays;
      dm.delaySamples += 1;
    }

    if (!byLocationMap.has(d.location)) {
      byLocationMap.set(d.location, { location: d.location, total: 0, released: 0, pending: 0 });
    }
    const lm = byLocationMap.get(d.location)!;
    lm.total += 1;
    if (d.status === "Pending") lm.pending += 1;
    else lm.released += 1;

    byTypeMap.set(d.drawingType, (byTypeMap.get(d.drawingType) ?? 0) + 1);
    byLookupMap.set(d.lookupBucket, (byLookupMap.get(d.lookupBucket) ?? 0) + 1);
  }

  const byDiscipline = Array.from(byDisciplineMap.values())
    .map((x) => ({
      discipline: x.discipline,
      total: x.total,
      received: x.received,
      commented: x.commented,
      pending: x.pending,
      avgDelay: x.delaySamples ? Number((x.avgDelaySum / x.delaySamples).toFixed(1)) : 0,
    }))
    .sort((a, b) => b.total - a.total);

  const byLocation = Array.from(byLocationMap.values()).sort((a, b) => b.total - a.total);
  const byType = Array.from(byTypeMap.entries()).map(([name, value]) => ({ name, value }));
  const byStatus = [
    { name: "Received", value: receivedCount },
    { name: "Commented", value: commentedCount },
    { name: "Pending", value: pendingCount },
  ];
  const byLookupBucket = Array.from(byLookupMap.entries()).map(([bucket, count]) => ({ bucket, count }));

  // Execution: Milestones, Cost, Change Orders (PM-Approved only, newest first)
  const buildingFilter = filters.building && filters.building !== "ALL" ? filters.building : null;
  const discFilter = filters.discipline && filters.discipline !== "ALL" ? filters.discipline : null;

  const milestonesAll = await db.query<Record<string, unknown>>(
    "SELECT * FROM wbs_milestones WHERE project_id = ? AND approval_status = 'Approved' ORDER BY id DESC",
    [projectId]
  );
  const milestones = milestonesAll.filter((m) => {
    if (buildingFilter && String(m.building) !== buildingFilter) return false;
    if (discFilter && String(m.discipline) !== discFilter) return false;
    return true;
  });

  const costAll = await db.query<Record<string, unknown>>(
    "SELECT * FROM cost_items WHERE project_id = ? AND approval_status = 'Approved' ORDER BY id DESC",
    [projectId]
  );
  const costItems = costAll.filter((c) => (!buildingFilter ? true : String(c.building) === buildingFilter));

  const coAll = await db.query<Record<string, unknown>>(
    "SELECT * FROM change_orders WHERE project_id = ? AND approval_status = 'Approved' ORDER BY id DESC",
    [projectId]
  );
  const changeOrders = coAll.filter((c) => (!buildingFilter ? true : String(c.building) === buildingFilter));

  const milestonePv = milestones.reduce((s, m) => s + Number(m.planned_value || 0), 0);
  const milestoneEv = milestones.reduce((s, m) => s + Number(m.earned_value || 0), 0);
  const bac = costItems.reduce((s, c) => s + Number(c.budget_bac || 0), 0);
  const committedPo = costItems.reduce((s, c) => s + Number(c.committed_po || 0), 0);
  const certifiedIpc = costItems.reduce((s, c) => s + Number(c.certified_ipc || 0), 0);
  const actualCost = costItems.reduce((s, c) => s + Number(c.actual_paid || 0), 0);
  const costEv = costItems.reduce((s, c) => s + Number(c.earned_value || 0), 0);

  const spi = milestonePv > 0 ? Number((milestoneEv / milestonePv).toFixed(2)) : 1;
  const cpi = actualCost > 0 ? Number((costEv / actualCost).toFixed(2)) : 1;
  const eac = cpi > 0 ? Number((bac / cpi).toFixed(2)) : bac;
  const eacVariancePct = bac > 0 ? Number((((eac - bac) / bac) * 100).toFixed(1)) : 0;

  const approvedVariationAmount = changeOrders
    .filter((c) => String(c.status) === "Approved")
    .reduce((s, c) => s + Number(c.amount || 0), 0);
  const pendingVariationAmount = changeOrders
    .filter((c) => String(c.status) !== "Approved")
    .reduce((s, c) => s + Number(c.amount || 0), 0);
  const variationPctOfBac = bac > 0 ? Number(((approvedVariationAmount / bac) * 100).toFixed(1)) : 0;

  const monthMap = new Map<string, { month: string; planned: number; earned: number; actual: number }>();
  let cumPlanned = 0;
  let cumEarned = 0;
  let cumActual = 0;
  const groupedMonths = new Map<string, { p: number; e: number; a: number }>();
  for (const c of costItems) {
    const m = String(c.month_label);
    if (!groupedMonths.has(m)) groupedMonths.set(m, { p: 0, e: 0, a: 0 });
    const row = groupedMonths.get(m)!;
    row.p += Number(c.budget_bac || 0);
    row.e += Number(c.earned_value || 0);
    row.a += Number(c.actual_paid || 0);
  }
  for (const m of Array.from(groupedMonths.keys()).sort()) {
    const val = groupedMonths.get(m)!;
    cumPlanned += val.p * 0.86;
    cumEarned += val.e;
    cumActual += val.a;
    monthMap.set(m, {
      month: m,
      planned: Number(cumPlanned.toFixed(2)),
      earned: Number(cumEarned.toFixed(2)),
      actual: Number(cumActual.toFixed(2)),
    });
  }
  const sCurve = Array.from(monthMap.values());

  // Site QA/QC, HSE, Daily Logs (PM-Approved only, newest added first by id DESC!)
  const ncrsAll = await db.query<Record<string, unknown>>(
    "SELECT * FROM qaqc_ncrs WHERE project_id = ? AND approval_status = 'Approved' ORDER BY id DESC",
    [projectId]
  );
  const ncrs = ncrsAll.filter((n) => {
    if (buildingFilter && String(n.building) !== buildingFilter) return false;
    if (discFilter && String(n.discipline) !== discFilter) return false;
    return true;
  });

  const inspAll = await db.query<Record<string, unknown>>(
    "SELECT * FROM qaqc_inspections WHERE project_id = ? AND approval_status = 'Approved' ORDER BY id DESC",
    [projectId]
  );
  const inspections = inspAll.filter((i) => {
    if (buildingFilter && String(i.building) !== buildingFilter) return false;
    if (discFilter && String(i.discipline) !== discFilter) return false;
    return true;
  });

  const hseAll = await db.query<Record<string, unknown>>(
    "SELECT * FROM hse_logs WHERE project_id = ? AND approval_status = 'Approved' ORDER BY id DESC",
    [projectId]
  );
  const hseLogs = hseAll.filter((h) => (!buildingFilter ? true : String(h.building) === buildingFilter));

  const dailyAll = await db.query<Record<string, unknown>>(
    "SELECT * FROM daily_site_logs WHERE project_id = ? AND approval_status = 'Approved' ORDER BY id DESC",
    [projectId]
  );
  const dailyLogs = dailyAll.filter((l) => (!buildingFilter ? true : String(l.building) === buildingFilter));

  const openNcrCount = ncrs.filter((n) => String(n.status) !== "Closed").length;
  const totalReworkCost = Number(ncrs.reduce((s, n) => s + Number(n.rework_cost || 0), 0).toFixed(2));
  const totalInsp = inspections.reduce((s, i) => s + Number(i.total_inspections || 0), 0);
  const firstPassSum = inspections.reduce((s, i) => s + Number(i.first_pass_approved || 0), 0);
  const firstPassWirPct = totalInsp > 0 ? Number(((firstPassSum / totalInsp) * 100).toFixed(1)) : 100;
  const snagsRaised = inspections.reduce((s, i) => s + Number(i.snags_raised || 0), 0);
  const snagsClosed = inspections.reduce((s, i) => s + Number(i.snags_closed || 0), 0);
  const snagClosurePct = snagsRaised > 0 ? Number(((snagsClosed / snagsRaised) * 100).toFixed(1)) : 100;

  const totalManHours = hseLogs.reduce((s, h) => s + Number(h.man_hours || 0), 0);
  const totalLti = hseLogs.reduce((s, h) => s + Number(h.lti_count || 0), 0);
  const nearMisses = hseLogs.reduce((s, h) => s + Number(h.near_misses || 0), 0);
  const ltifr = totalManHours > 0 ? Number(((totalLti * 1_000_000) / totalManHours).toFixed(2)) : 0;
  const obsRaised = hseLogs.reduce((s, h) => s + Number(h.unsafe_acts_raised || 0), 0);
  const obsClosed = hseLogs.reduce((s, h) => s + Number(h.unsafe_acts_closed || 0), 0);
  const hseObsClosurePct = obsRaised > 0 ? Number(((obsClosed / obsRaised) * 100).toFixed(1)) : 100;
  const permitComplianceAvg = hseLogs.length
    ? Number((hseLogs.reduce((s, h) => s + Number(h.permit_compliance_pct || 0), 0) / hseLogs.length).toFixed(1))
    : 100;

  const plannedManpowerSum = dailyLogs.reduce((s, l) => s + Number(l.planned_manpower || 0), 0);
  const actualManpowerSum = dailyLogs.reduce((s, l) => s + Number(l.actual_manpower || 0), 0);
  const manpowerFulfillmentPct = plannedManpowerSum > 0
    ? Number(((actualManpowerSum / plannedManpowerSum) * 100).toFixed(1))
    : 100;
  const schedHrs = dailyLogs.reduce((s, l) => s + Number(l.equipment_scheduled_hrs || 0), 0);
  const activeHrs = dailyLogs.reduce((s, l) => s + Number(l.equipment_active_hrs || 0), 0);
  const equipmentUptimeAvg = schedHrs > 0 ? Number(((activeHrs / schedHrs) * 100).toFixed(1)) : 100;

  const manpowerSeries = [...dailyLogs]
    .reverse()
    .map((l) => ({
      date: `${String(l.log_date).slice(5)} (${String(l.building).split(" ")[0]})`,
      planned: Number(l.planned_manpower || 0),
      actual: Number(l.actual_manpower || 0),
    }));

  const lookups = await getAllLookups(db);
  const dynamicBuildingSet = new Set<string>([
    ...(lookups.BUILDING ?? ["AB Building", "CD Building", "EF Building", "Master Plan"]),
    ...milestonesAll.map((m) => String(m.building)),
    ...hseAll.map((h) => String(h.building)),
    ...dailyAll.map((l) => String(l.building)),
  ]);
  const buildings = Array.from(dynamicBuildingSet);

  const buildingScorecard = buildings.map((b) => {
    const bMilestones = milestonesAll.filter((m) => String(m.building) === b);
    const bPv = bMilestones.reduce((s, m) => s + Number(m.planned_value || 0), 0);
    const bEv = bMilestones.reduce((s, m) => s + Number(m.earned_value || 0), 0);
    const bSpi = bPv > 0 ? Number((bEv / bPv).toFixed(2)) : 1.0;

    const bCosts = costAll.filter((c) => String(c.building) === b);
    const bCostEv = bCosts.reduce((s, c) => s + Number(c.earned_value || 0), 0);
    const bCostAc = bCosts.reduce((s, c) => s + Number(c.actual_paid || 0), 0);
    const bCpi = bCostAc > 0 ? Number((bCostEv / bCostAc).toFixed(2)) : 1.0;

    const bDwgs = allComputedDrawings.filter((d) => d.location === b);
    const bReleased = bDwgs.filter((d) => d.status !== "Pending").length;
    const bReleasePct = bDwgs.length > 0 ? Number(((bReleased / bDwgs.length) * 100).toFixed(0)) : 100;

    const bOpenNcrs = ncrsAll.filter((n) => String(n.building) === b && String(n.status) !== "Closed").length;
    const bHse = hseAll.filter((h) => String(h.building) === b);
    const bObsR = bHse.reduce((s, h) => s + Number(h.unsafe_acts_raised || 0), 0);
    const bObsC = bHse.reduce((s, h) => s + Number(h.unsafe_acts_closed || 0), 0);
    const bHsePct = bObsR > 0 ? Math.round((bObsC / bObsR) * 100) : 100;

    let rag: "Green" | "Amber" | "Red" = "Green";
    if (bSpi < 0.85 || bCpi < 0.88 || bOpenNcrs >= 3) rag = "Red";
    else if (bSpi < 0.95 || bCpi < 0.96 || bOpenNcrs >= 1 || bReleasePct < 75) rag = "Amber";

    return {
      building: b,
      spi: bSpi,
      cpi: bCpi,
      designReleasePct: bReleasePct,
      openNcrs: bOpenNcrs,
      hseClosurePct: bHsePct,
      rag,
    };
  });

  const executiveRisks: { id: string; severity: "High" | "Medium" | "Low"; domain: string; title: string; impact: string }[] = [];
  for (const m of milestones) {
    if (String(m.status) === "Delayed" && Number(m.is_critical) === 1) {
      executiveRisks.push({
        id: `m-${m.id}`,
        severity: "High",
        domain: "Schedule",
        title: `${m.building}: ${m.milestone_name} slipping`,
        impact: `Forecast ${m.forecast_date} vs Baseline ${m.baseline_date} (${m.actual_pct}% complete)`,
      });
    }
  }
  for (const n of ncrs) {
    if (String(n.status) !== "Closed" && String(n.severity) === "Critical") {
      executiveRisks.push({
        id: `n-${n.id}`,
        severity: "High",
        domain: "QA/QC",
        title: `${n.ncr_no}: ${n.title}`,
        impact: `${n.building} (${n.discipline}) — Est. rework $${Number(n.rework_cost).toFixed(2)}M`,
      });
    }
  }
  if (pendingCount > 0) {
    executiveRisks.push({
      id: "dwg-pending",
      severity: pendingCount > 15 ? "High" : "Medium",
      domain: "Design",
      title: `${pendingCount} drawings awaiting initial submission`,
      impact: `${gfcReleasePct}% GFC / drawing release readiness across active scope`,
    });
  }
  if (pendingVariationAmount > 0) {
    executiveRisks.push({
      id: "co-pending",
      severity: "Medium",
      domain: "Commercial",
      title: `$${pendingVariationAmount.toFixed(2)}M in pending change orders`,
      impact: `Approved variations currently at ${variationPctOfBac}% of BAC`,
    });
  }

  const healthCards = [
    {
      key: "schedule",
      label: "Schedule Performance (SPI)",
      value: spi.toFixed(2),
      subtext: `EV $${milestoneEv.toFixed(1)}M vs PV $${milestonePv.toFixed(1)}M`,
      rag: spi >= 0.96 ? "Green" : spi >= 0.88 ? "Amber" : "Red",
      href: "/execution",
    },
    {
      key: "cost",
      label: "Cost Efficiency (CPI)",
      value: cpi.toFixed(2),
      subtext: `EAC $${eac.toFixed(1)}M (${eacVariancePct >= 0 ? "+" : ""}${eacVariancePct}% vs BAC)`,
      rag: cpi >= 0.98 ? "Green" : cpi >= 0.90 ? "Amber" : "Red",
      href: "/execution",
    },
    {
      key: "design",
      label: "Design & GFC Release",
      value: `${gfcReleasePct}%`,
      subtext: `${receivedCount + commentedCount}/${totalDrawings} active · ${reworkRatePct}% rework`,
      rag: gfcReleasePct >= 85 ? "Green" : gfcReleasePct >= 65 ? "Amber" : "Red",
      href: "/design",
    },
    {
      key: "qaqc",
      label: "QA/QC 1st-Pass WIR",
      value: `${firstPassWirPct}%`,
      subtext: `${openNcrCount} Open NCRs · $${totalReworkCost.toFixed(2)}M rework`,
      rag: firstPassWirPct >= 88 && openNcrCount <= 2 ? "Green" : openNcrCount <= 4 ? "Amber" : "Red",
      href: "/site",
    },
    {
      key: "hse",
      label: "Safety (LTIFR & Obs)",
      value: `${ltifr.toFixed(2)}`,
      subtext: `${(totalManHours / 1000).toFixed(0)}k safe hrs · ${hseObsClosurePct}% obs closed`,
      rag: totalLti === 0 && hseObsClosurePct >= 85 ? "Green" : totalLti === 0 ? "Amber" : "Red",
      href: "/site",
    },
    {
      key: "workforce",
      label: "Workforce & Equip Uptime",
      value: `${manpowerFulfillmentPct}%`,
      subtext: `Equipment uptime ${equipmentUptimeAvg}%`,
      rag: manpowerFulfillmentPct >= 90 && equipmentUptimeAvg >= 85 ? "Green" : "Amber",
      href: "/site",
    },
  ];

  const rfiOverview = await getRfiOverviewPayload(db);
  const filteredRfis = rfiOverview.requests.filter((r) => {
    if (Number(r.project_id || 1) !== projectId) return false;
    if (buildingFilter && String(r.building) !== buildingFilter) return false;
    if (discFilter && String(r.discipline) !== discFilter) return false;
    return true;
  });

  // PRD v1.2 Aggregations: Hierarchical WBS Rollup, Dynamic Forms / PTW, & Company Workforce
  const wbsData = await getComputedWbsNodes(db, projectId);
  const rootWbs = wbsData.nodes.filter((n) => n.parent_id === null);
  const leafActivities = wbsData.nodes.filter((n) => n.node_type === "Executable Activity");
  const wbsOverallPct =
    rootWbs.length > 0
      ? Number((rootWbs.reduce((s, n) => s + n.completion_pct, 0) / rootWbs.length).toFixed(1))
      : 0;
  const delayedWbsCount = leafActivities.filter((n) => n.status === "Delayed").length;
  const completedWbsCount = leafActivities.filter((n) => n.completion_pct >= 100).length;
  const overProgressRow = await db.queryOne<{ cnt: number | string }>(
    "SELECT COUNT(*) AS cnt FROM activity_progress WHERE project_id = ? AND is_over_progress = 1",
    [projectId]
  );
  const overProgressCount = Number(overProgressRow?.cnt || 0);

  const formSubmissions = await db.query<{
    category: string;
    form_name: string;
    approval_status: string;
  }>("SELECT category, form_name, approval_status FROM dynamic_form_submissions WHERE project_id = ?", [projectId]);

  const activePermitsCount = formSubmissions.filter(
    (s) => s.form_name.includes("PERMIT") && s.approval_status === "Approved"
  ).length;
  const pendingPermitsCount = formSubmissions.filter(
    (s) => s.form_name.includes("PERMIT") && s.approval_status === "Pending Approval"
  ).length;
  const approvedFormsCount = formSubmissions.filter((s) => s.approval_status === "Approved").length;
  const pendingFormsCount = formSubmissions.filter((s) => s.approval_status === "Pending Approval").length;

  const empRow = await db.queryOne<{ cnt: number | string }>(
    "SELECT COUNT(*) AS cnt FROM company_employees WHERE status = 'Active'"
  );
  const totalCompanyEmployees = Number(empRow?.cnt || 0);
  const activeProject = await db.queryOne<Record<string, unknown>>(
    "SELECT * FROM projects WHERE id = ?",
    [projectId]
  );

  // Enrich healthCards with PRD v1.2 Activity, PTW, and Employee KPIs
  healthCards[0].subtext = `WBS ${wbsOverallPct}% (${completedWbsCount}/${leafActivities.length} acts · ${delayedWbsCount} delayed)`;
  healthCards[3].subtext = `${openNcrCount} Open NCRs · ${approvedFormsCount} forms approved`;
  healthCards[4].subtext = `${(totalManHours / 1000).toFixed(0)}k safe hrs · ${activePermitsCount} active PTWs`;
  healthCards[5].subtext = `Equip uptime ${equipmentUptimeAvg}% · ${totalCompanyEmployees} staff`;

  return {
    generatedAt: new Date().toISOString(),
    projectId,
    pendingApprovalsCount: await getPendingApprovalsCount(projectId),
    v12: {
      activeProject,
      wbsOverallPct,
      totalLeafActivities: leafActivities.length,
      completedWbsCount,
      delayedWbsCount,
      overProgressCount,
      activeScheduleVersion: wbsData.versions.find((v) => Number(v.id) === wbsData.activeVersionId) ?? null,
      wbsSummaryNodes: wbsData.nodes.slice(0, 20),
      activePermitsCount,
      pendingPermitsCount,
      approvedFormsCount,
      pendingFormsCount,
      totalCompanyEmployees,
    },
    filterOptions: {
      ...lookups,
      BUILDING: buildings,
    },
    healthCards,
    buildingScorecard,
    executiveRisks: executiveRisks.slice(0, 6),
    design: {
      totalDrawings,
      receivedCount,
      commentedCount,
      pendingCount,
      gfcReleasePct,
      reworkRatePct,
      delayMin,
      delayAvg,
      delayMax,
      byDiscipline,
      byLocation,
      byType,
      byStatus,
      byLookupBucket,
      drawings: filteredDrawings,
      recentRevisions: approvedRevisionsLog,
    },
    execution: {
      bac: Number(bac.toFixed(2)),
      committedPo: Number(committedPo.toFixed(2)),
      certifiedIpc: Number(certifiedIpc.toFixed(2)),
      actualCost: Number(actualCost.toFixed(2)),
      earnedValue: Number(costEv.toFixed(2)),
      plannedValue: Number(milestonePv.toFixed(2)),
      spi,
      cpi,
      eac,
      eacVariancePct,
      approvedVariationAmount: Number(approvedVariationAmount.toFixed(2)),
      pendingVariationAmount: Number(pendingVariationAmount.toFixed(2)),
      variationPctOfBac,
      sCurve,
      milestones,
      costItems,
      changeOrders,
    },
    site: {
      ltifr,
      totalManHours,
      totalLti,
      nearMisses,
      hseObsClosurePct,
      permitComplianceAvg,
      openNcrCount,
      totalNcrCount: ncrs.length,
      totalReworkCost,
      firstPassWirPct,
      snagClosurePct,
      manpowerFulfillmentPct,
      equipmentUptimeAvg,
      manpowerSeries,
      ncrs,
      inspections,
      hseLogs,
      dailyLogs,
      rfiSummary: rfiOverview.summary,
      rfiRequests: filteredRfis,
    },
  };
}
