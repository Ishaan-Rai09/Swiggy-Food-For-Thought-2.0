import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/server/auth";
import { getDb } from "@/lib/server/db";
import { removeSwiggyConnection } from "@/lib/server/service";
import { readJson, RequestError } from "@/lib/server/http";
import { rateLimit, tooManyRequests } from "@/lib/server/rate-limit";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ ok: false, message: "Not signed in." }, { status: 401 });
    if (user.activeRole !== "organiser") {
      return NextResponse.json({ ok: false, message: "Only an organiser can disconnect Swiggy." }, { status: 403 });
    }
    if (!rateLimit(`swiggy-disconnect:${user._id}`, 10, 60_000)) {
      return NextResponse.json(tooManyRequests(), { status: 429 });
    }
    await readJson<Record<string, unknown>>(request);
    const db = await getDb();
    await removeSwiggyConnection(db, user._id);
    return NextResponse.json({ ok: true, message: "Swiggy account disconnected." });
  } catch (err) {
    if (err instanceof RequestError) return NextResponse.json({ ok: false, message: err.message }, { status: err.status });
    return NextResponse.json({ ok: false, message: "Could not disconnect Swiggy." }, { status: 500 });
  }
}
