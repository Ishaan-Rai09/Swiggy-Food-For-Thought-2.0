"use client";

import Link from "next/link";
import { ArrowRight, CalendarDays, ChefHat, Plug, QrCode, Store, Wallet } from "lucide-react";
import { Badge, Button, Card, CardHeader, EmptyState } from "@/components/real/ui";
import { AckBadge, EventStatusBadge, MetricCard, PageHeader } from "@/components/real/shared";
import { useReal } from "@/lib/real/store";
import { claimsTotal, paidTotal, realFinance } from "@/lib/real/finance";
import { eventStats } from "@/lib/engine";
import { clock, dateLabel, money } from "@/lib/utils";

export default function RestaurantHome() {
  const { state, loading, act, toast } = useReal();
  if (loading || !state) return <div className="py-20 text-center text-[12.5px] text-muted">Loading kitchen workspace…</div>;

  const restaurant = state.restaurants.find((r) => r.id === state.currentRestaurantId);
  const events = state.events;
  const pendingAck = events.filter((e) => e.status === "locked" && e.restaurantAck === "awaiting");
  const preparing = events.filter((e) => e.kitchenStatus === "preparing" || e.kitchenStatus === "ready");
  const claims = events.reduce((sum, e) => sum + state.orders.filter((o) => o.eventId === e.id).length, 0);
  const billed = events.reduce((sum, e) => {
    if (e.status !== "locked" && e.status !== "completed") return sum;
    const stats = eventStats(e, state.checkIns);
    return sum + realFinance(e, stats.lunch, claimsTotal(e.id, state.orders)).finalBill;
  }, 0);
  const received = events.reduce((sum, e) => sum + paidTotal(e.id, state.payments), 0);

  async function ack(eventId: string, ack: "accepted" | "cannot-fulfil") {
    const res = await act("ack", { eventId, ack });
    if (res.ok) toast(ack === "accepted" ? "Final order accepted" : "Shortfall flagged", ack === "accepted" ? "success" : "error", res.message);
  }

  const links = [
    { href: "/restaurant/orders", label: "Event bookings", desc: "Final counts and acknowledgements", icon: CalendarDays },
    { href: "/restaurant/kitchen", label: "Kitchen queue", desc: "Prep totals and cooking status", icon: ChefHat },
    { href: "/restaurant/capacity", label: "Capacity", desc: "Release unused slots at a discount", icon: Store },
    { href: "/restaurant/pickups", label: "Pickups", desc: "Redeem one-time meal tokens", icon: QrCode },
    { href: "/restaurant/earnings", label: "Earnings", desc: "Bills, payments and outstanding", icon: Wallet },
    { href: "/restaurant/swiggy", label: "Swiggy link", desc: "Connect Swiggy and import your menu", icon: Plug },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={`${restaurant?.name ?? "Partner kitchen"} · ${restaurant?.area ?? "Swiggy partner"}`}
        title="Kitchen overview"
        description="Accept final counts, plan preparation, release spare capacity and redeem meal tokens."
        actions={
          state.meta.swiggy.connected ? (
            <Badge tone="positive" dot>Swiggy connected</Badge>
          ) : (
            <Link href="/restaurant/swiggy" className="inline-flex h-10 items-center gap-1.5 rounded-full border border-orange bg-orange px-3.5 text-[13px] font-medium text-white hover:bg-orange-dark">
              <Plug className="size-4" /> Connect Swiggy
            </Link>
          )
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <MetricCard label="Event bookings" value={events.length} hint={`${pendingAck.length} need acknowledgement`} />
        <MetricCard label="Kitchen active" value={preparing.length} hint="Preparing or ready for pickup" icon={<ChefHat className="size-4" />} />
        <MetricCard label="Surplus claims" value={claims} hint="Discounted meals claimed by students" />
        <MetricCard label="Total billed" value={money(billed)} hint={`${money(received)} received · ${money(Math.max(0, billed - received))} due`} icon={<Wallet className="size-4" />} emphasis />
      </div>

      <Card>
        <CardHeader
          eyebrow="Action needed"
          title="Final counts waiting for you"
          description="The organiser has locked the count. Accept it so preparation can start, or flag that the kitchen cannot fulfil it."
          action={<Badge tone={pendingAck.length ? "warn" : "positive"} dot>{pendingAck.length ? `${pendingAck.length} waiting` : "All clear"}</Badge>}
        />
        {pendingAck.length === 0 ? (
          <EmptyState icon={<CalendarDays className="size-4" />} title="Nothing waiting for acknowledgement" description="New locked bookings appear here immediately." />
        ) : (
          <div className="divide-y divide-line">
            {pendingAck.map((e) => (
              <div key={e.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
                <div className="min-w-0">
                  <p className="text-[13px] font-semibold text-ink">{e.name}</p>
                  <p className="mt-1 text-[11.5px] text-muted">
                    {dateLabel(e.date)} · {e.mealName} · locked at <span className="num font-medium text-ink">{e.finalQuantity ?? e.guaranteedMeals} meals</span> · pickup {clock(e.collectionTime)}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Button size="sm" onClick={() => void ack(e.id, "accepted")}>Accept final count</Button>
                  <Button size="sm" variant="secondary" onClick={() => void ack(e.id, "cannot-fulfil")}>Cannot fulfil</Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {links.map((l) => {
          const Icon = l.icon;
          return (
            <Link key={l.href} href={l.href} className="rounded-[20px] border border-line bg-paper p-4 transition-colors hover:border-ink/25 hover:bg-sand/40">
              <div className="flex items-start justify-between gap-2">
                <span className="grid size-8 place-items-center rounded-[14px] border border-line bg-sand text-ink-600">
                  <Icon className="size-4" />
                </span>
                <ArrowRight className="size-4 text-muted" />
              </div>
              <p className="mt-3 text-[13px] font-semibold text-ink">{l.label}</p>
              <p className="mt-0.5 text-[11.5px] leading-relaxed text-muted">{l.desc}</p>
            </Link>
          );
        })}
      </div>

      <Card>
        <CardHeader title="Recent bookings" description="All events booked with your kitchen." action={<Link href="/restaurant/orders" className="text-[11.5px] font-medium text-orange">All bookings</Link>} />
        {events.length === 0 ? (
          <EmptyState icon={<CalendarDays className="size-4" />} title="No bookings yet" description="Organisers at your campus will see your kitchen when they create an event." />
        ) : (
          <div className="divide-y divide-line">
            {events.slice(0, 6).map((e) => (
              <div key={e.id} className="flex flex-wrap items-center justify-between gap-2 px-5 py-3">
                <div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <p className="text-[12.5px] font-semibold text-ink">{e.name}</p>
                    <EventStatusBadge status={e.status} />
                    <AckBadge ack={e.restaurantAck} />
                  </div>
                  <p className="mt-1 text-[11px] text-muted">{dateLabel(e.date)} · {e.mealName}</p>
                </div>
                <span className="num text-[12px] text-ink-600">{e.finalQuantity ?? e.guaranteedMeals} meals</span>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
