"use client";

import Link from "next/link";
import {
  ArrowRight,
  CalendarDays,
  Check,
  CheckCircle2,
  Clock,
  MapPin,
  QrCode,
  ShoppingBag,
  Ticket,
  UtensilsCrossed,
} from "lucide-react";
import { Badge, Button, Card, EmptyState, Progress } from "@/components/ui";
import { PageHeader } from "@/components/shared";
import { DEMO_EVENT_ID } from "@/lib/seed";
import { useApp, useCurrentStudent } from "@/lib/store";
import { clock, countdown, dateLabel, money, pct, shortDate } from "@/lib/utils";

export default function StudentHome() {
  const { state } = useApp();
  const student = useCurrentStudent();
  const event = state.events.find((e) => e.id === DEMO_EVENT_ID) ?? state.events[0];
  const restaurant = state.restaurants.find((r) => r.id === event.restaurantId);
  const checkIn = state.checkIns.find((c) => c.eventId === event.id && c.studentId === student.id);
  const ticket = state.tickets.find((t) => t.eventId === event.id && t.studentId === student.id && t.source === "event");
  const firstName = student.name.split(" ")[0];
  const isLocked = event.status === "locked" || event.status === "completed";

  const liveOffers = state.offers.filter((o) => o.status === "live" && o.slotsRemaining > 0);
  const otherEvents = state.events.filter((e) => e.id !== event.id);

  const stepIndex = !checkIn ? 1 : !checkIn.meal ? 2 : 3;

  return (
    <div className="mx-auto max-w-2xl space-y-5 lg:max-w-none">
      <PageHeader
        eyebrow={student.campus}
        title={`Hi, ${firstName}`}
        description={`${student.rollNo} · ${student.department} · ${student.year}`}
      />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1.35fr_1fr]">
        <div className="space-y-4">
          <Card className="overflow-hidden">
            <div className="flex items-start gap-3 border-b border-line px-4 py-3.5">
              <span className="grid size-9 shrink-0 place-items-center rounded-[8px] border border-orange/25 bg-orange-tint text-orange-dark">
                <UtensilsCrossed className="size-4" />
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <Badge tone="orange" dot>Today · Live</Badge>
                  <EventPhaseBadge status={event.status} />
                </div>
                <h2 className="mt-1.5 font-display text-[16px] font-semibold leading-tight">{event.name}</h2>
                <p className="mt-0.5 text-[11.5px] text-muted">
                  {event.category} · {dateLabel(event.date)}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-3 divide-x divide-line border-b border-line">
              <div className="px-4 py-3">
                <p className="label-xs">Lunch</p>
                <p className="num mt-1 text-[13px] font-medium">{clock(event.collectionTime)}</p>
              </div>
              <div className="px-4 py-3">
                <p className="label-xs">Restaurant</p>
                <p className="mt-1 truncate text-[12px] font-medium" title={restaurant?.name}>
                  {restaurant?.name}
                </p>
              </div>
              <div className="px-4 py-3">
                <p className="label-xs">Meal</p>
                <p className="mt-1 text-[12px] font-medium">{event.mealName}</p>
              </div>
            </div>

            {/* steps */}
            <div className="flex items-center gap-1.5 px-4 pt-3.5">
              {["Registered", "Checked in", "Lunch choice"].map((label, i) => {
                const done = stepIndex > i;
                const active = stepIndex === i;
                return (
                  <div key={label} className="flex flex-1 items-center gap-1.5">
                    <span
                      className={`grid size-5 shrink-0 place-items-center rounded-full border text-[10px] font-semibold ${
                        done
                          ? "border-positive bg-positive text-white"
                          : active
                            ? "border-orange bg-orange text-white"
                            : "border-line-strong text-muted"
                      }`}
                    >
                      {done ? <Check className="size-3" /> : i + 1}
                    </span>
                    <span className={`text-[10.5px] ${active ? "font-semibold text-ink" : "text-muted"}`}>{label}</span>
                    {i < 2 && <span className={`h-px flex-1 ${stepIndex > i + 1 ? "bg-positive" : "bg-line"}`} />}
                  </div>
                );
              })}
            </div>

            <div className="px-4 py-4">
              {!checkIn && !isLocked && (
                <>
                  <p className="text-[12px] leading-relaxed text-ink-600">
                    You&apos;re on the confirmed list. Check in at the gate to tell the kitchen whether you want lunch.
                  </p>
                  <Link href="/demo/student/check-in" className="mt-3 block">
                    <Button size="lg" className="w-full" icon={<QrCode className="size-4" />}>
                      Check in for lunch
                    </Button>
                  </Link>
                  <p className="mt-2 text-center text-[10.5px] text-muted">
                    Check-in is open · final count locks at {clock(event.lockDeadline)}
                  </p>
                </>
              )}

              {!checkIn && isLocked && (
                <>
                  <p className="text-[12px] leading-relaxed text-ink-600">
                    The final meal count for this event is already locked with the kitchen, so check-in and lunch
                    requests are closed. Look for discounted surplus meals instead.
                  </p>
                  <Link href="/demo/student/offers" className="mt-3 block">
                    <Button size="lg" variant="secondary" className="w-full" icon={<ShoppingBag className="size-4" />}>
                      Browse discounted campus meals
                    </Button>
                  </Link>
                  <p className="mt-2 text-center text-[10.5px] text-muted">
                    Count locked at {event.finalQuantity} meals · lunch at {clock(event.collectionTime)}
                  </p>
                </>
              )}

              {checkIn && !checkIn.meal && (
                <>
                  <p className="text-[12px] leading-relaxed text-ink-600">
                    You&apos;re checked in. One last thing — will you collect lunch?
                  </p>
                  <Link href="/demo/student/check-in" className="mt-3 block">
                    <Button size="lg" className="w-full">Choose lunch or skip</Button>
                  </Link>
                </>
              )}

              {checkIn?.meal === "collect" && ticket && (
                <div className="rounded-[10px] border border-orange/30 bg-orange-tint/45 px-4 py-3.5">
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="size-4 text-positive" />
                    <p className="text-[12.5px] font-semibold">Lunch confirmed</p>
                  </div>
                  <div className="mt-2.5 flex items-end justify-between gap-3">
                    <div>
                      <p className="label-xs">Pickup token</p>
                      <p className="num mt-1 text-[24px] font-medium leading-none tracking-tight">{ticket.token}</p>
                    </div>
                    <Badge tone={ticket.status === "redeemed" ? "neutral" : "positive"} dot>
                      {ticket.status === "redeemed" ? "Collected" : "Valid"}
                    </Badge>
                  </div>
                  <p className="mt-2 text-[11px] text-muted">
                    {restaurant?.name} · collect at {clock(event.collectionTime)}
                  </p>
                  <Link href={`/demo/student/ticket/${ticket.id}`} className="mt-3 block">
                    <Button size="md" variant="dark" className="w-full" icon={<Ticket className="size-4" />}>
                      View meal ticket
                    </Button>
                  </Link>
                </div>
              )}

              {checkIn?.meal === "skip" && (
                <div className="rounded-[10px] border border-line bg-sand/60 px-4 py-3.5">
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="size-4 text-positive" />
                    <p className="text-[12.5px] font-semibold">You&apos;re checked in</p>
                  </div>
                  <p className="mt-1.5 text-[11.5px] leading-relaxed text-muted">
                    No lunch requested. Changed your mind? Keep an eye on discounted surplus meals once the kitchen
                    releases capacity.
                  </p>
                  <Link href="/demo/student/offers" className="mt-3 block">
                    <Button size="md" variant="secondary" className="w-full" icon={<ShoppingBag className="size-4" />}>
                      Browse discounted meals
                    </Button>
                  </Link>
                </div>
              )}
            </div>

            <div className="flex items-center justify-between gap-2 border-t border-line bg-sand/45 px-4 py-2.5 text-[10.5px] text-muted">
              <span className="inline-flex items-center gap-1">
                <Clock className="size-3" /> Lunch at {clock(event.collectionTime)}
              </span>
              <span className="inline-flex items-center gap-1">
                <MapPin className="size-3" /> {restaurant?.area}
              </span>
            </div>
          </Card>

          <div>
            <div className="mb-2.5 flex items-center justify-between">
              <p className="label-xs">Available discounted campus meals</p>
              <Link href="/demo/student/offers" className="inline-flex items-center gap-1 text-[11px] font-medium text-orange">
                See all <ArrowRight className="size-3" />
              </Link>
            </div>
            {liveOffers.length === 0 ? (
              <Card>
                <EmptyState
                  icon={<ShoppingBag className="size-4" />}
                  title="No surplus meals live right now"
                  description="When the kitchen releases unused capacity after the final count lock, discounted meals appear here."
                  action={
                    <Link href="/demo/student/offers">
                      <Button size="sm" variant="secondary">Open marketplace</Button>
                    </Link>
                  }
                />
              </Card>
            ) : (
              <div className="grid gap-3">
                {liveOffers.slice(0, 2).map((offer) => {
                  const restaurantForOffer = state.restaurants.find((r) => r.id === offer.restaurantId);
                  return (
                    <Link key={offer.id} href="/demo/student/offers" className="group">
                      <Card className="flex gap-3 p-2.5 transition-colors group-hover:border-ink/25">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={offer.image}
                          alt={offer.title}
                          className="size-[74px] shrink-0 rounded-[7px] border border-line object-cover"
                        />
                        <div className="min-w-0 flex-1 py-0.5">
                          <div className="flex items-start justify-between gap-2">
                            <p className="text-[12.5px] font-semibold leading-snug text-ink">{offer.title}</p>
                            <Badge tone="positive">Live</Badge>
                          </div>
                          <p className="mt-0.5 text-[10.5px] text-muted">{restaurantForOffer?.name}</p>
                          <div className="mt-1.5 flex items-center gap-2">
                            <span className="num text-[14px] font-medium text-orange-dark">{money(offer.price)}</span>
                            <span className="num text-[11px] text-muted line-through">{money(offer.originalPrice)}</span>
                            <span className="ml-auto num text-[10.5px] text-muted">{offer.slotsRemaining} left</span>
                          </div>
                          <div className="mt-1.5 flex items-center justify-between text-[10px] text-muted">
                            <span>Pickup {clock(offer.pickupStart)}–{clock(offer.pickupEnd)}</span>
                            <span className="num">{countdown(offer.expiresAt)}</span>
                          </div>
                        </div>
                      </Card>
                    </Link>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        <div className="space-y-4">
          <Card>
            <div className="flex items-center justify-between border-b border-line px-4 py-3">
              <p className="label-xs">Quick links</p>
              <CalendarDays className="size-3.5 text-muted" />
            </div>
            <div className="divide-y divide-line">
              <Link href="/demo/student/orders" className="flex items-center justify-between px-4 py-3 hover:bg-sand/50">
                <span className="flex items-center gap-2.5 text-[12px] font-medium">
                  <Ticket className="size-4 text-muted" /> My orders &amp; tokens
                </span>
                <ArrowRight className="size-3.5 text-muted" />
              </Link>
              <Link href="/demo/student/check-in" className="flex items-center justify-between px-4 py-3 hover:bg-sand/50">
                <span className="flex items-center gap-2.5 text-[12px] font-medium">
                  <QrCode className="size-4 text-muted" /> My check-in pass
                </span>
                <ArrowRight className="size-3.5 text-muted" />
              </Link>
              <Link href="/demo/student/offers" className="flex items-center justify-between px-4 py-3 hover:bg-sand/50">
                <span className="flex items-center gap-2.5 text-[12px] font-medium">
                  <ShoppingBag className="size-4 text-muted" /> Discounted meals
                </span>
                <ArrowRight className="size-3.5 text-muted" />
              </Link>
            </div>
          </Card>

          <Card>
            <div className="flex items-center justify-between border-b border-line px-4 py-3">
              <p className="label-xs">Your event demand</p>
              <span className="num text-[10.5px] text-muted">{pct(event.confirmedStudentIds.length, event.registeredStudentIds.length)}% confirmed</span>
            </div>
            <div className="space-y-3 px-4 py-3.5">
              <div>
                <div className="mb-1 flex justify-between text-[10.5px] text-muted">
                  <span>Registrations</span>
                  <span className="num">{event.registeredStudentIds.length}</span>
                </div>
                <Progress value={100} tone="ink" height={4} />
              </div>
              <div>
                <div className="mb-1 flex justify-between text-[10.5px] text-muted">
                  <span>Checked in</span>
                  <span className="num">{state.checkIns.filter((c) => c.eventId === event.id).length}</span>
                </div>
                <Progress
                  value={pct(state.checkIns.filter((c) => c.eventId === event.id).length, event.confirmedStudentIds.length)}
                  height={4}
                />
              </div>
              <p className="text-[10px] leading-relaxed text-muted">
                Live from the shared event state. Your check-in changes these numbers for the organiser too.
              </p>
            </div>
          </Card>

          <Card>
            <div className="flex items-center justify-between border-b border-line px-4 py-3">
              <p className="label-xs">Other events on campus</p>
            </div>
            <div className="divide-y divide-line">
              {otherEvents.map((e) => (
                <div key={e.id} className="flex items-center justify-between gap-3 px-4 py-2.5">
                  <div className="min-w-0">
                    <p className="truncate text-[12px] font-medium">{e.name}</p>
                    <p className="text-[10px] text-muted">{shortDate(e.date)} · {e.category}</p>
                  </div>
                  <Badge tone="outline">{e.status === "completed" ? "Done" : e.status}</Badge>
                </div>
              ))}
              {otherEvents.length === 0 && (
                <p className="px-4 py-5 text-center text-[11px] text-muted">No other events yet.</p>
              )}
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}

function EventPhaseBadge({ status }: { status: string }) {
  if (status === "locked") return <Badge tone="positive" dot>Final count locked</Badge>;
  if (status === "completed") return <Badge tone="neutral">Completed</Badge>;
  return <Badge tone="neutral">Check-in open</Badge>;
}
