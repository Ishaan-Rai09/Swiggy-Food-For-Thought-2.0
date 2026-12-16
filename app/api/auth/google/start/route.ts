import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { randomBytes } from "node:crypto";
import { appUrl, googleConfigured } from "@/lib/server/auth";
import { authSecretConfigured } from "@/lib/server/crypto";
import { clientKey, rateLimit } from "@/lib/server/rate-limit";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: Request) {
  const base = appUrl(request.url);
  if (!rateLimit(`auth-start:${clientKey(request)}`, 30, 60_000)) {
    return NextResponse.json({ ok: false, message: "Too many sign-in attempts. Wait a minute and try again." }, { status: 429 });
  }
  if (!authSecretConfigured()) {
    return NextResponse.redirect(new URL("/login?error=server_secret", base));
  }
  if (!googleConfigured()) {
    return NextResponse.redirect(new URL("/login?error=google_not_configured", base));
  }
  const state = randomBytes(24).toString("base64url");
  const store = await cookies();
  store.set("ff_oauth_state", state, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 600,
  });
  const redirectUri = `${base}/api/auth/google/callback`;
  const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  url.searchParams.set("client_id", process.env.GOOGLE_CLIENT_ID || "");
  url.searchParams.set("redirect_uri", redirectUri);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", "openid email profile");
  url.searchParams.set("state", state);
  url.searchParams.set("prompt", "select_account");
  return NextResponse.redirect(url.toString());
}
