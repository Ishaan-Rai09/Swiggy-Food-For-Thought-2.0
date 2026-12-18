import { NextResponse } from "next/server";
import { uid } from "@/lib/utils";
import { getCurrentUser } from "@/lib/server/auth";
import { getDb } from "@/lib/server/db";
import { callSwiggyTool, unwrapSwiggyData } from "@/lib/server/swiggy";
import { RequestError, readJson } from "@/lib/server/http";
import { rateLimit, tooManyRequests } from "@/lib/server/rate-limit";
import type { SwiggyStoredOrder } from "@/lib/real/types";

export const dynamic = "force-dynamic";

const PAYMENT_METHODS = new Set(["UPI", "Cash", "SwiggyPay"]);

function strField(obj: Record<string, unknown>, key: string, max = 160) {
  const v = obj[key];
  return typeof v === "string" ? v.slice(0, max) : undefined;
}

/** Only allow safe link schemes from Swiggy before storing or rendering them in an anchor. */
function safeUrl(value: string | undefined) {
  if (!value) return undefined;
  try {
    const url = new URL(value);
    return ["https:", "http:", "upi:"].includes(url.protocol) ? value : undefined;
  } catch {
    return undefined;
  }
}

async function loadContext() {
  const user = await getCurrentUser();
  if (!user) return { error: NextResponse.json({ ok: false, message: "Sign in first." }, { status: 401 }) };
  if (user.activeRole !== "organiser") {
    return { error: NextResponse.json({ ok: false, message: "Only an organiser can order on Swiggy." }, { status: 403 }) };
  }
  const db = await getDb();
  const conn = await db.collection("swiggy_connections").findOne({ userId: user._id });
  if (!conn) return { error: NextResponse.json({ ok: false, message: "Swiggy account is not connected." }, { status: 400 }) };
  return { user, db };
}

export async function GET() {
  try {
    const ctx = await loadContext();
    if (ctx.error) return ctx.error;
    const { user, db } = ctx;
    const orders = await db
      .collection<SwiggyStoredOrder>("swiggy_orders")
      .find({ userId: user._id })
      .sort({ placedAt: -1 })
      .limit(25)
      .toArray();
    return NextResponse.json({
      ok: true,
      orders: orders.map((o) => ({
        id: o.id,
        swiggyOrderId: o.swiggyOrderId,
        eventId: o.eventId ?? null,
        status: o.status,
        paymentStatus: o.paymentStatus,
        restaurantName: o.restaurantName,
        totalAmount: o.totalAmount ?? null,
        addressId: o.addressId,
        paasId: o.paasId,
        upiIntentUrl: safeUrl(o.upiIntentUrl ?? undefined),
        bridgeUrl: safeUrl(o.bridgeUrl ?? undefined),
        isQrFlow: o.isQrFlow ?? false,
        items: o.items ?? [],
        placedAt: o.placedAt,
        updatedAt: o.updatedAt,
      })),
    });
  } catch (err) {
    if (err instanceof RequestError) return NextResponse.json({ ok: false, message: err.message }, { status: err.status });
    return NextResponse.json({ ok: false, message: "Could not load Swiggy orders." }, { status: 400 });
  }
}

