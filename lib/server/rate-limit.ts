/**
 * Small in-memory fixed-window limiter. It slows brute force and spam per server
 * instance. On serverless hosts each instance keeps its own counters, so treat it
 * as one layer and add a shared store (for example Upstash) for strict limits.
 */
const store = globalThis as unknown as { _ffRate?: Map<string, { count: number; reset: number }> };

function buckets() {
  if (!store._ffRate) store._ffRate = new Map();
  return store._ffRate;
}

export function rateLimit(key: string, limit: number, windowMs: number) {
  const map = buckets();
  const now = Date.now();
  let entry = map.get(key);
  if (!entry || entry.reset <= now) {
    entry = { count: 0, reset: now + windowMs };
    map.set(key, entry);
  }
  entry.count += 1;
  if (map.size > 5000) {
    for (const [k, v] of map) {
      if (v.reset <= now) map.delete(k);
    }
  }
  return entry.count <= limit;
}

export function clientKey(request: Request) {
  const headers = request.headers;
  const forwarded = headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0].trim() || "unknown";
  return headers.get("x-real-ip") || "local";
}

export function tooManyRequests() {
  return { ok: false, message: "Too many requests. Wait a moment and try again." } as const;
}
