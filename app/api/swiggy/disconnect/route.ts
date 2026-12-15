import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/server/auth";
import { getDb } from "@/lib/server/db";
import { removeSwiggyConnection } from "@/lib/server/service";

export const dynamic = "force-dynamic";

export async function POST() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ ok: false, message: "Not signed in." }, { status: 401 });
  const db = await getDb();
  await removeSwiggyConnection(db, user._id);
  return NextResponse.json({ ok: true, message: "Swiggy account disconnected." });
}
