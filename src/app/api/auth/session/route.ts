import { NextRequest, NextResponse } from "next/server";
import {
  DEMO_USERS,
  getActiveProjectId,
  getSessionUser,
  isLoggedIn,
  isValidRole,
  LOGIN_COOKIE_NAME,
  PROJECT_COOKIE_NAME,
  ROLE_COOKIE_NAME,
} from "@/lib/auth";

export const runtime = "nodejs";

export async function GET() {
  const [loggedIn, user, activeProjectId] = await Promise.all([
    isLoggedIn(),
    getSessionUser(),
    getActiveProjectId(),
  ]);
  return NextResponse.json({
    loggedIn,
    user,
    activeProjectId,
    availableRoles: Object.values(DEMO_USERS),
  });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const action = String(body?.action || "");

    if (action === "logout") {
      const res = NextResponse.json({ ok: true, loggedIn: false });
      res.cookies.delete(LOGIN_COOKIE_NAME);
      res.cookies.delete(PROJECT_COOKIE_NAME);
      return res;
    }

    if (action === "select_project") {
      const projectId = Number(body?.projectId || 1);
      const res = NextResponse.json({ ok: true, activeProjectId: projectId });
      res.cookies.set(PROJECT_COOKIE_NAME, String(projectId), {
        httpOnly: false,
        sameSite: "lax",
        path: "/",
        maxAge: 60 * 60 * 24 * 30,
      });
      return res;
    }

    // Login or role switch
    const role = String(body?.role ?? "PM");
    if (!isValidRole(role)) {
      return NextResponse.json({ error: "Invalid role specified" }, { status: 400 });
    }
    const user = DEMO_USERS[role];
    const res = NextResponse.json({ ok: true, loggedIn: true, user });
    res.cookies.set(ROLE_COOKIE_NAME, role, {
      httpOnly: false,
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 30,
    });
    if (action === "login") {
      res.cookies.set(LOGIN_COOKIE_NAME, "1", {
        httpOnly: false,
        sameSite: "lax",
        path: "/",
        maxAge: 60 * 60 * 24 * 30,
      });
    }
    return res;
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update session" },
      { status: 500 }
    );
  }
}
