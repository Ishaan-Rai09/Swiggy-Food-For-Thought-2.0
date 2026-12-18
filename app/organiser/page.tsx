"use client";

import Link from "next/link";
import { ArrowRight, CalendarDays, Plus, ScanLine, TrendingDown, UtensilsCrossed } from "lucide-react";
import { Badge, Card, CardHeader, EmptyState } from "@/components/real/ui";
import { EventStatusBadge, MetricCard, PageHeader } from "@/components/real/shared";
import { useReal } from "@/lib/real/store";
import { dateLabel, money, plural, todayISO } from "@/lib/utils";
import { eventStats } from "@/lib/engine";
import { paidTotal, realFinance, studentPurchases } from "@/lib/real/finance";

export default function OrganiserHome() {
  const { state, loading, error } = useReal();
  if (loading || !state) {
    return <div className="py-20 text-center text-[12.5px] text-muted">{error ?? "Loading your workspace…"}</div>;
  }

  const events = state.events;
  const active = events.filter((e) => e.status !== "completed");
  const locked = events.filter((e) => e.status === "locked" || e.status === "completed");
  const totalMeals = locked.reduce((sum, e) => sum + (e.finalQuantity ?? e.guaranteedMeals), 0);
  const totalPurchases = events.reduce((sum, e) => sum + studentPurchases(e.id, state.orders).count, 0);
  const totalSavings = events.reduce((sum, e) => {
    const stats = eventStats(e, state.checkIns);
    const fin = realFinance(e, stats.lunch);
    return sum + (fin.isLocked ? fin.savings : 0);
  }, 0);
  const totalPaid = events.reduce((sum, e) => sum + paidTotal(e.id, state.payments), 0);
  const today = todayISO();

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={state.meta.user.campus || state.campus}
        title="Organiser overview"
        description="Connect Swiggy directly, run bookings and check-ins, lock the final count, release unused capacity and track your event bill."
        actions={
          <>
            <Link
              href="/organiser/events/new"
              className="inline-flex h-10 items-center gap-1.5 rounded-full border border-orange bg-orange px-3.5 text-[13px] font-medium text-white hover:bg-orange-dark"
            >
              <Plus className="size-4" /> Create event
            </Link>
            <Link
              href="/organiser/check-in"
              className="inline-flex h-10 items-center gap-1.5 rounded-full border border-line-strong bg-paper px-3.5 text-[13px] font-medium text-ink hover:bg-sand"
            >
              <ScanLine className="size-4" /> Live check-in
            </Link>
          </>
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <MetricCard label="Events" value={events.length} hint={`${active.length} open · ${locked.length} locked`} icon={<CalendarDays className="size-4" />} />
        <MetricCard label="Meals locked" value={totalMeals} hint="Final quantities for your events" icon={<UtensilsCrossed className="size-4" />} />
        <MetricCard label="Student purchases" value={totalPurchases} hint="Paid separately by students — never on your bill" />
        <MetricCard
          label="Paid so far"
          value={money(totalPaid)}
          hint={totalSavings >= 0 ? `${money(totalSavings)} saved vs fixed booking` : `${money(Math.abs(totalSavings))} above fixed booking`}
          icon={<TrendingDown className="size-4" />}
          emphasis
        />
      </div>

      <Card>
        <CardHeader
          title="Your events"
          description="Every event below stays in your workspace. Open one to accept its booking, lock its count, check payments or see student purchases."
          action={
            <Link href="/organiser/events" className="inline-flex items-center gap-1 text-[11.5px] font-medium text-orange hover:text-orange-dark">
              All events <ArrowRight className="size-3.5" />
            </Link>
          }
        />
        {events.length === 0 ? (
          <EmptyState
            icon={<CalendarDays className="size-4" />}
            title="No events yet"
            description="Connect Swiggy, import a real restaurant menu, create your first event and confirm the booking to open registration."
            action={
              <Link
                href="/organiser/events/new"
                className="inline-flex h-10 items-center gap-1.5 rounded-full border border-orange bg-orange px-3.5 text-[13px] font-medium text-white hover:bg-orange-dark"
              >
                <Plus className="size-4" /> Create event
              </Link>
            }
          />
        ) : (
          <div className="divide-y divide-line">
            {events.slice(0, 8).map((event) => {
              const stats = eventStats(event, state.checkIns);
              const restaurant = state.restaurants.find((r) => r.id === event.restaurantId);
              return (
                <Link
                  key={event.id}
                  href={`/organiser/events/${event.id}`}
                  className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 transition-colors hover:bg-sand/50"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p className="truncate text-[13px] font-semibold text-ink">{event.name}</p>
                      {event.date === today && <Badge tone="orange" dot>Today</Badge>}
                      <EventStatusBadge status={event.status} />
                    </div>
                    <p className="mt-1 text-[11.5px] text-muted">
                      {dateLabel(event.date)} · {restaurant?.name ?? "Kitchen"} · {stats.registered} registered · {plural(stats.lunch, "lunch request")}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="num text-[12px] text-ink-600">{plural(event.finalQuantity ?? event.guaranteedMeals, "meal")}</span>
                    <ArrowRight className="size-4 text-muted" />
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </Card>
    </div>
  );
}
