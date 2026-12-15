"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  CalendarDays,
  CheckCircle2,
  ChefHat,
  Clock,
  Lock,
  MapPin,
  Minus,
  Plus,
  ScanLine,
  Store,
  UtensilsCrossed,
  XCircle,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Badge, Button, Card, CardHeader, Dialog, EmptyState, Input, Progress } from "@/components/ui";
import { AckBadge, DataRow, EventStatusBadge, PageHeader } from "@/components/shared";
import { ForecastPanel } from "@/components/forecast-panel";
import { FinancePanel } from "@/components/finance-panel";
import { OfferStatusBadge } from "@/components/shared";
import { capacityView, computeFinance, eventStats } from "@/lib/engine";
import { useApp } from "@/lib/store";
import { clamp, clock, dateLabel, money, pct } from "@/lib/utils";
import type { FestEvent } from "@/lib/types";

export default function EventDetailRoute() {
  const { id } = useParams<{ id: string }>();
  const { state } = useApp();
  const event = state.events.find((e) => e.id === id);

  if (!event) {
    return (
      <EmptyState
        title="Event not found"
        description="This booking is not in the demo data any more."
        action={
          <Link href="/demo/organiser/events">
            <Button variant="secondary">Back to events</Button>
          </Link>
        }
      />
    );
  }

  return <EventDetail event={event} />;
}

