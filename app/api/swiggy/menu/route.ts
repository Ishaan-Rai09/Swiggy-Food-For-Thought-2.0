import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/server/auth";
import { getDb } from "@/lib/server/db";
import { callSwiggyTool, extractSearchMenu } from "@/lib/server/swiggy";
import { RequestError, readJson } from "@/lib/server/http";
import { rateLimit, tooManyRequests } from "@/lib/server/rate-limit";

export const dynamic = "force-dynamic";

/** Dish search for ordering. Returns live menu_item_id/variant/addon data needed by update_food_cart. */
export async function POST(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ ok: false, message: "Sign in first." }, { status: 401 });
    if (user.activeRole !== "organiser") {
      return NextResponse.json({ ok: false, message: "Only an organiser can order on Swiggy." }, { status: 403 });
    }
    if (!rateLimit(`swiggy-menu:${user._id}`, 30, 60_000)) {
      return NextResponse.json(tooManyRequests(), { status: 429 });
    }
    const body = await readJson<{ query?: string; restaurantId?: string; addressId?: string; lat?: number; lng?: number; offset?: number }>(request);
    const query = (typeof body.query === "string" ? body.query : "").trim().slice(0, 80);
    if (!query) return NextResponse.json({ ok: false, message: "Enter a dish to search on Swiggy." }, { status: 400 });
    const db = await getDb();
    const conn = await db.collection("swiggy_connections").findOne({ userId: user._id });
    if (!conn) return NextResponse.json({ ok: false, message: "Swiggy account is not connected." }, { status: 400 });
    const args: Record<string, unknown> = { query };
    const restaurantId = (typeof body.restaurantId === "string" ? body.restaurantId : "").trim().slice(0, 80);
    if (restaurantId) args.restaurantIdOfAddedItem = restaurantId;
    const addressId = (typeof body.addressId === "string" ? body.addressId : "").trim().slice(0, 120);
    if (addressId) {
      args.addressId = addressId;
    } else if (Number.isFinite(Number(body.lat)) && Number.isFinite(Number(body.lng))) {
      args.latitude = Number(body.lat);
      args.longitude = Number(body.lng);
    }
    if (Number.isInteger(body.offset) && Number(body.offset) > 0) args.offset = body.offset;
    const payload = await callSwiggyTool(db, user._id, "search_menu", args);
    const result = extractSearchMenu(payload);
    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    if (err instanceof RequestError) return NextResponse.json({ ok: false, message: err.message }, { status: err.status });
    const raw = err instanceof Error ? err.message : "";
    const message = /not connected|Reconnect|expired|unauthorized/i.test(raw)
      ? raw.slice(0, 160)
      : "Swiggy dish search failed. Try again in a moment.";
    return NextResponse.json({ ok: false, message }, { status: 400 });
  }
}
