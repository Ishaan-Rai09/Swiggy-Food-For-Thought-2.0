"use client";

import { useState } from "react";
import { CheckCircle2, Wallet } from "lucide-react";
import { Badge, Button, Card, CardHeader, EmptyState } from "@/components/real/ui";
import { MetricCard, PageHeader } from "@/components/real/shared";
import { useReal } from "@/lib/real/store";
import { eventStats } from "@/lib/engine";
import { claimsTotal, paidTotal, realFinance } from "@/lib/real/finance";
import { dateLabel, money } from "@/lib/utils";

export default function RestaurantEarningsPage() {
  const { state, loading, act, toast } = useReal();
  const [busyId, setBusyId] = useState("");
  if (loading || !state) return <div className="py-20 text-center text-[12.5px] text-muted">Loading earnings…</div>;

  const events = state.events
    .filter((e) => e.status === "locked" || e.status === "completed")
    .map((event) => {
      const stats = eventStats(event, state.checkIns);
      const claims = claimsTotal(event.id, state.orders);
      const claimsCount = state.orders.filter((o) => o.eventId === event.id).length;
      const finance = realFinance(event, stats.lunch, claims);
      const paid = paidTotal(event.id, state.payments);
      return { event, finance, claims, claimsCount, paid, due: Math.max(0, finance.finalBill - paid) };
    });

  const totalBilled = events.reduce((s, r) => s + r.finance.finalBill, 0);
  const totalPaid = events.reduce((s, r) => s + r.paid, 0);
  const totalDue = events.reduce((s, r) => s + r.due, 0);
  const totalClaims = events.reduce((s, r) => s + r.claims, 0);
  const pendingPayments = state.payments.filter((p) => p.status === "pending");
  const pendingTotal = pendingPayments.reduce((s, p) => s + p.amount, 0);

  async function confirmReceived(paymentId: string) {
    setBusyId(paymentId);
    const result = await act("confirmOffline", { paymentId });
    setBusyId("");
    if (result.ok) toast("Payment confirmed", "success", result.message);
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Earnings"
        title="Bills and payments"
        description="Every locked booking shows the full bill: event meals, reservation fee and discounted surplus claims. Students never pay in the app."
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <MetricCard label="Total billed" value={money(totalBilled)} hint={`${events.length} locked booking${events.length === 1 ? "" : "s"}`} icon={<Wallet className="size-4" />} />
        <MetricCard
          label="Received"
          value={money(totalPaid)}
          hint={
            pendingPayments.length
              ? `${money(pendingTotal)} offline payment${pendingPayments.length === 1 ? "" : "s"} waiting for your confirmation`
              : `${state.payments.length} payment record${state.payments.length === 1 ? "" : "s"}`
          }
        />
        <MetricCard label="Outstanding" value={money(totalDue)} hint="Due from organisers" emphasis />
        <MetricCard label="Surplus claims" value={money(totalClaims)} hint="Billed to organisers" />
      </div>

      {pendingPayments.length > 0 && (
        <Card className="border-warn/40">
          <CardHeader
            eyebrow="Action needed"
            title="Confirm offline payments"
            description="The organiser recorded these as paid in cash or UPI. Confirm only after the money reaches you. Until then the bill is not settled."
            action={<Badge tone="warn" dot>{pendingPayments.length} waiting</Badge>}
          />
          <div className="divide-y divide-line">
            {pendingPayments.map((p) => {
              const event = state.events.find((e) => e.id === p.eventId);
              return (
                <div key={p.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5">
                  <div className="min-w-0">
                    <p className="text-[12.5px] font-semibold text-ink">{event?.name ?? "Event"} · {money(p.amount)}</p>
                    <p className="num mt-0.5 text-[10.5px] text-muted">
                      Offline · ref {p.reference} · recorded {new Date(p.at).toLocaleString("en-IN")}
                    </p>
                  </div>
                  <Button size="sm" loading={busyId === p.id} onClick={() => void confirmReceived(p.id)} icon={<CheckCircle2 className="size-3.5" />}>
                    Confirm received
                  </Button>
                </div>
              );
            })}
          </div>
        </Card>
      )}

      <Card>
        <CardHeader
          title="Booking invoices"
          description="Breakdown per event. Online payments settle at once through the sandbox checkout. Offline payments need your confirmation."
        />
        {events.length === 0 ? (
          <EmptyState icon={<Wallet className="size-4" />} title="No locked bookings yet" description="Invoices appear after the organiser locks the final count and you accept it." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-left text-[12px]">
              <thead className="border-b border-line text-[10.5px] uppercase tracking-[0.08em] text-muted">
                <tr>
                  <th className="px-5 py-2.5 font-medium">Event</th>
                  <th className="px-3 py-2.5 font-medium">Meals</th>
                  <th className="px-3 py-2.5 font-medium">Meal cost</th>
                  <th className="px-3 py-2.5 font-medium">Fee</th>
                  <th className="px-3 py-2.5 font-medium">Claims</th>
                  <th className="px-3 py-2.5 font-medium">Bill</th>
                  <th className="px-3 py-2.5 font-medium">Paid</th>
                  <th className="px-5 py-2.5 font-medium">Due</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {events.map(({ event, finance, claimsCount, paid, due }) => (
                  <tr key={event.id}>
                    <td className="px-5 py-3">
                      <p className="font-semibold text-ink">{event.name}</p>
                      <p className="mt-0.5 text-[10.5px] text-muted">{dateLabel(event.date)} · {event.restaurantAck === "accepted" ? "Accepted" : event.restaurantAck === "cannot-fulfil" ? "Cannot fulfil" : "Awaiting ack"}</p>
                    </td>
                    <td className="num px-3 py-3">{event.finalQuantity ?? event.guaranteedMeals}</td>
                    <td className="num px-3 py-3">{money(finance.mealsBilled * event.mealPrice)}</td>
                    <td className="num px-3 py-3">{money(event.reservationFee)}</td>
                    <td className="num px-3 py-3">{money(finance.finalBill - finance.mealsBilled * event.mealPrice - event.reservationFee)} <span className="text-muted">({claimsCount})</span></td>
                    <td className="num px-3 py-3 font-semibold">{money(finance.finalBill)}</td>
                    <td className="num px-3 py-3">{money(paid)}</td>
                    <td className={`num px-5 py-3 font-medium ${due > 0 ? "text-orange-dark" : "text-positive"}`}>{due > 0 ? money(due) : "Settled"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {state.payments.length > 0 && (
        <Card>
          <CardHeader
            title="Payment records"
            description="Online payments are completed through the sandbox checkout and settle at once. Offline payments are recorded by the organiser and settle after you confirm them."
          />
          <div className="divide-y divide-line">
            {state.payments.map((p) => {
              const event = state.events.find((e) => e.id === p.eventId);
              const pending = p.status === "pending";
              return (
                <div key={p.id} className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 text-[12px]">
                  <div className="min-w-0">
                    <p className="font-medium text-ink">
                      {event?.name ?? "Event"} · {p.method === "online" ? "Online payment" : "Offline payment"}
                    </p>
                    <p className="num mt-0.5 text-[10.5px] text-muted">
                      Ref {p.reference} · {new Date(p.at).toLocaleString("en-IN")}
                    </p>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <Badge tone={pending ? "warn" : "positive"} dot>{pending ? "Awaiting your confirmation" : "Confirmed"}</Badge>
                    <span className="num font-semibold text-ink">{money(p.amount)}</span>
                  </div>
                </div>
              );
            })}
          </div>
        </Card>
      )}
    </div>
  );
}
