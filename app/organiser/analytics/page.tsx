"use client";

import { useState } from "react";
import { Select } from "@/components/real/ui";
import { PageHeader } from "@/components/real/shared";
import { FinancePanel } from "@/components/real/finance-panel";
import { ForecastPanel } from "@/components/real/forecast-panel";
import { useReal } from "@/lib/real/store";
import { eventStats } from "@/lib/engine";
import { claimsTotal, paidTotal, realFinance } from "@/lib/real/finance";
import { money } from "@/lib/utils";

export default function OrganiserAnalyticsPage() {
  const { state, loading } = useReal();
  const [selectedId, setSelectedId] = useState("");
  if (loading || !state) return <div className="py-20 text-center text-[12.5px] text-muted">Loading analytics…</div>;

  const events = state.events;
  const event = events.find((e) => e.id === selectedId) ?? events[0];

  if (!event) {
    return (
      <div className="space-y-6">
        <PageHeader eyebrow="Analytics" title="Bill and demand analytics" description="No events yet. Create an event to see its financials." />
      </div>
    );
  }

  const stats = eventStats(event, state.checkIns);
  const claims = claimsTotal(event.id, state.orders);
  const paid = paidTotal(event.id, state.payments);
  const finance = realFinance(event, stats.lunch, claims);
  const claimsCount = state.orders.filter((o) => o.eventId === event.id).length;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Analytics"
        title="Bill, savings and demand"
        description="Flexible booking is not always cheaper. Compare the locked bill against a fixed booking at any demand level."
        actions={
          <Select value={event.id} onChange={(e) => setSelectedId(e.target.value)} className="h-9 w-auto min-w-[220px]">
            {events.map((e) => (
              <option key={e.id} value={e.id}>
                {e.name}
              </option>
            ))}
          </Select>
        }
      />

      <FinancePanel event={event} finance={finance} />

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[1fr_0.9fr]">
        <ForecastPanel forecast={event.forecast} actual={stats.lunch} />
        <div className="rounded-[20px] border border-line bg-paper p-5">
          <p className="real-eyebrow">Live settlement</p>
          <h3 className="mt-1.5 font-grotesk text-[15px] font-semibold">What you owe the kitchen</h3>
          <div className="mt-4 space-y-2.5 text-[12px]">
            <div className="flex justify-between"><span className="text-muted">Locked meals</span><span className="num font-medium">{finance.isLocked ? event.finalQuantity ?? event.guaranteedMeals : "Not locked"}</span></div>
            <div className="flex justify-between"><span className="text-muted">Meal cost</span><span className="num font-medium">{money(finance.mealsBilled * event.mealPrice)}</span></div>
            <div className="flex justify-between"><span className="text-muted">Reservation fee</span><span className="num font-medium">{money(event.reservationFee)}</span></div>
            <div className="flex justify-between"><span className="text-muted">Surplus claims ({claimsCount})</span><span className="num font-medium">{money(claims)}</span></div>
            <div className="flex justify-between border-t border-line pt-2.5 text-[13px]"><span className="font-semibold">Total bill</span><span className="num font-semibold">{money(finance.finalBill)}</span></div>
            <div className="flex justify-between"><span className="text-muted">Paid so far</span><span className="num font-medium">{money(paid)}</span></div>
            <div className="flex justify-between"><span className="text-muted">Outstanding</span><span className="num font-medium">{money(Math.max(0, finance.finalBill - paid))}</span></div>
          </div>
          <p className="mt-4 text-[10.5px] leading-relaxed text-muted">
            Surplus claims are discounted meals released by the kitchen and claimed by students. The organiser is billed for each claim, so students never pay in the app.
          </p>
        </div>
      </div>
    </div>
  );
}
