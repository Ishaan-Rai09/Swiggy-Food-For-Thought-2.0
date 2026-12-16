import { createHmac } from "node:crypto";
import { getAuthSecret, safeEqual } from "./crypto";

export interface CheckInPassPayload {
  eventId: string;
  studentId: string;
  expiresAt: number;
}

/** Signs a gate check-in pass for one event and one student. */
export function signCheckInPass(eventId: string, studentId: string, expiresAtMs: number) {
  const payload = Buffer.from(JSON.stringify({ e: eventId, s: studentId, x: expiresAtMs })).toString("base64url");
  const signature = createHmac("sha256", getAuthSecret()).update(payload).digest("base64url");
  return `${payload}.${signature}`;
}

/** Returns the signed payload when valid and not expired, otherwise null. */
export function verifyCheckInPass(pass: string): CheckInPassPayload | null {
  try {
    const [payload, signature] = pass.split(".");
    if (!payload || !signature) return null;
    const expected = createHmac("sha256", getAuthSecret()).update(payload).digest("base64url");
    if (!safeEqual(signature, expected)) return null;
    const parsed = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as Partial<{ e: unknown; s: unknown; x: unknown }>;
    if (typeof parsed.e !== "string" || typeof parsed.s !== "string" || typeof parsed.x !== "number") return null;
    if (parsed.x < Date.now()) return null;
    return { eventId: parsed.e, studentId: parsed.s, expiresAt: parsed.x };
  } catch {
    return null;
  }
}

/** Passes stay valid until the end of the event day plus a safety margin. */
export function passExpiryForEvent(eventDate: string) {
  return new Date(`${eventDate}T23:59:59.999Z`).getTime() + 12 * 60 * 60 * 1000;
}
