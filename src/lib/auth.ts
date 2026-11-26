import { cookies } from "next/headers";

export type Role =
  | "CXO"
  | "PM"
  | "DESIGN"
  | "SITE_ENGINEER"
  | "QAQC_ENGINEER"
  | "QAQC_MANAGER"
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

export const DEMO_USERS: Record<Role, DemoUser> = {
  CXO: {
    id: "usr-cxo",
    name: "Rajesh Sharma",
    role: "CXO",
    title: "Chief Executive Officer",
    email: "rajesh.sharma@sitepulse.io",
    allowedInputTabs: [],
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
    allowedInputTabs: ["daily_log", "quality_safety"],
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
    title: "QA/QC Manager (Hold Point Authority)",
    email: "suresh.kulkarni@sitepulse.io",
    allowedInputTabs: ["quality_safety"],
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
  return (
    value === "CXO" ||
    value === "PM" ||
    value === "DESIGN" ||
    value === "SITE_ENGINEER" ||
    value === "QAQC_ENGINEER" ||
    value === "QAQC_MANAGER" ||
    value === "CONSULTANT"
  );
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

export function canApprove(role: Role): boolean {
  return role === "PM";
}

export function isInternalQaqc(role: Role): boolean {
  return role === "QAQC_ENGINEER" || role === "QAQC_MANAGER";
}

export function isQaqcManager(role: Role): boolean {
  return role === "QAQC_MANAGER";
}

export function canAccessInputTab(
  role: Role,
  tab: InputTabKey | "qaqc" | "hse"
): boolean {
  const normalized: InputTabKey = tab === "qaqc" || tab === "hse" ? "quality_safety" : tab;
  return DEMO_USERS[role].allowedInputTabs.includes(normalized);
}
