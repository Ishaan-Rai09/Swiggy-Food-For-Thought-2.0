"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertCircle, ArrowRight, Check, FlaskConical, QrCode, ShieldCheck, UtensilsCrossed } from "lucide-react";
import { useEffect, useState } from "react";
import { roleHome } from "@/lib/role";
import type { Role } from "@/lib/types";

interface SessionResp {
  user: { id: string; name: string; roles: Role[]; activeRole: Role | null } | null;
  config: { mongo: boolean; google: boolean; auth: boolean; online: boolean };
}

const ERRORS: Record<string, string> = {
  google_not_configured: "Google sign-in is not set up yet. Add GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET to .env.local, then restart the server.",
  google_cancelled: "Google sign-in was cancelled. Try again.",
  state_mismatch: "The sign-in session expired. Try again.",
  google_token: "Google did not return a token. Check your client ID, client secret and redirect URI.",
  google_profile: "Google did not return a verified email address.",
  google_failed: "Sign-in failed. Check the server logs and Google OAuth settings.",
  server_secret: "AUTH_SECRET is missing or shorter than 32 characters. Sign-in is off until the server admin sets it.",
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
      .catch(() => setSession({ user: null, config: { mongo: false, google: false, auth: false, online: true } }));
  }, [router]);

  const config = session?.config;
  const error = errorKey ? ERRORS[errorKey] ?? "Sign-in failed. Try again." : "";
  const mongoMissing = config && !config.mongo;
  const googleMissing = config && !config.google;
  const authMissing = config && !config.auth;

  return (
    <div className="min-h-dvh bg-ivory lg:grid lg:grid-cols-[1.05fr_0.95fr]">
      {/* ---------------------------- brand panel --------------------------- */}
      <aside className="relative hidden overflow-hidden bg-ink p-12 text-ivory lg:flex lg:flex-col lg:justify-between">
        <div className="pointer-events-none absolute inset-0 real-hairline-dark" aria-hidden />
        <div className="pointer-events-none absolute inset-0 real-grain" aria-hidden />
        <span className="pointer-events-none absolute -bottom-40 -right-32 size-[560px] rounded-full bg-orange/25 blur-[150px]" aria-hidden />
        <span className="pointer-events-none absolute -right-20 top-24 size-[380px] rounded-full border border-ivory/10" aria-hidden />

        <Link href="/" className="relative flex w-fit items-center gap-2.5">
          <span className="grid size-9 place-items-center rounded-[11px] bg-orange font-grotesk text-[16px] font-bold text-white">F</span>
          <span className="font-grotesk text-[17px] font-semibold tracking-[-0.02em]">FlexiFest</span>
          <span className="font-mono text-[9.5px] uppercase tracking-[0.16em] text-ivory/45">by Swiggy</span>
        </Link>

        <div className="relative max-w-[560px]">
          <p className="real-eyebrow flex items-center gap-2 text-orange">
            <span className="inline-block h-px w-6 bg-orange" /> Real workspace
          </p>
          <h1 className="real-display mt-6 text-[clamp(3rem,5.6vw,5.4rem)] uppercase leading-[0.88] tracking-[-0.045em]">
            Cook what campus <span className="font-serif-accent normal-case tracking-[-0.02em] text-orange">actually</span> eats.
          </h1>
          <p className="mt-6 max-w-[440px] text-[14px] leading-relaxed text-ivory/60">
            One shared live state for organisers, students and the Swiggy partner kitchen. Sign in once, then pick the role
            that fits you. You can add more roles later.
          </p>
        </div>

        <div className="relative grid grid-cols-3 gap-6 border-t border-ivory/12 pt-6">
          {[
            { icon: UtensilsCrossed, label: "Live meal counts", value: "Locked before cooking" },
            { icon: QrCode, label: "One-time tokens", value: "Redeemed once at pickup" },
            { icon: ShieldCheck, label: "Server-checked roles", value: "Stored in MongoDB" },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <div key={item.label}>
                <Icon className="size-4 text-orange" />
                <p className="mt-3 text-[12.5px] font-semibold text-ivory">{item.label}</p>
                <p className="mt-1 text-[11px] leading-snug text-ivory/45">{item.value}</p>
              </div>
            );
          })}
        </div>
      </aside>

      {/* ------------------------------ sign in ----------------------------- */}
      <main className="flex min-h-dvh items-center px-5 py-10 sm:px-10 lg:px-16">
        <div className="mx-auto w-full max-w-[440px]">
          <Link href="/" className="flex w-fit items-center gap-2.5 lg:hidden">
            <span className="grid size-9 place-items-center rounded-[11px] bg-orange font-grotesk text-[16px] font-bold text-white">F</span>
            <span className="font-grotesk text-[17px] font-semibold tracking-[-0.02em]">FlexiFest</span>
            <span className="font-mono text-[9.5px] uppercase tracking-[0.16em] text-muted">by Swiggy</span>
          </Link>

          <div className="mt-10 lg:mt-0">
            <p className="real-eyebrow flex items-center gap-2 text-orange-dark">
              <span className="inline-block h-px w-5 bg-orange" /> Sign in
            </p>
            <h2 className="real-display mt-4 text-[34px] text-ink sm:text-[42px]">Sign in with Google</h2>
            <p className="mt-3 text-[13.5px] leading-relaxed text-ink-600">
              Google confirms who you are. After sign-in you pick your role — organiser, student or Swiggy partner — and we store
              it in MongoDB.
            </p>

            {error && (
              <div className="mt-5 flex items-start gap-2.5 rounded-[16px] border border-danger/30 bg-danger-tint px-4 py-3 text-[12px] leading-relaxed text-danger">
                <AlertCircle className="mt-0.5 size-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {(mongoMissing || googleMissing || authMissing) && (
              <div className="mt-5 space-y-2 rounded-[18px] border border-warn/30 bg-warn-tint px-4 py-3.5 text-[11.5px] leading-relaxed text-ink-600">
                <p className="text-[12px] font-semibold text-ink">Setup still needed in .env.local</p>
                {mongoMissing && (
                  <p>
                    <code className="font-mono text-[11px]">MONGODB_URI</code> — your MongoDB Atlas connection string.
                  </p>
                )}
                {googleMissing && (
                  <p>
                    <code className="font-mono text-[11px]">GOOGLE_CLIENT_ID</code> and{" "}
                    <code className="font-mono text-[11px]">GOOGLE_CLIENT_SECRET</code> — create an OAuth client in Google Cloud
                    Console. Authorised redirect URI:{" "}
                    <code className="break-all font-mono text-[11px]">http://localhost:3000/api/auth/google/callback</code>
                  </p>
                )}
                <p>
                  <code className="font-mono text-[11px]">AUTH_SECRET</code> — a random string of at least 32 characters.
                </p>
              </div>
            )}

            <a
              href="/api/auth/google/start"
              className="mt-6 inline-flex h-12 w-full items-center justify-center gap-2.5 rounded-full border border-orange-dark/20 bg-orange px-5 text-sm font-semibold text-white shadow-[0_1px_0_rgba(255,255,255,0.2)_inset,0_10px_24px_-12px_rgba(243,107,53,0.9)] transition-all hover:bg-orange-dark active:scale-[0.98]"
            >
              <GoogleMark /> Continue with Google
            </a>

            <p className="mt-4 text-center text-[11px] leading-relaxed text-muted">
              No passwords are stored. Your session is an HTTP-only cookie signed with AUTH_SECRET.
            </p>

            {config && (
              <div className="mt-8 border-t border-line pt-5">
                <p className="real-eyebrow text-muted">Service status</p>
                <div className="mt-3 space-y-2">
                  {[
                    { label: "MongoDB", ok: config.mongo, detail: config.mongo ? "Connected" : "MONGODB_URI missing" },
                    { label: "Google sign-in", ok: config.google, detail: config.google ? "Configured" : "Client ID or secret missing" },
                    { label: "Session secret", ok: config.auth, detail: config.auth ? "Strong secret set" : "Missing or too short" },
                    { label: "Online checkout", ok: true, detail: "Sandbox mode · always on" },
                  ].map((row) => (
                    <div key={row.label} className="flex items-center justify-between gap-3 text-[12px]">
                      <span className="font-medium text-ink">{row.label}</span>
                      <span className="flex items-center gap-1.5 text-muted">
                        {row.ok && <Check className="size-3.5 text-positive" />}
                        <span className={row.ok ? "text-positive" : undefined}>{row.detail}</span>
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-5">
              <Link href="/demo" className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-orange hover:text-orange-dark">
                <FlaskConical className="size-3.5" /> Open the demo instead
              </Link>
              <Link href="/" className="inline-flex items-center gap-1.5 text-[12px] font-medium text-muted hover:text-ink">
                Back to home <ArrowRight className="size-3.5" />
              </Link>
            </div>
          </div>
        </div>
      </main>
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
