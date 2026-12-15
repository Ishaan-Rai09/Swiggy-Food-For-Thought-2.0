"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertCircle, ArrowRight, FlaskConical } from "lucide-react";
import { useEffect, useState } from "react";
import { roleHome } from "@/lib/role";
import type { Role } from "@/lib/types";

interface SessionResp {
  user: { id: string; name: string; roles: Role[]; activeRole: Role | null } | null;
  config: { mongo: boolean; google: boolean; razorpay: boolean };
}

const ERRORS: Record<string, string> = {
  google_not_configured: "Google sign-in is not set up yet. Add GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET to .env.local, then restart the server.",
  google_cancelled: "Google sign-in was cancelled. Try again.",
  state_mismatch: "The sign-in session expired. Try again.",
  google_token: "Google did not return a token. Check your client ID, client secret and redirect URI.",
  google_profile: "Google did not return a verified email address.",
  google_failed: "Sign-in failed. Check the server logs and Google OAuth settings.",
};

export default function LoginPage() {
  const router = useRouter();
  const [session, setSession] = useState<SessionResp | null>(null);
  const [errorKey, setErrorKey] = useState("");

  useEffect(() => {
    setErrorKey(new URLSearchParams(window.location.search).get("error") ?? "");
    fetch("/api/session", { cache: "no-store" })
      .then((r) => r.json())
      .then((json: SessionResp) => {
        setSession(json);
        if (json.user) router.replace(roleHome(json.user.activeRole));
      })
      .catch(() => setSession({ user: null, config: { mongo: false, google: false, razorpay: false } }));
  }, [router]);

  const config = session?.config;
  const error = errorKey ? ERRORS[errorKey] ?? "Sign-in failed. Try again." : "";
  const mongoMissing = config && !config.mongo;
  const googleMissing = config && !config.google;

  return (
    <div className="grid min-h-dvh place-items-center bg-ivory px-4 py-10">
      <div className="w-full max-w-[420px]">
        <Link href="/" className="mx-auto flex w-fit items-center gap-2.5">
          <span className="grid size-9 place-items-center rounded-[8px] bg-orange font-display text-[15px] font-bold text-white">F</span>
          <span className="font-display text-[16px] font-semibold tracking-tight">FlexiFest</span>
          <span className="text-[10px] uppercase tracking-[0.14em] text-muted">by Swiggy</span>
        </Link>

        <div className="mt-6 rounded-[12px] border border-line bg-paper p-6 shadow-card">
          <p className="label-xs">Real workspace</p>
          <h1 className="mt-2 font-display text-[24px] font-semibold leading-tight tracking-tight">Sign in with Google</h1>
          <p className="mt-2 text-[12.5px] leading-relaxed text-muted">
            Google confirms who you are. After sign-in you pick your role — organiser, student or Swiggy partner — and we store it in MongoDB.
          </p>

          {error && (
            <div className="mt-4 flex items-start gap-2 rounded-[8px] border border-danger/30 bg-danger-tint px-3 py-2.5 text-[12px] leading-relaxed text-danger">
              <AlertCircle className="mt-0.5 size-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {(mongoMissing || googleMissing) && (
            <div className="mt-4 space-y-2 rounded-[8px] border border-warn/30 bg-warn-tint px-3.5 py-3 text-[11.5px] leading-relaxed text-ink-600">
              <p className="font-semibold text-ink">Setup still needed in .env.local</p>
              {mongoMissing && <p><code className="font-mono text-[11px]">MONGODB_URI</code> — your MongoDB Atlas connection string.</p>}
              {googleMissing && (
                <p>
                  <code className="font-mono text-[11px]">GOOGLE_CLIENT_ID</code> and{" "}
                  <code className="font-mono text-[11px]">GOOGLE_CLIENT_SECRET</code> — create an OAuth client in Google Cloud Console.
                  Authorised redirect URI: <code className="break-all font-mono text-[11px]">http://localhost:3000/api/auth/google/callback</code>
                </p>
              )}
              <p><code className="font-mono text-[11px]">AUTH_SECRET</code> — any long random string.</p>
            </div>
          )}

          <a
            href="/api/auth/google/start"
            className="mt-5 inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg border border-orange bg-orange px-4 text-sm font-medium text-white hover:bg-orange-dark"
          >
            <GoogleMark /> Continue with Google
          </a>

          <p className="mt-3 text-center text-[11px] leading-relaxed text-muted">
            No passwords are stored. Your session is an HTTP-only cookie signed with AUTH_SECRET.
          </p>

          <div className="mt-5 border-t border-line pt-4 text-center">
            <Link href="/demo" className="inline-flex items-center gap-1.5 text-[12px] font-medium text-orange hover:text-orange-dark">
              <FlaskConical className="size-3.5" /> Open the demo instead <ArrowRight className="size-3.5" />
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}

function GoogleMark() {
  return (
    <svg viewBox="0 0 24 24" className="size-4" aria-hidden="true">
      <path fill="#fff" d="M21.6 12.23c0-.68-.06-1.36-.18-2.02H12v3.82h5.4a4.62 4.62 0 0 1-2 3.04v2.5h3.24c1.9-1.75 2.96-4.33 2.96-7.34Z" />
      <path fill="#fff" d="M12 22c2.7 0 4.97-.9 6.63-2.43l-3.24-2.5c-.9.6-2.05.96-3.39.96-2.6 0-4.81-1.76-5.6-4.13H3.07v2.58A10 10 0 0 0 12 22Z" opacity=".85" />
      <path fill="#fff" d="M6.4 13.9A6 6 0 0 1 6.08 12c0-.66.12-1.3.32-1.9V7.52H3.07A10 10 0 0 0 2 12c0 1.62.38 3.14 1.07 4.48L6.4 13.9Z" opacity=".7" />
      <path fill="#fff" d="M12 6c1.47 0 2.8.5 3.84 1.5l2.87-2.87A9.63 9.63 0 0 0 12 2a10 10 0 0 0-8.93 5.52L6.4 10.1C7.19 7.76 9.4 6 12 6Z" opacity=".55" />
    </svg>
  );
}
