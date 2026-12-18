import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { ObjectId } from "mongodb";
import { appUrl, setSessionCookie } from "@/lib/server/auth";
import { safeEqual } from "@/lib/server/crypto";
import { getDb } from "@/lib/server/db";
import type { UserDoc } from "@/lib/server/collections";
import { roleHome } from "@/lib/role";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: Request) {
  const base = appUrl(request.url);
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const error = url.searchParams.get("error");
  const store = await cookies();
  const savedState = store.get("ff_oauth_state")?.value;
  store.set("ff_oauth_state", "", { path: "/", maxAge: 0 });

  if (error || !code) {
    return NextResponse.redirect(new URL("/login?error=google_cancelled", base));
  }
  if (!savedState || !state || !safeEqual(savedState, state)) {
    return NextResponse.redirect(new URL("/login?error=state_mismatch", base));
  }

  try {
    const redirectUri = `${base}/api/auth/google/callback`;
    const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: process.env.GOOGLE_CLIENT_ID || "",
        client_secret: process.env.GOOGLE_CLIENT_SECRET || "",
        code,
        grant_type: "authorization_code",
        redirect_uri: redirectUri,
      }),
    });
    const tokenJson = (await tokenRes.json()) as { access_token?: string; error?: string };
    if (!tokenRes.ok || !tokenJson.access_token) {
      return NextResponse.redirect(new URL("/login?error=google_token", base));
    }
    const infoRes = await fetch("https://www.googleapis.com/oauth2/v3/userinfo", {
      headers: { Authorization: `Bearer ${tokenJson.access_token}` },
    });
    const info = (await infoRes.json()) as {
      sub?: string;
      email?: string;
      email_verified?: boolean;
      name?: string;
      picture?: string;
    };
    if (!infoRes.ok || !info.sub || !info.email || info.email_verified !== true) {
      return NextResponse.redirect(new URL("/login?error=google_profile", base));
    }

    const db = await getDb();
    const users = db.collection<UserDoc>("users");
    let user = await users.findOne({ $or: [{ googleId: info.sub }, { email: info.email }] });
    if (!user) {
      const doc: UserDoc = {
        _id: new ObjectId().toHexString(),
        googleId: info.sub,
        email: info.email,
        name: info.name || info.email.split("@")[0],
        picture: info.picture,
        roles: [],
        activeRole: null,
        profile: {},
        restaurantId: null,
        createdAt: new Date().toISOString(),
      };
      await users.insertOne(doc);
      user = doc;
    } else {
      await users.updateOne(
        { _id: user._id },
        { $set: { googleId: info.sub, name: info.name || user.name, picture: info.picture, email: info.email } },
      );
    }

    await setSessionCookie({ uid: user._id, role: user.activeRole ?? null });
    return NextResponse.redirect(new URL(user.activeRole ? roleHome(user.activeRole) : "/onboarding", base));
  } catch {
    return NextResponse.redirect(new URL("/login?error=google_failed", base));
  }
}
