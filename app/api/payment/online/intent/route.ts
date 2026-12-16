import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/server/auth";
import { getDb } from "@/lib/server/db";
import { ActionError, createOnlinePaymentIntent } from "@/lib/server/service";
import { RequestError, readJson } from "@/lib/server/http";
import { rateLimit, tooManyRequests } from "@/lib/server/rate-limit";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ ok: false, message: "Sign in first." }, { status: 401 });
    if (!rateLimit(`pay-intent:${user._id}`, 10, 60_000)) {
      return NextResponse.json(tooManyRequests(), { status: 429 });
    }
    const body = await readJson<{ eventId?: string }>(request);
    const db = await getDb();
    const intent = await createOnlinePaymentIntent(db, user, String(body.eventId ?? ""));
    return NextResponse.json({ ok: true, intent });
  } catch (err) {
    if (err instanceof ActionError) return NextResponse.json({ ok: false, message: err.message }, { status: 400 });
    if (err instanceof RequestError) return NextResponse.json({ ok: false, message: err.message }, { status: err.status });
    return NextResponse.json({ ok: false, message: "Could not start online payment." }, { status: 500 });
  }
}
