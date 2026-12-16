import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/server/auth";
import { getDb } from "@/lib/server/db";
import { callSwiggyTool, extractFirstAddressId, extractMenuItems, toMenuItemList } from "@/lib/server/swiggy";
import { importSwiggyMenuForOrganiser } from "@/lib/server/service";
import { RequestError, readJson } from "@/lib/server/http";
import { rateLimit, tooManyRequests } from "@/lib/server/rate-limit";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ ok: false, message: "Sign in first." }, { status: 401 });
    if (user.activeRole !== "organiser") {
      return NextResponse.json({ ok: false, message: "Only an organiser can import a menu." }, { status: 403 });
    }
    if (!rateLimit(`swiggy-import:${user._id}`, 10, 60_000)) {
      return NextResponse.json(tooManyRequests(), { status: 429 });
    }
    const body = await readJson<{
      restaurantId?: string;
      name?: string;
      area?: string;
      cuisine?: string;
      rating?: number;
      lat?: number;
      lng?: number;
    }>(request);
    const swiggyRestaurantId = (typeof body.restaurantId === "string" ? body.restaurantId : "").trim().slice(0, 80);
    if (!swiggyRestaurantId) return NextResponse.json({ ok: false, message: "Choose a Swiggy restaurant first." }, { status: 400 });
    const name = (typeof body.name === "string" ? body.name : "").trim().slice(0, 120) || undefined;
    const area = (typeof body.area === "string" ? body.area : "").trim().slice(0, 120) || undefined;
    const cuisine = (typeof body.cuisine === "string" ? body.cuisine : "").trim().slice(0, 120) || undefined;
    const rating = Number.isFinite(Number(body.rating)) ? Number(body.rating) : undefined;
    const db = await getDb();
    let addressId: string | undefined;
    try {
      const addresses = await callSwiggyTool(db, user._id, "get_addresses", {});
      addressId = extractFirstAddressId(addresses);
    } catch {
      /* continue with coordinates */
    }
    const lat = Number.isFinite(Number(body.lat)) ? Number(body.lat) : 30.5126;
    const lng = Number.isFinite(Number(body.lng)) ? Number(body.lng) : 76.659;
    const locationArgs = addressId ? { addressId } : { latitude: lat, longitude: lng };
    const payload = await callSwiggyTool(
      db,
      user._id,
      "get_restaurant_menu",
      { restaurantId: swiggyRestaurantId, pageSize: 8, ...locationArgs },
    );
    const extracted = extractMenuItems(payload);
    if (extracted.length === 0) {
      return NextResponse.json({ ok: false, message: "Swiggy returned no dishes for this restaurant." }, { status: 400 });
    }
    const menu = toMenuItemList(extracted);
    const restaurantId = await importSwiggyMenuForOrganiser(db, user, {
      swiggyRestaurantId,
      name,
      area,
      cuisine,
      rating,
      menu,
    });
    return NextResponse.json({ ok: true, imported: menu.length, restaurantId, menuItems: menu, itemsWithPrice: extracted });
  } catch (err) {
    if (err instanceof RequestError) return NextResponse.json({ ok: false, message: err.message }, { status: err.status });
    const raw = err instanceof Error ? err.message : "";
    const message = /not connected|Reconnect|expired|unauthorized|no dishes/i.test(raw)
      ? raw.slice(0, 160)
      : "Swiggy menu import failed. Try again in a moment.";
    return NextResponse.json({ ok: false, message }, { status: 400 });
  }
}
