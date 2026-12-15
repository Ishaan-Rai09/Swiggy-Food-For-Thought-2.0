"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { CheckCircle2, ChefHat, Clock, Info, Lock, Timer, UtensilsCrossed } from "lucide-react";
import { Badge, Button, Card, CardHeader, EmptyState, Progress } from "@/components/ui";
import { AckBadge, EventStatusBadge, PageHeader } from "@/components/shared";
import { eventStats, kitchenView } from "@/lib/engine";
import { useApp } from "@/lib/store";
import type { FestEvent } from "@/lib/types";
import { clock, money, pct, shortDate } from "@/lib/utils";

const STEPS = [
  { key: "awaiting", label: "Awaiting preparation" },
  { key: "preparing", label: "Preparing" },
  { key: "ready", label: "Ready for pickup" },
  { key: "completed", label: "Completed" },
] as const;

function minusMinutes(hhmm: string, minutes: number) {
  const [h, m] = hhmm.split(":").map(Number);
  const total = Math.max(0, h * 60 + m - minutes);
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}

export default function KitchenQueuePage() {
  const { state } = useApp();
  const restaurant = state.restaurants.find((r) => r.id === state.currentRestaurantId) ?? state.restaurants[0];
  const myEvents = state.events
    .filter((e) => e.restaurantId === restaurant.id)
    .sort((a, b) => {
      const order: Record<string, number> = { confirmed: 0, locked: 1, completed: 2, draft: 3 };
      return order[a.status] - order[b.status];
    });
  const [eventId, setEventId] = useState("");
  const [now, setNow] = useState<number | null>(null);

  useEffect(() => {
    setNow(Date.now());
    const t = window.setInterval(() => setNow(Date.now()), 30000);
    return () => window.clearInterval(t);
  }, []);

  useEffect(() => {
    if (eventId || myEvents.length === 0) return;
    const preferred =
      myEvents.find((e) => e.id === "evt-hackathon-2026") ?? myEvents.find((e) => e.status === "locked") ?? myEvents[0];
    setEventId(preferred.id);
  }, [myEvents, eventId]);

  const event = myEvents.find((e) => e.id === eventId) ?? myEvents[0];

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow={`${restaurant.name} · kitchen queue`}
        title="Kitchen queue"
        description="What to cook now: locked event meals plus each discounted student purchase."
        actions={
          myEvents.length > 1 ? (
            <select
              value={event?.id ?? ""}
              onChange={(e) => setEventId(e.target.value)}
              className="h-9 max-w-[280px] rounded-lg border border-line-strong bg-paper px-2.5 text-[12px] text-ink"
            >
              {myEvents.map((e) => (
                <option key={e.id} value={e.id}>{e.name}</option>
              ))}
            </select>
          ) : undefined
        }
      />

      {!event ? (
        <Card>
          <EmptyState icon={<ChefHat className="size-4" />} title="No events in the kitchen" description="Event orders will appear in the queue once an organiser books this kitchen." />
        </Card>
      ) : (
        <KitchenBody key={event.id} event={event} now={now} />
      )}
    </div>
  );
}

