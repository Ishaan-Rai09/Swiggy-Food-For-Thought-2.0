import { NextResponse } from "next/server";
import { clearSessionCookie } from "@/lib/server/auth";
import { assertSameOrigin, RequestError } from "@/lib/server/http";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    await clearSessionCookie();
    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof RequestError) {
      return NextResponse.json({ ok: false, message: err.message }, { status: err.status });
    }
    return NextResponse.json({ ok: false, message: "Could not sign out." }, { status: 500 });
  }
}
