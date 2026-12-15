import { NextResponse } from "next/server";
import { getCurrentUser, setSessionCookie } from "@/lib/server/auth";
import { getDb } from "@/lib/server/db";
import { ActionError, switchActiveRole } from "@/lib/server/service";
import { isRole, roleHome } from "@/lib/role";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ ok: false, message: "Sign in first." }, { status: 401 });
    const body = (await request.json()) as { role?: unknown };
    if (!isRole(body.role)) return NextResponse.json({ ok: false, message: "Invalid role." }, { status: 400 });
    const db = await getDb();
    const updated = await switchActiveRole(db, user, body.role);
    await setSessionCookie({ uid: updated._id, role: updated.activeRole });
    return NextResponse.json({ ok: true, redirect: roleHome(updated.activeRole) });
  } catch (err) {
    const message = err instanceof ActionError ? err.message : "Could not switch role.";
    return NextResponse.json({ ok: false, message }, { status: 400 });
  }
}
