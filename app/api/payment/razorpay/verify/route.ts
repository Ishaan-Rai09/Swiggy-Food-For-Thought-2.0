import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/server/auth";
import { getDb } from "@/lib/server/db";
import { ActionError, buildSnapshot, confirmOnlinePayment } from "@/lib/server/service";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ ok: false, message: "Sign in first." }, { status: 401 });
    const body = (await request.json()) as {
      razorpay_order_id?: string;
      razorpay_payment_id?: string;
      razorpay_signature?: string;
    };
    const db = await getDb();
    const result = await confirmOnlinePayment(db, user, body);
    const state = await buildSnapshot(db, user);
    return NextResponse.json({ ok: true, message: result.message, state });
  } catch (err) {
    const message = err instanceof ActionError ? err.message : "Could not verify online payment.";
    return NextResponse.json({ ok: false, message }, { status: 400 });
  }
}
