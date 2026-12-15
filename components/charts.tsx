"use client";

import type { ReactNode } from "react";

export const tickStyle = { fontSize: 10.5, fill: "#6d7a82", fontFamily: "var(--font-inter)" };

export function ChartTip({
  active,
  payload,
  label,
  unit,
  prefix,
  suffix,
}: {
  active?: boolean;
  payload?: { name?: string; value?: number | string; color?: string; dataKey?: string }[];
  label?: string | number;
  unit?: string;
  prefix?: string;
  suffix?: string;
}) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-[6px] border border-line bg-paper px-2.5 py-2 shadow-card">
      {label !== undefined && label !== "" && (
        <p className="mb-1 font-display text-[11px] font-semibold text-ink">{label}</p>
      )}
      {payload.map((entry, i) => (
        <div key={i} className="flex items-center gap-2 text-[11px]">
          <span className="size-1.5 rounded-full" style={{ background: entry.color }} />
          <span className="text-muted">{entry.name}</span>
          <span className="num ml-auto font-medium text-ink">
            {prefix}
            {typeof entry.value === "number" ? entry.value.toLocaleString("en-IN") : entry.value}
            {suffix}
            {unit}
          </span>
        </div>
      ))}
    </div>
  );
}

export function Legend({ items }: { items: { label: string; color: string; dashed?: boolean }[] }) {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
      {items.map((item) => (
        <span key={item.label} className="inline-flex items-center gap-1.5 text-[10.5px] text-muted">
          <span
            className="h-[3px] w-3.5 rounded-full"
            style={{
              background: item.dashed ? "transparent" : item.color,
              borderTop: item.dashed ? `2px dashed ${item.color}` : undefined,
            }}
          />
          {item.label}
        </span>
      ))}
    </div>
  );
}

export function ChartFrame({ children, height = 220 }: { children: ReactNode; height?: number }) {
  return (
    <div style={{ height }} className="w-full">
      {children}
    </div>
  );
}
