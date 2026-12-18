import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { appUrl, getCurrentUser } from "@/lib/server/auth";
import { safeEqual } from "@/lib/server/crypto";
import { getDb } from "@/lib/server/db";
import { exchangeSwiggyCode } from "@/lib/server/swiggy";
import { storeSwiggyConnection } from "@/lib/server/service";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const base = appUrl(request.url);
  const back = (query: string) => NextResponse.redirect(new URL(`/organiser/swiggy?${query}`, base));
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.redirect(new URL("/login", base));
    if (user.activeRole !== "organiser") {
      return back(`swiggy_error=${encodeURIComponent("Sign in as an organiser to connect Swiggy.")}`);
    }
    const store = await cookies();
    const raw = store.get("ff_swiggy_oauth")?.value;
    store.set("ff_swiggy_oauth", "", { path: "/", maxAge: 0 });
    const code = url.searchParams.get("code");
    const state = url.searchParams.get("state");
    const error = url.searchParams.get("error");
    if (error) return back(`swiggy_error=${encodeURIComponent("Swiggy authorization was cancelled or failed.")}`);
    if (!raw || !code || !state) {
      return back(`swiggy_error=${encodeURIComponent("Swiggy authorization did not return a code. Try again.")}`);
    }
    let saved: { state?: string; verifier?: string; userId?: string };
    try {
      saved = JSON.parse(raw) as { state?: string; verifier?: string; userId?: string };
    } catch {
      return back(`swiggy_error=${encodeURIComponent("The Swiggy sign-in session expired. Try again.")}`);
    }
    if (!saved.state || !state || !safeEqual(saved.state, state) || saved.userId !== user._id || !saved.verifier) {
      return back(`swiggy_error=${encodeURIComponent("The Swiggy sign-in session expired. Try again.")}`);
    }
    const token = await exchangeSwiggyCode(code, saved.verifier);
    const db = await getDb();
    await storeSwiggyConnection(db, user._id, token);
    return back("swiggy=connected");
  } catch (err) {
    console.error("swiggy callback failed", err instanceof Error ? err.message : String(err));
    return back(`swiggy_error=${encodeURIComponent("Swiggy connection failed. Try again in a moment.")}`);
  }
}
