import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { getCurrentUser } from "@/lib/server/auth";
import { getDb } from "@/lib/server/db";
import { buildAuthorizeUrl, getClientId, makePkcePair } from "@/lib/server/swiggy";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const loginUrl = new URL("/login", request.url);
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.redirect(loginUrl);
    const db = await getDb();
    const clientId = await getClientId(db);
    const { verifier, state } = makePkcePair();
    const store = await cookies();
    store.set("ff_swiggy_oauth", JSON.stringify({ state, verifier, userId: user._id }), {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 600,
    });
    return NextResponse.redirect(buildAuthorizeUrl(clientId, state, verifier));
  } catch (err) {
    const message = err instanceof Error ? err.message : "Could not start Swiggy connection";
    const back = new URL("/restaurant", request.url);
    back.searchParams.set("swiggy_error", message);
    return NextResponse.redirect(back);
  }
}
