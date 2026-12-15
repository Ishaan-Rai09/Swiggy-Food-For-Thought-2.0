import { NextResponse } from "next/server";
import { getCurrentUser, setSessionCookie } from "@/lib/server/auth";
import { getDb } from "@/lib/server/db";
import { ActionError, completeOnboarding } from "@/lib/server/service";
import { roleHome } from "@/lib/role";
import { publicUser } from "@/lib/server/collections";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ ok: false, message: "Sign in with Google first." }, { status: 401 });
    const body = (await request.json()) as { role?: string; inviteCode?: string; profile?: Record<string, unknown> };
    const db = await getDb();
    const updated = await completeOnboarding(db, user, {
      role: body.role ?? "",
      inviteCode: body.inviteCode,
      profile: body.profile,
    });
    await setSessionCookie({ uid: updated._id, role: updated.activeRole });
    return NextResponse.json({ ok: true, redirect: roleHome(updated.activeRole), user: publicUser(updated) });
  } catch (err) {
    const message = err instanceof ActionError ? err.message : "Could not save your role. Check the database connection.";
    return NextResponse.json({ ok: false, message }, { status: 400 });
  }
}
