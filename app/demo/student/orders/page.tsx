"use client";

import Link from "next/link";
import { ArrowRight, Clock, QrCode, Ticket, UtensilsCrossed } from "lucide-react";
import { useState } from "react";
import { Badge, Button, Card, EmptyState, Tabs } from "@/components/ui";
import { MetricCard, PageHeader, TokenBadge } from "@/components/shared";
import { useApp, useCurrentStudent } from "@/lib/store";
import type { MealTicket as TicketType, Order } from "@/lib/types";
import { clock, money, shortDate, timeOfDay } from "@/lib/utils";

type OrderRow =
  | { kind: "event"; ticket: TicketType; sortAt: string }
  | { kind: "offer"; ticket: TicketType; order: Order; sortAt: string };

export default function StudentOrdersPage() {
  const { state } = useApp();
  const student = useCurrentStudent();
  const [tab, setTab] = useState<"all" | "event" | "offer">("all");

  const rows: OrderRow[] = state.tickets
    .filter((t) => t.studentId === student.id)
    .map<OrderRow | null>((ticket) => {
      if (ticket.source === "event") return { kind: "event", ticket, sortAt: ticket.issuedAt };
      const order = state.orders.find((o) => o.token === ticket.token);
      return order ? { kind: "offer", ticket, order, sortAt: ticket.issuedAt } : null;
    })
    .filter((r): r is OrderRow => Boolean(r))
    .sort((a, b) => new Date(b.sortAt).getTime() - new Date(a.sortAt).getTime());

  const filtered = rows.filter((row) => tab === "all" || row.kind === tab);
  const offerSpend = rows
    .filter((r): r is Extract<OrderRow, { kind: "offer" }> => r.kind === "offer")
    .reduce((sum, r) => sum + r.order.amount, 0);
  const valid = rows.filter((r) => r.ticket.status === "valid").length;
  const collected = rows.filter((r) => r.ticket.status === "redeemed").length;

  return (
    <div className="mx-auto max-w-2xl space-y-5 lg:max-w-none">
      <PageHeader
        eyebrow={`${student.name} · ${student.rollNo}`}
        title="My orders"
        description="Event meal tokens and discounted campus purchases, all in one place."
        actions={
          <Link href="/demo/student/offers">
            <Button icon={<UtensilsCrossed className="size-4" />} size="sm">Browse offers</Button>
          </Link>
        }
      />

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <MetricCard label="Active tokens" value={valid} hint="Ready to redeem at the counter" />
        <MetricCard label="Collected meals" value={collected} hint="Redeemed so far" />
        <MetricCard label="Spent on offers" value={money(offerSpend)} hint="Simulated payments only" />
      </div>

      <Tabs
        tabs={[
          { value: "all", label: "All tokens", count: rows.length },
          { value: "event", label: "Event meals", count: rows.filter((r) => r.kind === "event").length },
          { value: "offer", label: "Surplus offers", count: rows.filter((r) => r.kind === "offer").length },
        ]}
        value={tab}
        onChange={(v) => setTab(v as "all" | "event" | "offer")}
        className="border-none"
      />

      {filtered.length === 0 ? (
        <Card>
          <EmptyState
            icon={<Ticket className="size-4" />}
            title="No tokens yet"
            description="Check in for lunch at a campus event, or buy a discounted surplus meal. Tokens appear here."
            action={
              <Link href="/demo/student/check-in">
                <Button size="sm" variant="secondary" icon={<QrCode className="size-3.5" />}>Open check-in</Button>
              </Link>
            }
          />
        </Card>
      ) : (
        <div className="space-y-3">
          {filtered.map((row) => {
            if (row.kind === "event") {
              const event = state.events.find((e) => e.id === row.ticket.eventId);
              const restaurant = state.restaurants.find((r) => r.id === event?.restaurantId);
              return (
                <Card key={row.ticket.id} className="p-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge tone="orange">Event meal</Badge>
                        <TokenBadge status={row.ticket.status} />
                      </div>
                      <h3 className="mt-1.5 font-display text-[14px] font-semibold">{event?.name ?? "Campus event"}</h3>
                      <p className="mt-0.5 text-[11px] text-muted">
                        {event?.mealName} · {restaurant?.name}
                      </p>
                      <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[10.5px] text-muted">
                        <span className="inline-flex items-center gap-1"><Clock className="size-3" /> Collect {event ? clock(event.collectionTime) : "—"} · {event ? shortDate(event.date) : ""}</span>
                        <span>Issued {timeOfDay(row.ticket.issuedAt)}</span>
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      <div className="text-right">
                        <p className="label-xs">Token</p>
                        <p className="num mt-0.5 text-[14px] font-medium">{row.ticket.token}</p>
                      </div>
                      <Link href={`/demo/student/ticket/${row.ticket.id}`}>
                        <Button size="sm" variant="secondary" icon={<ArrowRight className="size-3.5" />}>Open</Button>
                      </Link>
                    </div>
                  </div>
                </Card>
              );
            }
            const offer = state.offers.find((o) => o.id === row.order.offerId);
            const restaurant = state.restaurants.find((r) => r.id === row.order.restaurantId);
            return (
              <Card key={row.ticket.id} className="p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex min-w-0 gap-3">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={offer?.image ?? "/food/veg-meal-box.jpg"}
                      alt={offer?.title ?? "Campus meal offer"}
                      className="size-[64px] shrink-0 rounded-[7px] border border-line object-cover"
                    />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge tone="ink">Surplus offer</Badge>
                        <TokenBadge status={row.ticket.status} />
                      </div>
                      <h3 className="mt-1.5 font-display text-[14px] font-semibold">{offer?.title ?? "Discounted meal"}</h3>
                      <p className="mt-0.5 text-[11px] text-muted">
                        {restaurant?.name} · {money(row.order.amount)} paid (simulated)
                      </p>
                      <p className="mt-1 flex items-center gap-1 text-[10.5px] text-muted">
                        <Clock className="size-3" /> Pickup {offer ? `${clock(offer.pickupStart)}–${clock(offer.pickupEnd)}` : "—"} ·{" "}
                        {shortDate(row.ticket.issuedAt.slice(0, 10))}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="text-right">
                      <p className="label-xs">Token</p>
                      <p className="num mt-0.5 text-[14px] font-medium">{row.ticket.token}</p>
                    </div>
                    <Link href={`/demo/student/ticket/${row.order.id}`}>
                      <Button size="sm" variant="secondary" icon={<ArrowRight className="size-3.5" />}>Open</Button>
                    </Link>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <p className="text-[10.5px] leading-relaxed text-muted">
        Each token can be redeemed once. If a kitchen scans it again, the redemption screen blocks the duplicate.
      </p>
    </div>
  );
}
