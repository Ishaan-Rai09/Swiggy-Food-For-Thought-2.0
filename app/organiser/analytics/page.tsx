"use client";

import { useState } from "react";
import { Select } from "@/components/real/ui";
import { PageHeader } from "@/components/real/shared";
import { FinancePanel } from "@/components/real/finance-panel";
import { ForecastPanel } from "@/components/real/forecast-panel";
import { useReal } from "@/lib/real/store";
import { eventStats } from "@/lib/engine";
import { paidTotal, realFinance, studentPurchases } from "@/lib/real/finance";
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
  const paid = paidTotal(event.id, state.payments);
  const finance = realFinance(event, stats.lunch);
  const purchases = studentPurchases(event.id, state.orders);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Analytics"
        title="Bill, savings and demand"
        description="Flexible booking is not always cheaper. Compare your locked event bill against a fixed booking at any demand level. Student surplus purchases are separate."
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
          <h3 className="mt-1.5 font-grotesk text-[15px] font-semibold">Your event invoice</h3>
          <div className="mt-4 space-y-2.5 text-[12px]">
            <div className="flex justify-between"><span className="text-muted">Locked meals</span><span className="num font-medium">{finance.isLocked ? event.finalQuantity ?? event.guaranteedMeals : "Not locked"}</span></div>
            <div className="flex justify-between"><span className="text-muted">Meal cost</span><span className="num font-medium">{money(finance.mealsBilled * event.mealPrice)}</span></div>
            <div className="flex justify-between"><span className="text-muted">Reservation fee</span><span className="num font-medium">{money(event.reservationFee)}</span></div>
            <div className="flex justify-between border-t border-line pt-2.5 text-[13px]"><span className="font-semibold">Organiser invoice</span><span className="num font-semibold">{money(finance.finalBill)}</span></div>
            <div className="flex justify-between"><span className="text-muted">Paid so far</span><span className="num font-medium">{money(paid)}</span></div>
            <div className="flex justify-between"><span className="text-muted">Outstanding</span><span className="num font-medium">{money(Math.max(0, finance.finalBill - paid))}</span></div>
          </div>
          <p className="mt-4 text-[10.5px] leading-relaxed text-muted">
            Student surplus purchases ({purchases.count} paid · {money(purchases.revenue)}) are separate transactions paid directly by students and are never added to your invoice.
          </p>
        </div>
      </div>
    </div>
  );
}
