import { cookies } from "next/headers";

export type Role =
  | "CXO"
  | "COMPANY_ADMIN"
  | "PROJECT_ADMIN"
  | "PM"
  | "DESIGN"
  | "SITE_ENGINEER"
  | "QAQC_ENGINEER"
  | "QAQC_MANAGER"
  | "SAFETY_ENGINEER"
  | "SAFETY_HEAD"
  | "CONSULTANT";

export type InputTabKey = "design" | "execution" | "daily_log" | "quality_safety" | "approvals";

export interface DemoUser {
  id: string;
  name: string;
  role: Role;
  title: string;
  email: string;
  allowedInputTabs: InputTabKey[];
}

export const ROLE_COOKIE_NAME = "cxo_demo_role";
export const LOGIN_COOKIE_NAME = "cxo_logged_in";
export const PROJECT_COOKIE_NAME = "cxo_project_id";

export const DEMO_USERS: Record<Role, DemoUser> = {
  CXO: {
    id: "usr-cxo",
    name: "Rajesh Sharma",
    role: "CXO",
    title: "Chief Executive Officer",
    email: "rajesh.sharma@sitepulse.io",
    allowedInputTabs: [],
  },
  COMPANY_ADMIN: {
    id: "usr-comp-admin",
    name: "Neha Kapoor",
    role: "COMPANY_ADMIN",
    title: "Company Administrator",
    email: "neha.kapoor@sitepulse.io",
    allowedInputTabs: ["design", "execution", "daily_log", "quality_safety", "approvals"],
  },
  PROJECT_ADMIN: {
    id: "usr-proj-admin",
    name: "Rohan Desai",
    role: "PROJECT_ADMIN",
    title: "Project Administrator",
    email: "rohan.desai@sitepulse.io",
    allowedInputTabs: ["design", "execution", "daily_log", "quality_safety", "approvals"],
  },
  PM: {
    id: "usr-pm",
    name: "Anita Verma",
    role: "PM",
    title: "Project Manager",
    email: "anita.verma@sitepulse.io",
    allowedInputTabs: ["design", "execution", "daily_log", "quality_safety", "approvals"],
  },
  DESIGN: {
    id: "usr-design",
    name: "Karthik Nair",
    role: "DESIGN",
    title: "Design Coordinator",
    email: "karthik.nair@sitepulse.io",
    allowedInputTabs: ["design"],
  },
  SITE_ENGINEER: {
    id: "usr-site",
    name: "Vikram Patel",
    role: "SITE_ENGINEER",
    title: "Senior Site Engineer",
    email: "vikram.patel@sitepulse.io",
    allowedInputTabs: ["execution", "daily_log", "quality_safety"],
  },
  QAQC_ENGINEER: {
    id: "usr-qaqc",
    name: "Meera Iyer",
    role: "QAQC_ENGINEER",
    title: "Internal QA/QC Engineer",
    email: "meera.iyer@sitepulse.io",
    allowedInputTabs: ["quality_safety"],
  },
  QAQC_MANAGER: {
    id: "usr-qaqc-mgr",
    name: "Suresh Kulkarni",
    role: "QAQC_MANAGER",
    title: "Quality Head (Hold Point Authority)",
    email: "suresh.kulkarni@sitepulse.io",
    allowedInputTabs: ["quality_safety", "approvals"],
  },
  SAFETY_ENGINEER: {
    id: "usr-safety-eng",
    name: "Deepak Joshi",
    role: "SAFETY_ENGINEER",
    title: "Safety Engineer (HSE)",
    email: "deepak.joshi@sitepulse.io",
    allowedInputTabs: ["quality_safety"],
  },
  SAFETY_HEAD: {
    id: "usr-safety-head",
    name: "Priya Menon",
    role: "SAFETY_HEAD",
    title: "Safety Head (HSE Approver)",
    email: "priya.menon@sitepulse.io",
    allowedInputTabs: ["quality_safety", "approvals"],
  },
  CONSULTANT: {
    id: "usr-consultant",
    name: "Dr. Arvind Menon",
    role: "CONSULTANT",
    title: "External Consultant Inspector",
    email: "arvind.menon@consultant.io",
    allowedInputTabs: ["quality_safety"],
  },
};

export function isValidRole(value: string | undefined | null): value is Role {
  return Boolean(value && value in DEMO_USERS);
}

export async function getSessionUser(): Promise<DemoUser> {
  try {
    const cookieStore = await cookies();
    const roleCookie = cookieStore.get(ROLE_COOKIE_NAME)?.value;
    if (isValidRole(roleCookie)) {
      return DEMO_USERS[roleCookie];
    }
  } catch {
    // Fallback when called outside request cookie scope
  }
  return DEMO_USERS.CXO;
}

export async function isLoggedIn(): Promise<boolean> {
  try {
    const cookieStore = await cookies();
    return cookieStore.get(LOGIN_COOKIE_NAME)?.value === "1";
  } catch {
    return false;
  }
}

export async function getActiveProjectId(): Promise<number> {
  try {
    const cookieStore = await cookies();
    const val = Number(cookieStore.get(PROJECT_COOKIE_NAME)?.value);
    if (Number.isFinite(val) && val > 0) return val;
  } catch {
    // Fallback
  }
  return 1;
}

export function canApprove(role: Role): boolean {
  return role === "PM" || role === "COMPANY_ADMIN" || role === "PROJECT_ADMIN";
}

export function canApproveSafety(role: Role): boolean {
  return role === "SAFETY_HEAD" || role === "COMPANY_ADMIN";
}

export function canApproveQuality(role: Role): boolean {
  return role === "QAQC_MANAGER" || role === "COMPANY_ADMIN";
}

export function isInternalQaqc(role: Role): boolean {
  return role === "QAQC_ENGINEER" || role === "QAQC_MANAGER";
}

export function isQaqcManager(role: Role): boolean {
  return role === "QAQC_MANAGER";
}

export function canConfigureTemplates(role: Role): boolean {
  return role === "COMPANY_ADMIN" || role === "PROJECT_ADMIN" || role === "PM";
}

export function canAccessInputTab(
  role: Role,
  tab: InputTabKey | "qaqc" | "hse"
): boolean {
  const normalized: InputTabKey = tab === "qaqc" || tab === "hse" ? "quality_safety" : tab;
  return DEMO_USERS[role].allowedInputTabs.includes(normalized);
}
