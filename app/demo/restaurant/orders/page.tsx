"use client";

import Link from "next/link";
import { CalendarDays, CheckCircle2, ChefHat, Clock, Store, XCircle } from "lucide-react";
import { useState } from "react";
import { Badge, Button, Card, EmptyState, Tabs } from "@/components/ui";
import { AckBadge, EventStatusBadge, PageHeader } from "@/components/shared";
import { computeFinance, eventStats } from "@/lib/engine";
import { useApp } from "@/lib/store";
import { clock, dateLabel, money } from "@/lib/utils";

export default function RestaurantOrdersPage() {
  const { state, acknowledge } = useApp();
  const restaurant = state.restaurants.find((r) => r.id === state.currentRestaurantId) ?? state.restaurants[0];
  const [tab, setTab] = useState<"all" | "incoming" | "in-production" | "done">("all");

  const rows = state.events
    .filter((e) => e.restaurantId === restaurant.id)
    .map((event) => {
      const stats = eventStats(event, state.checkIns);
      const finance = computeFinance(event, stats.lunch);
      const locked = event.status === "locked" || event.status === "completed";
      return { event, stats, finance, locked };
    })
    .filter((row) => {
      if (tab === "all") return true;
      if (tab === "incoming") return !row.locked || row.event.restaurantAck === "awaiting";
      if (tab === "in-production") return row.locked && row.event.restaurantAck === "accepted" && row.event.kitchenStatus !== "completed";
      return row.event.kitchenStatus === "completed";
    });

  const counts = {
    all: state.events.filter((e) => e.restaurantId === restaurant.id).length,
    incoming: state.events.filter((e) => e.restaurantId === restaurant.id && (e.restaurantAck === "awaiting" || e.status === "confirmed")).length,
    production: state.events.filter((e) => e.restaurantId === restaurant.id && e.restaurantAck === "accepted" && e.kitchenStatus !== "completed").length,
    done: state.events.filter((e) => e.restaurantId === restaurant.id && e.kitchenStatus === "completed").length,
  };

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow={`${restaurant.name} · event bookings`}
        title="Event bookings"
        description="Flexible commitments from campus organisers. The order becomes firm when the final quantity is locked."
        actions={
          <Link href="/demo/restaurant/kitchen">
            <Button variant="secondary" icon={<ChefHat className="size-4" />}>Kitchen queue</Button>
          </Link>
        }
      />

      <Tabs
        tabs={[
          { value: "all", label: "All bookings", count: counts.all },
          { value: "incoming", label: "Needs attention", count: counts.incoming },
          { value: "in-production", label: "In production", count: counts.production },
          { value: "done", label: "Completed", count: counts.done },
        ]}
        value={tab}
        onChange={(v) => setTab(v as typeof tab)}
        className="border-none"
      />

      {rows.length === 0 ? (
        <Card>
          <EmptyState
            icon={<CalendarDays className="size-4" />}
            title="No bookings in this view"
            description="Switch tabs to see other kitchen commitments."
          />
        </Card>
      ) : (
        <div className="space-y-3">
          {rows.map(({ event, stats, finance, locked }) => {
            const additional = Math.max(0, (event.finalQuantity ?? 0) - event.guaranteedMeals);
            const unused = Math.max(0, event.guaranteedMeals + event.flexibleCapacity - (event.finalQuantity ?? 0));
            return (
              <Card key={event.id} className={locked && event.restaurantAck === "awaiting" ? "border-orange/45" : undefined}>
                <div className="flex flex-col gap-4 p-4 sm:p-5 lg:flex-row lg:items-start">
                  <div className="min-w-0 flex-1">
                    <div className="mb-1.5 flex flex-wrap items-center gap-1.5">
                      <EventStatusBadge status={event.status} />
                      <AckBadge ack={event.restaurantAck} />
                      {locked && <Badge tone="neutral">{event.kitchenStatus}</Badge>}
                    </div>
                    <h3 className="font-display text-[15px] font-semibold">{event.name}</h3>
                    <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted">
                      <span className="inline-flex items-center gap-1"><CalendarDays className="size-3" /> {dateLabel(event.date)}</span>
                      <span className="inline-flex items-center gap-1"><Clock className="size-3" /> Lunch {clock(event.collectionTime)} · lock {clock(event.lockDeadline)}</span>
                      <span>{event.category} · {event.mealType}</span>
                    </p>
                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {event.menuItems.slice(0, 5).map((item) => (
                        <span key={item.name} className="rounded border border-line bg-sand/60 px-1.5 py-0.5 text-[10px] text-ink-600">
                          {item.name}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="grid shrink-0 grid-cols-2 gap-x-6 gap-y-2 sm:grid-cols-4 lg:w-[440px]">
                    <div>
                      <p className="label-xs">Guaranteed</p>
                      <p className="num mt-1 text-[16px] font-medium">{event.guaranteedMeals}</p>
                    </div>
                    <div>
                      <p className="label-xs">Reserved</p>
                      <p className="num mt-1 text-[16px] font-medium">{event.flexibleCapacity}</p>
                    </div>
                    <div>
                      <p className="label-xs">{locked ? "Final order" : "Live requests"}</p>
                      <p className="num mt-1 text-[16px] font-medium text-orange-dark">
                        {locked ? event.finalQuantity : stats.lunch}
                      </p>
                    </div>
                    <div>
                      <p className="label-xs">Food value</p>
                      <p className="num mt-1 text-[16px] font-medium">{money(finance.mealsBilled * event.mealPrice)}</p>
                    </div>
                  </div>
                </div>

                {locked && event.restaurantAck === "awaiting" && (
                  <div className="flex flex-col gap-3 border-t border-line bg-orange-tint/40 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-5">
                    <div>
                      <p className="text-[12px] font-semibold">Final order received</p>
                      <p className="text-[11.5px] text-ink-600">
                        {event.guaranteedMeals} guaranteed + {additional} additional ={" "}
                        <span className="num font-medium">{event.finalQuantity}</span> meals · {unused} unused slots
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <Button size="sm" icon={<CheckCircle2 className="size-3.5" />} onClick={() => acknowledge(event.id, "accepted")}>
                        Accept final quantity
                      </Button>
                      <Button size="sm" variant="secondary" icon={<XCircle className="size-3.5" />} onClick={() => acknowledge(event.id, "cannot-fulfil")}>
                        Cannot fulfil quantity
                      </Button>
                    </div>
                  </div>
                )}

                {locked && event.restaurantAck !== "awaiting" && (
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line bg-sand/50 px-4 py-2.5 sm:px-5">
                    <p className="text-[11px] text-muted">
                      {event.restaurantAck === "accepted"
                        ? `Accepted · ${event.finalQuantity} meals · ${unused} unused slots available to release`
                        : "Quantity flagged as not fulfil-able. Organiser notified."}
                    </p>
                    <div className="flex gap-2">
                      {event.restaurantAck === "cannot-fulfil" && (
                        <Button size="sm" variant="secondary" onClick={() => acknowledge(event.id, "accepted")}>
                          Accept anyway
                        </Button>
                      )}
                      {event.restaurantAck === "accepted" && (
                        <Link href="/demo/restaurant/capacity">
                          <Button size="sm" variant="secondary" icon={<Store className="size-3.5" />}>Release capacity</Button>
                        </Link>
                      )}
                    </div>
                  </div>
                )}

                {!locked && (
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line bg-sand/50 px-4 py-2.5 sm:px-5">
                    <p className="text-[11px] text-muted">
                      {stats.checkedIn} of {stats.confirmed} confirmed attendees checked in · {stats.lunch} meal requests
                      so far. Order not locked yet.
                    </p>
                    <Link href="/demo/restaurant/kitchen">
                      <Button size="sm" variant="ghost">View kitchen plan</Button>
                    </Link>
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