export async function POST(request: Request) {
  try {
    const ctx = await loadContext();
    if (ctx.error) return ctx.error;
    const { user, db } = ctx;
    if (!rateLimit(`swiggy-order:${user._id}`, 15, 60_000)) {
      return NextResponse.json(tooManyRequests(), { status: 429 });
    }
    const body = await readJson<Record<string, unknown>>(request);
    const action = typeof body.action === "string" ? body.action : "";
    const orders = db.collection<SwiggyStoredOrder>("swiggy_orders");

    if (action === "place") {
      // Explicit confirmation is required before any real Swiggy order is placed.
      if (body.confirm !== true) {
        return NextResponse.json({ ok: false, message: "Confirm the cart, delivery address and payment method before placing the order." }, { status: 400 });
      }
      const addressId = typeof body.addressId === "string" ? body.addressId.trim().slice(0, 120) : "";
      if (!addressId) return NextResponse.json({ ok: false, message: "Choose a Swiggy delivery address first." }, { status: 400 });
      const args: Record<string, unknown> = { addressId };
      if (typeof body.paymentMethod === "string" && body.paymentMethod) {
        if (!PAYMENT_METHODS.has(body.paymentMethod)) {
          return NextResponse.json({ ok: false, message: "Choose a payment method returned by Swiggy." }, { status: 400 });
        }
        args.paymentMethod = body.paymentMethod;
      }
      if (typeof body.intentApp === "string" && body.intentApp.trim()) args.intentApp = body.intentApp.trim().slice(0, 80);
      if (body.generateUPIQR === true) args.generateUPIQR = true;
      if (typeof body.noteToRestaurant === "string" && body.noteToRestaurant.trim()) {
        args.noteToRestaurant = body.noteToRestaurant.trim().slice(0, 200);
      }
      let eventId: string | null = null;
      if (typeof body.eventId === "string" && body.eventId.trim()) {
        const event = await db.collection<{ _id: string; createdBy: string }>("events").findOne({ _id: body.eventId.trim().slice(0, 60) });
        if (!event || event.createdBy !== user._id) {
          return NextResponse.json({ ok: false, message: "Event not found." }, { status: 400 });
        }
        eventId = event._id;
      }
      const payload = await callSwiggyTool(db, user._id, "place_food_order", args);
      const data = unwrapSwiggyData(payload);
      const status = strField(data, "status") ?? strField(data, "normalizedStatus") ?? "UNKNOWN";
      const normalized = strField(data, "normalizedStatus");
      const orderId = strField(data, "orderId", 80) ?? "";
      const at = new Date().toISOString();
      const recordId = uid("swg");
      const doc: SwiggyStoredOrder & { userId: string } = {
        _id: recordId + Math.random().toString(36).slice(2, 5),
        id: recordId,
        userId: user._id,
        swiggyOrderId: orderId,
        eventId,
        status: status === "PENDING_PAYMENT" || normalized === "pending" ? "PENDING_PAYMENT" : normalized === "success" || status === "CONFIRMED" ? "PLACED" : status,
        paymentStatus: status === "PENDING_PAYMENT" || normalized === "pending" ? "pending" : "paid",
        restaurantName: strField(data, "restaurantName", 120),
        totalAmount: typeof data.totalAmount === "number" || typeof data.totalAmount === "string" ? data.totalAmount : null,
        addressId,
        paasId: strField(data, "paasId", 120),
        upiIntentUrl: safeUrl(strField(data, "upiIntentUrl", 500)),
        bridgeUrl: safeUrl(strField(data, "bridgeUrl", 500)),
        isQrFlow: data.isQrFlow === true,
        cartId: strField(data, "cartId", 120),
        lat: Number.isFinite(Number(data.lat)) ? Number(data.lat) : undefined,
        lng: Number.isFinite(Number(data.lng)) ? Number(data.lng) : undefined,
        items: Array.isArray(data.items) ? data.items.slice(0, 40) : [],
        placedAt: at,
        updatedAt: at,
      };
      await orders.insertOne(doc);
      return NextResponse.json({
        ok: true,
        order: {
          id: doc.id,
          swiggyOrderId: doc.swiggyOrderId,
          status: doc.status,
          paymentStatus: doc.paymentStatus,
          restaurantName: doc.restaurantName ?? null,
          totalAmount: doc.totalAmount ?? null,
          addressId: doc.addressId,
          paasId: doc.paasId ?? null,
          upiIntentUrl: safeUrl(doc.upiIntentUrl ?? undefined) ?? null,
          bridgeUrl: safeUrl(doc.bridgeUrl ?? undefined) ?? null,
          isQrFlow: doc.isQrFlow ?? false,
          cartId: doc.cartId ?? null,
          lat: doc.lat,
          lng: doc.lng,
          items: doc.items ?? [],
          placedAt: doc.placedAt,
        },
        message:
          doc.status === "PENDING_PAYMENT"
            ? "Payment is still pending in your UPI app. The order is not placed until payment succeeds and is confirmed."
            : "Swiggy order placed successfully.",
      });
    }

    if (action === "status") {
      const paasId = typeof body.paasId === "string" ? body.paasId.trim().slice(0, 160) : "";
      if (!paasId) return NextResponse.json({ ok: false, message: "Missing payment transaction id." }, { status: 400 });
      const args: Record<string, unknown> = { paasId };
      if (typeof body.orderId === "string" && body.orderId.trim()) args.orderId = body.orderId.trim().slice(0, 80);
      if (typeof body.addressId === "string" && body.addressId.trim()) args.addressId = body.addressId.trim().slice(0, 120);
      const payload = await callSwiggyTool(db, user._id, "check_payment_status", args);
      const data = unwrapSwiggyData(payload);
      const status = strField(data, "status") ?? strField(data, "paymentStatus") ?? "UNKNOWN";
      const confirmed = data.confirmed === true;
      const terminal = data.terminal === true || /SUCCESS|FAILED|CANCELLED|REFUND/i.test(status);
      const stored = await orders.findOne({ userId: user._id, paasId });
      if (stored) {
        const nextStatus = confirmed || /SUCCESS/i.test(status) ? "PLACED" : /FAILED|CANCELLED|REFUND/i.test(status) ? "PAYMENT_FAILED" : stored.status;
        await orders.updateOne(
          { _id: stored._id },
          { $set: { status: nextStatus, paymentStatus: status, updatedAt: new Date().toISOString() } },
        );
      }
      return NextResponse.json({
        ok: true,
        status,
        confirmed,
        terminal,
        autoConfirmed: data.autoConfirmed === true || data.auto_confirmed === true,
        message: strField(data, "message", 240),
      });
    }

    if (action === "confirm") {
      const orderId = typeof body.orderId === "string" ? body.orderId.trim().slice(0, 80) : "";
      const addressId = typeof body.addressId === "string" ? body.addressId.trim().slice(0, 120) : "";
      const lat = Number(body.lat);
      const lng = Number(body.lng);
      if (!orderId || !addressId || !Number.isFinite(lat) || !Number.isFinite(lng)) {
        return NextResponse.json({ ok: false, message: "Order confirmation needs the order id, address and coordinates returned by Swiggy." }, { status: 400 });
      }
      const args: Record<string, unknown> = { orderId, addressId, lat, lng };
      if (typeof body.cartId === "string" && body.cartId.trim()) args.cartId = body.cartId.trim().slice(0, 120);
      const payload = await callSwiggyTool(db, user._id, "confirm_order", args);
      const data = unwrapSwiggyData(payload);
      const result = strField(data, "result") ?? "pending";
      const stored = await orders.findOne({ userId: user._id, swiggyOrderId: orderId });
      if (stored) {
        await orders.updateOne(
          { _id: stored._id },
          {
            $set: {
              status: result === "success" ? "PLACED" : result === "failed" ? "PAYMENT_FAILED" : stored.status,
              paymentStatus: result === "success" ? "confirmed" : stored.paymentStatus,
              updatedAt: new Date().toISOString(),
            },
          },
        );
      }
      return NextResponse.json({
        ok: true,
        result,
        orderStatus: strField(data, "orderStatus", 80),
        message: result === "success" ? "Swiggy order placed successfully." : result === "failed" ? "Swiggy could not confirm the order." : "Payment/order is still pending.",
      });
    }

    if (action === "track") {
      const args: Record<string, unknown> = {};
      if (typeof body.orderId === "string" && body.orderId.trim()) args.orderId = body.orderId.trim().slice(0, 80);
      const payload = await callSwiggyTool(db, user._id, "track_food_order", args);
      const data = unwrapSwiggyData(payload);
      const rawOrders = Array.isArray(data.orders) ? data.orders : [];
      const tracked = rawOrders
        .map((o) => {
          if (!o || typeof o !== "object") return null;
          const r = o as Record<string, unknown>;
          return {
            orderId: typeof r.orderId === "string" ? r.orderId : "",
            title: typeof r.title === "string" ? r.title.slice(0, 160) : "",
            subtitle: typeof r.subtitle === "string" ? r.subtitle.slice(0, 200) : "",
            etaText: typeof r.etaText === "string" ? r.etaText.slice(0, 80) : undefined,
            orderStatus: typeof r.orderStatus === "string" ? r.orderStatus.slice(0, 80) : "",
            progressPercentage: typeof r.progressPercentage === "string" ? r.progressPercentage : undefined,
          };
        })
        .filter((o): o is NonNullable<typeof o> => Boolean(o && o.orderId));
      return NextResponse.json({ ok: true, orders: tracked, statusMessage: strField(data, "statusMessage", 200) });
    }

    return NextResponse.json({ ok: false, message: "Unknown order action." }, { status: 400 });
  } catch (err) {
    if (err instanceof RequestError) return NextResponse.json({ ok: false, message: err.message }, { status: err.status });
    const raw = err instanceof Error ? err.message : "";
    const safe = /not connected|Reconnect|expired|unauthorized|insufficient|stock|out of stock|payment/i.test(raw);
    const message = safe ? raw.slice(0, 200) : "Swiggy order request failed. Try again in a moment.";
    return NextResponse.json({ ok: false, message }, { status: 400 });
  }
}
