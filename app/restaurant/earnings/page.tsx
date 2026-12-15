"use client";

import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { IndianRupee, Info, Percent, TrendingUp, Wallet } from "lucide-react";
import { Badge, Card, CardHeader } from "@/components/ui";
import { MetricCard, PageHeader } from "@/components/shared";
import { ChartTip, tickStyle } from "@/components/charts";
import { computeFinance, eventStats } from "@/lib/engine";
import { useApp } from "@/lib/store";
import { money } from "@/lib/utils";

const COMMISSION_RATE = 0.1;

export default function EarningsPage() {
  const { state } = useApp();
  const restaurant = state.restaurants.find((r) => r.id === state.currentRestaurantId) ?? state.restaurants[0];

  const rows = state.events
    .filter((e) => e.restaurantId === restaurant.id)
    .map((event) => {
      const stats = eventStats(event, state.checkIns);
      const finance = computeFinance(event, stats.lunch);
      const eventSales = finance.mealsBilled * event.mealPrice;
      const surplusSales = state.orders
        .filter((o) => o.eventId === event.id)
        .reduce((sum, o) => sum + o.amount, 0);
      return { event, finance, eventSales, surplusSales };
    });

  const eventTotal = rows.reduce((s, r) => s + r.eventSales, 0);
  const surplusTotal = rows.reduce((s, r) => s + r.surplusSales, 0);
  const totalSales = eventTotal + surplusTotal;
  const commission = Math.round(totalSales * COMMISSION_RATE);
  const net = totalSales - commission;
  const totalMeals = rows.reduce((s, r) => s + r.finance.mealsBilled, 0);
  const surplusMeals = state.orders.filter((o) => rows.some((r) => r.event.id === o.eventId)).length;

  const mix = [
    { name: "Event meals", value: eventTotal, fill: "#172B3A" },
    { name: "Surplus offers", value: surplusTotal, fill: "#F36B35" },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow={`${restaurant.name} · earnings`}
        title="Earnings"
        description="Event food sales, surplus offer revenue and the illustrative platform commission."
        actions={<Badge tone="warn" dot>Illustrative rates</Badge>}
      />

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <MetricCard label="Event food sales" value={money(eventTotal)} hint={`${totalMeals} billed event meals`} icon={<IndianRupee className="size-4" />} />
        <MetricCard label="Surplus meal sales" value={money(surplusTotal)} hint={`${surplusMeals} discounted purchases`} icon={<TrendingUp className="size-4" />} />
        <MetricCard label="Total food sales" value={money(totalSales)} hint="event meals + surplus offers" emphasis />
        <MetricCard label="Net payout (after 10%)" value={money(net)} hint={`${money(commission)} Swiggy commission`} icon={<Wallet className="size-4" />} />
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[1.15fr_1fr]">
        <Card>
          <CardHeader
            title="Revenue statement"
            description={`Consolidated for ${restaurant.name} across demo events.`}
            action={<Percent className="size-4 text-muted" />}
          />
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] text-left text-[12px]">
              <thead className="bg-sand/70 text-[10px] uppercase tracking-[0.07em] text-muted">
                <tr>
                  <th className="px-4 py-2 font-semibold">Event</th>
                  <th className="px-4 py-2 text-right font-semibold">Meals</th>
                  <th className="px-4 py-2 text-right font-semibold">Event sales</th>
                  <th className="px-4 py-2 text-right font-semibold">Surplus</th>
                  <th className="px-4 py-2 text-right font-semibold">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {rows.map(({ event, finance, eventSales, surplusSales }) => (
                  <tr key={event.id}>
                    <td className="px-4 py-2.5">
                      <p className="font-medium text-ink">{event.name}</p>
                      <p className="text-[10px] text-muted">
                        {event.finalQuantity ? `${event.finalQuantity} locked` : `${finance.mealsBilled} at current demand`}
                      </p>
                    </td>
                    <td className="num px-4 py-2.5 text-right">{finance.mealsBilled}</td>
                    <td className="num px-4 py-2.5 text-right">{money(eventSales)}</td>
                    <td className="num px-4 py-2.5 text-right text-orange-dark">{money(surplusSales)}</td>
                    <td className="num px-4 py-2.5 text-right font-medium">{money(eventSales + surplusSales)}</td>
                  </tr>
                ))}
                {rows.length === 0 && (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-muted">No events booked with this kitchen yet.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <div className="space-y-1.5 border-t border-line px-4 py-3.5">
            <div className="flex items-baseline justify-between text-[12px]">
              <span className="text-muted">Event meal sales ({money(eventTotal)}) + surplus sales ({money(surplusTotal)})</span>
              <span className="num font-medium">{money(totalSales)}</span>
            </div>
            <div className="flex items-baseline justify-between text-[12px]">
              <span className="text-muted">Swiggy commission @ 10% before costs</span>
              <span className="num font-medium text-danger">−{money(commission)}</span>
            </div>
            <div className="flex items-baseline justify-between border-t border-line pt-1.5 text-[13px]">
              <span className="font-semibold">Estimated net payout</span>
              <span className="num font-semibold">{money(net)}</span>
            </div>
          </div>
        </Card>

        <div className="space-y-4">
          <Card>
            <CardHeader title="Revenue mix" description="Where this kitchen's food sales come from." />
            <div className="h-[210px] px-3 py-4 sm:px-5">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={mix} layout="vertical" margin={{ top: 0, right: 24, bottom: 0, left: 12 }}>
                  <CartesianGrid stroke="#e6e0d5" strokeDasharray="3 3" horizontal={false} />
                  <XAxis type="number" {...tickStyle} axisLine={false} tickLine={false} tickFormatter={(v) => `₹${v / 1000}k`} />
                  <YAxis type="category" dataKey="name" width={96} tick={{ ...tickStyle, fontSize: 10 }} axisLine={false} tickLine={false} />
                  <Tooltip cursor={{ fill: "rgba(23,43,58,0.04)" }} content={<ChartTip prefix="₹" />} />
                  <Bar dataKey="value" name="Sales" radius={[0, 3, 3, 0]} maxBarSize={30}>
                    {mix.map((entry) => (
                      <Cell key={entry.name} fill={entry.fill} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
            <div className="flex items-start gap-1.5 border-t border-line px-4 py-2.5 text-[10.5px] leading-relaxed text-muted">
              <Info className="mt-0.5 size-3 shrink-0" />
              Commission and net payout are illustrative at an assumed 10% rate, not verified live commercial terms.
              Discounted student purchases are paid by students directly and never appear on the organiser bill.
            </div>
          </Card>

          <Card>
            <CardHeader title="Payout notes" />
            <div className="space-y-2 px-4 py-3.5 text-[11px] leading-relaxed text-ink-600">
              <p>• Event meals are billed to the organiser at the locked quantity plus the guaranteed base.</p>
              <p>• The ₹200 reservation fee is shown as a booking fee, not as part of food sales here.</p>
              <p>• Surplus offers add incremental revenue from capacity that would otherwise go unused.</p>
              <p>• This prototype does not move money. All figures are simulated from shared demo state.</p>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
