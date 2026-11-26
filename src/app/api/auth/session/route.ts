import { NextRequest, NextResponse } from "next/server";
import { DEMO_USERS, getSessionUser, isValidRole, ROLE_COOKIE_NAME } from "@/lib/auth";

export const runtime = "nodejs";

export async function GET() {
  const user = await getSessionUser();
  return NextResponse.json({
    user,
    availableRoles: Object.values(DEMO_USERS),
  });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const role = String(body?.role ?? "");
    if (!isValidRole(role)) {
      return NextResponse.json({ error: "Invalid role specified" }, { status: 400 });
    }
    const user = DEMO_USERS[role];
    const res = NextResponse.json({ user });
    res.cookies.set(ROLE_COOKIE_NAME, role, {
      httpOnly: false,
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 30,
    });
    return res;
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to switch session role" },
      { status: 500 }
    );
  }
}
