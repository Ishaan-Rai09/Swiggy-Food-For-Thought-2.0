import { NextResponse } from "next/server";
import { getCurrentUser, googleConfigured } from "@/lib/server/auth";
import { authSecretConfigured } from "@/lib/server/crypto";
import { isDbConfigured } from "@/lib/server/db";
import { publicUser } from "@/lib/server/collections";

export const dynamic = "force-dynamic";

export async function GET() {
  const config = {
    mongo: isDbConfigured(),
    google: googleConfigured(),
    auth: authSecretConfigured(),
    online: true,
  };
  if (!isDbConfigured()) {
    return NextResponse.json({ user: null, config });
  }
  const user = await getCurrentUser();
  return NextResponse.json({ user: user ? publicUser(user) : null, config });
}
