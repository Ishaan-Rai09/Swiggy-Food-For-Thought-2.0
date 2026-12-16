import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { getCurrentUser } from "@/lib/server/auth";
import { getDb } from "@/lib/server/db";
import { exchangeSwiggyCode } from "@/lib/server/swiggy";
import { storeSwiggyConnection } from "@/lib/server/service";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const back = (query: string) => NextResponse.redirect(new URL(`/organiser/swiggy?${query}`, url.origin));
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.redirect(new URL("/login", url.origin));
    const store = await cookies();
    const raw = store.get("ff_swiggy_oauth")?.value;
    store.set("ff_swiggy_oauth", "", { path: "/", maxAge: 0 });
    const code = url.searchParams.get("code");
    const state = url.searchParams.get("state");
    const error = url.searchParams.get("error");
    if (error) return back(`swiggy_error=${encodeURIComponent(`Swiggy authorization failed: ${error}`)}`);
    if (!raw || !code || !state) return back("swiggy_error=Swiggy+authorization+did+not+return+a+code");
    const saved = JSON.parse(raw) as { state?: string; verifier?: string; userId?: string };
    if (!saved.state || saved.state !== state || saved.userId !== user._id || !saved.verifier) {
      return back("swiggy_error=Swiggy+authorization+state+mismatch");
    }
    const token = await exchangeSwiggyCode(code, saved.verifier);
    const db = await getDb();
    await storeSwiggyConnection(db, user._id, token);
    return back("swiggy=connected");
  } catch (err) {
    const message = err instanceof Error ? err.message : "Swiggy connection failed";
    return back(`swiggy_error=${encodeURIComponent(message)}`);
  }
}
