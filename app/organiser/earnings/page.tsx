"use client";

import { useState } from "react";
import { CheckCircle2, Wallet } from "lucide-react";
import { Badge, Button, Card, CardHeader, EmptyState } from "@/components/real/ui";
import { MetricCard, OrderStatusBadge, PageHeader } from "@/components/real/shared";
import { useReal } from "@/lib/real/store";
import { eventStats } from "@/lib/engine";
import { paidTotal, realFinance, studentPurchases } from "@/lib/real/finance";
import { dateLabel, money } from "@/lib/utils";

export default function OrganiserEarningsPage() {
  const { state, loading, act, toast } = useReal();
  const [busyId, setBusyId] = useState("");
  if (loading || !state) return <div className="py-20 text-center text-[12.5px] text-muted">Loading earnings…</div>;

  const events = state.events
    .filter((e) => e.status === "locked" || e.status === "completed")
    .map((event) => {
      const stats = eventStats(event, state.checkIns);
      const finance = realFinance(event, stats.lunch);
      const paid = paidTotal(event.id, state.payments);
      const purchases = studentPurchases(event.id, state.orders);
      return { event, finance, paid, due: Math.max(0, finance.finalBill - paid), purchases };
    });

  const totalBilled = events.reduce((s, r) => s + r.finance.finalBill, 0);
  const totalPaid = events.reduce((s, r) => s + r.paid, 0);
  const totalDue = events.reduce((s, r) => s + r.due, 0);
  const totalStudentRevenue = events.reduce((s, r) => s + r.purchases.revenue, 0);
  const totalStudentOrders = events.reduce((s, r) => s + r.purchases.count, 0);
  const pendingPayments = state.payments.filter((p) => p.status === "pending");
  const pendingTotal = pendingPayments.reduce((s, p) => s + p.amount, 0);
  const allStudentOrders = state.orders
    .filter((o) => !["pending", "cancelled", "refunded"].includes(o.status))
    .sort((a, b) => new Date(b.paidAt ?? b.createdAt).getTime() - new Date(a.paidAt ?? a.createdAt).getTime());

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
        title="Event bill and student purchases"
        description="Your event bill covers confirmed event meals plus the reservation fee. Student surplus purchases are separate transactions paid directly by students and never added to your bill."
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <MetricCard label="Event bills" value={money(totalBilled)} hint={`${events.length} locked booking${events.length === 1 ? "" : "s"}`} icon={<Wallet className="size-4" />} />
        <MetricCard label="Paid on event bills" value={money(totalPaid)} hint={pendingPayments.length ? `${money(pendingTotal)} offline payment${pendingPayments.length === 1 ? "" : "s"} awaiting your confirmation` : `${state.payments.length} payment record${state.payments.length === 1 ? "" : "s"}`} />
        <MetricCard label="Outstanding" value={money(totalDue)} hint="Still unpaid on your bills" emphasis />
        <MetricCard label="Student purchases" value={money(totalStudentRevenue)} hint={`${totalStudentOrders} paid meal${totalStudentOrders === 1 ? "" : "s"} · paid directly by students`} />
      </div>

      <p className="rounded-[14px] border border-line bg-sand/50 px-3.5 py-2.5 text-[11.5px] leading-relaxed text-ink-600">
        Total event revenue so far: <span className="num font-semibold text-ink">{money(totalPaid + totalStudentRevenue)}</span> ({money(totalPaid)} paid on event bills + {money(totalStudentRevenue)} paid by students). The two flows are recorded separately.
      </p>

      {pendingPayments.length > 0 && (
        <Card className="border-warn/40">
          <CardHeader
            eyebrow="Action needed"
            title="Confirm offline payments"
            description="These were recorded as paid in cash or UPI. Confirm only after you actually received the money. Until then the bill is not settled."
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
          title="Event booking invoices"
          description="What you pay for event meals and the reservation fee. Student purchases never appear here."
        />
        {events.length === 0 ? (
          <EmptyState icon={<Wallet className="size-4" />} title="No locked bookings yet" description="Invoices appear after you lock the final count and acknowledge it." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-left text-[12px]">
              <thead className="border-b border-line text-[10.5px] uppercase tracking-[0.08em] text-muted">
                <tr>
                  <th className="px-5 py-2.5 font-medium">Event</th>
                  <th className="px-3 py-2.5 font-medium">Event meals</th>
                  <th className="px-3 py-2.5 font-medium">Meal cost</th>
                  <th className="px-3 py-2.5 font-medium">Fee</th>
                  <th className="px-3 py-2.5 font-medium">Invoice</th>
                  <th className="px-3 py-2.5 font-medium">Paid</th>
                  <th className="px-3 py-2.5 font-medium">Due</th>
                  <th className="px-5 py-2.5 font-medium">Student-paid (separate)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {events.map(({ event, finance, paid, due, purchases }) => (
                  <tr key={event.id}>
                    <td className="px-5 py-3">
                      <p className="font-semibold text-ink">{event.name}</p>
                      <p className="mt-0.5 text-[10.5px] text-muted">{dateLabel(event.date)} · {event.restaurantAck === "accepted" ? "Accepted" : event.restaurantAck === "cannot-fulfil" ? "Cannot fulfil" : "Awaiting ack"}</p>
                    </td>
                    <td className="num px-3 py-3">{event.finalQuantity ?? event.guaranteedMeals}</td>
                    <td className="num px-3 py-3">{money(finance.mealsBilled * event.mealPrice)}</td>
                    <td className="num px-3 py-3">{money(event.reservationFee)}</td>
                    <td className="num px-3 py-3 font-semibold">{money(finance.finalBill)}</td>
                    <td className="num px-3 py-3">{money(paid)}</td>
                    <td className={`num px-3 py-3 font-medium ${due > 0 ? "text-orange-dark" : "text-positive"}`}>{due > 0 ? money(due) : "Settled"}</td>
                    <td className="num px-5 py-3">{money(purchases.revenue)} <span className="text-muted">({purchases.count})</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Card>
        <CardHeader
          title="Student surplus purchases"
          description="Paid directly by students through the clearly labelled FlexiFest sandbox checkout. These add preparation meals and revenue but are never added to your event bill."
        />
        {allStudentOrders.length === 0 ? (
          <EmptyState icon={<Wallet className="size-4" />} title="No student purchases yet" description="When students buy discounted surplus offers, each paid order is listed here." />
        ) : (
          <div className="divide-y divide-line">
            {allStudentOrders.map((o) => {
              const offer = state.offers.find((x) => x.id === o.offerId);
              const event = state.events.find((e) => e.id === o.eventId);
              return (
                <div key={o.id} className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 text-[12px]">
                  <div className="min-w-0">
                    <p className="font-medium text-ink">{offer?.title ?? "Surplus meal"} <span className="text-muted">· {event?.name ?? "Event"}</span></p>
                    <p className="num mt-0.5 text-[10.5px] text-muted">
                      Student-paid · ref {o.paymentReference ?? "—"} · {new Date(o.paidAt ?? o.createdAt).toLocaleString("en-IN")}
                    </p>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <OrderStatusBadge status={o.status} />
                    <span className="num font-semibold text-ink">{money(o.amount)}</span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Card>

      {state.payments.length > 0 && (
        <Card>
          <CardHeader
            title="Event payment records"
            description="Online payments settle at once through the sandbox checkout. Offline payments you record settle after you confirm receipt."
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
