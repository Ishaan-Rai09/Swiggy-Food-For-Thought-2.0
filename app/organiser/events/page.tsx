"use client";

import Link from "next/link";
import { ArrowRight, CalendarDays, Plus } from "lucide-react";
import { Card, CardHeader, EmptyState } from "@/components/real/ui";
import { EventStatusBadge, PageHeader } from "@/components/real/shared";
import { useReal } from "@/lib/real/store";
import { eventStats } from "@/lib/engine";
import { dateLabel, money, plural } from "@/lib/utils";

export default function OrganiserEventsPage() {
  const { state, loading } = useReal();
  if (loading || !state) return <div className="py-20 text-center text-[12.5px] text-muted">Loading events…</div>;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="My events"
        title="Events you organise"
        description="Open an event to see registrations, meal requests, the final count, acknowledgement and payments."
        actions={
          <Link
            href="/organiser/events/new"
            className="inline-flex h-10 items-center gap-1.5 rounded-full border border-orange bg-orange px-3.5 text-[13px] font-medium text-white hover:bg-orange-dark"
          >
            <Plus className="size-4" /> Create event
          </Link>
        }
      />

      <Card>
        <CardHeader title={`${state.events.length} event${state.events.length === 1 ? "" : "s"}`} />
        {state.events.length === 0 ? (
          <EmptyState
            icon={<CalendarDays className="size-4" />}
            title="No events yet"
            description="Start with an event name, a date, a kitchen imported from Swiggy and a meal plan."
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
            {state.events.map((event) => {
              const stats = eventStats(event, state.checkIns);
              const restaurant = state.restaurants.find((r) => r.id === event.restaurantId);
              const purchases = state.orders.filter((o) => o.eventId === event.id && !["pending", "cancelled", "refunded"].includes(o.status)).length;
              return (
                <Link
                  key={event.id}
                  href={`/organiser/events/${event.id}`}
                  className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 transition-colors hover:bg-sand/50"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p className="text-[13px] font-semibold text-ink">{event.name}</p>
                      <EventStatusBadge status={event.status} />
                    </div>
                    <p className="mt-1 text-[11.5px] text-muted">
                      {dateLabel(event.date)} · {event.category} · {restaurant?.name ?? "Kitchen"}
                    </p>
                    <p className="num mt-1.5 text-[11px] text-ink-600">
                      {stats.registered} registered · {stats.confirmed} confirmed · {stats.checkedIn} checked in · {plural(stats.lunch, "meal request")} · {plural(purchases, "student purchase")}
                    </p>
                  </div>
                  <div className="flex items-center gap-4">
                    <div className="text-right">
                      <p className="num text-[13px] font-medium text-ink">{plural(event.finalQuantity ?? event.guaranteedMeals, "meal")}</p>
                      <p className="text-[10.5px] text-muted">{money(event.mealPrice)} per meal</p>
                    </div>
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
