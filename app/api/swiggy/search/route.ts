import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/server/auth";
import { getDb } from "@/lib/server/db";
import { callSwiggyTool, extractFirstAddressId, extractRestaurants } from "@/lib/server/swiggy";
import { RequestError, readJson } from "@/lib/server/http";
import { rateLimit, tooManyRequests } from "@/lib/server/rate-limit";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ ok: false, message: "Sign in first." }, { status: 401 });
    if (user.activeRole !== "restaurant" || !user.restaurantId) {
      return NextResponse.json({ ok: false, message: "Only a Swiggy partner kitchen can search Swiggy." }, { status: 403 });
    }
    if (!rateLimit(`swiggy-search:${user._id}`, 20, 60_000)) {
      return NextResponse.json(tooManyRequests(), { status: 429 });
    }
    const body = await readJson<{ query?: string; lat?: number; lng?: number }>(request);
    const query = (typeof body.query === "string" ? body.query : "").trim().slice(0, 80);
    if (!query) return NextResponse.json({ ok: false, message: "Enter a dish or restaurant to search on Swiggy." }, { status: 400 });
    const db = await getDb();
    let addressId: string | undefined;
    try {
      const addresses = await callSwiggyTool(db, user._id, "get_addresses", {});
      addressId = extractFirstAddressId(addresses);
    } catch {
      /* guests and new accounts may have no saved addresses */
    }
    const lat = Number.isFinite(Number(body.lat)) ? Number(body.lat) : 30.5126;
    const lng = Number.isFinite(Number(body.lng)) ? Number(body.lng) : 76.659;
    const args: Record<string, unknown> = addressId ? { query, addressId } : { query, latitude: lat, longitude: lng };
    const payload = await callSwiggyTool(db, user._id, "search_restaurants", args);
    const results = extractRestaurants(payload).slice(0, 20);
    return NextResponse.json({ ok: true, results, usedAddress: Boolean(addressId) });
  } catch (err) {
    if (err instanceof RequestError) return NextResponse.json({ ok: false, message: err.message }, { status: err.status });
    const raw = err instanceof Error ? err.message : "";
    const message = /not connected|Reconnect|expired|unauthorized/i.test(raw)
      ? raw.slice(0, 160)
      : "Swiggy search failed. Try again in a moment.";
    return NextResponse.json({ ok: false, message }, { status: 400 });
  }
}
