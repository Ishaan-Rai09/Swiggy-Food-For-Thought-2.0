"use client";

import { BrainCircuit, Info, ShieldCheck } from "lucide-react";
import type { Forecast } from "@/lib/types";
import { Badge, Card, CardHeader } from "./ui";
import { cn } from "@/lib/utils";

export function ForecastPanel({
  forecast,
  actual,
  className,
  compact = false,
}: {
  forecast: Forecast;
  actual?: number;
  className?: string;
  compact?: boolean;
}) {
  const confidencePct = Math.round(forecast.confidence * 100);
  const confidenceLabel = confidencePct >= 80 ? "High" : confidencePct >= 70 ? "Moderate" : "Low";
  const variance = typeof actual === "number" ? actual - forecast.predicted : null;

  return (
    <Card className={className}>
      <CardHeader
        eyebrow="Demand prediction"
        title="Meal demand forecast"
        description="An explainable estimate from your inputs and comparable campus events."
        action={
          <div className="flex items-center gap-2">
            <Badge tone={forecast.method === "historical" ? "ink" : "warn"}>
              {forecast.method === "historical" ? "Historical model" : "Baseline estimate"}
            </Badge>
          </div>
        }
      />
      <div className="grid grid-cols-1 gap-5 px-5 py-4 sm:grid-cols-[1.1fr_1fr]">
        <div>
          <div className="flex items-end gap-3">
            <p className="num text-[44px] font-medium leading-none text-ink">{forecast.predicted}</p>
            <div className="pb-1 text-[11.5px] leading-tight text-muted">
              predicted meal
              <br />
              requests
            </div>
          </div>
          <div className="mt-3 inline-flex items-center gap-1.5 rounded-md border border-line bg-sand px-2 py-1">
            <span className="label-xs">Planning range</span>
            <span className="num text-[12px] font-medium text-ink">
              {forecast.lower}–{forecast.upper}
            </span>
          </div>
          {variance !== null && (
            <div className="mt-3 flex items-center gap-2 text-[11.5px]">
              <span className="text-muted">Actual so far</span>
              <span className="num font-medium text-ink">{actual}</span>
              <span
                className={cn(
                  "num rounded px-1.5 py-0.5 text-[10.5px] font-semibold",
                  Math.abs(variance) <= 3
                    ? "bg-positive-tint text-positive"
                    : "bg-warn-tint text-warn",
                )}
              >
                {variance > 0 ? "+" : ""}
                {variance} vs forecast
              </span>
            </div>
          )}

          <div className="mt-4 grid grid-cols-2 gap-3">
            <div className="rounded-md border border-line px-3 py-2">
              <p className="label-xs">Guarantee</p>
              <p className="num mt-1 text-[18px] font-medium">{forecast.recommendedGuaranteed}</p>
            </div>
            <div className="rounded-md border border-line px-3 py-2">
              <p className="label-xs">Flexible buffer</p>
              <p className="num mt-1 text-[18px] font-medium">{forecast.recommendedFlexible}</p>
            </div>
          </div>

          <div className="mt-4">
            <div className="mb-1.5 flex items-center justify-between text-[11px]">
              <span className="text-muted">Model confidence</span>
              <span className="num font-medium text-ink">
                {confidenceLabel} · {confidencePct}%
              </span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-line">
              <div className="h-full rounded-full bg-ink" style={{ width: `${confidencePct}%` }} />
            </div>
            <p className="mt-1.5 text-[10.5px] text-muted">
              Based on {forecast.comparableCount} comparable campus events
              {forecast.method === "baseline" ? " · no campus history found" : ""}
            </p>
          </div>
        </div>

        <div className="rounded-[16px] border border-orange/25 bg-orange-tint/60 p-4">
          <div className="flex items-center gap-1.5 text-orange-dark">
            <BrainCircuit className="size-4" />
            <p className="text-[11px] font-semibold uppercase tracking-[0.08em]">Why this recommendation?</p>
          </div>
          <p className="mt-2 text-[12.5px] leading-relaxed text-ink/85">{forecast.explanation}</p>
          <div className="mt-3 flex items-start gap-1.5 border-t border-orange/20 pt-2.5 text-[10.5px] leading-relaxed text-ink-600/80">
            <ShieldCheck className="mt-0.5 size-3 shrink-0" />
            <span>Organiser approval is required. The model never books meals on its own.</span>
          </div>
        </div>
      </div>

      {!compact && (
        <div className="border-t border-line px-5 py-3">
          <p className="label-xs mb-2">Factors used</p>
          <div className="divide-y divide-line">
            {forecast.factors.map((factor) => (
              <div key={factor.label} className="flex items-baseline justify-between gap-4 py-1.5">
                <div className="min-w-0">
                  <p className="text-[12px] font-medium text-ink">{factor.label}</p>
                  <p className="truncate text-[11px] text-muted">{factor.detail}</p>
                </div>
                <span className="num shrink-0 text-[11.5px] font-medium text-ink-600">{factor.value}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="flex items-start gap-1.5 border-t border-line bg-sand/60 px-5 py-2.5 text-[10.5px] leading-relaxed text-muted">
        <Info className="mt-0.5 size-3 shrink-0" />
        <span>
          Deterministic heuristic for this prototype. It uses seeded comparable events, not live Swiggy
          data, and is not a trained machine-learning model.
        </span>
      </div>
    </Card>
  );
}
