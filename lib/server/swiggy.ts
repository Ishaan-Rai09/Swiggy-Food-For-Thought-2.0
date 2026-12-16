import { createHash, randomBytes } from "node:crypto";
import type { Db } from "mongodb";
import type { MenuItem } from "@/lib/types";
import type { SwiggyMenuItem, SwiggyRestaurant } from "@/lib/real/types";
import { storeSwiggyConnection } from "./service";

const BASE = "https://mcp.swiggy.com";
const REDIRECT_PATH = "/api/swiggy/callback";

interface SwiggyConnection {
  _id?: string;
  userId: string;
  accessToken: string;
  refreshToken: string;
  expiresAt: string;
  userName?: string;
  connectedAt: string;
}

function baseUrl() {
  return (process.env.APP_URL?.trim() || process.env.NEXT_PUBLIC_APP_URL?.trim() || "http://localhost:3000").replace(/\/$/, "");
}

export function swiggyRedirectUri() {
  return `${baseUrl()}${REDIRECT_PATH}`;
}

export async function getClientId(db: Db) {
  const redirectUri = swiggyRedirectUri();
  const clients = db.collection<{ _id: string; clientId: string; redirectUri: string }>("swiggy_clients");
  const existing = await clients.findOne({ _id: redirectUri });
  if (existing) return existing.clientId;

  const res = await fetch(`${BASE}/auth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      client_name: "Swiggy FlexiFest",
      redirect_uris: [redirectUri],
      grant_types: ["authorization_code", "refresh_token"],
      response_types: ["code"],
      token_endpoint_auth_method: "none",
      scope: "mcp:tools mcp:resources mcp:prompts",
    }),
  });
  const json = (await res.json()) as { client_id?: string; error?: string; error_description?: string };
  if (!res.ok || !json.client_id) {
    throw new Error(json.error_description || json.error || "Swiggy client registration failed");
  }
  await clients.insertOne({ _id: redirectUri, clientId: json.client_id, redirectUri });
  return json.client_id;
}

export function buildAuthorizeUrl(clientId: string, state: string, verifier: string) {
  const challenge = createHash("sha256").update(verifier).digest("base64url");
  const url = new URL(`${BASE}/auth/authorize`);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("client_id", clientId);
  url.searchParams.set("redirect_uri", swiggyRedirectUri());
  url.searchParams.set("code_challenge", challenge);
  url.searchParams.set("code_challenge_method", "S256");
  url.searchParams.set("state", state);
  url.searchParams.set("scope", "mcp:tools mcp:resources mcp:prompts");
  return url.toString();
}

export function makePkcePair() {
  return {
    verifier: randomBytes(32).toString("base64url"),
    state: randomBytes(24).toString("base64url"),
  };
}

export async function exchangeSwiggyCode(code: string, verifier: string) {
  const res = await fetch(`${BASE}/auth/token`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      grant_type: "authorization_code",
      code,
      code_verifier: verifier,
      redirect_uri: swiggyRedirectUri(),
    }),
  });
  const json = (await res.json()) as {
    access_token?: string;
    refresh_token?: string;
    expires_in?: number;
    error?: string;
    error_description?: string;
  };
  if (!res.ok || !json.access_token) throw new Error(json.error_description || json.error || "Swiggy token exchange failed");
  let userId: string | undefined;
  try {
    const payload = JSON.parse(Buffer.from(json.access_token.split(".")[1] || "", "base64url").toString("utf8"));
    userId = payload.sub || payload.user_id;
  } catch {
    /* token may not be a JWT — ignore */
  }
  return { access_token: json.access_token, refresh_token: json.refresh_token, expires_in: json.expires_in, user_id: userId };
}

async function refreshSwiggyToken(db: Db, conn: SwiggyConnection) {
  if (!conn.refreshToken) throw new Error("Swiggy session expired. Reconnect your Swiggy account.");
  const res = await fetch(`${BASE}/auth/token`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ grant_type: "refresh_token", refresh_token: conn.refreshToken }),
  });
  const json = (await res.json()) as { access_token?: string; refresh_token?: string; expires_in?: number; error?: string };
  if (!res.ok || !json.access_token) throw new Error(json.error || "Swiggy session refresh failed. Reconnect your Swiggy account.");
  await storeSwiggyConnection(db, conn.userId, {
    access_token: json.access_token,
    refresh_token: json.refresh_token ?? conn.refreshToken,
    expires_in: json.expires_in,
    user_id: conn.userName,
  });
  return json.access_token;
}

async function getValidToken(db: Db, userId: string) {
  const conn = await db.collection<SwiggyConnection>("swiggy_connections").findOne({ userId });
  if (!conn) throw new Error("Swiggy account is not connected.");
  if (new Date(conn.expiresAt).getTime() - 60_000 > Date.now()) return conn.accessToken;
  return refreshSwiggyToken(db, conn);
}

function parseMcpBody(text: string, contentType: string | null) {
  if (contentType?.includes("text/event-stream")) {
    let last: unknown = null;
    for (const line of text.split(/\r?\n/)) {
      if (!line.startsWith("data:")) continue;
      const raw = line.slice(5).trim();
      if (!raw) continue;
      try {
        last = JSON.parse(raw);
      } catch {
        /* skip */
      }
    }
    return last;
  }
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

async function mcpPost(endpoint: string, token: string, body: unknown, sessionId?: string) {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    Accept: "application/json, text/event-stream",
    Authorization: `Bearer ${token}`,
  };
  if (sessionId) headers["mcp-session-id"] = sessionId;
  const res = await fetch(`${BASE}/${endpoint}`, { method: "POST", headers, body: JSON.stringify(body) });
  if (res.status === 401) throw Object.assign(new Error("Swiggy session unauthorized"), { status: 401 });
  const text = await res.text();
  return { res, json: parseMcpBody(text, res.headers.get("content-type")), sessionId: res.headers.get("mcp-session-id") ?? sessionId };
}

export async function callSwiggyTool(db: Db, userId: string, tool: string, args: Record<string, unknown>, endpoint = "food") {
  const token = await getValidToken(db, userId);
  const attempt = async (bearer: string) => {
    const init = await mcpPost(endpoint, bearer, {
      jsonrpc: "2.0",
      id: 1,
      method: "initialize",
      params: {
        protocolVersion: "2025-06-18",
        capabilities: {},
        clientInfo: { name: "Swiggy FlexiFest", version: "0.1.0" },
      },
    });
    if (!init.res.ok) throw new Error(`Swiggy MCP initialize failed (${init.res.status})`);
    const sid = init.sessionId;
    await mcpPost(endpoint, bearer, { jsonrpc: "2.0", method: "notifications/initialized" }, sid);
    const call = await mcpPost(
      endpoint,
      bearer,
      { jsonrpc: "2.0", id: 2, method: "tools/call", params: { name: tool, arguments: args } },
      sid,
    );
    if (!call.res.ok) throw new Error(`Swiggy MCP call failed (${call.res.status})`);
    const json = call.json as
      | { result?: { structuredContent?: unknown; content?: { type?: string; text?: string }[]; isError?: boolean }; error?: { message?: string } }
      | null;
    if (json?.error) throw new Error(json.error.message || "Swiggy MCP returned an error");
    const result = json?.result;
    if (!result) throw new Error("Empty response from Swiggy MCP");
    let data: unknown = result.structuredContent;
    if (data === undefined && result.content) {
      const textPart = result.content.find((c) => typeof c.text === "string")?.text;
      if (textPart) {
        try {
          data = JSON.parse(textPart);
        } catch {
          data = { text: textPart };
        }
      }
    }
    if (result.isError) {
      const msg = typeof data === "object" && data && "text" in (data as Record<string, unknown>) ? String((data as Record<string, unknown>).text) : "Swiggy tool returned an error";
      throw new Error(msg);
    }
    return data;
  };
  try {
    return await attempt(token);
  } catch (err) {
    if ((err as { status?: number }).status === 401) {
      const conn = await db.collection<SwiggyConnection>("swiggy_connections").findOne({ userId });
      if (!conn) throw err;
      const fresh = await refreshSwiggyToken(db, conn);
      return attempt(fresh);
    }
    throw err;
  }
}

/* --------------------------- response extraction --------------------------- */

function walk(value: unknown, visit: (obj: Record<string, unknown>) => void, depth = 0) {
  if (depth > 8 || value === null || typeof value !== "object") return;
  if (Array.isArray(value)) {
    for (const item of value) walk(item, visit, depth + 1);
    return;
  }
  visit(value as Record<string, unknown>);
  for (const v of Object.values(value as Record<string, unknown>)) walk(v, visit, depth + 1);
}

export function extractRestaurants(payload: unknown): SwiggyRestaurant[] {
  const map = new Map<string, SwiggyRestaurant>();
  walk(payload, (obj) => {
    const name = obj.name ?? obj.restaurantName;
    const id = obj.restaurantId ?? obj.id ?? obj.restaurant_id;
    if (typeof name !== "string" || typeof id !== "string" || !name) return;
    if (map.has(id)) return;
    const ratingRaw = obj.rating ?? obj.avgRating ?? (obj.aggregatedRating as { rating?: unknown } | undefined)?.rating;
    const rating = Number(ratingRaw);
    map.set(id, {
      name,
      restaurantId: id,
      area: typeof obj.area === "string" ? obj.area : typeof obj.locality === "string" ? obj.locality : undefined,
      cuisine: Array.isArray(obj.cuisines) ? obj.cuisines.join(", ") : typeof obj.cuisine === "string" ? obj.cuisine : undefined,
      rating: Number.isFinite(rating) ? rating : undefined,
      distanceKm: Number.isFinite(Number(obj.distanceKm)) ? Number(obj.distanceKm) : undefined,
      availabilityStatus: typeof obj.availabilityStatus === "string" ? obj.availabilityStatus : undefined,
    });
  });
  return [...map.values()];
}

export function extractMenuItems(payload: unknown): SwiggyMenuItem[] {
  const map = new Map<string, SwiggyMenuItem>();
  walk(payload, (obj) => {
    const name = obj.name ?? obj.itemName ?? obj.dishName;
    const priceRaw = obj.price ?? obj.finalPrice ?? obj.priceInPaise ?? obj.defaultPrice;
    const looksLikeDish =
      typeof name === "string" &&
      name.length > 0 &&
      (obj.isVeg !== undefined || obj.veg !== undefined || obj.itemId !== undefined || obj.price !== undefined || obj.description !== undefined || obj.category !== undefined);
    if (!looksLikeDish) return;
    const type: SwiggyMenuItem["type"] =
      obj.isVeg === true || obj.veg === true || obj.type === "Veg" || obj.foodType === "VEG" ? "Veg" : "Non-veg";
    const n = Number(priceRaw);
    let price: number | undefined;
    if (Number.isFinite(n) && n > 0) price = n > 10000 ? Math.round(n / 100) : Math.round(n);
    if (!map.has(name as string)) map.set(name as string, { name: name as string, type, price });
  });
  return [...map.values()].slice(0, 60);
}

export function toMenuItemList(items: SwiggyMenuItem[]): MenuItem[] {
  return items.map((i) => ({ name: i.name, type: i.type }));
}

export interface SwiggyAddress {
  id?: string;
  addressId?: string;
}

export function extractFirstAddressId(payload: unknown) {
  let found: string | undefined;
  walk(payload, (obj) => {
    if (found) return;
    const id = obj.addressId ?? obj.id;
    if (typeof id === "string" && (obj.addressId || obj.label || obj.addressLine || obj.fullAddress || obj.areaName)) {
      found = id;
    }
  });
  return found;
}
