"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { CheckCircle2, Info, Plus, Store, Ticket, XCircle } from "lucide-react";
import { Badge, Button, Card, EmptyState, Progress, Tabs } from "@/components/ui";
import { MetricCard, OfferStatusBadge, PageHeader, TokenBadge } from "@/components/shared";
import { useApp } from "@/lib/store";
import { clock, countdown, money, pct, timeOfDay } from "@/lib/utils";

export default function RestaurantOffersPage() {
  const { state, setOfferStatus } = useApp();
  const restaurant = state.restaurants.find((r) => r.id === state.currentRestaurantId) ?? state.restaurants[0];
  const [tab, setTab] = useState<"all" | "pending" | "live" | "closed">("all");
  const [now, setNow] = useState<number | null>(null);

  useEffect(() => {
    setNow(Date.now());
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const myOffers = state.offers
    .filter((o) => o.restaurantId === restaurant.id)
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  const counts = {
    all: myOffers.length,
    pending: myOffers.filter((o) => o.status === "pending").length,
    live: myOffers.filter((o) => o.status === "live").length,
    closed: myOffers.filter((o) => ["declined", "expired", "sold-out"].includes(o.status)).length,
  };

  const filtered = myOffers.filter((o) => {
    if (tab === "all") return true;
    if (tab === "pending") return o.status === "pending";
    if (tab === "live") return o.status === "live";
    return ["declined", "expired", "sold-out"].includes(o.status);
  });

  const soldCount = myOffers.reduce((sum, o) => sum + (o.slots - o.slotsRemaining), 0);
  const soldRevenue = myOffers.reduce((sum, o) => sum + (o.slots - o.slotsRemaining) * o.price, 0);
  const releasedSlots = myOffers.filter((o) => o.status !== "declined").reduce((sum, o) => sum + o.slots, 0);

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow={`${restaurant.name} · campus offers`}
        title="Surplus meal offers"
        description="Approve or decline released capacity. Every approved offer is visible to students until it sells out or expires."
        actions={
          <Link href="/demo/restaurant/capacity">
            <Button icon={<Plus className="size-4" />}>Release capacity</Button>
          </Link>
        }
      />

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <MetricCard label="Offers staged" value={myOffers.length} hint={`${counts.pending} need approval`} />
        <MetricCard label="Slots released" value={releasedSlots} hint="excludes declined offers" />
        <MetricCard label="Discounted meals sold" value={soldCount} hint="purchases by campus students" emphasis />
        <MetricCard label="Surplus revenue" value={money(soldRevenue)} hint="paid by students, not the organiser" />
      </div>

      <Tabs
        tabs={[
          { value: "all", label: "All offers", count: counts.all },
          { value: "pending", label: "Needs approval", count: counts.pending },
          { value: "live", label: "Live", count: counts.live },
          { value: "closed", label: "Closed", count: counts.closed },
        ]}
        value={tab}
        onChange={(v) => setTab(v as typeof tab)}
        className="border-none"
      />

      {filtered.length === 0 ? (
        <Card>
          <EmptyState
            icon={<Store className="size-4" />}
            title={tab === "pending" ? "No offers waiting for approval" : "No offers here"}
            description="Release unused capacity from a locked event to create a discounted campus offer."
            action={
              <Link href="/demo/restaurant/capacity">
                <Button size="sm" variant="secondary">Open capacity release</Button>
              </Link>
            }
          />
        </Card>
      ) : (
        <div className="space-y-3">
          {filtered.map((offer) => {
            const event = state.events.find((e) => e.id === offer.eventId);
            const purchases = state.orders.filter((o) => o.offerId === offer.id);
            const sold = offer.slots - offer.slotsRemaining;
            const expired = offer.status === "live" && now !== null && new Date(offer.expiresAt).getTime() <= now;
            return (
              <Card key={offer.id} className={offer.status === "pending" ? "border-warn/35" : undefined}>
                <div className="flex flex-col gap-4 p-4 sm:p-5 lg:flex-row">
                  <div className="flex min-w-0 flex-1 gap-3.5">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={offer.image} alt={offer.title} className="hidden size-[86px] shrink-0 rounded-[8px] border border-line object-cover sm:block" />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <OfferStatusBadge status={expired ? "expired" : offer.status} />
                        <Badge tone="outline">{offer.mealType}</Badge>
                        {offer.releasedFromCapacity && <Badge tone="neutral">From unused capacity</Badge>}
                      </div>
                      <h3 className="mt-1.5 font-display text-[15px] font-semibold">{offer.title}</h3>
                      <p className="mt-0.5 text-[11px] text-muted">
                        {event?.name} · {offer.slots} slots released
                      </p>
                      <div className="mt-2.5 flex flex-wrap items-baseline gap-x-3 gap-y-1 text-[11.5px]">
                        <span className="num font-medium text-orange-dark">{money(offer.price)}</span>
                        <span className="num text-[11px] text-muted line-through">{money(offer.originalPrice)}</span>
                        <span className="text-muted">
                          Pickup {clock(offer.pickupStart)}–{clock(offer.pickupEnd)}
                        </span>
                        <span className="num text-muted">
                          {now === null ? "…" : countdown(offer.expiresAt, now)}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="w-full shrink-0 lg:w-[300px]">
                    <div className="mb-1 flex items-center justify-between text-[10.5px] text-muted">
                      <span>Slots sold</span>
                      <span className="num font-medium text-ink">{sold} / {offer.slots}</span>
                    </div>
                    <Progress value={pct(sold, offer.slots)} tone={offer.status === "live" ? "orange" : "ink"} height={5} />
                    <div className="mt-1.5 flex items-center justify-between text-[10.5px] text-muted">
                      <span>{offer.slotsRemaining} remaining</span>
                      <span className="num">{money(sold * offer.price)} earned</span>
                    </div>

                    <div className="mt-3 flex flex-wrap gap-2">
                      {offer.status === "pending" ? (
                        <>
                          <Button size="sm" className="flex-1" icon={<CheckCircle2 className="size-3.5" />} onClick={() => setOfferStatus(offer.id, "live")}>
                            Approve &amp; publish
                          </Button>
                          <Button size="sm" variant="secondary" icon={<XCircle className="size-3.5" />} onClick={() => setOfferStatus(offer.id, "declined")}>
                            Decline
                          </Button>
                        </>
                      ) : offer.status === "live" ? (
                        <Link href="/demo/restaurant/pickups" className="w-full">
                          <Button size="sm" variant="secondary" className="w-full" icon={<Ticket className="size-3.5" />}>
                            Manage pickups
                          </Button>
                        </Link>
                      ) : (
                        <p className="text-[10.5px] leading-relaxed text-muted">
                          {offer.status === "declined"
                            ? "Declined as not commercially viable. No slots published."
                            : offer.status === "sold-out"
                              ? "All slots sold. Each purchase is in the kitchen queue."
                              : "Offer expired. Unsold slots are no longer available."}
                        </p>
                      )}
                    </div>
                  </div>
                </div>

                {offer.status === "pending" && (
                  <div className="flex items-start gap-2 border-t border-line bg-warn-tint/40 px-4 py-2.5 sm:px-5">
                    <Info className="mt-0.5 size-3.5 shrink-0 text-warn" />
                    <p className="text-[11px] leading-relaxed text-ink-600">
                      This offer is <span className="font-semibold">not visible to students</span>. {offer.slots} slots at{" "}
                      {money(offer.price)} would earn up to {money(offer.slots * offer.price)}. Approve to publish, or
                      decline if the margin does not work.
                    </p>
                  </div>
                )}

                {purchases.length > 0 && (
                  <div className="border-t border-line px-4 py-3 sm:px-5">
                    <p className="label-xs mb-2">Student purchases ({purchases.length})</p>
                    <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                      {purchases.map((order) => {
                        const student = state.students.find((s) => s.id === order.studentId);
                        return (
                          <div key={order.id} className="flex items-center justify-between gap-2 rounded-md border border-line bg-sand/45 px-2.5 py-1.5">
                            <div className="min-w-0">
                              <p className="truncate text-[11.5px] font-medium">{student?.name}</p>
                              <p className="num text-[10px] text-muted">
                                {order.token} · {money(order.amount)} · {timeOfDay(order.createdAt)}
                              </p>
                            </div>
                            <TokenBadge status={order.status} />
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
