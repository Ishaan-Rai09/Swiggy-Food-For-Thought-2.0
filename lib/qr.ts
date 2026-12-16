export function checkInPayload(eventId: string, studentId: string, pass?: string) {
  if (pass) return `flexifest://checkin?pass=${encodeURIComponent(pass)}`;
  return `flexifest://checkin?event=${eventId}&student=${studentId}`;
}

export function mealPayload(token: string) {
  return `flexifest://meal?token=${token}`;
}

export interface ParsedQr {
  kind: "checkin" | "meal";
  eventId?: string;
  studentId?: string;
  token?: string;
  /** Signed gate pass. The server verifies this before a check-in is accepted. */
  pass?: string;
}

/** Reads the unsigned ids inside a pass token for display only (never trusted). */
function peekPass(pass: string): { eventId?: string; studentId?: string } {
  try {
    const payload = pass.split(".")[0] || "";
    const json = JSON.parse(atob(payload.replace(/-/g, "+").replace(/_/g, "/"))) as { e?: unknown; s?: unknown };
    return {
      eventId: typeof json.e === "string" ? json.e : undefined,
      studentId: typeof json.s === "string" ? json.s : undefined,
    };
  } catch {
    return {};
  }
}

/** Accepts native payloads and plain URLs so printed/duplicated codes keep working. */
export function parseQr(raw: string): ParsedQr | null {
  const text = raw.trim();
  if (!text) return null;

  if (text.startsWith("flexifest://")) {
    const rest = text.slice("flexifest://".length);
    const host = rest.split(/[/?#]/)[0].toLowerCase();
    const url = new URL(`https://flexifest.local/${rest}`);
    if (host === "checkin") {
      const pass = url.searchParams.get("pass") ?? undefined;
      const peek = pass ? peekPass(pass) : {};
      return {
        kind: "checkin",
        eventId: url.searchParams.get("event") ?? peek.eventId ?? undefined,
        studentId: url.searchParams.get("student") ?? peek.studentId ?? undefined,
        pass,
      };
    }
    if (host === "meal") {
      return { kind: "meal", token: url.searchParams.get("token") ?? undefined };
    }
  }

  try {
    const url = new URL(text, typeof window !== "undefined" ? window.location.origin : "https://flexifest.local");
    if (url.pathname.includes("/student/check-in")) {
      const pass = url.searchParams.get("pass") ?? undefined;
      const peek = pass ? peekPass(pass) : {};
      return {
        kind: "checkin",
        eventId: url.searchParams.get("event") ?? peek.eventId ?? undefined,
        studentId: url.searchParams.get("student") ?? peek.studentId ?? undefined,
        pass,
      };
    }
    if (url.pathname.includes("/student/ticket")) {
      return { kind: "meal", token: url.searchParams.get("token") ?? undefined };
    }
  } catch {
    /* not a URL, fall through */
  }

  if (/^FF-[A-Z0-9]{5,12}$/i.test(text)) {
    return { kind: "meal", token: text.toUpperCase() };
  }

  return null;
}
