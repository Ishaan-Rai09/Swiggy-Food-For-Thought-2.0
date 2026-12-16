import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/server/auth";
import { getDb } from "@/lib/server/db";
import { callSwiggyTool, extractAddresses } from "@/lib/server/swiggy";
import { rateLimit, tooManyRequests } from "@/lib/server/rate-limit";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ ok: false, message: "Sign in first." }, { status: 401 });
    if (user.activeRole !== "organiser") {
      return NextResponse.json({ ok: false, message: "Only an organiser can use Swiggy ordering." }, { status: 403 });
    }
    if (!rateLimit(`swiggy-addresses:${user._id}`, 20, 60_000)) {
      return NextResponse.json(tooManyRequests(), { status: 429 });
    }
    const db = await getDb();
    const conn = await db.collection("swiggy_connections").findOne({ userId: user._id });
    if (!conn) return NextResponse.json({ ok: false, message: "Swiggy account is not connected." }, { status: 400 });
    const payload = await callSwiggyTool(db, user._id, "get_addresses", {});
    const addresses = extractAddresses(payload);
    return NextResponse.json({ ok: true, addresses });
  } catch (err) {
    const raw = err instanceof Error ? err.message : "";
    const message = /not connected|Reconnect|expired|unauthorized/i.test(raw)
      ? raw.slice(0, 160)
      : "Could not load Swiggy addresses. Try again in a moment.";
    return NextResponse.json({ ok: false, message }, { status: 400 });
  }
}
