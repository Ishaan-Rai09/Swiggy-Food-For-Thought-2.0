import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/server/auth";
import { getDb } from "@/lib/server/db";
import { callSwiggyTool, extractFoodCart, unwrapSwiggyData } from "@/lib/server/swiggy";
import { RequestError, readJson } from "@/lib/server/http";
import { rateLimit, tooManyRequests } from "@/lib/server/rate-limit";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ ok: false, message: "Sign in first." }, { status: 401 });
    if (user.activeRole !== "organiser") {
      return NextResponse.json({ ok: false, message: "Only an organiser can use Swiggy coupons." }, { status: 403 });
    }
    if (!rateLimit(`swiggy-coupons:${user._id}`, 20, 60_000)) {
      return NextResponse.json(tooManyRequests(), { status: 429 });
    }
    const body = await readJson<{ action?: string; restaurantId?: string; addressId?: string; couponCode?: string; cartId?: string }>(request);
    const addressId = (typeof body.addressId === "string" ? body.addressId : "").trim().slice(0, 120);
    if (!addressId) return NextResponse.json({ ok: false, message: "Choose a Swiggy delivery address first." }, { status: 400 });
    const db = await getDb();
    const conn = await db.collection("swiggy_connections").findOne({ userId: user._id });
    if (!conn) return NextResponse.json({ ok: false, message: "Swiggy account is not connected." }, { status: 400 });

    if (body.action === "apply") {
      const couponCode = (typeof body.couponCode === "string" ? body.couponCode : "").trim().slice(0, 60);
      if (!couponCode) return NextResponse.json({ ok: false, message: "Enter a coupon code." }, { status: 400 });
      const args: Record<string, unknown> = { couponCode, addressId };
      if (typeof body.cartId === "string" && body.cartId.trim()) args.cartId = body.cartId.trim().slice(0, 120);
      const payload = await callSwiggyTool(db, user._id, "apply_food_coupon", args);
      return NextResponse.json({ ok: true, cart: extractFoodCart(payload) });
    }

    const restaurantId = (typeof body.restaurantId === "string" ? body.restaurantId : "").trim().slice(0, 80);
    if (!restaurantId) return NextResponse.json({ ok: false, message: "Choose a Swiggy restaurant first." }, { status: 400 });
    const payload = await callSwiggyTool(db, user._id, "fetch_food_coupons", { restaurantId, addressId });
    const data = unwrapSwiggyData(payload);
    const sections = Array.isArray(data.coupon_sections) ? data.coupon_sections : [];
    const coupons: { code: string; title?: string; subtitle?: string; description?: string; applicable: boolean }[] = [];
    const seen = new Set<string>();
    for (const sectionRaw of sections) {
      if (!sectionRaw || typeof sectionRaw !== "object") continue;
      const section = sectionRaw as Record<string, unknown>;
      const list = Array.isArray(section.coupons) ? section.coupons : [];
      for (const cRaw of list) {
        if (!cRaw || typeof cRaw !== "object") continue;
        const c = cRaw as Record<string, unknown>;
        const code = typeof c.id === "string" ? c.id : typeof c.couponCode === "string" ? c.couponCode : "";
        if (!code || seen.has(code)) continue;
        seen.add(code);
        coupons.push({
          code,
          title: typeof c.title === "string" ? c.title.slice(0, 120) : undefined,
          subtitle: typeof c.subtitle === "string" ? c.subtitle.slice(0, 160) : undefined,
          description: typeof c.description === "string" ? c.description.slice(0, 240) : undefined,
          applicable: c.applicable === true,
        });
      }
    }
    return NextResponse.json({ ok: true, coupons: coupons.slice(0, 30) });
  } catch (err) {
    if (err instanceof RequestError) return NextResponse.json({ ok: false, message: err.message }, { status: err.status });
    const raw = err instanceof Error ? err.message : "";
    const message = /not connected|Reconnect|expired|unauthorized/i.test(raw)
      ? raw.slice(0, 160)
      : "Swiggy coupon request failed. Try again in a moment.";
    return NextResponse.json({ ok: false, message }, { status: 400 });
  }
}
