import { createCipheriv, createDecipheriv, createHash, randomBytes, timingSafeEqual } from "node:crypto";

/** True when the session secret is safe for production use. */
export function authSecretConfigured() {
  if (process.env.NODE_ENV !== "production") return true;
  return (process.env.AUTH_SECRET || "").length >= 32;
}

/** Returns the session secret. Fails closed in production when missing or short. */
export function getAuthSecret(): string {
  const value = process.env.AUTH_SECRET || "";
  if (process.env.NODE_ENV === "production") {
    if (value.length < 32) {
      throw new Error("AUTH_SECRET must be set to at least 32 characters in production.");
    }
    return value;
  }
  return value || "dev-only-insecure-secret-change-me";
}

export function safeEqual(a: string, b: string) {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  if (left.length !== right.length) return false;
  return timingSafeEqual(left, right);
}

const ENC_PREFIX = "enc:v1:";

function tokenKey() {
  return createHash("sha256").update(`flexifest-token-key:${getAuthSecret()}`).digest();
}

/** Encrypts a stored OAuth token with AES-256-GCM. */
export function encryptSecret(plain: string) {
  if (!plain) return "";
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", tokenKey(), iv);
  const data = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${ENC_PREFIX}${iv.toString("base64url")}.${tag.toString("base64url")}.${data.toString("base64url")}`;
}

/** Decrypts a stored OAuth token. Legacy plaintext values pass through unchanged. */
export function decryptSecret(value: string) {
  if (!value) return "";
  if (!value.startsWith(ENC_PREFIX)) return value;
  try {
    const [iv, tag, data] = value.slice(ENC_PREFIX.length).split(".");
    const decipher = createDecipheriv("aes-256-gcm", tokenKey(), Buffer.from(iv, "base64url"));
    decipher.setAuthTag(Buffer.from(tag, "base64url"));
    return Buffer.concat([decipher.update(Buffer.from(data, "base64url")), decipher.final()]).toString("utf8");
  } catch {
    throw new Error("Stored Swiggy token could not be read. Reconnect your Swiggy account.");
  }
}

export function randomCode(length = 8) {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = randomBytes(length);
  let out = "";
  for (let i = 0; i < length; i++) out += alphabet[bytes[i] % alphabet.length];
  return out;
}
