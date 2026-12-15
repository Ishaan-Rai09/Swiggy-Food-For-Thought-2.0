import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/server/auth";
import { getDb } from "@/lib/server/db";
import { callSwiggyTool, extractFirstAddressId, extractRestaurants } from "@/lib/server/swiggy";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ ok: false, message: "Sign in first." }, { status: 401 });
    const body = (await request.json()) as { query?: string; lat?: number; lng?: number };
    const query = (body.query || "").trim();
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
    const results = extractRestaurants(payload);
    return NextResponse.json({ ok: true, results, usedAddress: Boolean(addressId) });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Swiggy search failed.";
    return NextResponse.json({ ok: false, message }, { status: 400 });
  }
}
