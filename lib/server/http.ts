export class RequestError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

/**
 * Defence-in-depth CSRF check for JSON write requests: when a browser sends an
 * Origin header it must match this deployment's host. Requests without an Origin
 * header (server-to-server, smoke tests) are allowed; cookies are SameSite=Lax.
 */
export function assertSameOrigin(request: Request) {
  const origin = request.headers.get("origin");
  if (!origin) return;
  try {
    if (new URL(origin).host !== new URL(request.url).host) {
      throw new RequestError("Cross-origin request blocked.", 403);
    }
  } catch (err) {
    if (err instanceof RequestError) throw err;
    throw new RequestError("Cross-origin request blocked.", 403);
  }
}

/** Reads a JSON body with a hard byte-size cap, same-origin check and clear error messages. */
export async function readJson<T>(request: Request, maxBytes = 64 * 1024): Promise<T> {
  assertSameOrigin(request);
  const text = await request.text();
  if (Buffer.byteLength(text, "utf8") > maxBytes) throw new RequestError("Request body is too large.", 413);
  if (!text.trim()) return {} as T;
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new RequestError("Invalid request body.", 400);
  }
}
