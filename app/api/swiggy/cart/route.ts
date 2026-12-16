import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/server/auth";
import { getDb } from "@/lib/server/db";
import { callSwiggyTool, extractFoodCart } from "@/lib/server/swiggy";
import { RequestError, readJson } from "@/lib/server/http";
import { rateLimit, tooManyRequests } from "@/lib/server/rate-limit";

export const dynamic = "force-dynamic";

function sanitizeCartItems(raw: unknown): Record<string, unknown>[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .slice(0, 40)
    .map((entry) => {
      if (!entry || typeof entry !== "object") return null;
      const item = entry as Record<string, unknown>;
      const id = typeof item.menu_item_id === "string" ? item.menu_item_id.trim().slice(0, 120) : "";
      const qty = Number(item.quantity);
      if (!id || !Number.isInteger(qty) || qty < 1 || qty > 50) return null;
      const out: Record<string, unknown> = { menu_item_id: id, quantity: qty };
      // Pass through the customization shapes Swiggy documents for update_food_cart.
      for (const key of ["variations", "variantsV2", "addons"] as const) {
        if (item[key] !== undefined) {
          if (!Array.isArray(item[key]) || item[key].length > 30) return null;
          out[key] = item[key];
        }
      }
      return out;
    })
    .filter((i): i is Record<string, unknown> => Boolean(i));
}

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ ok: false, message: "Sign in first." }, { status: 401 });
    if (user.activeRole !== "organiser") {
      return NextResponse.json({ ok: false, message: "Only an organiser can use the Swiggy cart." }, { status: 403 });
    }
    if (!rateLimit(`swiggy-cart:${user._id}`, 40, 60_000)) {
      return NextResponse.json(tooManyRequests(), { status: 429 });
    }
    const db = await getDb();
    const conn = await db.collection("swiggy_connections").findOne({ userId: user._id });
    if (!conn) return NextResponse.json({ ok: false, message: "Swiggy account is not connected." }, { status: 400 });
    const payload = await callSwiggyTool(db, user._id, "get_food_cart", {});
    return NextResponse.json({ ok: true, cart: extractFoodCart(payload) });
  } catch (err) {
    if (err instanceof RequestError) return NextResponse.json({ ok: false, message: err.message }, { status: err.status });
    const raw = err instanceof Error ? err.message : "";
    const message = /not connected|Reconnect|expired|unauthorized/i.test(raw)
      ? raw.slice(0, 160)
      : "Could not load the Swiggy cart. Try again in a moment.";
    return NextResponse.json({ ok: false, message }, { status: 400 });
  }
}

export async function POST(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ ok: false, message: "Sign in first." }, { status: 401 });
    if (user.activeRole !== "organiser") {
      return NextResponse.json({ ok: false, message: "Only an organiser can change the Swiggy cart." }, { status: 403 });
    }
    if (!rateLimit(`swiggy-cart-write:${user._id}`, 20, 60_000)) {
      return NextResponse.json(tooManyRequests(), { status: 429 });
    }
    const body = await readJson<{
      op?: string;
      restaurantId?: string;
      restaurantName?: string;
      addressId?: string;
      lat?: number;
      lng?: number;
      items?: unknown;
      cutleryOptIn?: boolean;
    }>(request);
    const db = await getDb();
    const conn = await db.collection("swiggy_connections").findOne({ userId: user._id });
    if (!conn) return NextResponse.json({ ok: false, message: "Swiggy account is not connected." }, { status: 400 });

    if (body.op === "flush") {
      await callSwiggyTool(db, user._id, "flush_food_cart", {});
    } else if (body.op === "update") {
      const restaurantId = (typeof body.restaurantId === "string" ? body.restaurantId : "").trim().slice(0, 80);
      if (!restaurantId) return NextResponse.json({ ok: false, message: "Choose a Swiggy restaurant first." }, { status: 400 });
      const items = sanitizeCartItems(body.items);
      if (Array.isArray(body.items) && body.items.length > 0 && items.length === 0) {
        return NextResponse.json({ ok: false, message: "Add at least one valid dish with a quantity of 1–50." }, { status: 400 });
      }
      const args: Record<string, unknown> = { restaurantId, cartItems: items };
      const addressId = (typeof body.addressId === "string" ? body.addressId : "").trim().slice(0, 120);
      if (addressId) {
        args.addressId = addressId;
      } else if (Number.isFinite(Number(body.lat)) && Number.isFinite(Number(body.lng))) {
        args.latitude = Number(body.lat);
        args.longitude = Number(body.lng);
      }
      const restaurantName = (typeof body.restaurantName === "string" ? body.restaurantName : "").trim().slice(0, 120);
      if (restaurantName) args.restaurantName = restaurantName;
      if (typeof body.cutleryOptIn === "boolean") args.cutleryOptIn = body.cutleryOptIn;
      await callSwiggyTool(db, user._id, "update_food_cart", args);
    } else {
      return NextResponse.json({ ok: false, message: "Unknown cart operation." }, { status: 400 });
    }

    // Swiggy requires a get_food_cart call after any cart mutation so the live cart is shown.
    const payload = await callSwiggyTool(db, user._id, "get_food_cart", {});
    return NextResponse.json({ ok: true, cart: extractFoodCart(payload) });
  } catch (err) {
    if (err instanceof RequestError) return NextResponse.json({ ok: false, message: err.message }, { status: err.status });
    console.error("swiggy cart failed", err instanceof Error ? err.message : String(err));
    const raw = err instanceof Error ? err.message : "";
    const message = /not connected|Reconnect|expired|unauthorized/i.test(raw)
      ? raw.slice(0, 160)
      : "Swiggy cart update failed. Try again in a moment.";
    return NextResponse.json({ ok: false, message }, { status: 400 });
  }
}
