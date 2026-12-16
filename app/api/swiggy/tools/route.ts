import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/server/auth";
import { getDb } from "@/lib/server/db";
import { listSwiggyTools } from "@/lib/server/swiggy";
import { rateLimit, tooManyRequests } from "@/lib/server/rate-limit";

export const dynamic = "force-dynamic";

/** Lists the MCP tools actually exposed to the connected Swiggy account. */
export async function GET(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ ok: false, message: "Sign in first." }, { status: 401 });
    if (user.activeRole !== "organiser") {
      return NextResponse.json({ ok: false, message: "Only an organiser can inspect Swiggy tools." }, { status: 403 });
    }
    if (!rateLimit(`swiggy-tools:${user._id}`, 15, 60_000)) {
      return NextResponse.json(tooManyRequests(), { status: 429 });
    }
    const db = await getDb();
    const conn = await db.collection("swiggy_connections").findOne({ userId: user._id });
    if (!conn) return NextResponse.json({ ok: false, message: "Swiggy account is not connected." }, { status: 400 });
    const force = new URL(request.url).searchParams.get("refresh") === "1";
    const tools = await listSwiggyTools(db, user._id, "food", force);
    return NextResponse.json({
      ok: true,
      tools: tools.map((t) => ({ name: t.name, description: t.description ?? "", inputSchema: t.inputSchema })),
    });
  } catch (err) {
    const raw = err instanceof Error ? err.message : "";
    const message = /not connected|Reconnect|expired|unauthorized/i.test(raw)
      ? raw.slice(0, 160)
      : "Could not load Swiggy tools. Try again in a moment.";
    return NextResponse.json({ ok: false, message }, { status: 400 });
  }
}