function KitchenBody({ event, now }: { event: FestEvent; now: number | null }) {
  const { state, setKitchen } = useApp();
  const stats = eventStats(event, state.checkIns);
  const kitchen = kitchenView(event, stats.lunch, state.offers, state.orders);
  const offers = state.offers.filter((o) => o.eventId === event.id);
  const offerOrders = state.orders.filter((o) => o.eventId === event.id);
  const tickets = state.tickets.filter((t) => t.eventId === event.id);
  const redeemed = tickets.filter((t) => t.status === "redeemed").length;
  const restaurant = state.restaurants.find((r) => r.id === event.restaurantId);
  const isLocked = event.status === "locked" || event.status === "completed";
  const accepted = event.restaurantAck === "accepted";
  const stepIndex = STEPS.findIndex((s) => s.key === event.kitchenStatus);
  const readyToCook = isLocked && accepted;
  const prepStart = minusMinutes(event.collectionTime, restaurant?.prepMinutes ?? 25);

  if (!isLocked) {
    return (
      <Card className="border-warn/30">
        <CardHeader
          eyebrow="Waiting for the organiser"
          title="No final quantity locked yet"
          description="The kitchen cannot plan prep until the organiser locks the final meal count."
          action={<EventStatusBadge status={event.status} />}
        />
        <div className="px-5 py-4">
          <div className="mb-3 grid grid-cols-3 gap-3">
            {[
              { l: "Guaranteed", v: event.guaranteedMeals },
              { l: "Reserved flexible", v: event.flexibleCapacity },
              { l: "Live meal requests", v: stats.lunch },
            ].map((item) => (
              <div key={item.l} className="rounded-md border border-line bg-sand/45 px-3 py-2">
                <p className="label-xs">{item.l}</p>
                <p className="num mt-1 text-[18px] font-medium">{item.v}</p>
              </div>
            ))}
          </div>
          <p className="flex items-start gap-1.5 text-[11px] leading-relaxed text-muted">
            <Lock className="mt-0.5 size-3.5 shrink-0" />
            As soon as the organiser locks the count, this queue shows the exact number of event meals plus any
            discounted purchases.
          </p>
          <Link href="/demo/restaurant/orders" className="mt-3 inline-flex">
            <Button size="sm" variant="secondary">Open event bookings</Button>
          </Link>
        </div>
      </Card>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-1.5">
        <EventStatusBadge status={event.status} />
        <AckBadge ack={event.restaurantAck} />
        <Badge tone="neutral">{shortDate(event.date)} · lunch {clock(event.collectionTime)}</Badge>
        <Badge tone={event.kitchenStatus === "completed" ? "positive" : "orange"} dot>
          {STEPS[stepIndex]?.label ?? "Awaiting preparation"}
        </Badge>
      </div>

      {!accepted && (
        <Card className="border-orange/40 bg-orange-tint/30">
          <div className="flex items-start gap-2.5 px-4 py-3.5">
            <Info className="mt-0.5 size-4 shrink-0 text-orange-dark" />
            <div>
              <p className="text-[12.5px] font-semibold">Final order received — acknowledge to start preparation</p>
              <p className="mt-0.5 text-[11.5px] leading-relaxed text-ink-600">
                {event.guaranteedMeals} guaranteed + {Math.max(0, (event.finalQuantity ?? 0) - event.guaranteedMeals)} additional ={" "}
                {event.finalQuantity} meals. Accept the final quantity in Event Bookings. The queue below is already
                calculated from the locked count.
              </p>
            </div>
          </div>
        </Card>
      )}

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[1.45fr_1fr]">
        <div className="space-y-4">
          <Card>
            <CardHeader eyebrow="Queue" title="Meals to prepare" description={event.name} />
            <div className="grid grid-cols-3 divide-x divide-line border-b border-line">
              <div className="px-5 py-4">
                <p className="label-xs">Event meals</p>
                <p className="num mt-1.5 text-[30px] font-medium leading-none">{kitchen.eventMeals}</p>
                <p className="mt-1.5 text-[10.5px] leading-snug text-muted">
                  {event.guaranteedMeals} guaranteed + {Math.max(0, (event.finalQuantity ?? 0) - event.guaranteedMeals)} additional
                </p>
              </div>
              <div className="px-5 py-4">
                <p className="label-xs">Offer purchases</p>
                <p className="num mt-1.5 text-[30px] font-medium leading-none text-orange-dark">{kitchen.offerMeals}</p>
                <p className="mt-1.5 text-[10.5px] leading-snug text-muted">discounted student meals</p>
              </div>
              <div className="bg-ink px-5 py-4 text-ivory">
                <p className="text-[10.5px] font-semibold uppercase tracking-[0.09em] text-ivory/60">Total to prepare</p>
                <p className="num mt-1.5 text-[30px] font-medium leading-none">{kitchen.total}</p>
                <p className="mt-1.5 text-[10.5px] leading-snug text-ivory/55">
                  {kitchen.eventMeals} + {kitchen.offerMeals} = {kitchen.total} meals
                </p>
              </div>
            </div>

            <div className="px-5 py-4">
              <div className="rounded-[8px] border border-line bg-sand/55 px-3.5 py-3">
                <p className="num text-[13px] font-medium text-ink">
                  {kitchen.eventMeals} organiser meals + {kitchen.offerMeals} discounted student meals = {kitchen.total} meals
                </p>
                <p className="mt-1 text-[11px] leading-relaxed text-muted">
                  Event meals are billed to the organiser. Discounted meals are paid by students and add{" "}
                  {money(kitchen.offerMeals * (offers[0]?.price ?? 0))} of surplus revenue.
                </p>
              </div>

              <div className="mt-4 overflow-hidden rounded-[8px] border border-line">
                <table className="w-full text-left text-[12px]">
                  <thead className="bg-sand text-[10px] uppercase tracking-[0.07em] text-muted">
                    <tr>
                      <th className="px-3 py-2 font-semibold">Batch</th>
                      <th className="px-3 py-2 font-semibold">Meal</th>
                      <th className="px-3 py-2 text-right font-semibold">Qty</th>
                      <th className="px-3 py-2 font-semibold">Packaging label</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    <tr>
                      <td className="px-3 py-2.5 font-medium">Event · guaranteed</td>
                      <td className="px-3 py-2.5 text-ink-600">{event.mealName}</td>
                      <td className="num px-3 py-2.5 text-right font-medium">{event.guaranteedMeals}</td>
                      <td className="px-3 py-2.5 text-[11px] text-muted">Organiser token scan at counter</td>
                    </tr>
                    <tr>
                      <td className="px-3 py-2.5 font-medium">Event · flexible</td>
                      <td className="px-3 py-2.5 text-ink-600">{event.mealName}</td>
                      <td className="num px-3 py-2.5 text-right font-medium">
                        {Math.max(0, (event.finalQuantity ?? 0) - event.guaranteedMeals)}
                      </td>
                      <td className="px-3 py-2.5 text-[11px] text-muted">Released from reserved capacity</td>
                    </tr>
                    <tr>
                      <td className="px-3 py-2.5 font-medium">Surplus offers</td>
                      <td className="px-3 py-2.5 text-ink-600">{offers[0]?.title ?? event.mealName}</td>
                      <td className="num px-3 py-2.5 text-right font-medium">{kitchen.offerMeals}</td>
                      <td className="px-3 py-2.5 text-[11px] text-muted">Discounted token scan at counter</td>
                    </tr>
                    <tr className="bg-sand/50">
                      <td className="px-3 py-2.5 font-semibold" colSpan={2}>Total kitchen output</td>
                      <td className="num px-3 py-2.5 text-right font-semibold">{kitchen.total}</td>
                      <td className="px-3 py-2.5 text-[11px] text-muted">{event.mealType} kitchen line</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>

            <div className="border-t border-line px-5 py-4">
              <p className="label-xs mb-2">Menu components per meal</p>
              <div className="flex flex-wrap gap-1.5">
                {event.menuItems.map((item) => (
                  <span key={item.name} className="rounded border border-line bg-sand/60 px-2 py-1 text-[10.5px] text-ink-600">
                    {item.name}
                  </span>
                ))}
              </div>
            </div>
          </Card>

          {offerOrders.length > 0 && (
            <Card>
              <CardHeader
                title="Discounted meal tokens to pack"
                description={`${offerOrders.length} individual purchases from the surplus offer.`}
                action={<Link href="/demo/restaurant/pickups" className="text-[11px] font-medium text-orange">Pickup screen</Link>}
              />
              <div className="divide-y divide-line">
                {offerOrders.map((order) => {
                  const student = state.students.find((s) => s.id === order.studentId);
                  return (
                    <div key={order.id} className="flex items-center justify-between gap-3 px-5 py-2.5">
                      <div className="min-w-0">
                        <p className="truncate text-[12px] font-medium">{student?.name}</p>
                        <p className="num text-[10.5px] text-muted">
                          {order.token} · {money(order.amount)} · {offers.find((o) => o.id === order.offerId)?.title ?? "Surplus meal"}
                        </p>
                      </div>
                      <Badge tone={order.status === "redeemed" ? "neutral" : "positive"} dot>
                        {order.status === "redeemed" ? "Collected" : "To hand over"}
                      </Badge>
                    </div>
                  );
                })}
              </div>
            </Card>
          )}
        </div>

        <div className="space-y-4">
          <Card>
            <CardHeader title="Preparation status" description="Advance the event batch as service progresses." />
            <div className="space-y-2 px-4 py-4">
              {STEPS.map((step, i) => {
                const done = stepIndex > i;
                const active = stepIndex === i;
                return (
                  <div
                    key={step.key}
                    className={`flex items-center justify-between rounded-[8px] border px-3 py-2.5 ${
                      active ? "border-orange/45 bg-orange-tint/40" : done ? "border-positive/25 bg-positive-tint/35" : "border-line bg-sand/30"
                    }`}
                  >
                    <span className="flex items-center gap-2">
                      {done ? (
                        <CheckCircle2 className="size-4 text-positive" />
                      ) : (
                        <span className={`num grid size-5 place-items-center rounded-full border text-[10px] font-semibold ${active ? "border-orange text-orange-dark" : "border-line-strong text-muted"}`}>
                          {i + 1}
                        </span>
                      )}
                      <span className={`text-[12px] font-medium ${active ? "text-ink" : done ? "text-positive" : "text-muted"}`}>
                        {step.label}
                      </span>
                    </span>
                    {active && <Badge tone="orange">Now</Badge>}
                  </div>
                );
              })}

              <div className="flex flex-wrap gap-2 pt-2">
                {!readyToCook && (
                  <p className="text-[10.5px] leading-relaxed text-muted">
                    Accept the final quantity in Event Bookings to start preparation.
                  </p>
                )}
                {readyToCook && event.kitchenStatus === "awaiting" && (
                  <Button className="w-full" icon={<ChefHat className="size-4" />} onClick={() => setKitchen(event.id, "preparing")}>
                    Start preparing {kitchen.total} meals
                  </Button>
                )}
                {readyToCook && event.kitchenStatus === "preparing" && (
                  <Button className="w-full" icon={<CheckCircle2 className="size-4" />} onClick={() => setKitchen(event.id, "ready")}>
                    Mark ready for pickup
                  </Button>
                )}
                {readyToCook && event.kitchenStatus === "ready" && (
                  <Button className="w-full" icon={<CheckCircle2 className="size-4" />} onClick={() => setKitchen(event.id, "completed")}>
                    Mark service completed
                  </Button>
                )}
                {event.kitchenStatus === "completed" && (
                  <p className="flex w-full items-center gap-1.5 rounded-md border border-positive/25 bg-positive-tint px-3 py-2 text-[11px] font-medium text-positive">
                    <CheckCircle2 className="size-3.5" /> Kitchen service completed for this event.
                  </p>
                )}
              </div>
            </div>
          </Card>

          <Card>
            <CardHeader title="Preparation schedule" />
            <div className="space-y-3 px-4 py-4">
              <div className="flex items-start gap-2.5">
                <span className="mt-0.5 grid size-7 place-items-center rounded-md border border-line bg-sand text-ink-600">
                  <Timer className="size-3.5" />
                </span>
                <div>
                  <p className="text-[12px] font-semibold">Start prep · {clock(prepStart)}</p>
                  <p className="text-[10.5px] text-muted">{restaurant?.prepMinutes} min prep time before lunch service</p>
                </div>
              </div>
              <div className="flex items-start gap-2.5">
                <span className="mt-0.5 grid size-7 place-items-center rounded-md border border-line bg-sand text-ink-600">
                  <UtensilsCrossed className="size-3.5" />
                </span>
                <div>
                  <p className="text-[12px] font-semibold">Ready for pickup · {clock(event.collectionTime)}</p>
                  <p className="text-[10.5px] text-muted">Event counter and discounted token counter open</p>
                </div>
              </div>
              <div className="flex items-start gap-2.5">
                <span className="mt-0.5 grid size-7 place-items-center rounded-md border border-line bg-sand text-ink-600">
                  <Clock className="size-3.5" />
                </span>
                <div>
                  <p className="text-[12px] font-semibold">
                    Service window · {clock(event.collectionTime)}
                    {offers[0] ? `–${clock(offers[0].pickupEnd)}` : ""}
                  </p>
                  <p className="text-[10.5px] text-muted">
                    {now === null ? "" : `Today · ${shortDate(event.date)}`}
                  </p>
                </div>
              </div>
            </div>
          </Card>

          <Card>
            <CardHeader title="Pickup progress" action={<Link href="/demo/restaurant/pickups" className="text-[11px] font-medium text-orange">Open counter</Link>} />
            <div className="px-4 py-4">
              <div className="mb-1.5 flex justify-between text-[11.5px]">
                <span className="text-muted">Meals collected</span>
                <span className="num font-medium">
                  {redeemed} / {tickets.length}
                </span>
              </div>
              <Progress value={pct(redeemed, tickets.length || 1)} tone="positive" />
              <p className="mt-2 text-[10.5px] leading-relaxed text-muted">
                {tickets.length - redeemed} tokens still to be redeemed ({kitchen.total - redeemed} of{" "}
                {kitchen.total} meals remaining).
              </p>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
