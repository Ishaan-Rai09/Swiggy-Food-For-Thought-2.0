"use client";

import type { IScannerControls } from "@zxing/browser";
import { Camera, CameraOff, Keyboard } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button, Input } from "@/components/real/ui";

export function QrScanner({
  onDetected,
  manualPlaceholder = "Enter a code manually",
  manualAction = "Verify",
  hint,
}: {
  onDetected: (raw: string) => void;
  manualPlaceholder?: string;
  manualAction?: string;
  hint?: string;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const controlsRef = useRef<IScannerControls | null>(null);
  const callbackRef = useRef(onDetected);
  const lastScan = useRef<{ text: string; at: number } | null>(null);

  useEffect(() => {
    callbackRef.current = onDetected;
  }, [onDetected]);

  const [status, setStatus] = useState<"idle" | "starting" | "scanning" | "error">("idle");
  const [error, setError] = useState("");
  const [manual, setManual] = useState("");

  const stop = () => {
    controlsRef.current?.stop();
    controlsRef.current = null;
    setStatus("idle");
  };

  useEffect(() => {
    return () => {
      controlsRef.current?.stop();
      controlsRef.current = null;
    };
  }, []);

  async function start() {
    setStatus("starting");
    setError("");
    try {
      const { BrowserQRCodeReader } = await import("@zxing/browser");
      const reader = new BrowserQRCodeReader(undefined, { delayBetweenScanAttempts: 250 });
      const controls = await reader.decodeFromVideoDevice(undefined, videoRef.current!, (result) => {
        if (!result) return;
        const text = result.getText();
        const now = Date.now();
        if (lastScan.current && lastScan.current.text === text && now - lastScan.current.at < 2500) return;
        lastScan.current = { text, at: now };
        callbackRef.current(text);
      });
      controlsRef.current = controls;
      setStatus("scanning");
    } catch (err) {
      setStatus("error");
      setError(
        err instanceof Error && /permission|denied|notallowed/i.test(err.message)
          ? "Camera access was blocked. Allow camera permission, or use the manual code entry below."
          : "Camera scanning is not available on this device. Use the manual code entry below.",
      );
    }
  }

  function submitManual(e: React.FormEvent) {
    e.preventDefault();
    if (!manual.trim()) return;
    callbackRef.current(manual.trim());
    setManual("");
  }

  return (
    <div className="space-y-3">
      <div className="relative overflow-hidden rounded-[10px] border border-line bg-ink">
        <div className="relative aspect-[16/10] w-full">
          <video ref={videoRef} muted playsInline className="size-full object-cover" />
          {status !== "scanning" && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-ink px-6 text-center">
              <span className="grid size-10 place-items-center rounded-full border border-white/15 text-ivory/80">
                <Camera className="size-4" />
              </span>
              <p className="max-w-[260px] text-[11.5px] leading-relaxed text-ivory/60">
                {status === "error"
                  ? error
                  : "Point the camera at a student QR code. Camera frames stay on this device."}
              </p>
            </div>
          )}
          {status === "scanning" && (
            <>
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                <div className="relative size-36 rounded-lg border border-ivory/50">
                  <span className="absolute inset-x-4 top-1/2 h-px bg-orange/90" />
                </div>
              </div>
              <span className="absolute left-2.5 top-2.5 inline-flex items-center gap-1.5 rounded-full bg-ink/70 px-2 py-1 text-[10px] font-semibold uppercase tracking-wide text-ivory">
                <span className="size-1.5 animate-pulse rounded-full bg-orange" /> Live scan
              </span>
            </>
          )}
        </div>
        <div className="flex items-center justify-between gap-3 border-t border-white/10 px-3 py-2.5">
          <p className="text-[11px] text-ivory/55">Live camera scanner</p>
          {status === "scanning" ? (
            <Button size="sm" variant="secondary" icon={<CameraOff className="size-3.5" />} onClick={stop}>
              Stop camera
            </Button>
          ) : (
            <Button
              size="sm"
              variant="primary"
              loading={status === "starting"}
              icon={<Camera className="size-3.5" />}
              onClick={start}
            >
              Start camera
            </Button>
          )}
        </div>
      </div>

      <form onSubmit={submitManual} className="flex gap-2">
        <div className="relative flex-1">
          <Keyboard className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted" />
          <Input
            value={manual}
            onChange={(e) => setManual(e.target.value)}
            placeholder={manualPlaceholder}
            className="h-10 pl-8 text-[16px] sm:h-9 sm:text-[12.5px]"
            aria-label="Manual code entry"
          />
        </div>
        <Button type="submit" size="sm" variant="dark" disabled={!manual.trim()}>
          {manualAction}
        </Button>
      </form>
      {hint && <p className="text-[11px] leading-relaxed text-muted">{hint}</p>}
    </div>
  );
}
