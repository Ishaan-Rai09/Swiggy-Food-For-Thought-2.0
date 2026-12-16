"use client";

import { useRouter } from "next/navigation";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import type { Role } from "@/lib/types";
import type { RealSnapshot } from "./types";
import { uid } from "@/lib/utils";

export interface RealToast {
  id: string;
  message: string;
  detail?: string;
  tone: "success" | "error" | "info";
}

export interface ActResult<T = unknown> {
  ok: boolean;
  message?: string;
  data?: T;
}

interface RealCtx {
  state: RealSnapshot | null;
  loading: boolean;
  error: string | null;
  refresh: () => Promise<void>;
  act: <T = unknown>(type: string, payload?: Record<string, unknown>, silent?: boolean) => Promise<ActResult<T>>;
  toast: (message: string, tone?: RealToast["tone"], detail?: string) => void;
  toasts: RealToast[];
  dismissToast: (id: string) => void;
  switchRole: (role: Role) => Promise<void>;
  logout: () => Promise<void>;
  receiveState: (state: RealSnapshot) => void;
}

const RealContext = createContext<RealCtx | null>(null);

const TONE_STYLE: Record<RealToast["tone"], string> = {
  success: "border-positive/30 text-ink",
  error: "border-danger/35 text-ink",
  info: "border-line text-ink",
};

export function RealProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [state, setState] = useState<RealSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toasts, setToasts] = useState<RealToast[]>([]);
  const mounted = useRef(true);

  const toast = useCallback((message: string, tone: RealToast["tone"] = "success", detail?: string) => {
    const id = uid("toast");
    setToasts((prev) => [...prev.slice(-2), { id, message, detail, tone }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const refresh = useCallback(async () => {
    try {
      const res = await fetch("/api/state", { cache: "no-store" });
      if (res.status === 401) return;
      const json = (await res.json()) as { ok: boolean; state?: RealSnapshot; message?: string };
      if (json.ok && json.state && mounted.current) {
        setState(json.state);
        setError(null);
      } else if (mounted.current) {
        setError(json.message ?? "Could not load your workspace.");
      }
    } catch {
      if (mounted.current) setError("Network error. Check your connection and refresh.");
    } finally {
      if (mounted.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    mounted.current = true;
    void refresh();
    const interval = window.setInterval(() => {
      if (document.visibilityState === "visible") void refresh();
    }, 10000);
    const onFocus = () => void refresh();
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onFocus);
    return () => {
      mounted.current = false;
      window.clearInterval(interval);
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onFocus);
    };
  }, [refresh]);

  const act = useCallback<RealCtx["act"]>(
    async (type, payload = {}, silent = false) => {
      try {
        const res = await fetch("/api/action", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ type, payload }),
        });
        const json = (await res.json()) as { ok: boolean; message?: string; data?: unknown; state?: RealSnapshot };
        if (json.state) setState(json.state);
        if (!json.ok) {
          if (!silent) toast(json.message ?? "Action failed.", "error");
          return { ok: false, message: json.message };
        }
        return { ok: true, message: json.message, data: json.data as never };
      } catch {
        if (!silent) toast("Network error. Try again.", "error");
        return { ok: false, message: "Network error" };
      }
    },
    [toast],
  );

  const switchRole = useCallback(
    async (role: Role) => {
      const res = await fetch("/api/session/role", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ role }),
      });
      const json = (await res.json()) as { ok: boolean; redirect?: string; message?: string };
      if (json.ok && json.redirect) {
        router.push(json.redirect);
        router.refresh();
      } else {
        toast(json.message ?? "Could not switch role.", "error");
      }
    },
    [router, toast],
  );

  const logout = useCallback(async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    // Remove any cached pages so a shared device cannot reopen a role workspace offline.
    if ("caches" in window) {
      try {
        const keys = await caches.keys();
        await Promise.all(keys.filter((k) => k.startsWith("flexifest-")).map((k) => caches.delete(k)));
      } catch {
        /* cache cleanup is best effort */
      }
    }
    router.push("/login");
    router.refresh();
  }, [router]);

  const receiveState = useCallback((next: RealSnapshot) => {
    setState(next);
  }, []);

  const value = useMemo<RealCtx>(
    () => ({ state, loading, error, refresh, act, toast, toasts, dismissToast, switchRole, logout, receiveState }),
    [state, loading, error, refresh, act, toast, toasts, dismissToast, switchRole, logout, receiveState],
  );

  return (
    <RealContext.Provider value={value}>
      {children}
      <div className="pointer-events-none fixed inset-x-3 bottom-3 z-[100] flex flex-col items-end gap-2 sm:inset-x-auto sm:bottom-5 sm:right-5">
        {toasts.map((t) => (
          <div
            key={t.id}
            role="status"
            className={`pointer-events-auto flex w-full max-w-[360px] items-start gap-2.5 rounded-[10px] border bg-paper px-3.5 py-3 shadow-pop ${TONE_STYLE[t.tone]}`}
          >
            <span
              className={`mt-1.5 size-1.5 shrink-0 rounded-full ${t.tone === "success" ? "bg-positive" : t.tone === "error" ? "bg-danger" : "bg-ink-600"}`}
            />
            <div className="min-w-0 flex-1">
              <p className="text-[12.5px] font-semibold leading-snug text-ink">{t.message}</p>
              {t.detail && <p className="mt-0.5 text-[11.5px] leading-relaxed text-muted">{t.detail}</p>}
            </div>
            <button onClick={() => dismissToast(t.id)} className="rounded p-0.5 text-muted hover:text-ink" aria-label="Dismiss notification">
              ×
            </button>
          </div>
        ))}
      </div>
    </RealContext.Provider>
  );
}

export function useReal() {
  const ctx = useContext(RealContext);
  if (!ctx) throw new Error("useReal must be used inside RealProvider");
  return ctx;
}
