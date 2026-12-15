"use client";

import Link from "next/link";
import {
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  ChefHat,
  Clock,
  FlaskConical,
  IndianRupee,
  Store,
  Timer,
  XCircle,
} from "lucide-react";
import { Badge, Button, Card, CardHeader, Progress } from "@/components/ui";
import { AckBadge, EventStatusBadge, MetricCard, PageHeader } from "@/components/shared";
import { capacityView, computeFinance, eventStats } from "@/lib/engine";
import { useApp } from "@/lib/store";
import { clock, money, pct } from "@/lib/utils";

const KITCHEN_STEPS = [
  { key: "awaiting", label: "Awaiting preparation" },
  { key: "preparing", label: "Preparing" },
  { key: "ready", label: "Ready for pickup" },
  { key: "completed", label: "Completed" },
] as const;

export default function RestaurantDashboard() {
  const { state, acknowledge, setKitchen } = useApp();
  const restaurant = state.restaurants.find((r) => r.id === state.currentRestaurantId) ?? state.restaurants[0];
  const myEvents = state.events.filter((e) => e.restaurantId === restaurant.id);
  const event = myEvents.find((e) => e.id === "evt-hackathon-2026") ?? myEvents[0];

  const rows = myEvents.map((e) => {
    const stats = eventStats(e, state.checkIns);
    const finance = computeFinance(e, stats.lunch);
    return { event: e, stats, finance };
  });

  const guaranteed = rows.reduce((s, r) => s + r.event.guaranteedMeals, 0);
  const flexible = rows.reduce((s, r) => s + r.event.flexibleCapacity, 0);
  const finalMeals = rows.reduce((s, r) => s + (r.event.finalQuantity ?? r.stats.lunch), 0);
  const revenue = rows.reduce((s, r) => s + r.finance.mealsBilled * r.event.mealPrice, 0);
  const surplus = state.offers
    .filter((o) => o.restaurantId === restaurant.id)
    .reduce((s, o) => s + (o.slots - o.slotsRemaining) * o.price, 0);
  const pendingPrep = myEvents
    .filter((e) => e.status === "locked" && (e.kitchenStatus === "awaiting" || e.kitchenStatus === "preparing"))
    .reduce((s, e) => s + (e.finalQuantity ?? 0), 0);
  const completed = myEvents.filter((e) => e.kitchenStatus === "completed").length;

  const stats = event ? eventStats(event, state.checkIns) : null;
  const capacity = event ? capacityView(event, stats?.lunch ?? 0, state.offers) : null;
  const offers = event ? state.offers.filter((o) => o.eventId === event.id) : [];
  const stepIndex = event ? KITCHEN_STEPS.findIndex((s) => s.key === event.kitchenStatus) : 0;
  const isLocked = event ? event.status === "locked" || event.status === "completed" : false;

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow={`${restaurant.name} · ${restaurant.area}`}
        title="Kitchen overview"
        description="Event bookings, final counts, preparation and surplus capacity in one operational view."
        actions={
          <>
            <Link href="/demo/restaurant/orders">
              <Button variant="secondary" icon={<CalendarDays className="size-4" />}>Event bookings</Button>
            </Link>
            <Link href="/demo/restaurant/kitchen">
              <Button icon={<ChefHat className="size-4" />}>Kitchen queue</Button>
            </Link>
          </>
        }
      />

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <MetricCard label="Incoming event bookings" value={myEvents.length} hint={`${myEvents.filter((e) => !["locked", "completed"].includes(e.status)).length} awaiting final count`} icon={<CalendarDays className="size-4" />} />
        <MetricCard label="Guaranteed meals" value={guaranteed} hint={`${flexible} flexible capacity reserved`} />
        <MetricCard label="Confirmed final meals" value={finalMeals} hint={`${pendingPrep} meals pending preparation`} icon={<ChefHat className="size-4" />} emphasis />
        <MetricCard label="Revenue booked" value={money(revenue + surplus)} hint={`${money(revenue)} event meals + ${money(surplus)} surplus sales`} icon={<IndianRupee className="size-4" />} />
      </div>

      {!event ? (
        <Card>
          <CardHeader title="No event bookings yet" description="When an organiser books this kitchen, the event appears here." />
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-[1.6fr_1fr]">
          <div className="space-y-4">
            <Card className={isLocked && event.restaurantAck === "awaiting" ? "border-orange/45" : undefined}>
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line px-5 py-4">
                <div>
                  <div className="mb-1.5 flex flex-wrap items-center gap-1.5">
                    <EventStatusBadge status={event.status} />
                    <AckBadge ack={event.restaurantAck} />
                    <Badge tone="neutral">{event.campus.split(",")[0]}</Badge>
                  </div>
                  <h2 className="font-display text-[17px] font-semibold leading-tight">{event.name}</h2>
                  <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11.5px] text-muted">
                    <span className="inline-flex items-center gap-1"><Clock className="size-3" /> Lunch {clock(event.collectionTime)}</span>
                    <span className="inline-flex items-center gap-1"><Timer className="size-3" /> Prep {restaurant.prepMinutes} min</span>
                    <span className="inline-flex items-center gap-1"><Store className="size-3" /> Lock deadline {clock(event.lockDeadline)}</span>
                  </p>
                </div>
                <Badge tone="outline">Event booking</Badge>
              </div>

              <div className="grid grid-cols-3 divide-x divide-line border-b border-line">
                <div className="px-5 py-3.5">
                  <p className="label-xs">Initial commitment</p>
                  <p className="num mt-1.5 text-[22px] font-medium leading-none">{event.guaranteedMeals}</p>
                  <p className="mt-1 text-[10.5px] text-muted">guaranteed meals</p>
                </div>
                <div className="px-5 py-3.5">
                  <p className="label-xs">Reserved capacity</p>
                  <p className="num mt-1.5 text-[22px] font-medium leading-none">{event.flexibleCapacity}</p>
                  <p className="mt-1 text-[10.5px] text-muted">flexible slots</p>
                </div>
                <div className="px-5 py-3.5">
                  <p className="label-xs">Final confirmed</p>
                  <p className="num mt-1.5 text-[22px] font-medium leading-none text-orange-dark">
                    {event.finalQuantity ?? "—"}
                  </p>
                  <p className="mt-1 text-[10.5px] text-muted">
                    {isLocked ? "locked by organiser" : `${stats?.lunch ?? 0} requested so far`}
                  </p>
                </div>
              </div>

              {/* final order received */}
              {isLocked && event.restaurantAck === "awaiting" && (
                <div className="border-b border-line bg-orange-tint/45 px-5 py-4">
                  <div className="flex items-start gap-2.5">
                    <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-full bg-orange text-white">
                      <FlaskConical className="size-4" />
                    </span>
                    <div>
                      <p className="font-display text-[14px] font-semibold">Final order received</p>
                      <p className="mt-0.5 text-[12px] text-ink-600">
                        {event.guaranteedMeals} guaranteed +{" "}
                        {Math.max(0, (event.finalQuantity ?? 0) - event.guaranteedMeals)} additional ={" "}
                        <span className="num font-medium">{event.finalQuantity}</span> meals
                      </p>
                      <p className="mt-1 text-[11px] text-muted">
                        Accepting publishes the preparation schedule for {clock(event.collectionTime)} lunch service.
                      </p>
                    </div>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <Button icon={<CheckCircle2 className="size-4" />} onClick={() => acknowledge(event.id, "accepted")}>
                      Accept final quantity
                    </Button>
                    <Button variant="secondary" icon={<XCircle className="size-4" />} onClick={() => acknowledge(event.id, "cannot-fulfil")}>
                      Cannot fulfil quantity
                    </Button>
                  </div>
                </div>
              )}

              {isLocked && event.restaurantAck === "accepted" && (
                <div className="border-b border-line bg-positive-tint/60 px-5 py-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="flex items-center gap-2 text-[12px] font-semibold text-positive">
                      <CheckCircle2 className="size-4" /> Final order accepted ·{" "}
                      {event.guaranteedMeals} + {Math.max(0, (event.finalQuantity ?? 0) - event.guaranteedMeals)} ={" "}
                      {event.finalQuantity} meals
                    </p>
                    <Badge tone="positive">Kitchen schedule live</Badge>
                  </div>
                  <p className="mt-1.5 text-[11px] leading-relaxed text-ink-600">
                    Start prep at{" "}
                    <span className="num font-medium">
                      {clock(subtractMinutes(event.collectionTime, restaurant.prepMinutes))}
                    </span>{" "}
                    to be ready for {clock(event.collectionTime)} lunch. Unused slots:{" "}
                    <span className="num font-medium">{capacity?.unused}</span>.
                  </p>
                </div>
              )}

              {isLocked && event.restaurantAck === "cannot-fulfil" && (
                <div className="border-b border-line bg-danger-tint/60 px-5 py-3.5">
                  <p className="flex items-center gap-2 text-[12px] font-semibold text-danger">
                    <XCircle className="size-4" /> You flagged this quantity as not fulfil-able
                  </p>
                  <p className="mt-1 text-[11px] text-ink-600">
                    The organiser has been notified. Re-accept once the kitchen can cover {event.finalQuantity} meals.
                  </p>
                  <Button size="sm" variant="secondary" className="mt-2" onClick={() => acknowledge(event.id, "accepted")}>
                    Accept now
                  </Button>
                </div>
              )}

              {!isLocked && (
                <div className="border-b border-line bg-sand/45 px-5 py-3.5">
                  <p className="text-[12px] font-medium text-ink">Waiting for the organiser to lock the final quantity.</p>
                  <p className="mt-0.5 text-[11px] text-muted">
                    Live demand now: {stats?.lunch} meal requests from {stats?.checkedIn} check-ins. The order is not
                    firm until the lock arrives.
                  </p>
                </div>
              )}

              {/* prep status */}
              <div className="px-5 py-4">
                <p className="label-xs mb-3">Preparation status</p>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-4">
                  {KITCHEN_STEPS.map((step, i) => {
                    const done = stepIndex > i;
                    const active = stepIndex === i;
                    return (
                      <div
                        key={step.key}
                        className={`rounded-[8px] border px-2.5 py-2 ${
                          active ? "border-orange/45 bg-orange-tint/40" : done ? "border-positive/25 bg-positive-tint/40" : "border-line bg-sand/30"
                        }`}
                      >
                        <div className="flex items-center gap-1.5">
                          {done ? (
                            <CheckCircle2 className="size-3.5 text-positive" />
                          ) : (
                            <span className={`num text-[10px] font-semibold ${active ? "text-orange-dark" : "text-muted"}`}>0{i + 1}</span>
                          )}
                          <span className={`text-[11px] font-medium ${active ? "text-ink" : done ? "text-positive" : "text-muted"}`}>
                            {step.label}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
                {isLocked && event.restaurantAck === "accepted" && (
                  <div className="mt-3 flex flex-wrap gap-2">
                    {event.kitchenStatus === "awaiting" && (
                      <Button size="sm" onClick={() => setKitchen(event.id, "preparing")}>Start preparing</Button>
                    )}
                    {event.kitchenStatus === "preparing" && (
                      <Button size="sm" onClick={() => setKitchen(event.id, "ready")}>Mark ready for pickup</Button>
                    )}
                    {event.kitchenStatus === "ready" && (
                      <Button size="sm" onClick={() => setKitchen(event.id, "completed")}>Mark completed</Button>
                    )}
                    {event.kitchenStatus === "completed" && (
                      <Badge tone="positive" dot>Service completed</Badge>
                    )}
                    <Link href="/demo/restaurant/kitchen">
                      <Button size="sm" variant="ghost" icon={<ArrowRight className="size-3.5" />}>Open kitchen queue</Button>
                    </Link>
                  </div>
                )}
                {(!isLocked || event.restaurantAck !== "accepted") && (
                  <p className="mt-2.5 text-[10.5px] leading-relaxed text-muted">
                    Preparation controls unlock after the organiser locks the final quantity and you accept it.
                  </p>
                )}
              </div>
            </Card>

            <Card>
              <CardHeader
                title="Event demand progress"
                description="Shared with the organiser in real time. Updates as students check in."
                action={<Link href="/demo/organiser/check-in" className="text-[11px] font-medium text-orange">Organiser desk</Link>}
              />
              <div className="space-y-3.5 px-5 py-4">
                <div>
                  <div className="mb-1.5 flex justify-between text-[11.5px]">
                    <span className="text-muted">Gate check-ins</span>
                    <span className="num">{stats?.checkedIn} / {stats?.confirmed} confirmed</span>
                  </div>
                  <Progress value={pct(stats?.checkedIn ?? 0, stats?.confirmed ?? 1)} tone="ink" />
                </div>
                <div>
                  <div className="mb-1.5 flex justify-between text-[11.5px]">
                    <span className="text-muted">Meal requests vs reserved capacity</span>
                    <span className="num">{stats?.lunch} / {(event.guaranteedMeals ?? 0) + (event.flexibleCapacity ?? 0)}</span>
                  </div>
                  <Progress value={pct(stats?.lunch ?? 0, event.guaranteedMeals + event.flexibleCapacity)} />
                </div>
                <div className="grid grid-cols-3 gap-3 border-t border-line pt-3">
                  <div>
                    <p className="label-xs">Requests now</p>
                    <p className="num mt-1 text-[16px] font-medium">{stats?.lunch}</p>
                  </div>
                  <div>
                    <p className="label-xs">Above guarantee</p>
                    <p className="num mt-1 text-[16px] font-medium">{Math.max(0, (stats?.lunch ?? 0) - event.guaranteedMeals)}</p>
                  </div>
                  <div>
                    <p className="label-xs">Unused capacity</p>
                    <p className="num mt-1 text-[16px] font-medium">{capacity?.unused}</p>
                  </div>
                </div>
              </div>
            </Card>
          </div>

          <div className="space-y-4">
            <Card>
              <CardHeader title="Next kitchen action" />
              <div className="px-4 py-4">
                {!isLocked && (
                  <>
                    <p className="text-[12.5px] font-semibold">Hold capacity until the lock arrives</p>
                    <p className="mt-1 text-[11.5px] leading-relaxed text-muted">
                      {event.guaranteedMeals} meals are guaranteed. Keep {event.flexibleCapacity} flexible slots open
                      for requests above the guarantee.
                    </p>
                  </>
                )}
                {isLocked && event.restaurantAck === "awaiting" && (
                  <>
                    <p className="text-[12.5px] font-semibold">Acknowledge the final order</p>
                    <p className="mt-1 text-[11.5px] leading-relaxed text-muted">
                      Confirm you can prepare {event.finalQuantity} meals for {clock(event.collectionTime)}.
                    </p>
                  </>
                )}
                {isLocked && event.restaurantAck === "accepted" && event.kitchenStatus !== "completed" && (
                  <>
                    <p className="text-[12.5px] font-semibold">
                      {event.kitchenStatus === "awaiting"
                        ? "Start preparation"
                        : event.kitchenStatus === "preparing"
                          ? "Finish cooking and mark ready"
                          : "Hand over meals at the counter"}
                    </p>
                    <p className="mt-1 text-[11.5px] leading-relaxed text-muted">
                      {computeKitchenCount(event.finalQuantity ?? 0, state.orders.filter((o) => o.eventId === event.id).length)} meals in the
                      queue. {capacity?.unused} unused slots can be released to students.
                    </p>
                    <Link href="/demo/restaurant/capacity" className="mt-3 block">
                      <Button variant="secondary" size="sm" className="w-full" icon={<Store className="size-3.5" />}>
                        Release unused capacity
                      </Button>
                    </Link>
                  </>
                )}
                {event.kitchenStatus === "completed" && (
                  <p className="text-[12px] leading-relaxed text-muted">
                    This event is complete. Check payouts in Earnings.
                  </p>
                )}
              </div>
            </Card>

            <Card>
              <CardHeader
                title="Surplus offers"
                action={<Link href="/demo/restaurant/offers" className="text-[11px] font-medium text-orange">Manage</Link>}
              />
              {offers.length === 0 ? (
                <div className="px-4 py-4">
                  <p className="text-[11.5px] leading-relaxed text-muted">
                    No surplus released for this event yet. Once the final count is locked, unused capacity can be
                    published to campus students at a discount.
                  </p>
                  <Link href="/demo/restaurant/capacity" className="mt-2.5 block">
                    <Button size="sm" variant="secondary" className="w-full">Open capacity release</Button>
                  </Link>
                </div>
              ) : (
                <div className="divide-y divide-line">
                  {offers.map((offer) => (
                    <div key={offer.id} className="flex items-center justify-between gap-2 px-4 py-2.5">
                      <div>
                        <p className="text-[12px] font-medium">{offer.title}</p>
                        <p className="text-[10.5px] text-muted">
                          {offer.slotsRemaining} of {offer.slots} left · {money(offer.price)} each
                        </p>
                      </div>
                      <Badge tone={offer.status === "live" ? "positive" : offer.status === "pending" ? "warn" : "neutral"}>
                        {offer.status}
                      </Badge>
                    </div>
                  ))}
                </div>
              )}
            </Card>

            <Card>
              <CardHeader title="Kitchen snapshot" />
              <div className="px-4 py-3.5">
                <div className="flex items-center justify-between py-1 text-[11.5px]">
                  <span className="text-muted">Completed event orders</span>
                  <span className="num font-medium">{completed}</span>
                </div>
                <div className="flex items-center justify-between py-1 text-[11.5px]">
                  <span className="text-muted">Pending preparation</span>
                  <span className="num font-medium">{pendingPrep} meals</span>
                </div>
                <div className="flex items-center justify-between py-1 text-[11.5px]">
                  <span className="text-muted">Discount revenue</span>
                  <span className="num font-medium">{money(surplus)}</span>
                </div>
                <p className="mt-2 border-t border-line pt-2 text-[10.5px] leading-relaxed text-muted">
                  Demo snapshot for {restaurant.name}. Every number follows the shared live state and updates as
                  organisers, students and the kitchen act.
                </p>
              </div>
            </Card>
          </div>
        </div>
      )}
    </div>
  );
}

function subtractMinutes(hhmm: string, minutes: number) {
  const [h, m] = hhmm.split(":").map(Number);
  const total = Math.max(0, h * 60 + m - minutes);
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}

function computeKitchenCount(eventMeals: number, offerMeals: number) {
  return eventMeals + offerMeals;
}
