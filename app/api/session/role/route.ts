import { NextResponse } from "next/server";
import { getCurrentUser, setSessionCookie } from "@/lib/server/auth";
import { getDb } from "@/lib/server/db";
import { ActionError, switchActiveRole } from "@/lib/server/service";
import { RequestError, readJson } from "@/lib/server/http";
import { rateLimit, tooManyRequests } from "@/lib/server/rate-limit";
import { isRole, roleHome } from "@/lib/role";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ ok: false, message: "Sign in first." }, { status: 401 });
    if (!rateLimit(`role:${user._id}`, 30, 60_000)) {
      return NextResponse.json(tooManyRequests(), { status: 429 });
    }
    const body = await readJson<{ role?: unknown }>(request);
    if (!isRole(body.role)) return NextResponse.json({ ok: false, message: "Invalid role." }, { status: 400 });
    const db = await getDb();
    const updated = await switchActiveRole(db, user, body.role);
    await setSessionCookie({ uid: updated._id, role: updated.activeRole });
    return NextResponse.json({ ok: true, redirect: roleHome(updated.activeRole) });
  } catch (err) {
    if (err instanceof RequestError) {
      return NextResponse.json({ ok: false, message: err.message }, { status: err.status });
    }
    const message = err instanceof ActionError ? err.message : "Could not switch role.";
    return NextResponse.json({ ok: false, message }, { status: 400 });
  }
}
