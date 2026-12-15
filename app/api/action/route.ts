import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/server/auth";
import { getDb } from "@/lib/server/db";
import { ActionError, buildSnapshot, performAction } from "@/lib/server/service";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ ok: false, message: "Sign in first." }, { status: 401 });
    const body = (await request.json()) as { type?: string; payload?: Record<string, unknown> };
    if (!body.type) return NextResponse.json({ ok: false, message: "Missing action type." }, { status: 400 });
    const db = await getDb();
    const result = await performAction(db, user, body.type, body.payload ?? {});
    const state = await buildSnapshot(db, user);
    return NextResponse.json({ ok: true, message: result.message, data: result.data ?? null, state });
  } catch (err) {
    if (err instanceof ActionError) {
      return NextResponse.json({ ok: false, message: err.message }, { status: 400 });
    }
    console.error("action failed", typeOf(err));
    return NextResponse.json({ ok: false, message: "Action failed. Check the database connection and try again." }, { status: 500 });
  }
}

function typeOf(err: unknown) {
  return err instanceof Error ? err.message : String(err);
}
