import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/server/auth";
import { getDb } from "@/lib/server/db";
import { ActionError, buildSnapshot, performAction } from "@/lib/server/service";
import { RequestError, readJson } from "@/lib/server/http";
import { rateLimit, tooManyRequests } from "@/lib/server/rate-limit";

export const dynamic = "force-dynamic";

const SENSITIVE = new Set([
  "redeem",
  "claimOffer",
  "payOrder",
  "cancelOrder",
  "register",
  "payOffline",
  "confirmOffline",
  "bookingDecision",
  "createOffer",
]);

export async function POST(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ ok: false, message: "Sign in first." }, { status: 401 });
    const body = await readJson<{ type?: string; payload?: Record<string, unknown> }>(request);
    const type = typeof body.type === "string" ? body.type : "";
    if (!type) return NextResponse.json({ ok: false, message: "Missing action type." }, { status: 400 });
    if (!rateLimit(`action:${user._id}`, 120, 60_000)) {
      return NextResponse.json(tooManyRequests(), { status: 429 });
    }
    if (SENSITIVE.has(type) && !rateLimit(`sensitive:${user._id}`, 20, 60_000)) {
      return NextResponse.json(tooManyRequests(), { status: 429 });
    }
    const payload = body.payload && typeof body.payload === "object" ? body.payload : {};
    const db = await getDb();
    const result = await performAction(db, user, type, payload);
    const state = await buildSnapshot(db, user);
    return NextResponse.json({ ok: true, message: result.message, data: result.data ?? null, state });
  } catch (err) {
    if (err instanceof ActionError) {
      return NextResponse.json({ ok: false, message: err.message }, { status: 400 });
    }
    if (err instanceof RequestError) {
      return NextResponse.json({ ok: false, message: err.message }, { status: err.status });
    }
    console.error("action failed", typeOf(err));
    return NextResponse.json({ ok: false, message: "Action failed. Check the database connection and try again." }, { status: 500 });
  }
}

function typeOf(err: unknown) {
  return err instanceof Error ? err.message : String(err);
}
