import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/server/auth";
import { getDb } from "@/lib/server/db";
import { buildSnapshot } from "@/lib/server/service";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ ok: false, message: "Not signed in." }, { status: 401 });
    const db = await getDb();
    const state = await buildSnapshot(db, user);
    return NextResponse.json({ ok: true, state });
  } catch {
    return NextResponse.json({ ok: false, message: "Could not load your data. Check the database connection." }, { status: 500 });
  }
}