function EventDetail({ event }: { event: FestEvent }) {
  const { state, lockQuantity } = useApp();
  const lockRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (typeof window !== "undefined" && window.location.search.includes("lock=1")) {
      lockRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }, []);

  const stats = eventStats(event, state.checkIns);
  const finance = computeFinance(event, stats.lunch);
  const restaurant = state.restaurants.find((r) => r.id === event.restaurantId);
  const capacity = capacityView(event, stats.lunch, state.offers);
  const offers = state.offers.filter((o) => o.eventId === event.id);
  const isLocked = event.status === "locked" || event.status === "completed";
  const maxQty = event.guaranteedMeals + event.flexibleCapacity;
  const defaultQty = clamp(stats.lunch, event.guaranteedMeals, maxQty);
  const [quantity, setQuantity] = useState(defaultQty);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [checked, setChecked] = useState(false);

  useEffect(() => {
    setQuantity(clamp(stats.lunch, event.guaranteedMeals, event.guaranteedMeals + event.flexibleCapacity));
  }, [stats.lunch, event.guaranteedMeals, event.flexibleCapacity]);

  const preview = computeFinance(event, stats.lunch, { scenarioDemand: quantity });

  const eventCheckIns = state.checkIns
    .filter((c) => c.eventId === event.id)
    .sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime());

  return (
    <div className="space-y-5">
      <Link href="/demo/organiser/events" className="inline-flex items-center gap-1.5 text-[11.5px] font-medium text-muted hover:text-ink">
        <ArrowLeft className="size-3.5" /> All events
      </Link>

      <PageHeader
        eyebrow={`${event.campus} · ${dateLabel(event.date)}`}
        title={event.name}
        description={`${event.category} · ${event.expectedRegistrations} expected registrations · lunch at ${clock(event.collectionTime)}`}
        actions={
          <>
            <Link href="/demo/organiser/check-in">
              <Button variant="secondary" icon={<ScanLine className="size-4" />}>Live check-in</Button>
            </Link>
            {!isLocked && (
              <Button icon={<Lock className="size-4" />} onClick={() => lockRef.current?.scrollIntoView({ behavior: "smooth" })}>
                Lock quantity
              </Button>
            )}
          </>
        }
      />

      <div className="flex flex-wrap items-center gap-2">
        <EventStatusBadge status={event.status} />
        <AckBadge ack={event.restaurantAck} />
        <Badge tone="outline">Deadline {clock(event.lockDeadline)}</Badge>
        {event.deadlineMissed && <Badge tone="danger" dot>Deadline missed</Badge>}
        <span className="ml-auto text-[11px] text-muted">
          Booking ref <span className="num text-ink">{event.id.replace("evt-", "FF-").toUpperCase()}</span>
        </span>
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[1.65fr_1fr]">
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              { l: "Registered", v: stats.registered },
              { l: "Checked in", v: `${stats.checkedIn}/${stats.confirmed}` },
              { l: "Lunch requests", v: stats.lunch },
              { l: "Skipped lunch", v: stats.skip },
            ].map((item) => (
              <div key={item.l} className="rounded-[10px] border border-line bg-paper px-4 py-3">
                <p className="label-xs">{item.l}</p>
                <p className="num mt-1.5 text-[19px] font-medium">{item.v}</p>
              </div>
            ))}
          </div>

          <Card>
            <CardHeader
              title="Booking details"
              description="The commitment sent to the kitchen when the booking was created."
              action={<Badge tone="neutral">{event.mealType} menu</Badge>}
            />
            <div className="grid grid-cols-1 gap-x-8 px-5 py-3 sm:grid-cols-2">
              <div>
                <DataRow label="Restaurant partner" value={restaurant?.name ?? "—"} />
                <DataRow label="Guaranteed meals" value={`${event.guaranteedMeals}`} />
                <DataRow label="Flexible capacity" value={`${event.flexibleCapacity}`} />
                <DataRow label="Meal price" value={money(event.mealPrice)} />
                <DataRow label="Reservation fee" value={money(event.reservationFee)} />
              </div>
              <div>
                <DataRow label="Check-in opens" value={clock(event.checkInTime)} />
                <DataRow label="Final quantity deadline" value={clock(event.lockDeadline)} />
                <DataRow label="Lunch collection" value={clock(event.collectionTime)} />
                <DataRow label="Spending limit" value={money(event.spendingLimit)} />
                <DataRow label="Current bill" value={money(finance.finalBill)} />
              </div>
            </div>

            <div className="border-t border-line px-5 py-4">
              <p className="label-xs mb-2">Menu committed</p>
              <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                {event.menuItems.map((item) => (
                  <div key={item.name} className="flex items-center justify-between gap-3 rounded-md border border-line bg-sand/40 px-2.5 py-1.5">
                    <span className="flex items-center gap-2 text-[11.5px] text-ink-600">
                      <span className={`size-2 shrink-0 rounded-full ${item.type === "Veg" ? "bg-positive" : "bg-danger"}`} />
                      {item.name}
                    </span>
                    <span className="text-[10px] uppercase tracking-wide text-muted">{item.type}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="space-y-3 border-t border-line bg-sand/40 px-5 py-4">
              <div>
                <div className="mb-1.5 flex items-center justify-between text-[11.5px]">
                  <span className="text-muted">Attendance confirmations</span>
                  <span className="num">{stats.checkedIn}/{stats.confirmed}</span>
                </div>
                <Progress value={pct(stats.checkedIn, stats.confirmed)} tone="ink" />
              </div>
              <div>
                <div className="mb-1.5 flex items-center justify-between text-[11.5px]">
                  <span className="text-muted">Meal requests vs reserved capacity</span>
                  <span className="num">{stats.lunch}/{maxQty}</span>
                </div>
                <Progress value={pct(stats.lunch, maxQty)} />
              </div>
            </div>
          </Card>

          <ForecastPanel forecast={event.forecast} actual={stats.checkedIn ? stats.lunch : undefined} />

          <FinancePanel event={event} finance={finance} />

          <Card>
            <CardHeader
              title="Surplus capacity released"
              description="Slots the restaurant published for other campus students after the lock."
              action={<Link href="/demo/restaurant/capacity" className="text-[11px] font-medium text-orange">Kitchen view</Link>}
            />
            {offers.length === 0 ? (
              <EmptyState
                icon={<Store className="size-4" />}
                title="No surplus released yet"
                description={`${capacity.unused} unused slots stay with the kitchen until the final count is locked.`}
              />
            ) : (
              <div className="divide-y divide-line">
                {offers.map((offer) => (
                  <div key={offer.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
                    <div>
                      <p className="text-[12.5px] font-semibold">{offer.title}</p>
                      <p className="text-[10.5px] text-muted">
                        {offer.slots} slots · {money(offer.price)} each · pickup {clock(offer.pickupStart)}–{clock(offer.pickupEnd)}
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="num text-[11.5px] text-muted">{offer.slotsRemaining} left</span>
                      <OfferStatusBadge status={offer.status} />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>

        <div className="space-y-4">
          <div ref={lockRef}>
            <Card className={isLocked ? "border-positive/30" : "border-orange/35"}>
              <div className="flex items-center justify-between border-b border-line px-4 py-3">
                <p className="label-xs">Final quantity lock</p>
                {isLocked ? <Badge tone="positive" dot>Locked</Badge> : <Badge tone="warn" dot>Open</Badge>}
              </div>

              {isLocked ? (
                <div className="space-y-3 px-4 py-4">
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="size-4 text-positive" />
                    <p className="text-[12.5px] font-semibold">Final order sent to kitchen</p>
                  </div>
                  <div className="rounded-[8px] border border-line bg-sand/50 px-3 py-2.5">
                    <div className="grid grid-cols-2 gap-y-2">
                      <div>
                        <p className="label-xs">Guaranteed</p>
                        <p className="num mt-0.5 text-[15px] font-medium">{event.guaranteedMeals}</p>
                      </div>
                      <div>
                        <p className="label-xs">Additional</p>
                        <p className="num mt-0.5 text-[15px] font-medium">
                          {Math.max(0, (event.finalQuantity ?? 0) - event.guaranteedMeals)}
                        </p>
                      </div>
                      <div>
                        <p className="label-xs">Final quantity</p>
                        <p className="num mt-0.5 text-[15px] font-medium">{event.finalQuantity}</p>
                      </div>
                      <div>
                        <p className="label-xs">Unused</p>
                        <p className="num mt-0.5 text-[15px] font-medium">
                          {Math.max(0, maxQty - (event.finalQuantity ?? 0))}
                        </p>
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center justify-between text-[11.5px]">
                    <span className="text-muted">Kitchen acknowledgement</span>
                    <AckBadge ack={event.restaurantAck} />
                  </div>
                  <div className="flex items-center justify-between text-[11.5px]">
                    <span className="text-muted">Locked at</span>
                    <span className="num">
                      {event.lockedAt ? new Date(event.lockedAt).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" }) : "—"}
                    </span>
                  </div>
                  <p className="rounded-md border border-line bg-sand/50 px-2.5 py-2 text-[10.5px] leading-relaxed text-muted">
                    Locked quantities cannot change silently. Any revision needs a fresh kitchen acknowledgement.
                  </p>
                  {event.restaurantAck === "cannot-fulfil" && (
                    <div className="flex items-start gap-2 rounded-md border border-danger/25 bg-danger-tint/60 px-2.5 py-2 text-[11px] text-danger">
                      <XCircle className="mt-0.5 size-3.5 shrink-0" />
                      The kitchen cannot fulfil this quantity. Call the partner to renegotiate before prep starts.
                    </div>
                  )}
                </div>
              ) : (
                <div className="space-y-3.5 px-4 py-4">
                  <p className="text-[12px] leading-relaxed text-ink-600">
                    Confirm the exact count before {clock(event.lockDeadline)}. You pay for these meals plus the
                    guarantee and fee.
                  </p>
                  <div className="rounded-[8px] border border-line bg-sand/50 px-3 py-2.5 text-[11.5px]">
                    <div className="flex items-center justify-between">
                      <span className="text-muted">Guaranteed</span>
                      <span className="num font-medium">{event.guaranteedMeals}</span>
                    </div>
                    <div className="mt-1 flex items-center justify-between">
                      <span className="text-muted">Actual lunch requests</span>
                      <span className="num font-medium">{stats.lunch}</span>
                    </div>
                    <div className="mt-1 flex items-center justify-between">
                      <span className="text-muted">Unused capacity</span>
                      <span className="num font-medium">{Math.max(0, maxQty - quantity)}</span>
                    </div>
                  </div>

                  <div>
                    <label className="mb-1.5 block text-[12px] font-semibold text-ink-600">Final meal quantity</label>
                    <div className="flex items-center gap-2">
                      <Button
                        size="sm"
                        variant="secondary"
                        aria-label="Decrease quantity"
                        onClick={() => setQuantity((q) => clamp(q - 1, event.guaranteedMeals, maxQty))}
                      >
                        <Minus className="size-3.5" />
                      </Button>
                      <Input
                        type="number"
                        min={event.guaranteedMeals}
                        max={maxQty}
                        value={quantity}
                        onChange={(e) => setQuantity(clamp(Number(e.target.value) || event.guaranteedMeals, event.guaranteedMeals, maxQty))}
                        className="h-9 text-center text-[14px] font-medium"
                      />
                      <Button
                        size="sm"
                        variant="secondary"
                        aria-label="Increase quantity"
                        onClick={() => setQuantity((q) => clamp(q + 1, event.guaranteedMeals, maxQty))}
                      >
                        <Plus className="size-3.5" />
                      </Button>
                    </div>
                    <p className="mt-1.5 text-[10.5px] leading-relaxed text-muted">
                      Minimum {event.guaranteedMeals} (guaranteed), maximum {maxQty} (reserved capacity).
                    </p>
                  </div>

                  <div className="space-y-1 border-y border-line py-2">
                    <DataRow label="Meals billed" value={money(preview.mealsBilled * event.mealPrice)} />
                    <DataRow label="Reservation fee" value={money(event.reservationFee)} />
                    <DataRow label="Final bill" value={money(preview.finalBill)} />
                    <DataRow
                      label="Saving vs fixed"
                      value={<span className={preview.savings >= 0 ? "text-positive" : "text-danger"}>{money(preview.savings)}</span>}
                    />
                  </div>

                  <button
                    type="button"
                    onClick={() => setChecked((v) => !v)}
                    className="flex w-full items-start gap-2 text-left"
                  >
                    <span
                      className={`mt-0.5 grid size-4 shrink-0 place-items-center rounded border ${
                        checked ? "border-orange bg-orange text-white" : "border-line-strong bg-paper"
                      }`}
                    >
                      {checked && <CheckCircle2 className="size-3" />}
                    </span>
                    <span className="text-[11px] leading-relaxed text-ink-600">
                      I reviewed the financial impact and approve this final quantity for the kitchen.
                    </span>
                  </button>

                  <Button
                    className="w-full"
                    disabled={!checked}
                    icon={<Lock className="size-4" />}
                    onClick={() => setConfirmOpen(true)}
                  >
                    Lock {quantity} meals
                  </Button>

                  <div className="flex items-center gap-1.5 text-[10.5px] text-muted">
                    <Clock className="size-3" />
                    Deadline {clock(event.lockDeadline)} · demo clock keeps the lock open
                  </div>

                  <details className="rounded-md border border-line bg-sand/40 px-2.5 py-2">
                    <summary className="cursor-pointer text-[10.5px] font-medium text-muted">Demo control: missed deadline</summary>
                    <p className="mt-1.5 text-[10.5px] leading-relaxed text-muted">
                      Honour only the guaranteed {event.guaranteedMeals} meals and flag the shortfall, as the real
                      process would after the deadline.
                    </p>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="mt-1.5 px-0 text-danger hover:bg-transparent"
                      onClick={() => lockQuantity(event.id, event.guaranteedMeals, true)}
                    >
                      Simulate missed deadline
                    </Button>
                  </details>
                </div>
              )}
            </Card>
          </div>

          <Card>
            <CardHeader title="Kitchen partner" action={<Link href="/demo/restaurant/dashboard" className="text-[11px] font-medium text-orange">Open view</Link>} />
            <div className="px-4 py-3.5">
              <p className="text-[13px] font-semibold">{restaurant?.name}</p>
              <p className="mt-0.5 flex items-center gap-1 text-[11px] text-muted">
                <MapPin className="size-3" /> {restaurant?.area}
              </p>
              <div className="mt-3 space-y-1">
                <DataRow label="Manager" value={restaurant?.manager ?? "—"} mono={false} />
                <DataRow label="Ghost prep time" value={`${restaurant?.prepMinutes} min`} />
                <DataRow label="Kitchen status" value={event.kitchenStatus} mono={false} />
              </div>
              <div className="mt-3 flex items-center gap-2 rounded-md border border-line bg-sand/50 px-2.5 py-2">
                <ChefHat className="size-3.5 text-muted" />
                <p className="text-[10.5px] leading-relaxed text-muted">
                  {event.restaurantAck === "accepted"
                    ? "Kitchen accepted the flexible booking."
                    : event.restaurantAck === "cannot-fulfil"
                      ? "Kitchen cannot fulfil the current quantity."
                      : "Waiting for the final quantity acknowledgement."}
                </p>
              </div>
            </div>
          </Card>

          <Card>
            <CardHeader
              title="Check-in snapshot"
              action={<Link href="/demo/organiser/check-in" className="text-[11px] font-medium text-orange">Manage</Link>}
            />
            <div className="divide-y divide-line">
              {eventCheckIns.slice(0, 5).map((checkIn) => {
                const student = state.students.find((s) => s.id === checkIn.studentId);
                return (
                  <div key={checkIn.id} className="flex items-center justify-between gap-2 px-4 py-2">
                    <div className="min-w-0">
                      <p className="truncate text-[11.5px] font-medium">{student?.name}</p>
                      <p className="num text-[10px] text-muted">{student?.rollNo}</p>
                    </div>
                    {checkIn.meal === "collect" ? (
                      <Badge tone="orange">Lunch</Badge>
                    ) : checkIn.meal === "skip" ? (
                      <Badge tone="neutral">Skip</Badge>
                    ) : (
                      <Badge tone="warn">Pending</Badge>
                    )}
                  </div>
                );
              })}
              {eventCheckIns.length === 0 && (
                <EmptyState
                  icon={<ScanLine className="size-4" />}
                  title="No check-ins yet"
                  description="Students will appear here as they scan at the gate."
                  action={
                    <Link href="/demo/organiser/check-in">
                      <Button size="sm" variant="secondary">Open check-in desk</Button>
                    </Link>
                  }
                />
              )}
            </div>
            <div className="flex items-center justify-between border-t border-line px-4 py-2.5">
              <span className="text-[10.5px] text-muted">Meal tickets issued</span>
              <span className="num text-[10.5px]">
                {state.tickets.filter((t) => t.eventId === event.id).length}
              </span>
            </div>
          </Card>

          <Card>
            <CardHeader title="Event facts" />
            <div className="px-4 py-3">
              <DataRow label="Category" value={event.category} mono={false} />
              <DataRow label="Date" value={dateLabel(event.date)} mono={false} />
              <DataRow label="Start / end" value={`${clock(event.startTime)} – ${clock(event.endTime)}`} />
              <DataRow label="Expected registrations" value={event.expectedRegistrations} />
              <DataRow label="Confirmed attendees" value={event.confirmedAttendees} />
              <DataRow label="Created" value={new Date(event.createdAt).toLocaleDateString("en-IN")} mono={false} />
            </div>
            <div className="flex items-center gap-1.5 border-t border-line px-4 py-2.5 text-[10.5px] text-muted">
              <CalendarDays className="size-3" />
              {pct(stats.checkedIn, stats.confirmed)}% of confirmations checked in
            </div>
          </Card>
        </div>
      </div>

      <Dialog
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        title={`Lock ${quantity} meals?`}
        description="This sends the final count to the kitchen and starts the preparation schedule."
        footer={
          <>
            <Button variant="secondary" onClick={() => setConfirmOpen(false)}>Cancel</Button>
            <Button
              icon={<Lock className="size-4" />}
              onClick={() => {
                lockQuantity(event.id, quantity);
                setConfirmOpen(false);
                setChecked(false);
              }}
            >
              Confirm final quantity
            </Button>
          </>
        }
      >
        <div className="space-y-2.5">
          <div className="flex items-center justify-between rounded-md border border-line bg-sand/60 px-3 py-2">
            <span className="text-[12px] text-muted">Guaranteed + additional</span>
            <span className="num text-[12.5px] font-medium">
              {event.guaranteedMeals} + {Math.max(0, quantity - event.guaranteedMeals)} = {quantity}
            </span>
          </div>
          <div className="flex items-center justify-between rounded-md border border-line bg-sand/60 px-3 py-2">
            <span className="text-[12px] text-muted">Final bill</span>
            <span className="num text-[12.5px] font-medium">{money(preview.finalBill)}</span>
          </div>
          <div className="flex items-center justify-between rounded-md border border-orange/25 bg-orange-tint/50 px-3 py-2">
            <span className="text-[12px] text-ink-600">Saving vs fixed booking</span>
            <span className="num text-[12.5px] font-medium">{money(preview.savings)}</span>
          </div>
          <p className="flex items-start gap-1.5 text-[10.5px] leading-relaxed text-muted">
            <AlertTriangle className="mt-0.5 size-3 shrink-0" />
            After locking, the quantity cannot change without a new restaurant acknowledgement.
          </p>
        </div>
      </Dialog>

      <p className="flex items-center gap-1.5 text-[10.5px] text-muted">
        <UtensilsCrossed className="size-3" />
        Financial figures are illustrative and calculated live from the shared demo state.
      </p>
    </div>
  );
}
