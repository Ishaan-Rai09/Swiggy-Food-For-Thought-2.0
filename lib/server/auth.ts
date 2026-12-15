import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { SignJWT, jwtVerify } from "jose";
import type { Role } from "@/lib/types";
import { roleHome } from "@/lib/role";
import { getDb } from "./db";
import type { UserDoc } from "./collections";

export const SESSION_COOKIE = "ff_session";
const SESSION_DAYS = 30;

function secret() {
  return new TextEncoder().encode(process.env.AUTH_SECRET || "dev-only-insecure-secret-change-me");
}

export interface SessionData {
  uid: string;
  role: Role | null;
}

export async function signSession(data: SessionData) {
  return new SignJWT({ uid: data.uid, role: data.role })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${SESSION_DAYS}d`)
    .sign(secret());
}

export async function setSessionCookie(data: SessionData) {
  const token = await signSession(data);
  const store = await cookies();
  store.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_DAYS * 24 * 60 * 60,
  });
}

export async function clearSessionCookie() {
  const store = await cookies();
  store.set(SESSION_COOKIE, "", { httpOnly: true, path: "/", maxAge: 0 });
}

export async function readSession(): Promise<SessionData | null> {
  try {
    const store = await cookies();
    const token = store.get(SESSION_COOKIE)?.value;
    if (!token) return null;
    const { payload } = await jwtVerify(token, secret());
    if (typeof payload.uid !== "string") return null;
    return { uid: payload.uid, role: (payload.role as Role | null) ?? null };
  } catch {
    return null;
  }
}

export async function getCurrentUser(): Promise<UserDoc | null> {
  const session = await readSession();
  if (!session) return null;
  try {
    const db = await getDb();
    const user = await db.collection<UserDoc>("users").findOne({ _id: session.uid });
    return user ?? null;
  } catch {
    return null;
  }
}

export async function requireUser(nextPath = "/") {
  const user = await getCurrentUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(nextPath)}`);
  return user;
}

export async function requireRole(role: Role) {
  const user = await requireUser();
  if (!user.roles.includes(role)) {
    redirect(user.roles.length ? roleHome(user.activeRole ?? user.roles[0]) : "/onboarding");
  }
  return user;
}

export function googleConfigured() {
  return Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);
}

export function appUrl(requestUrl?: string) {
  const base = process.env.APP_URL?.trim() || process.env.NEXT_PUBLIC_APP_URL?.trim();
  if (base) return base.replace(/\/$/, "");
  if (requestUrl) return new URL(requestUrl).origin;
  return "http://localhost:3000";
}
