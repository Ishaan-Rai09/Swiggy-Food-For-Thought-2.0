"use client";

import Link from "next/link";
import { ArrowRight, Check, CheckCircle2, Clock, MapPin, QrCode, ShoppingBag, Ticket, UtensilsCrossed } from "lucide-react";
import { Badge, Button, Card, EmptyState } from "@/components/real/ui";
import { EventStatusBadge, PageHeader, QrPlate } from "@/components/real/shared";
import { useReal } from "@/lib/real/store";
import { checkInPayload } from "@/lib/qr";
import { clock, countdown, dateLabel } from "@/lib/utils";

export default function StudentHome() {
  const { state, loading, act, toast } = useReal();
  if (loading || !state) return <div className="py-20 text-center text-[12.5px] text-muted">Loading your events…</div>;

  const userId = state.meta.user.id;
  const serverNow = new Date(state.meta.serverTime).getTime();
  const student = state.students.find((s) => s.id === userId);
  const firstName = state.meta.user.name.split(" ")[0];
  const events = state.events;
  const liveOffers = state.offers.filter((o) => o.status === "live" && o.slotsRemaining > 0);

  async function register(eventId: string) {
    const res = await act("register", { eventId });
    if (res.ok) toast("Attendance confirmed", "success", res.message);
  }

  async function checkIn(eventId: string) {
    const res = await act("checkIn", { eventId, meal: null, method: "student-app" });
    if (res.ok) toast("Checked in", "success", "Now choose: collect lunch or skip.");
  }

  async function choose(eventId: string, meal: "collect" | "skip") {
    const res = await act("chooseMeal", { eventId, meal });
    if (res.ok) toast(meal === "collect" ? "Lunch confirmed" : "Lunch skipped", meal === "collect" ? "success" : "info", res.message);
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={student?.campus ?? state.campus}
        title={`Hi, ${firstName}`}
        description={student ? `${student.rollNo} · ${student.department} · ${student.year}` : state.meta.user.email}
        actions={
          liveOffers.length > 0 ? (
            <Link href="/student/offers" className="inline-flex h-10 items-center gap-1.5 rounded-full border border-orange/30 bg-orange-tint px-3.5 text-[13px] font-medium text-orange-dark hover:border-orange/60">
              <ShoppingBag className="size-4" /> {liveOffers.length} surplus meal{liveOffers.length === 1 ? "" : "s"} available
            </Link>
          ) : undefined
        }
      />

      {events.length === 0 ? (
        <Card>
          <EmptyState
            icon={<UtensilsCrossed className="size-4" />}
            title="No events on your campus yet"
            description="Your organiser has not published an event for this campus. Check back later."
          />
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
          {events.map((event) => {
            const restaurant = state.restaurants.find((r) => r.id === event.restaurantId);
            const registered = event.registeredStudentIds.includes(userId);
            const checkin = state.checkIns.find((c) => c.eventId === event.id && c.studentId === userId);
            const ticket = state.tickets.find((t) => t.eventId === event.id && t.studentId === userId && t.source === "event");
            const isLocked = event.status === "locked" || event.status === "completed";
            const expired = new Date(event.date + "T23:59:59").getTime() < serverNow;

            return (
              <Card key={event.id} className="overflow-hidden">
                <div className="flex items-start gap-3 border-b border-line px-4 py-3.5">
                  <span className="grid size-9 shrink-0 place-items-center rounded-[14px] border border-orange/25 bg-orange-tint text-orange-dark">
                    <UtensilsCrossed className="size-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <EventStatusBadge status={event.status} />
                      {registered && <Badge tone="positive" dot>You are confirmed</Badge>}
                    </div>
                    <h2 className="mt-1.5 font-grotesk text-[16px] font-semibold leading-tight">{event.name}</h2>
                    <p className="mt-0.5 text-[11.5px] text-muted">{event.category} · {dateLabel(event.date)}</p>
                  </div>
                </div>

                <div className="grid grid-cols-3 divide-x divide-line border-b border-line">
                  <div className="px-4 py-3">
                    <p className="real-eyebrow">Lunch</p>
                    <p className="num mt-1 text-[13px] font-medium">{clock(event.collectionTime)}</p>
                  </div>
                  <div className="min-w-0 px-4 py-3">
                    <p className="real-eyebrow">Kitchen</p>
                    <p className="mt-1 break-words text-[11.5px] font-medium leading-tight" title={restaurant?.name}>{restaurant?.name ?? "—"}</p>
                  </div>
                  <div className="px-4 py-3">
                    <p className="real-eyebrow">Meal</p>
                    <p className="mt-1 truncate text-[12px] font-medium">{event.mealName}</p>
                  </div>
                </div>

                <div className="space-y-3 px-4 py-4">
                  {expired && (
                    <p className="text-[12px] leading-relaxed text-ink-600">This event has passed. Your meal history stays in “My Meals”.</p>
                  )}

                  {!expired && !registered && event.status === "confirmed" && (
                    <>
                      <p className="text-[12px] leading-relaxed text-ink-600">
                        Your organiser booked this event for your campus. Confirm attendance so the kitchen can plan.
                      </p>
                      <Button size="lg" className="w-full" onClick={() => void register(event.id)} icon={<CheckCircle2 className="size-4" />}>
                        Confirm attendance
                      </Button>
                      <p className="text-center text-[10.5px] text-muted">Free for students. Your organiser pays the kitchen.</p>
                    </>
                  )}

                  {!expired && registered && !checkin && event.status === "confirmed" && (
                    <>
                      <div className="flex flex-col items-center gap-3 rounded-[20px] border border-line bg-sand/40 px-4 py-4 sm:flex-row sm:items-center">
                        <QrPlate value={state.meta.passes?.[event.id] ?? checkInPayload(event.id, userId)} size={104} />
                        <div className="min-w-0 flex-1">
                          <p className="text-[12.5px] font-semibold text-ink">Show this gate pass at the desk</p>
                          <p className="mt-1 text-[11.5px] leading-relaxed text-muted">
                            The organiser desk scans it, or check in here yourself. Check-in closes when the final count locks.
                          </p>
                          <Button className="mt-3 w-full sm:w-auto" onClick={() => void checkIn(event.id)} icon={<QrCode className="size-4" />}>
                            Check in now
                          </Button>
                        </div>
                      </div>
                      <p className="flex items-center justify-center gap-1.5 text-[10.5px] text-muted">
                        <Clock className="size-3" /> Countdown to lock: {countdown(`${event.date}T${event.lockDeadline}:00`)}
                      </p>
                    </>
                  )}

                  {!expired && checkin && !checkin.meal && event.status === "confirmed" && (
                    <>
                      <div className="flex items-center gap-2 rounded-[14px] border border-positive/25 bg-positive-tint px-3 py-2 text-[12px] text-ink-600">
                        <Check className="size-3.5 text-positive" /> You are checked in at {new Date(checkin.at).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" })}
                      </div>
                      <p className="text-[12.5px] font-semibold text-ink">Will you collect lunch at {clock(event.collectionTime)}?</p>
                      <div className="grid grid-cols-2 gap-2">
                        <Button onClick={() => void choose(event.id, "collect")}>Collect lunch</Button>
                        <Button variant="secondary" onClick={() => void choose(event.id, "skip")}>
                          Skip lunch
                        </Button>
                      </div>
                    </>
                  )}

                  {checkin && checkin.meal === "collect" && (
                    <>
                      <div className="flex items-center justify-between gap-3 rounded-[14px] border border-positive/25 bg-positive-tint px-3.5 py-3">
                        <div>
                          <p className="text-[12.5px] font-semibold text-ink">Event meal requested</p>
                          <p className="mt-0.5 text-[11px] text-ink-600">Included in your event registration. Your organiser pays the kitchen.</p>
                        </div>
                        {ticket && <Badge tone={ticket.status === "redeemed" ? "neutral" : "positive"} dot>{ticket.status === "redeemed" ? "Collected" : "Token ready"}</Badge>}
                      </div>
                      {ticket && (
                        <Link href={`/student/ticket/${ticket.id}`} className="block">
                          <Button size="lg" className="w-full" variant={ticket.status === "redeemed" ? "secondary" : "primary"} icon={<Ticket className="size-4" />}>
                            {ticket.status === "redeemed" ? "View collected token" : `View meal token ${ticket.token}`}
                          </Button>
                        </Link>
                      )}
                      {event.status === "confirmed" && ticket?.status === "valid" && (
                        <button onClick={() => void choose(event.id, "skip")} className="w-full text-center text-[10.5px] font-medium text-muted underline-offset-2 hover:text-ink hover:underline">
                          I no longer need this meal (before the deadline)
                        </button>
                      )}
                    </>
                  )}

                  {checkin && checkin.meal === "skip" && (
                    <>
                      <p className="text-[12px] leading-relaxed text-ink-600">You checked in and skipped lunch. Your organiser sees this and the kitchen does not prepare a meal for you.</p>
                      {event.status === "confirmed" && (
                        <Button variant="secondary" className="w-full" onClick={() => void choose(event.id, "collect")}>
                          Actually, I need a meal
                        </Button>
                      )}
                    </>
                  )}

                  {!expired && isLocked && !checkin && (
                    <p className="text-[12px] leading-relaxed text-ink-600">
                      The final meal count is locked with the kitchen, so check-in is closed for this event. You can still buy a discounted campus surplus meal if one is live.
                    </p>
                  )}

                  {registered && (
                    <p className="flex items-center gap-1.5 text-[10.5px] text-muted">
                      <MapPin className="size-3" /> {event.campus} · {event.guaranteedMeals} guaranteed + {event.flexibleCapacity} flexible
                    </p>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <Card className="px-5 py-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-[12.5px] font-semibold text-ink">Campus food marketplace</p>
            <p className="mt-0.5 text-[11.5px] text-muted">Unused kitchen capacity released at a discount. Separate from event meals — you pay for these yourself.</p>
          </div>
          <Link href="/student/offers" className="inline-flex items-center gap-1 text-[12px] font-medium text-orange hover:text-orange-dark">
            See available meals <ArrowRight className="size-3.5" />
          </Link>
        </div>
      </Card>
    </div>
  );
}
