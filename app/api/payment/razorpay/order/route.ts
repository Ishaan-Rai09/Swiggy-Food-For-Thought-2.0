import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/server/auth";
import { getDb } from "@/lib/server/db";
import { ActionError, createRazorpayOrderForEvent } from "@/lib/server/service";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ ok: false, message: "Sign in first." }, { status: 401 });
    const body = (await request.json()) as { eventId?: string };
    const db = await getDb();
    const order = await createRazorpayOrderForEvent(db, user, body.eventId ?? "");
    return NextResponse.json({ ok: true, order });
  } catch (err) {
    const message = err instanceof ActionError ? err.message : "Could not start online payment.";
    return NextResponse.json({ ok: false, message }, { status: 400 });
  }
}
