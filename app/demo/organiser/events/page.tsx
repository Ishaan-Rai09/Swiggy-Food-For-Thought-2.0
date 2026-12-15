"use client";

import Link from "next/link";
import { ArrowRight, CalendarDays, Lock, Plus, Search } from "lucide-react";
import { useMemo, useState } from "react";
import { Badge, Button, Card, EmptyState, Input, Tabs } from "@/components/ui";
import { AckBadge, EventStatusBadge, PageHeader } from "@/components/shared";
import { computeFinance, eventStats } from "@/lib/engine";
import { useApp } from "@/lib/store";
import { clock, dateLabel, money } from "@/lib/utils";

type Filter = "all" | "live" | "locked" | "completed";

export default function EventsPage() {
  const { state } = useApp();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");

  const rows = useMemo(() => {
    return state.events
      .map((event) => {
        const stats = eventStats(event, state.checkIns);
        const finance = computeFinance(event, stats.lunch);
        const restaurant = state.restaurants.find((r) => r.id === event.restaurantId);
        return { event, stats, finance, restaurant };
      })
      .filter((row) => {
        const q = query.trim().toLowerCase();
        const matchesQuery =
          !q ||
          row.event.name.toLowerCase().includes(q) ||
          row.event.campus.toLowerCase().includes(q) ||
          (row.restaurant?.name.toLowerCase().includes(q) ?? false);
        const matchesFilter =
          filter === "all" ||
          (filter === "live" && row.event.status === "confirmed") ||
          (filter === "locked" && row.event.status === "locked") ||
          (filter === "completed" && row.event.status === "completed");
        return matchesQuery && matchesFilter;
      });
  }, [state.events, state.checkIns, state.restaurants, query, filter]);

  const counts = {
    all: state.events.length,
    live: state.events.filter((e) => e.status === "confirmed").length,
    locked: state.events.filter((e) => e.status === "locked").length,
    completed: state.events.filter((e) => e.status === "completed").length,
  };

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Event portfolio"
        title="My events"
        description="Every food booking, its live demand and the locked kitchen quantity."
        actions={
          <Link href="/demo/organiser/events/new">
            <Button icon={<Plus className="size-4" />}>Create event</Button>
          </Link>
        }
      />

      <Card>
        <div className="flex flex-col gap-3 border-b border-line p-4 sm:flex-row sm:items-center sm:justify-between">
          <Tabs
            tabs={[
              { value: "all", label: "All events", count: counts.all },
              { value: "live", label: "Live", count: counts.live },
              { value: "locked", label: "Locked", count: counts.locked },
              { value: "completed", label: "Completed", count: counts.completed },
            ]}
            value={filter}
            onChange={(v) => setFilter(v as Filter)}
            className="border-none"
          />
          <div className="relative w-full sm:w-[280px]">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-muted" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search events, campus or partner"
              className="h-9 pl-8 text-[12.5px]"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[860px] text-left">
            <thead>
              <tr className="border-b border-line bg-sand/60 text-[10px] uppercase tracking-[0.08em] text-muted">
                <th className="px-4 py-2.5 font-semibold">Event</th>
                <th className="px-4 py-2.5 font-semibold">Date & lunch</th>
                <th className="px-4 py-2.5 font-semibold text-right">Registered</th>
                <th className="px-4 py-2.5 font-semibold text-right">Commitment</th>
                <th className="px-4 py-2.5 font-semibold text-right">Final qty</th>
                <th className="px-4 py-2.5 font-semibold text-right">Saving</th>
                <th className="px-4 py-2.5 font-semibold">Status</th>
                <th className="px-4 py-2.5" />
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {rows.map(({ event, stats, finance, restaurant }) => (
                <tr key={event.id} className="group hover:bg-sand/40">
                  <td className="px-4 py-3">
                    <Link href={`/demo/organiser/events/${event.id}`} className="block">
                      <p className="text-[12.5px] font-semibold text-ink group-hover:text-orange-dark">{event.name}</p>
                      <p className="mt-0.5 text-[10.5px] text-muted">
                        {event.campus.split(",")[0]} · {restaurant?.name}
                      </p>
                    </Link>
                  </td>
                  <td className="px-4 py-3">
                    <p className="num text-[11.5px] text-ink">{dateLabel(event.date)}</p>
                    <p className="text-[10.5px] text-muted">Lunch {clock(event.collectionTime)}</p>
                  </td>
                  <td className="num px-4 py-3 text-right text-[12px]">
                    {stats.registered}
                    <span className="block text-[10px] text-muted">{stats.confirmed} confirmed</span>
                  </td>
                  <td className="num px-4 py-3 text-right text-[12px]">
                    {event.guaranteedMeals}
                    <span className="block text-[10px] text-muted">+{event.flexibleCapacity} flexible</span>
                  </td>
                  <td className="num px-4 py-3 text-right text-[12px]">
                    {event.finalQuantity ?? "—"}
                    <span className="block text-[10px] text-muted">
                      {event.finalQuantity ? `${stats.lunch} requests` : `${finance.mealsBilled} billed now`}
                    </span>
                  </td>
                  <td className={`num px-4 py-3 text-right text-[12px] font-medium ${finance.savings > 0 ? "text-positive" : "text-muted"}`}>
                    {money(finance.savings)}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex flex-col items-start gap-1">
                      <EventStatusBadge status={event.status} />
                      <AckBadge ack={event.restaurantAck} />
                    </div>
                  </td>
                  <td className="px-4 py-3 text-right">
                    {event.status === "confirmed" ? (
                      <Link href={`/demo/organiser/events/${event.id}?lock=1`}>
                        <Button size="sm" variant="secondary" icon={<Lock className="size-3.5" />}>
                          Lock
                        </Button>
                      </Link>
                    ) : (
                      <Link href={`/demo/organiser/events/${event.id}`}>
                        <Button size="sm" variant="ghost" icon={<ArrowRight className="size-3.5" />}>
                          Open
                        </Button>
                      </Link>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {rows.length === 0 && (
          <EmptyState
            icon={<Search className="size-4" />}
            title="No events match this filter"
            description="Try a different search term, or create a new flexible booking."
            action={
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  setQuery("");
                  setFilter("all");
                }}
              >
                Clear filters
              </Button>
            }
          />
        )}

        <div className="flex items-center justify-between border-t border-line px-4 py-2.5">
          <p className="text-[10.5px] text-muted">
            {rows.length} of {state.events.length} events · values update from the shared demo state
          </p>
          <Badge tone="neutral">Term · Spring 2026</Badge>
        </div>
      </Card>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {[
          { l: "Flexible bookings this term", v: state.events.filter((e) => e.guaranteedMeals > 0).length, s: "all events use guaranteed + flexible" },
          { l: "Meals locked with kitchens", v: state.events.reduce((s, e) => s + (e.finalQuantity ?? 0), 0), s: "confirmed quantities" },
          { l: "Saved across events", v: money(state.events.reduce((sum, e) => sum + computeFinance(e, 0).savings, 0)), s: "vs fixed upfront orders" },
        ].map((item) => (
          <div key={item.l} className="rounded-[10px] border border-line bg-paper px-4 py-3">
            <p className="label-xs">{item.l}</p>
            <p className="num mt-1.5 text-[18px] font-medium">{item.v}</p>
            <p className="mt-0.5 text-[10.5px] text-muted">{item.s}</p>
          </div>
        ))}
      </div>

      <p className="flex items-center gap-1.5 text-[10.5px] text-muted">
        <CalendarDays className="size-3" /> Event dates are seeded around today so the demo always shows a live event.
      </p>
    </div>
  );
}
