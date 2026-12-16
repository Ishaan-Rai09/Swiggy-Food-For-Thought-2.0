"use client";

import Link from "next/link";
import { ArrowRight, Ticket } from "lucide-react";
import { Badge, Card, CardHeader, EmptyState } from "@/components/real/ui";
import { PageHeader } from "@/components/real/shared";
import { useReal } from "@/lib/real/store";
import { dateLabel, money } from "@/lib/utils";

export default function StudentOrdersPage() {
  const { state, loading } = useReal();
  if (loading || !state) return <div className="py-20 text-center text-[12.5px] text-muted">Loading your meals…</div>;

  const userId = state.meta.user.id;
  const tickets = state.tickets.filter((t) => t.studentId === userId).sort((a, b) => new Date(b.issuedAt).getTime() - new Date(a.issuedAt).getTime());

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="My meals"
        title="Meal tokens"
        description="Event meals and independently purchased surplus meals each create one token. Show it at the kitchen counter. A token works only once."
      />

      <Card>
        <CardHeader title={`${tickets.length} token${tickets.length === 1 ? "" : "s"}`} description="Event meals (included with your registration) and student-purchased surplus meals are clearly labelled." />
        {tickets.length === 0 ? (
          <EmptyState
            icon={<Ticket className="size-4" />}
            title="No meal tokens yet"
            description="Check in for an event and request a meal, or buy a discounted surplus meal, to get a token."
            action={
              <Link href="/student" className="inline-flex h-10 items-center gap-1.5 rounded-full border border-orange bg-orange px-3.5 text-[13px] font-medium text-white hover:bg-orange-dark">
                Back to events <ArrowRight className="size-4" />
              </Link>
            }
          />
        ) : (
          <div className="divide-y divide-line">
            {tickets.map((t) => {
              const event = state.events.find((e) => e.id === t.eventId);
              const order = state.orders.find((o) => o.token === t.token);
              return (
                <Link key={t.id} href={`/student/ticket/${t.id}`} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 transition-colors hover:bg-sand/50">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p className="truncate text-[13px] font-semibold text-ink">{event?.name ?? "Event meal"}</p>
                      <Badge tone={t.source === "offer" ? "orange" : "ink"}>{t.source === "offer" ? "Surplus meal" : "Event meal"}</Badge>
                      <Badge tone={t.status === "redeemed" ? "neutral" : "positive"} dot>{t.status === "redeemed" ? "Collected" : "Valid"}</Badge>
                    </div>
                    <p className="num mt-1 text-[11.5px] text-muted">
                      Token {t.token}
                      {event ? ` · ${dateLabel(event.date)}` : ""}
                      {order ? ` · ${money(order.amount)} paid by you (separate from event invoice)` : " · included with event registration"}
                    </p>
                  </div>
                  <ArrowRight className="size-4 text-muted" />
                </Link>
              );
            })}
          </div>
        )}
      </Card>
    </div>
  );
}
