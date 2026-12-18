"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { AlertTriangle, ArrowLeft, CheckCircle2, CreditCard, Lock, ScanLine, Users } from "lucide-react";
import { useState } from "react";
import { Badge, Button, Card, CardHeader, EmptyState } from "@/components/real/ui";
import { BookingBadge, DataRow, EventStatusBadge, MetricCard, OfferStatusBadge, OrderStatusBadge, PageHeader } from "@/components/real/shared";
import { ForecastPanel } from "@/components/real/forecast-panel";
import { OnlineCheckout } from "@/components/real/online-checkout";
import { useReal } from "@/lib/real/store";
import { eventStats } from "@/lib/engine";
import { paidTotal, realFinance, studentPurchases } from "@/lib/real/finance";
import { clock, dateLabel, dateTimeLabel, money, plural } from "@/lib/utils";

export default function OrganiserEventDetail() {
  const params = useParams<{ id: string }>();
  const eventId = String(params.id);
  const { state, loading, act, receiveState, toast } = useReal();
  const [lockBusy, setLockBusy] = useState(false);
  const [payBusy, setPayBusy] = useState(false);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [acceptShortfall, setAcceptShortfall] = useState(false);

  if (loading || !state) return <div className="py-20 text-center text-[12.5px] text-muted">Loading event…</div>;
  const event = state.events.find((e) => e.id === eventId);
  if (!event) {
    return (
      <Card className="px-5 py-10 text-center">
        <p className="text-[13px] font-semibold">Event not found</p>
        <p className="mt-1 text-[12px] text-muted">It may belong to another organiser or was removed.</p>
        <Link href="/organiser/events" className="mt-4 inline-flex text-[12.5px] font-medium text-orange">
          Back to my events
        </Link>
      </Card>
    );
  }

  const ev = event;
  const restaurant = state.restaurants.find((r) => r.id === ev.restaurantId);
  const stats = eventStats(event, state.checkIns);
  const bookingStatus = ev.bookingStatus ?? "accepted";
  const approvedGuaranteed = ev.approvedGuaranteed ?? ev.guaranteedMeals;
  const approvedFlexible = ev.approvedFlexible ?? ev.flexibleCapacity;
  const maxApproved = ev.maxApprovedCapacity ?? approvedGuaranteed + approvedFlexible;
  const isRequested = bookingStatus === "requested" || ev.status === "requested";
  const isRejected = bookingStatus === "rejected" || ev.status === "rejected";
  const isLocked = ev.status === "locked" || ev.status === "completed";
  const finance = realFinance(event, stats.lunch);
  const paid = paidTotal(event.id, state.payments);
  const due = finance.isLocked ? Math.max(0, finance.finalBill - paid) : 0;
  const eventPayments = state.payments.filter((p) => p.eventId === event.id);
  const pendingPayment = eventPayments.find((p) => p.status === "pending");
  const eventOffers = state.offers.filter((o) => o.eventId === event.id);
  const eventOrders = state.orders.filter((o) => o.eventId === event.id);
  const purchases = studentPurchases(event.id, state.orders);
  const registered = event.registeredStudentIds
    .map((id) => state.students.find((s) => s.id === id))
    .filter((s): s is NonNullable<typeof s> => Boolean(s));

  // Server rule mirrored for display only; the server recomputes it on lock.
  const finalQuantity = Math.min(Math.max(approvedGuaranteed, stats.lunch), maxApproved);
  const shortfall = Math.max(0, stats.lunch - maxApproved);
  const unusedFlexible = Math.max(0, approvedFlexible - Math.max(0, finalQuantity - approvedGuaranteed));

  async function lock() {
    setLockBusy(true);
    const result = await act("lock", { eventId: ev.id, ...(shortfall > 0 ? { acceptShortfall: true } : {}) });
    setLockBusy(false);
    if (result.ok) toast("Final quantity locked", "success", result.message);
  }

  async function payOffline() {
    setPayBusy(true);
    const result = await act("payOffline", { eventId: ev.id });
    setPayBusy(false);
    if (result.ok) toast("Offline payment recorded", "success", result.message);
  }

  function payOnline() {
    setCheckoutOpen(true);
  }

  return (
    <div className="space-y-6">
      <Link href="/organiser/events" className="inline-flex items-center gap-1.5 text-[12px] font-medium text-ink-600 hover:text-ink">
        <ArrowLeft className="size-3.5" /> All events
      </Link>

      <PageHeader
        eyebrow={`${event.category} · ${event.campus.split(",")[0]}`}
        title={event.name}
        description={`${dateLabel(event.date)} · ${restaurant?.name ?? "Kitchen"} · check-in ${clock(event.checkInTime)} · lock at ${clock(event.lockDeadline)} · lunch at ${clock(event.collectionTime)}${event.collectionLocation ? ` · ${event.collectionLocation}` : ""}`}
        actions={
          <>
            <EventStatusBadge status={event.status} />
            <BookingBadge status={bookingStatus} />
            {event.status === "confirmed" && (
              <Link
                href="/organiser/check-in"
                className="inline-flex h-10 items-center gap-1.5 rounded-full border border-line-strong bg-paper px-3.5 text-[13px] font-medium text-ink hover:bg-sand"
              >
                <ScanLine className="size-4" /> Check-in desk
              </Link>
            )}
          </>
        }
      />

      {event.description && <p className="max-w-3xl text-[12.5px] leading-relaxed text-ink-600">{event.description}</p>}

      {isRequested && (
        <Card className="border-warn/30 bg-warn-tint/40">
          <div className="flex items-start gap-3 px-4 py-3.5">
            <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warn" />
            <div>
              <p className="text-[12.5px] font-semibold">Booking request waiting for your acceptance</p>
              <p className="mt-1 text-[11.5px] leading-relaxed text-ink-600">
                Requested {ev.requestedGuaranteed ?? approvedGuaranteed} guaranteed + {ev.requestedFlexible ?? approvedFlexible} flexible meals. Students cannot register until you accept (or revise) the booking in Event bookings.
              </p>
            </div>
          </div>
        </Card>
      )}

      {isRejected && (
        <Card className="border-danger/30 bg-danger-tint/50">
          <div className="flex items-start gap-3 px-4 py-3.5">
            <AlertTriangle className="mt-0.5 size-4 shrink-0 text-danger" />
            <div>
              <p className="text-[12.5px] font-semibold">This booking was rejected</p>
              <p className="mt-1 text-[11.5px] leading-relaxed text-ink-600">Create a new booking with revised quantities if you still need this event. This booking is closed for registration.</p>
            </div>
          </div>
        </Card>
      )}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <MetricCard label="Registered" value={stats.registered} hint={`${stats.confirmed} confirmed`} />
        <MetricCard label="Checked in" value={stats.checkedIn} hint={`${stats.pendingCheckIn} pending`} />
        <MetricCard label="Meal requests" value={stats.lunch} hint={`${stats.skip} skipped · ${stats.pendingChoice} no choice`} icon={<Users className="size-4" />} />
        <MetricCard label="Final event meals" value={isLocked ? ev.finalQuantity ?? approvedGuaranteed : finalQuantity} hint={isLocked ? "Locked for kitchen" : `Guaranteed ${approvedGuaranteed} · max ${maxApproved}`} />
        <MetricCard
          label={isLocked ? "Organiser bill" : "Max exposure"}
          value={money(isLocked ? finance.finalBill : maxApproved * event.mealPrice + event.reservationFee)}
          hint={isLocked ? `${money(finance.savings)} ${finance.savings >= 0 ? "saved" : "over"} vs fixed` : `${approvedGuaranteed} guaranteed + ${approvedFlexible} flexible`}
          emphasis
        />
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[1.1fr_0.9fr]">
        <div className="space-y-4">
          <Card>
            <CardHeader
              eyebrow="Final demand control"
              title={isLocked ? "Final quantity locked" : "Confirm the final event meal quantity"}
              description={
                isRequested || isRejected
                  ? "Accept the booking in Event bookings first."
                  : isLocked
                    ? "New check-ins and meal choices are closed. The kitchen prepares only the confirmed event meals."
                    : `${stats.lunch} eligible students requested a meal. Final quantity = max(${approvedGuaranteed} guaranteed, ${stats.lunch} requests), capped at ${maxApproved} approved capacity.`
              }
              action={<Badge tone={isLocked ? "positive" : "orange"} dot>{isLocked ? "Locked" : "Open"}</Badge>}
            />
            <div className="space-y-3.5 px-5 py-4">
              {isRequested || isRejected ? (
                <p className="text-[12px] leading-relaxed text-muted">
                  {isRequested
                    ? "Once you accept the booking (or accept with a revised capacity) in Event bookings, registration and check-in open automatically."
                    : "This booking will not proceed. Its forecast and plan remain visible for reference."}
                </p>
              ) : !isLocked ? (
                <>
                  <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                    <div className="rounded-[14px] border border-line bg-sand/50 p-3.5 text-[11.5px] leading-relaxed text-ink-600">
                      <p className="font-semibold text-ink">Server-calculated final quantity</p>
                      <p className="num mt-1 text-[26px] font-medium text-ink">{plural(finalQuantity, "meal")}</p>
                      <p className="mt-1">Guaranteed minimum {approvedGuaranteed} · kitchen-approved max {maxApproved}</p>
                    </div>
                    <div className="rounded-[14px] border border-line bg-sand/50 p-3.5 text-[11.5px] leading-relaxed text-ink-600">
                      <p className="font-semibold text-ink">If you lock now</p>
                      <p className="mt-1">Event bill {money(finalQuantity * event.mealPrice + event.reservationFee)} ({finalQuantity} × {money(event.mealPrice)} + {money(event.reservationFee)} fee).</p>
                      <p className="mt-1">Unused flexible capacity: {unusedFlexible} slot{unusedFlexible === 1 ? "" : "s"} can be released to students at a discount — students pay for those separately.</p>
                    </div>
                  </div>
                  {shortfall > 0 && (
                    <div className="space-y-2 rounded-[14px] border border-warn/35 bg-warn-tint/50 px-3.5 py-3 text-[11.5px] leading-relaxed text-ink-600">
                      <p className="font-semibold text-ink">Demand exceeds approved capacity by {plural(shortfall, "meal")}</p>
                      <p>
                        {stats.lunch} students requested a meal but the kitchen approved only {maxApproved}. The final order is capped at {maxApproved}; never silently exceed capacity. Ask the kitchen to revise capacity or confirm the shortfall explicitly.
                      </p>
                      <label className="flex items-start gap-2 text-[11.5px] font-medium text-ink">
                        <input type="checkbox" checked={acceptShortfall} onChange={(e) => setAcceptShortfall(e.target.checked)} className="mt-0.5" />
                        I understand {plural(shortfall, "meal request")} will be short and want to lock at {plural(maxApproved, "meal")}.
                      </label>
                    </div>
                  )}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-[11px] text-muted">Locking is final. The quantity comes from real student meal requests.</p>
                    <Button onClick={() => void lock()} loading={lockBusy} disabled={shortfall > 0 && !acceptShortfall} icon={<Lock className="size-4" />}>
                      Lock final quantity at {finalQuantity}
                    </Button>
                  </div>
                </>
              ) : (
                <div className="space-y-2.5">
                  <DataRow label="Locked quantity" value={plural(event.finalQuantity ?? approvedGuaranteed, "meal")} />
                  <DataRow label="Eligible meal requests" value={`${stats.lunch} students`} />
                  <DataRow label="Locked at" value={event.lockedAt ? dateTimeLabel(event.lockedAt) : "—"} />
                  <DataRow label="Final order acknowledgement" value={event.restaurantAck === "accepted" ? "Accepted" : event.restaurantAck === "cannot-fulfil" ? "Cannot fulfil — renegotiate" : "Awaiting your acknowledgement"} />
                  <DataRow label="Unused flexible capacity" value={plural(unusedFlexible, "slot")} />
                  {(event.shortfall ?? 0) > 0 && (
                    <p className="rounded-[14px] border border-warn/30 bg-warn-tint/50 px-3 py-2 text-[11.5px] text-ink-600">
                      {plural(event.shortfall ?? 0, "meal request")} exceeded the approved capacity and remain unfilled.
                    </p>
                  )}
                </div>
              )}
            </div>
          </Card>

          <Card>
            <CardHeader
              eyebrow="Registered students"
              title={`${registered.length} registered`}
              description="Students register and check in themselves on the student app, or at your gate desk. A QR check-in never automatically requests a meal."
            />
            {registered.length === 0 ? (
              <EmptyState icon={<Users className="size-4" />} title="No registrations yet" description="Share the event with students at your campus. They sign in with Google and confirm attendance." />
            ) : (
              <div className="max-h-[340px] divide-y divide-line overflow-y-auto">
                {registered.map((s) => {
                  const checkin = state.checkIns.find((c) => c.eventId === event.id && c.studentId === s.id);
                  return (
                    <div key={s.id} className="flex items-center justify-between gap-3 px-5 py-2.5">
                      <div className="min-w-0">
                        <p className="truncate text-[12.5px] font-medium text-ink">{s.name}</p>
                        <p className="num text-[10.5px] text-muted">{s.rollNo} · {s.department}</p>
                      </div>
                      {checkin ? (
                        <Badge tone={checkin.meal === "collect" ? "positive" : checkin.meal === "skip" ? "neutral" : "warn"} dot>
                          {checkin.meal === "collect" ? "Meal requested" : checkin.meal === "skip" ? "Skipped" : "Needs choice"}
                        </Badge>
                      ) : (
                        <Badge tone="outline">Not checked in</Badge>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </Card>

          <Card>
            <CardHeader
              eyebrow="Unused capacity marketplace"
              title="Surplus offers and student purchases"
              description="After you lock, you can release unused flexible slots at a discount in Surplus Offers. Students buy them independently. Their payments never appear on your bill."
            />
            {eventOffers.length === 0 ? (
              <EmptyState icon={<CreditCard className="size-4" />} title="No surplus offers" description="After you lock the count, you can release unused flexible slots in Surplus Offers." />
            ) : (
              <div className="divide-y divide-line">
                {eventOffers.map((offer) => {
                  const sold = offer.slots - offer.slotsRemaining;
                  const paidFor = eventOrders.filter((o) => o.offerId === offer.id && !["pending", "cancelled", "refunded"].includes(o.status)).length;
                  return (
                    <div key={offer.id} className="flex flex-wrap items-center justify-between gap-2 px-5 py-3">
                      <div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <p className="text-[12.5px] font-semibold text-ink">{offer.title}</p>
                          <OfferStatusBadge status={offer.status} />
                        </div>
                        <p className="num mt-1 text-[11px] text-muted">
                          {money(offer.price)} per meal · pickup {clock(offer.pickupStart)}–{clock(offer.pickupEnd)} · {paidFor} paid · {offer.slotsRemaining} left
                        </p>
                      </div>
                      {paidFor > 0 && <Badge tone="positive">{money(paidFor * offer.price)} paid by students</Badge>}
                    </div>
                  );
                })}
              </div>
            )}
            {purchases.count > 0 && (
              <div className="border-t border-line bg-sand/40 px-5 py-3">
                <p className="real-eyebrow mb-2">Separate student purchases · not on your bill</p>
                <p className="num mb-2 text-[11.5px] text-ink-600">{purchases.count} paid student meal{purchases.count === 1 ? "" : "s"} · {money(purchases.revenue)} paid directly to the kitchen</p>
                <div className="space-y-1.5">
                  {purchases.orders.map((o) => {
                    const student = state.students.find((s) => s.id === o.studentId);
                    return (
                      <div key={o.id} className="flex flex-col gap-1.5 text-[11.5px] sm:flex-row sm:items-center sm:justify-between sm:gap-2">
                        <span className="min-w-0 truncate text-ink-600">{student?.name ?? "Student"} · <span className="num">{o.token}</span></span>
                        <span className="flex shrink-0 items-center gap-2">
                          <OrderStatusBadge status={o.status} />
                          <span className="num text-ink-600">{money(o.amount)} student-paid</span>
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </Card>
        </div>

        <div className="space-y-4">
          <Card>
            <CardHeader
              eyebrow="Organiser payment"
              title="Pay your event bill"
              description="Your invoice covers only the confirmed event meals plus the reservation fee. Student surplus purchases are paid separately by students."
              action={<Badge tone={pendingPayment ? "warn" : due > 0 ? "warn" : finance.isLocked && finance.finalBill > 0 ? "positive" : "neutral"} dot>{pendingPayment ? "Pending confirmation" : due > 0 ? "Due" : finance.isLocked && finance.finalBill > 0 ? "Paid" : "Not billed"}</Badge>}
            />
            <div className="space-y-2.5 px-5 py-4">
              {!isLocked ? (
                <p className="text-[12px] leading-relaxed text-muted">Lock the final quantity first. The invoice becomes payable after you acknowledge the final order.</p>
              ) : (
                <>
                  <DataRow label="Event meals" value={`${event.finalQuantity ?? approvedGuaranteed} × ${money(event.mealPrice)}`} />
                  <DataRow label="Reservation fee" value={money(event.reservationFee)} />
                  <DataRow label="Organiser invoice" value={money(finance.finalBill)} />
                  <DataRow label="Paid so far" value={money(paid)} />
                  <DataRow label="Amount due" value={money(due)} />
                  {purchases.count > 0 && (
                    <p className="rounded-[14px] border border-line bg-sand/50 px-3 py-2 text-[11px] leading-relaxed text-ink-600">
                      {purchases.count} student surplus purchase{purchases.count === 1 ? "" : "s"} ({money(purchases.revenue)}) were paid directly by students and are excluded from this invoice.
                    </p>
                  )}
                  {eventPayments.length > 0 && (
                    <div className="border-t border-line pt-2.5">
                      <p className="real-eyebrow mb-2">Payments</p>
                      {eventPayments.map((p) => (
                        <div key={p.id} className="flex items-center justify-between gap-2 py-1 text-[11.5px]">
                          <span className="min-w-0 truncate text-ink-600">
                            {p.method === "online" ? "Online" : "Offline"} · <span className="num">{p.reference}</span>
                            {p.status === "pending" && <span className="ml-1.5 font-mono text-[9px] uppercase tracking-[0.08em] text-warn">Pending confirmation</span>}
                          </span>
                          <span className="num shrink-0">{money(p.amount)}</span>
                        </div>
                      ))}
                    </div>
                  )}
                  {due > 0 && event.restaurantAck !== "accepted" && (
                    <p className="rounded-[14px] border border-warn/30 bg-warn-tint/50 px-3 py-2 text-[11.5px] leading-relaxed text-ink-600">
                      Acknowledge the final order in Event bookings before paying.
                    </p>
                  )}
                  {due > 0 && event.restaurantAck === "accepted" && pendingPayment && (
                    <p className="rounded-[14px] border border-warn/30 bg-warn-tint/50 px-3 py-2 text-[11.5px] leading-relaxed text-ink-600">
                      {money(pendingPayment.amount)} marked as paid offline ({pendingPayment.reference}). Confirm receipt in Billing to settle the bill.
                    </p>
                  )}
                  {due > 0 && event.restaurantAck === "accepted" && !pendingPayment && (
                    <div className="space-y-2 pt-2">
                      <Button onClick={payOnline} loading={payBusy} className="w-full" icon={<CreditCard className="size-4" />}>
                        Pay {money(due)} online
                      </Button>
                      <Button onClick={() => void payOffline()} loading={payBusy} variant="secondary" className="w-full">
                        Record offline payment ({money(due)})
                      </Button>
                      <p className="text-[10.5px] leading-relaxed text-muted">
                        Online opens a card or UPI test checkout (no real money moves). Offline records cash or UPI and waits for you to confirm receipt in Billing.
                      </p>
                    </div>
                  )}
                  {due <= 0 && finance.finalBill > 0 && (
                    <p className="flex items-center gap-1.5 rounded-[14px] border border-positive/25 bg-positive-tint px-3 py-2 text-[11.5px] text-ink-600">
                      <CheckCircle2 className="size-3.5 text-positive" /> Bill fully settled.
                    </p>
                  )}
                </>
              )}
            </div>
          </Card>

          <ForecastPanel forecast={event.forecast} actual={stats.lunch} compact />

          <Card>
            <CardHeader eyebrow="Event plan" title="Meal and menu" />
            <div className="space-y-2.5 px-5 py-4">
              <DataRow label="Meal" value={`${event.mealName} · ${event.mealType}`} />
              <DataRow label="Menu items" value={event.menuItems.length ? event.menuItems.map((m) => `${m.name}${m.price ? ` (${money(m.price)})` : ""}`).join(", ") : "—"} />
              <DataRow label="Approved capacity" value={`${approvedGuaranteed} guaranteed + ${approvedFlexible} flexible`} />
              <DataRow label="Meal price" value={money(event.mealPrice)} />
              <DataRow label="Reservation fee" value={money(event.reservationFee)} />
              <DataRow label="Max food budget" value={money(event.spendingLimit)} />
              <DataRow label="Preparation cutoff" value={event.prepDeadline ? dateTimeLabel(event.prepDeadline) : "—"} />
              <DataRow label="Kitchen status" value={event.kitchenStatus} />
            </div>
          </Card>
        </div>
      </div>

      <OnlineCheckout
        open={checkoutOpen}
        onClose={() => setCheckoutOpen(false)}
        eventId={event.id}
        onPaid={(next, message) => {
          receiveState(next);
          toast("Online payment confirmed", "success", message);
        }}
      />
    </div>
  );
}
