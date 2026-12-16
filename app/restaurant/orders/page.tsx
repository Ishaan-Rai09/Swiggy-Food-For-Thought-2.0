"use client";

import Link from "next/link";
import { CheckCircle2, ChefHat, Clock, Store } from "lucide-react";
import { Badge, Button, Card, CardHeader, EmptyState } from "@/components/real/ui";
import { AckBadge, DataRow, EventStatusBadge, PageHeader } from "@/components/real/shared";
import { useReal } from "@/lib/real/store";
import { eventStats } from "@/lib/engine";
import { claimsTotal, paidTotal, realFinance } from "@/lib/real/finance";
import { clock, dateLabel, money } from "@/lib/utils";

export default function RestaurantOrdersPage() {
  const { state, loading, act, toast } = useReal();
  if (loading || !state) return <div className="py-20 text-center text-[12.5px] text-muted">Loading bookings…</div>;

  const events = state.events;

  async function ack(eventId: string, ack: "accepted" | "cannot-fulfil") {
    const res = await act("ack", { eventId, ack });
    if (res.ok) toast(ack === "accepted" ? "Final order accepted" : "Shortfall flagged", ack === "accepted" ? "success" : "error", res.message);
  }

  async function kitchen(eventId: string, status: "preparing" | "ready" | "completed") {
    const res = await act("kitchen", { eventId, status });
    if (res.ok) toast("Kitchen queue updated", "success", res.message);
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Event bookings"
        title="Bookings with your kitchen"
        description="Confirm the locked count, then move the order through preparation. Payment comes from the organiser, never from students."
      />

      {events.length === 0 ? (
        <Card>
          <EmptyState icon={<Clock className="size-4" />} title="No event bookings yet" description="When an organiser books your kitchen, the event appears here." />
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
          {events.map((event) => {
            const stats = eventStats(event, state.checkIns);
            const claims = claimsTotal(event.id, state.orders);
            const finance = realFinance(event, stats.lunch, claims);
            const paid = paidTotal(event.id, state.payments);
            const isLocked = event.status === "locked" || event.status === "completed";
            return (
              <Card key={event.id} className="overflow-hidden">
                <div className="flex flex-wrap items-start justify-between gap-2 border-b border-line px-5 py-4">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <EventStatusBadge status={event.status} />
                      <AckBadge ack={event.restaurantAck} />
                    </div>
                    <h2 className="mt-2 font-grotesk text-[16px] font-semibold leading-tight text-ink">{event.name}</h2>
                    <p className="mt-1 text-[11.5px] text-muted">{dateLabel(event.date)} · {event.mealName} · pickup {clock(event.collectionTime)}</p>
                  </div>
                  <span className="num text-[12px] font-medium text-ink">{event.guaranteedMeals} + {event.flexibleCapacity}</span>
                </div>

                <div className="space-y-2.5 px-5 py-4">
                  <DataRow label="Guaranteed + flexible" value={`${event.guaranteedMeals} + ${event.flexibleCapacity} meals`} />
                  <DataRow label="Menu" value={event.menuItems.length ? event.menuItems.map((m) => m.name).join(", ") : event.mealName} />
                  {isLocked ? (
                    <>
                      <DataRow label="Locked final count" value={`${event.finalQuantity ?? event.guaranteedMeals} meals`} />
                      <DataRow label="Lunch requests at lock" value={`${stats.lunch} students requested lunch`} />
                      <DataRow label="Surplus claims" value={`${state.orders.filter((o) => o.eventId === event.id).length} at ${money(claims)}`} />
                      <DataRow label="Bill to organiser" value={money(finance.finalBill)} />
                      <DataRow label="Received" value={`${money(paid)}${paid >= finance.finalBill && finance.finalBill > 0 ? " · settled" : finance.finalBill > 0 ? ` · ${money(finance.finalBill - paid)} due` : ""}`} />
                    </>
                  ) : (
                    <p className="rounded-[14px] border border-line bg-sand/50 px-3 py-2 text-[11.5px] leading-relaxed text-ink-600">
                      The organiser has not locked the final count yet. At current demand ({stats.lunch} lunch requests) this kitchen would have {Math.max(0, event.guaranteedMeals + event.flexibleCapacity - Math.max(event.guaranteedMeals, Math.min(stats.lunch, event.guaranteedMeals + event.flexibleCapacity)))} unused slots.
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 border-t border-line bg-sand/30 px-5 py-3.5">
                  {event.status === "locked" && event.restaurantAck === "awaiting" && (
                    <>
                      <Button size="sm" onClick={() => void ack(event.id, "accepted")} icon={<CheckCircle2 className="size-3.5" />}>Accept final count</Button>
                      <Button size="sm" variant="secondary" onClick={() => void ack(event.id, "cannot-fulfil")}>Cannot fulfil</Button>
                    </>
                  )}
                  {event.restaurantAck === "accepted" && event.status === "locked" && (
                    <>
                      <Button size="sm" variant="secondary" onClick={() => void kitchen(event.id, "preparing")} icon={<ChefHat className="size-3.5" />}>Start preparing</Button>
                      <Button size="sm" variant="secondary" onClick={() => void kitchen(event.id, "ready")}>Mark ready</Button>
                      <Button size="sm" variant="ghost" onClick={() => void kitchen(event.id, "completed")}>Complete</Button>
                    </>
                  )}
                  {isLocked && (
                    <Link href="/restaurant/capacity" className="inline-flex h-8 items-center gap-1.5 rounded-[12px] border border-line-strong bg-paper px-3 text-[12.5px] font-medium text-ink hover:bg-sand">
                      <Store className="size-3.5" /> Release surplus capacity
                    </Link>
                  )}
                  {event.restaurantAck === "cannot-fulfil" && <Badge tone="danger">Call the organiser to renegotiate the count</Badge>}
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
