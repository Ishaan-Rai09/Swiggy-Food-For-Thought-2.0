import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/server/auth";
import { getDb } from "@/lib/server/db";

export const dynamic = "force-dynamic";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ ok: false, message: "Not signed in." }, { status: 401 });
  const db = await getDb();
  const conn = await db.collection("swiggy_connections").findOne<{ connectedAt?: string; userName?: string }>({ userId: user._id });
  return NextResponse.json({ ok: true, connected: Boolean(conn), userName: conn?.userName, connectedAt: conn?.connectedAt });
}
