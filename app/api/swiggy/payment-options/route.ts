import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/server/auth";
import { getDb } from "@/lib/server/db";
import { callSwiggyTool, unwrapSwiggyData } from "@/lib/server/swiggy";
import { RequestError, readJson } from "@/lib/server/http";
import { rateLimit, tooManyRequests } from "@/lib/server/rate-limit";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ ok: false, message: "Sign in first." }, { status: 401 });
    if (user.activeRole !== "organiser") {
      return NextResponse.json({ ok: false, message: "Only an organiser can check out on Swiggy." }, { status: 403 });
    }
    if (!rateLimit(`swiggy-payopts:${user._id}`, 20, 60_000)) {
      return NextResponse.json(tooManyRequests(), { status: 429 });
    }
    const body = await readJson<{ addressId?: string }>(request);
    const addressId = (typeof body.addressId === "string" ? body.addressId : "").trim().slice(0, 120);
    if (!addressId) return NextResponse.json({ ok: false, message: "Choose a Swiggy delivery address first." }, { status: 400 });
    const db = await getDb();
    const conn = await db.collection("swiggy_connections").findOne({ userId: user._id });
    if (!conn) return NextResponse.json({ ok: false, message: "Swiggy account is not connected." }, { status: 400 });
    const payload = await callSwiggyTool(db, user._id, "get_payment_options", { addressId });
    const data = unwrapSwiggyData(payload);
    const rawMethods = Array.isArray(data.allMethods) ? data.allMethods : [];
    const methods = rawMethods
      .map((m) => {
        if (!m || typeof m !== "object") return null;
        const o = m as Record<string, unknown>;
        const id = typeof o.id === "string" ? o.id : "";
        if (!id) return null;
        return {
          id: id.slice(0, 80),
          groupName: typeof o.groupName === "string" ? o.groupName.slice(0, 60) : undefined,
          displayName: typeof o.displayName === "string" ? o.displayName.slice(0, 80) : undefined,
          kind: typeof o.kind === "string" ? o.kind.slice(0, 20) : undefined,
          enabled: o.enabled !== false,
        };
      })
      .filter((m): m is NonNullable<typeof m> => Boolean(m));
    return NextResponse.json({
      ok: true,
      methods,
      cod: data.cod && typeof data.cod === "object" ? { available: (data.cod as { available?: boolean }).available === true } : undefined,
      swiggyMoney:
        data.swiggyMoney && typeof data.swiggyMoney === "object"
          ? { available: (data.swiggyMoney as { available?: boolean }).available === true }
          : undefined,
      paymentAmount: typeof data.paymentAmount === "string" ? data.paymentAmount : null,
      addressId: typeof data.addressId === "string" ? data.addressId : addressId,
    });
  } catch (err) {
    if (err instanceof RequestError) return NextResponse.json({ ok: false, message: err.message }, { status: err.status });
    const raw = err instanceof Error ? err.message : "";
    const message = /not connected|Reconnect|expired|unauthorized/i.test(raw)
      ? raw.slice(0, 160)
      : "Could not load Swiggy payment options. Try again in a moment.";
    return NextResponse.json({ ok: false, message }, { status: 400 });
  }
}
