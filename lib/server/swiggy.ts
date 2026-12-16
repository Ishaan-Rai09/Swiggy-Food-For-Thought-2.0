import { createHash, randomBytes } from "node:crypto";
import type { Db } from "mongodb";
import type { MenuItem } from "@/lib/types";
import type { SwiggyMenuItem, SwiggyRestaurant } from "@/lib/real/types";
import { storeSwiggyConnection } from "./service";
import { appUrl } from "./auth";
import { decryptSecret } from "./crypto";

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

export function swiggyRedirectUri() {
  return `${appUrl()}${REDIRECT_PATH}`;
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
  const refreshToken = decryptSecret(conn.refreshToken);
  if (!refreshToken) throw new Error("Swiggy session expired. Reconnect your Swiggy account.");
  const res = await fetch(`${BASE}/auth/token`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ grant_type: "refresh_token", refresh_token: refreshToken }),
  });
  const json = (await res.json()) as { access_token?: string; refresh_token?: string; expires_in?: number; error?: string };
  if (!res.ok || !json.access_token) throw new Error(json.error || "Swiggy session refresh failed. Reconnect your Swiggy account.");
  await storeSwiggyConnection(db, conn.userId, {
    access_token: json.access_token,
    refresh_token: json.refresh_token ?? refreshToken,
    expires_in: json.expires_in,
    user_id: conn.userName,
  });
  return json.access_token;
}

