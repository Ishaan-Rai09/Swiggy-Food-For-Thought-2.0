"use client";

import Link from "next/link";
import { ArrowRight, CalendarDays, CheckCircle2, ChefHat, Clock, Lock, UtensilsCrossed } from "lucide-react";
import { useState } from "react";
import { Badge, Button, Card, EmptyState, Tabs } from "@/components/ui";
import { AckBadge, EventStatusBadge, MetricCard, PageHeader } from "@/components/shared";
import { computeFinance, eventStats } from "@/lib/engine";
import { useApp } from "@/lib/store";
import { pct, money, clock, dateLabel } from "@/lib/utils";

export default function FoodBookingsPage() {
  const { state } = useApp();
  const [tab, setTab] = useState<"all" | "open" | "locked">("all");

  const rows = state.events
    .map((event) => {
      const stats = eventStats(event, state.checkIns);
      const finance = computeFinance(event, stats.lunch);
      const restaurant = state.restaurants.find((r) => r.id === event.restaurantId);
      const isLocked = event.status === "locked" || event.status === "completed";
      return { event, stats, finance, restaurant, isLocked };
    })
    .filter((row) => tab === "all" || (tab === "open" ? !row.isLocked : row.isLocked));

  const totalCommitted = state.events.reduce((sum, e) => sum + e.guaranteedMeals * e.mealPrice + e.reservationFee, 0);
  const totalLocked = state.events.reduce((sum, e) => sum + (e.finalQuantity ?? 0), 0);
  const totalSavings = state.events.reduce((sum, e) => {
    const lunch = state.checkIns.filter((c) => c.eventId === e.id && c.meal === "collect").length;
    return sum + computeFinance(e, lunch).savings;
  }, 0);

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Food bookings"
        title="Committed meals and kitchen orders"
        description="Each booking starts as a guarantee plus reserved capacity. It becomes a firm order only after you lock the final quantity."
        actions={
          <Link href="/demo/organiser/events/new">
            <Button icon={<UtensilsCrossed className="size-4" />}>New booking</Button>
          </Link>
        }
      />

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <MetricCard label="Initial commitments" value={money(totalCommitted)} hint="Guarantees + reservation fees across events" />
        <MetricCard label="Final meals locked" value={totalLocked} hint="Confirmed with kitchens" />
        <MetricCard label="Saved vs fixed orders" value={money(totalSavings)} hint="Live from current meal requests" emphasis />
      </div>

      <div className="flex items-center justify-between gap-3">
        <Tabs
          tabs={[
            { value: "all", label: "All bookings", count: state.events.length },
            { value: "open", label: "Awaiting lock", count: state.events.filter((e) => e.status === "confirmed").length },
            { value: "locked", label: "Locked orders", count: state.events.filter((e) => e.status !== "confirmed").length },
          ]}
          value={tab}
          onChange={(v) => setTab(v as "all" | "open" | "locked")}
          className="border-none"
        />
      </div>

      {rows.length === 0 ? (
        <Card>
          <EmptyState
            icon={<UtensilsCrossed className="size-4" />}
            title="No bookings in this view"
            description="Switch tabs or create a new flexible booking."
          />
        </Card>
      ) : (
        <div className="space-y-3">
          {rows.map(({ event, stats, finance, restaurant, isLocked }) => (
            <Card key={event.id} className="overflow-hidden">
              <div className="flex flex-col gap-4 p-4 sm:p-5 lg:flex-row lg:items-center">
                <div className="min-w-0 flex-1">
                  <div className="mb-1.5 flex flex-wrap items-center gap-1.5">
                    <EventStatusBadge status={event.status} />
                    <AckBadge ack={event.restaurantAck} />
                    {event.deadlineMissed && <Badge tone="danger" dot>Deadline missed</Badge>}
                  </div>
                  <Link href={`/demo/organiser/events/${event.id}`} className="group inline-flex items-center gap-1.5">
                    <h3 className="font-display text-[15px] font-semibold text-ink group-hover:text-orange-dark">
                      {event.name}
                    </h3>
                    <ArrowRight className="size-3.5 text-muted transition-transform group-hover:translate-x-0.5" />
                  </Link>
                  <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted">
                    <span className="inline-flex items-center gap-1"><CalendarDays className="size-3" /> {dateLabel(event.date)}</span>
                    <span className="inline-flex items-center gap-1"><ChefHat className="size-3" /> {restaurant?.name}</span>
                    <span className="inline-flex items-center gap-1"><Clock className="size-3" /> Lunch {clock(event.collectionTime)} · lock by {clock(event.lockDeadline)}</span>
                  </p>
                </div>

                <div className="grid shrink-0 grid-cols-2 gap-x-6 gap-y-2 sm:grid-cols-4 lg:w-[430px]">
                  <div>
                    <p className="label-xs">Guaranteed</p>
                    <p className="num mt-1 text-[15px] font-medium">{event.guaranteedMeals}</p>
                  </div>
                  <div>
                    <p className="label-xs">Flexible</p>
                    <p className="num mt-1 text-[15px] font-medium">{event.flexibleCapacity}</p>
                  </div>
                  <div>
                    <p className="label-xs">{isLocked ? "Final locked" : "Requests"}</p>
                    <p className="num mt-1 text-[15px] font-medium">{isLocked ? event.finalQuantity : stats.lunch}</p>
                  </div>
                  <div>
                    <p className="label-xs">{isLocked ? "Saving" : "Projected saving"}</p>
                    <p className={`num mt-1 text-[15px] font-medium ${finance.savings > 0 ? "text-positive" : "text-ink"}`}>
                      {money(finance.savings)}
                    </p>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-2 lg:flex-col lg:items-stretch">
                  <Link href={`/demo/organiser/events/${event.id}${isLocked ? "" : "?lock=1"}`}>
                    <Button size="sm" variant={isLocked ? "secondary" : "primary"} icon={isLocked ? <CheckCircle2 className="size-3.5" /> : <Lock className="size-3.5" />}>
                      {isLocked ? "View order" : "Lock quantity"}
                    </Button>
                  </Link>
                  <Link href="/demo/organiser/check-in">
                    <Button size="sm" variant="ghost">Check-in desk</Button>
                  </Link>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line bg-sand/45 px-4 py-2.5 text-[10.5px] text-muted sm:px-5">
                <span>
                  Bill now <span className="num font-medium text-ink">{money(finance.finalBill)}</span> · fixed order would be{" "}
                  <span className="num line-through">{money(finance.traditionalTotal)}</span>
                </span>
                <span>
                  {isLocked
                    ? `Locked at ${event.finalQuantity} · ${Math.max(0, event.guaranteedMeals + event.flexibleCapacity - (event.finalQuantity ?? 0))} unused slots`
                    : `${stats.checkedIn}/${stats.confirmed} checked in · ${pct(stats.lunch, event.guaranteedMeals + event.flexibleCapacity)}% of capacity requested`}
                </span>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
