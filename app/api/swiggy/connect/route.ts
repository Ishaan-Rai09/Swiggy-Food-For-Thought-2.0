import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { appUrl, getCurrentUser } from "@/lib/server/auth";
import { getDb } from "@/lib/server/db";
import { buildAuthorizeUrl, getClientId, makePkcePair } from "@/lib/server/swiggy";
import { rateLimit } from "@/lib/server/rate-limit";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const base = appUrl(request.url);
  const loginUrl = new URL("/login", base);
  const backWithError = (message: string) => {
    const url = new URL("/organiser/swiggy", base);
    url.searchParams.set("swiggy_error", message);
    return NextResponse.redirect(url);
  };
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.redirect(loginUrl);
    if (user.activeRole !== "organiser") {
      return backWithError("Sign in as an organiser to connect Swiggy.");
    }
    if (!rateLimit(`swiggy-connect:${user._id}`, 10, 60_000)) {
      return backWithError("Too many attempts. Wait a minute and try again.");
    }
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
    console.error("swiggy connect failed", err instanceof Error ? err.message : String(err));
    return backWithError("Could not start the Swiggy connection. Try again in a moment.");
  }
}