async function getValidToken(db: Db, userId: string) {
  const conn = await db.collection<SwiggyConnection>("swiggy_connections").findOne({ userId });
  if (!conn) throw new Error("Swiggy account is not connected.");
  if (new Date(conn.expiresAt).getTime() - 60_000 > Date.now()) return decryptSecret(conn.accessToken);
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

interface McpSessionResult {
  res: Response;
  json: unknown;
}

async function mcpSessionRequest(
  endpoint: string,
  bearer: string,
  method: string,
  params: Record<string, unknown>,
): Promise<McpSessionResult> {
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
  const res = await mcpPost(endpoint, bearer, { jsonrpc: "2.0", id: 2, method, params }, sid);
  if (!res.res.ok) throw new Error(`Swiggy MCP call failed (${res.res.status})`);
  const json = res.json as { error?: { message?: string }; result?: unknown } | null;
  if (json?.error) throw new Error(json.error.message || "Swiggy MCP returned an error");
  return { res: res.res, json };
}

async function withSwiggySession<T>(db: Db, userId: string, endpoint: string, work: (bearer: string) => Promise<T>): Promise<T> {
  const token = await getValidToken(db, userId);
  try {
    return await work(token);
  } catch (err) {
    if ((err as { status?: number }).status === 401) {
      const conn = await db.collection<SwiggyConnection>("swiggy_connections").findOne({ userId });
      if (!conn) throw err;
      const fresh = await refreshSwiggyToken(db, conn);
      return work(fresh);
    }
    throw err;
  }
}

export interface SwiggyToolInfo {
  name: string;
  description?: string;
  inputSchema?: unknown;
}

interface ToolCacheEntry {
  at: number;
  tools: SwiggyToolInfo[];
}

const toolCache = new Map<string, ToolCacheEntry>();
const TOOL_CACHE_MS = 5 * 60 * 1000;

/** Discover the tools actually exposed by the authenticated Swiggy MCP server (tools/list). */
export async function listSwiggyTools(db: Db, userId: string, endpoint = "food", force = false): Promise<SwiggyToolInfo[]> {
  const cacheKey = `${userId}:${endpoint}`;
  const cached = toolCache.get(cacheKey);
  if (!force && cached && Date.now() - cached.at < TOOL_CACHE_MS) return cached.tools;
  return withSwiggySession(db, userId, endpoint, async (bearer) => {
    const { json } = await mcpSessionRequest(endpoint, bearer, "tools/list", {});
    const result = (json as { result?: { tools?: unknown } } | null)?.result;
    const rawTools = Array.isArray(result?.tools) ? result.tools : [];
    const tools: SwiggyToolInfo[] = rawTools
      .map((t) => (t && typeof t === "object" ? (t as Record<string, unknown>) : null))
      .filter((t): t is Record<string, unknown> => Boolean(t))
      .map((t) => ({
        name: typeof t.name === "string" ? t.name : "",
        description: typeof t.description === "string" ? t.description : undefined,
        inputSchema: t.inputSchema,
      }))
      .filter((t) => t.name);
    toolCache.set(cacheKey, { at: Date.now(), tools });
    return tools;
  });
}

export async function callSwiggyTool(db: Db, userId: string, tool: string, args: Record<string, unknown>, endpoint = "food") {
  if (typeof tool !== "string" || !/^[a-zA-Z0-9_\-]+$/.test(tool)) throw new Error("Invalid Swiggy tool name");
  if (!args || typeof args !== "object" || Array.isArray(args)) throw new Error("Swiggy tool arguments must be an object");
  // Schema/tool discovery: only call tools that the live server actually lists.
  try {
    const discovered = await listSwiggyTools(db, userId, endpoint);
    if (discovered.length > 0 && !discovered.some((t) => t.name === tool)) {
      throw new Error(`Swiggy tool "${tool}" is not available for this account`);
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    if (/not available for this account/i.test(msg)) throw err;
    // If tools/list is unsupported or temporarily unavailable, continue with the call.
  }
  return withSwiggySession(db, userId, endpoint, async (bearer) => {
    const { json } = await mcpSessionRequest(endpoint, bearer, "tools/call", { name: tool, arguments: args });
    const result = (json as {
      result?: { structuredContent?: unknown; content?: { type?: string; text?: string }[]; isError?: boolean };
    } | null)?.result;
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
  });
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
  return items.map((i) => ({ name: i.name, type: i.type, ...(typeof i.price === "number" && i.price > 0 ? { price: i.price } : {}) }));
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

/** Unwrap the Swiggy MCP `{ success, data }` envelope when present. */
export function unwrapSwiggyData(payload: unknown): Record<string, unknown> {
  if (!payload || typeof payload !== "object") return {};
  const obj = payload as Record<string, unknown>;
  if (obj.success === false) {
    const err = obj.error as { message?: string } | undefined;
    throw new Error(err?.message || "Swiggy returned an error");
  }
  if (obj.data && typeof obj.data === "object") return obj.data as Record<string, unknown>;
  return obj;
}

export function extractAddresses(payload: unknown): { id: string; label?: string; address?: string }[] {
  const data = unwrapSwiggyData(payload);
  const list = Array.isArray(data.addresses)
    ? data.addresses
    : Array.isArray(data.savedAddresses)
      ? data.savedAddresses
      : Array.isArray((payload as { addresses?: unknown })?.addresses)
        ? (payload as { addresses: unknown[] }).addresses
        : [];
  const out: { id: string; label?: string; address?: string }[] = [];
  const seen = new Set<string>();
  const read = (raw: unknown) => {
    if (!raw || typeof raw !== "object") return;
    const obj = raw as Record<string, unknown>;
    const id = obj.addressId ?? obj.id;
    if (typeof id !== "string" || seen.has(id)) return;
    const label = [obj.label, obj.addressType, obj.tag, obj.areaName, obj.name].find((v): v is string => typeof v === "string" && v.length > 0);
    const address = [obj.addressLine, obj.fullAddress, obj.address, obj.formattedAddress, obj.areaName, obj.city]
      .filter((v): v is string => typeof v === "string" && v.length > 0)
      .filter((v, i, arr) => arr.indexOf(v) === i)
      .join(", ");
    if (!label && !address) return;
    seen.add(id);
    out.push({ id, label: label?.slice(0, 80), address: address?.slice(0, 240) });
  };
  for (const item of list) read(item);
  if (out.length === 0) {
    // Fallback: walk for address-like objects when the wrapper uses another key.
    walk(data, (obj) => {
      const id = obj.addressId ?? obj.id;
      if (typeof id === "string" && (obj.addressId || obj.label || obj.addressLine || obj.fullAddress || obj.areaName)) {
        read(obj);
      }
    });
  }
  return out.slice(0, 10);
}

export interface SwiggySearchMenuResult {
  items: {
    menuItemId: string;
    name: string;
    price?: number;
    isVeg?: boolean;
    hasVariants?: boolean;
    hasAddons?: boolean;
    restaurantId?: string;
    restaurantName?: string;
    inStock?: boolean;
    variations?: unknown;
    variantsV2?: unknown;
    addons?: unknown;
  }[];
  restaurantIdOfAddedItem?: string;
  totalItems?: number;
  hasMore?: boolean;
  nextOffset?: number;
}

/** Normalise `search_menu` results, keeping the ids/variants needed for update_food_cart. */
export function extractSearchMenu(payload: unknown): SwiggySearchMenuResult {
  const data = unwrapSwiggyData(payload);
  const rawItems = Array.isArray(data.items) ? data.items : [];
  const items = rawItems
    .map((raw) => {
      if (!raw || typeof raw !== "object") return null;
      const obj = raw as Record<string, unknown>;
      const menuItemId = typeof obj.menu_item_id === "string" ? obj.menu_item_id : "";
      const name = obj.name ?? obj.itemName;
      if (!menuItemId || typeof name !== "string") return null;
      const priceNum = Number(obj.price);
      return {
        menuItemId,
        name,
        ...(Number.isFinite(priceNum) && priceNum > 0 ? { price: priceNum } : {}),
        isVeg: obj.isVeg === true,
        hasVariants: Boolean(obj.hasVariants),
        hasAddons: Boolean(obj.hasAddons),
        ...(typeof obj.restaurant_id === "string" ? { restaurantId: obj.restaurant_id } : {}),
        ...(typeof obj.restaurant_name === "string" ? { restaurantName: obj.restaurant_name } : {}),
        inStock: obj.inStock === undefined ? true : Number(obj.inStock) > 0,
        ...(obj.variations !== undefined ? { variations: obj.variations } : {}),
        ...(obj.variantsV2 !== undefined ? { variantsV2: obj.variantsV2 } : {}),
        ...(obj.addons !== undefined ? { addons: obj.addons } : {}),
      };
    })
    .filter((i): i is NonNullable<typeof i> => Boolean(i));
  return {
    items,
    ...(typeof data.restaurantIdOfAddedItem === "string" ? { restaurantIdOfAddedItem: data.restaurantIdOfAddedItem } : {}),
    ...(typeof data.totalItems === "number" ? { totalItems: data.totalItems } : {}),
    ...(typeof data.hasMore === "boolean" ? { hasMore: data.hasMore } : {}),
    ...(typeof data.nextOffset === "number" ? { nextOffset: data.nextOffset } : {}),
  };
}

export function extractFoodCart(payload: unknown) {
  const data = unwrapSwiggyData(payload);
  const inner = data.data && typeof data.data === "object" ? (data.data as Record<string, unknown>) : data;
  const rawItems = Array.isArray(inner.items) ? inner.items : [];
  const pricingRaw = (inner.pricing ?? {}) as Record<string, unknown>;
  const offersRaw = (inner.offers ?? {}) as Record<string, unknown>;
  const restaurant = (inner.restaurant ?? {}) as Record<string, unknown>;
  const items = rawItems
    .map((raw) => {
      if (!raw || typeof raw !== "object") return null;
      const o = raw as Record<string, unknown>;
      const numField = (v: unknown) => (Number.isFinite(Number(v)) ? Number(v) : undefined);
      return {
        menuItemId: typeof o.menu_item_id === "string" ? o.menu_item_id : undefined,
        name: typeof o.name === "string" ? o.name : undefined,
        quantity: numField(o.quantity),
        subtotal: numField(o.subtotal),
        total: numField(o.total),
        finalPrice: numField(o.final_price),
        isVeg: o.is_veg === true || o.is_veg === "1" || o.is_veg === 1,
        variants: o.variants,
        addons: o.addons,
      };
    })
    .filter((i): i is NonNullable<typeof i> => Boolean(i));
  const rawRestaurantName = restaurant.name;
  return {
    ...(typeof inner.cart_id === "string" ? { cartId: inner.cart_id } : {}),
    ...(typeof rawRestaurantName === "string" ? { restaurantName: rawRestaurantName } : {}),
    items,
    ...(Number.isFinite(Number(inner.item_count)) ? { itemCount: Number(inner.item_count) } : {}),
    pricing: {
      itemTotal: Number.isFinite(Number(pricingRaw.item_total)) ? Number(pricingRaw.item_total) : undefined,
      deliveryCharge: Number.isFinite(Number(pricingRaw.delivery_charge)) ? Number(pricingRaw.delivery_charge) : undefined,
      taxes: Number.isFinite(Number(pricingRaw.taxes_and_charges)) ? Number(pricingRaw.taxes_and_charges) : undefined,
      toPay: Number.isFinite(Number(pricingRaw.to_pay)) ? Number(pricingRaw.to_pay) : undefined,
    },
    offers: {
      couponApplied: typeof offersRaw.coupon_applied === "string" ? offersRaw.coupon_applied : null,
      couponDiscount: Number.isFinite(Number(offersRaw.coupon_discount)) ? Number(offersRaw.coupon_discount) : 0,
    },
    raw: payload,
  };
}
