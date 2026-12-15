export function checkInPayload(eventId: string, studentId: string) {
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
      return {
        kind: "checkin",
        eventId: url.searchParams.get("event") ?? undefined,
        studentId: url.searchParams.get("student") ?? undefined,
      };
    }
    if (host === "meal") {
      return { kind: "meal", token: url.searchParams.get("token") ?? undefined };
    }
  }

  try {
    const url = new URL(text, typeof window !== "undefined" ? window.location.origin : "https://flexifest.local");
    if (url.pathname.includes("/student/check-in")) {
      return {
        kind: "checkin",
        eventId: url.searchParams.get("event") ?? undefined,
        studentId: url.searchParams.get("student") ?? undefined,
      };
    }
    if (url.pathname.includes("/student/ticket")) {
      return { kind: "meal", token: url.searchParams.get("token") ?? undefined };
    }
  } catch {
    /* not a URL, fall through */
  }

  if (/^FF-[A-Z0-9]{5}$/i.test(text)) {
    return { kind: "meal", token: text.toUpperCase() };
  }

  return null;
}
