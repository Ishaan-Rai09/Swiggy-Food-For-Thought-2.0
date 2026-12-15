"use client";

import { AppShell } from "./app-shell";
import { useApp } from "@/lib/store";
import type { Role } from "@/lib/types";

function ShellSkeleton() {
  return (
    <div className="min-h-dvh bg-ivory">
      <div className="fixed inset-y-0 left-0 hidden w-[236px] bg-ink lg:block">
        <div className="flex items-center gap-2.5 px-5 pt-5">
          <span className="size-9 rounded-[8px] bg-white/10" />
          <div className="space-y-1.5">
            <span className="block h-3 w-20 rounded bg-white/10" />
            <span className="block h-2 w-12 rounded bg-white/[0.07]" />
          </div>
        </div>
        <div className="mt-8 space-y-2 px-3">
          {Array.from({ length: 7 }).map((_, i) => (
            <span key={i} className="block h-8 rounded-md bg-white/[0.05]" />
          ))}
        </div>
      </div>
      <div className="lg:pl-[236px]">
        <div className="flex h-14 items-center gap-2 border-b border-line bg-paper px-5">
          <span className="h-4 w-36 rounded bg-ink/[0.06]" />
          <span className="ml-auto size-8 rounded-full bg-ink/[0.06]" />
          <span className="h-8 w-24 rounded-md bg-ink/[0.06]" />
        </div>
        <div className="mx-auto max-w-[1320px] space-y-5 px-4 py-7 sm:px-6">
          <div className="space-y-2 border-b border-line pb-5">
            <span className="block h-2.5 w-28 rounded bg-ink/[0.06]" />
            <span className="block h-6 w-72 max-w-full rounded bg-ink/[0.08]" />
            <span className="block h-3 w-96 max-w-full rounded bg-ink/[0.05]" />
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <span key={i} className="block h-[104px] animate-pulse rounded-[10px] border border-line bg-paper" />
            ))}
          </div>
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-[1.6fr_1fr]">
            <span className="block h-[300px] animate-pulse rounded-[10px] border border-line bg-paper" />
            <span className="block h-[300px] animate-pulse rounded-[10px] border border-line bg-paper" />
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * Renders the app chrome only after the browser has loaded the persisted demo
 * state. This keeps server markup stable (no build-time dates) and avoids
 * hydration mismatches for time-relative demo data.
 */
export function AppShellLoader({ role, children }: { role: Role; children: React.ReactNode }) {
  const { hydrated } = useApp();
  if (!hydrated) return <ShellSkeleton />;
  return <AppShell role={role}>{children}</AppShell>;
}
