import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/server/auth";
import { getDb } from "@/lib/server/db";
import { callSwiggyTool, extractFirstAddressId, extractMenuItems, toMenuItemList } from "@/lib/server/swiggy";
import { importSwiggyMenuIntoRestaurant } from "@/lib/server/service";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ ok: false, message: "Sign in first." }, { status: 401 });
    if (!user.restaurantId || user.activeRole !== "restaurant") {
      return NextResponse.json({ ok: false, message: "Only a Swiggy partner kitchen can import a menu." }, { status: 403 });
    }
    const body = (await request.json()) as { restaurantId?: string; name?: string; lat?: number; lng?: number };
    const swiggyRestaurantId = (body.restaurantId || "").trim();
    if (!swiggyRestaurantId) return NextResponse.json({ ok: false, message: "Choose a Swiggy restaurant first." }, { status: 400 });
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
    await importSwiggyMenuIntoRestaurant(db, user.restaurantId, {
      swiggyRestaurantId,
      name: body.name,
      menu,
    });
    return NextResponse.json({ ok: true, imported: menu.length, menuItems: menu, itemsWithPrice: extracted });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Swiggy menu import failed.";
    return NextResponse.json({ ok: false, message }, { status: 400 });
  }
}
