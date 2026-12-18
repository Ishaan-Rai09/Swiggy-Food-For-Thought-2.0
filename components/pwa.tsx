"use client";

import { Download, WifiOff } from "lucide-react";
import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

let deferredPrompt: BeforeInstallPromptEvent | null = null;

export function PwaRuntime() {
  const [offline, setOffline] = useState(false);

  useEffect(() => {
    if ("serviceWorker" in navigator) {
      if (process.env.NODE_ENV === "production") {
        navigator.serviceWorker.register("/sw.js").catch(() => {
          /* registration is best-effort */
        });
      } else {
        // A service worker left over from a production preview breaks dev chunks.
        void (async () => {
          try {
            const registrations = await navigator.serviceWorker.getRegistrations();
            await Promise.all(registrations.map((registration) => registration.unregister()));
            const keys = "caches" in window ? (await caches.keys()).filter((key) => key.startsWith("flexifest-")) : [];
            await Promise.all(keys.map((key) => caches.delete(key)));
            if ((registrations.length > 0 || keys.length > 0) && !sessionStorage.getItem("flexifest-sw-cleaned")) {
              sessionStorage.setItem("flexifest-sw-cleaned", "1");
              window.location.reload();
            }
          } catch {
            /* cleanup is best effort */
          }
        })();
      }
    }

    const onPrompt = (e: Event) => {
      e.preventDefault();
      deferredPrompt = e as BeforeInstallPromptEvent;
      window.dispatchEvent(new Event("flexifest-installable"));
    };
    const onOnline = () => setOffline(false);
    const onOffline = () => setOffline(true);

    setOffline(!navigator.onLine);
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, []);

  if (!offline) return null;
  return (
    <div className="fixed inset-x-0 top-0 z-[95] flex items-center justify-center gap-1.5 bg-ink px-3 py-1.5 text-[11px] font-medium text-ivory">
      <WifiOff className="size-3.5 text-orange" />
      You are offline. Live role data is not cached on this device.
    </div>
  );
}

export function InstallButton({ compact = false, className }: { compact?: boolean; className?: string }) {
  const [canInstall, setCanInstall] = useState(Boolean(deferredPrompt));
  const [installed, setInstalled] = useState(false);

  useEffect(() => {
    const update = () => setCanInstall(Boolean(deferredPrompt));
    const onInstalled = () => {
      setInstalled(true);
      setCanInstall(false);
    };
    window.addEventListener("flexifest-installable", update);
    window.addEventListener("appinstalled", onInstalled);
    if (window.matchMedia("(display-mode: standalone)").matches) setInstalled(true);
    return () => {
      window.removeEventListener("flexifest-installable", update);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  if (installed) return null;

  async function install() {
    if (!deferredPrompt) return;
    await deferredPrompt.prompt();
    await deferredPrompt.userChoice;
    deferredPrompt = null;
    setCanInstall(false);
  }

  if (!canInstall) {
    if (compact) return null;
    return (
      <span className={cn("text-[11px] leading-relaxed text-muted", className)}>
        Install becomes available in Chrome or Edge after the app is served over HTTPS or localhost.
      </span>
    );
  }

  return (
    <button
      onClick={install}
      className={cn(
        "inline-flex items-center gap-1.5 rounded-lg border border-line-strong bg-paper px-2.5 py-1.5 text-[11.5px] font-medium text-ink-600 transition-colors hover:border-ink/35 hover:text-ink",
        compact && "px-2",
        className,
      )}
      title="Install FlexiFest"
    >
      <Download className="size-3.5" />
      {!compact && "Install app"}
    </button>
  );
}
