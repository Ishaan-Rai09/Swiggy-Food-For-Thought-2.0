"use client";

import { ArrowDownRight, ArrowUpRight, Info } from "lucide-react";
import type { Finance } from "@/lib/engine";
import { scenarioTable } from "@/lib/engine";
import type { FestEvent } from "@/lib/types";
import { cn, money, plural } from "@/lib/utils";
import { Card, CardHeader } from "./ui";

export function FinancePanel({
  event,
  finance,
  showScenario = true,
  className,
}: {
  event: FestEvent;
  finance: Finance;
  showScenario?: boolean;
  className?: string;
}) {
  const scenarios = scenarioTable(event);
  const maxExposure = (event.guaranteedMeals + event.flexibleCapacity) * event.mealPrice + event.reservationFee;

  return (
    <Card className={className}>
      <CardHeader
        eyebrow="Financials"
        title="Fixed booking vs FlexiFest"
        description={`Modelled at ${money(event.mealPrice)} per meal for ${event.guaranteedMeals} guaranteed + ${event.flexibleCapacity} flexible.`}
      />
      <div className="grid grid-cols-1 gap-3 p-5 sm:grid-cols-2">
        <div className="rounded-[16px] border border-line bg-sand/50 p-3.5">
          <p className="label-xs">Traditional fixed booking</p>
          <p className="num mt-2 text-[24px] font-medium leading-none text-ink">{money(finance.traditionalTotal)}</p>
          <p className="mt-2 text-[11.5px] leading-relaxed text-muted">
            All {plural(event.guaranteedMeals + event.flexibleCapacity, "meal")} committed upfront. No refund if students drop off.
          </p>
        </div>
        <div className="relative rounded-[16px] border border-orange/30 bg-orange-tint/50 p-3.5">
          <p className="label-xs text-orange-dark/80">FlexiFest at current demand</p>
          <p className="num mt-2 text-[24px] font-medium leading-none text-ink">{money(finance.finalBill)}</p>
          <p className="mt-2 text-[11.5px] leading-relaxed text-ink-600">
            {money(finance.mealsBilled * event.mealPrice)} for {plural(finance.mealsBilled, "billed meal")}
            {finance.additionalNeeded > 0 ? ` (${finance.additionalNeeded} above guarantee)` : " (at guarantee)"} +{" "}
            {money(event.reservationFee)} reservation fee.
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-y border-line bg-ink px-5 py-3 text-ivory">
        <div className="flex items-center gap-2">
          {finance.savings >= 0 ? (
            <ArrowDownRight className="size-4 text-orange" />
          ) : (
            <ArrowUpRight className="size-4 text-orange" />
          )}
          <span className="text-[12px] text-ivory/70">
            {finance.savings >= 0 ? "Projected saving against fixed booking" : "Fixed booking is cheaper at this demand"}
          </span>
        </div>
        <span className="num text-[18px] font-medium">
          {finance.savings >= 0 ? "" : "−"}
          {money(Math.abs(finance.savings))}
        </span>
      </div>

      <div className="grid grid-cols-2 gap-3 px-5 py-3.5 sm:grid-cols-4">
        {[
          { label: "Guaranteed", value: plural(event.guaranteedMeals, "meal") },
          { label: "Billed meals", value: `${finance.mealsBilled}` },
          { label: "Unused slots", value: `${finance.unusedCapacity}` },
          { label: "Max commitment", value: money(maxExposure) },
        ].map((item) => (
          <div key={item.label}>
            <p className="label-xs">{item.label}</p>
            <p className="num mt-1 text-[12.5px] font-medium text-ink">{item.value}</p>
          </div>
        ))}
      </div>

      {showScenario && (
        <div className="border-t border-line px-5 py-4">
          <div className="mb-2 flex items-center justify-between">
            <p className="label-xs">Scenario comparison</p>
            <span className="text-[10.5px] text-muted">Fee {money(event.reservationFee)} included in every club bill</span>
          </div>
          <div className="overflow-x-auto rounded-[16px] border border-line">
            <table className="w-full min-w-[320px] text-left text-[12px]">
              <thead className="bg-sand text-[10px] uppercase tracking-[0.07em] text-muted">
                <tr>
                  <th className="px-3 py-2 font-semibold">Meal requests</th>
                  <th className="px-3 py-2 text-right font-semibold">Club bill</th>
                  <th className="px-3 py-2 text-right font-semibold">Saving vs fixed</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line bg-paper">
                {scenarios.map((row) => {
                  const current = row.demand === finance.demand;
                  return (
                    <tr key={row.demand} className={cn(current && "bg-orange-tint/45")}>
                      <td className="px-3 py-1.5">
                        <span className="num font-medium">{row.demand}</span>
                        {current && <span className="ml-2 text-[10px] font-semibold uppercase tracking-wide text-orange-dark">current</span>}
                      </td>
                      <td className="num px-3 py-1.5 text-right">{money(row.bill)}</td>
                      <td
                        className={cn(
                          "num px-3 py-1.5 text-right font-medium",
                          row.saving > 0 ? "text-positive" : row.saving < 0 ? "text-danger" : "text-muted",
                        )}
                      >
                        {row.saving < 0 ? "−" : ""}
                        {money(Math.abs(row.saving))}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="mt-2 flex items-start gap-1.5 text-[10.5px] leading-relaxed text-muted">
            <Info className="mt-0.5 size-3 shrink-0" />
            <span>
              FlexiFest is not always cheaper. Above 78 meals the fixed booking costs less, but FlexiFest caps the
              downside when attendance falls short.
            </span>
          </div>
        </div>
      )}
    </Card>
  );
}
