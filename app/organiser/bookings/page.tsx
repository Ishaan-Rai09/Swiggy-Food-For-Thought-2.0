"use client";

import Link from "next/link";
import { CheckCircle2, ChefHat, Clock, Store } from "lucide-react";
import { useState } from "react";
import { Badge, Button, Card, CardHeader, EmptyState, Field, Input } from "@/components/real/ui";
import { AckBadge, BookingBadge, DataRow, EventStatusBadge, PageHeader } from "@/components/real/shared";
import { useReal } from "@/lib/real/store";
import { eventStats } from "@/lib/engine";
import { paidTotal, realFinance, studentPurchases } from "@/lib/real/finance";
import { clock, dateLabel, money } from "@/lib/utils";
import type { FestEvent } from "@/lib/types";

function BookingRequestCard({ event }: { event: FestEvent }) {
  const { act, toast } = useReal();
  const requestedG = event.requestedGuaranteed ?? event.guaranteedMeals;
  const requestedF = event.requestedFlexible ?? event.flexibleCapacity;
  const [guaranteed, setGuaranteed] = useState(String(requestedG));
  const [flexible, setFlexible] = useState(String(requestedF));
  const [busy, setBusy] = useState(false);

  async function decide(decision: "accept" | "reject") {
    setBusy(true);
    const payload =
      decision === "accept"
        ? { eventId: event.id, decision, guaranteedMeals: Number(guaranteed), flexibleCapacity: Number(flexible) }
        : { eventId: event.id, decision };
    const res = await act("bookingDecision", payload);
    setBusy(false);
    if (res.ok) toast(decision === "accept" ? "Booking accepted" : "Booking rejected", decision === "accept" ? "success" : "info", res.message);
  }

  return (
    <Card className="overflow-hidden">
      <div className="flex flex-wrap items-start justify-between gap-2 border-b border-line px-5 py-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5">
            <EventStatusBadge status={event.status} />
            <BookingBadge status="requested" />
          </div>
          <h2 className="mt-2 font-grotesk text-[16px] font-semibold leading-tight text-ink">{event.name}</h2>
          <p className="mt-1 text-[11.5px] text-muted">{dateLabel(event.date)} · {event.mealName} · pickup {clock(event.collectionTime)}</p>
        </div>
        <span className="num text-[12px] font-medium text-ink">requested {requestedG} + {requestedF}</span>
      </div>
      <div className="space-y-2.5 px-5 py-4">
        {event.description && <p className="text-[11.5px] leading-relaxed text-ink-600">{event.description}</p>}
        <DataRow label="Requested guaranteed + flexible" value={`${requestedG} + ${requestedF} meals`} />
        <DataRow label="Meal price" value={`${money(event.mealPrice)} · fee ${money(event.reservationFee)}`} />
        <DataRow label="Preparation cutoff" value={event.prepDeadline ? new Date(event.prepDeadline).toLocaleString("en-IN") : "—"} />
        <DataRow label="Menu" value={event.menuItems.length ? event.menuItems.map((m) => `${m.name}${m.price ? ` (${money(m.price)})` : ""}`).join(", ") : event.mealName} />
        <div className="grid grid-cols-2 gap-3 pt-1">
          <Field label="Approved guaranteed" hint={`max ${requestedG}`}>
            <Input type="number" min={1} max={requestedG} value={guaranteed} onChange={(e) => setGuaranteed(e.target.value)} />
          </Field>
          <Field label="Approved flexible" hint={`max ${requestedF}`}>
            <Input type="number" min={0} max={requestedF} value={flexible} onChange={(e) => setFlexible(e.target.value)} />
          </Field>
        </div>
        <p className="text-[10.5px] leading-relaxed text-muted">
          Accepting confirms up to approved capacity. You later lock the actual final event meals (at least the guaranteed quantity) based on student demand. You can revise the capacity down here if needed.
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2 border-t border-line bg-sand/30 px-5 py-3.5">
        <Button size="sm" loading={busy} onClick={() => void decide("accept")} icon={<CheckCircle2 className="size-3.5" />}>Accept booking</Button>
        <Button size="sm" variant="secondary" loading={busy} onClick={() => void decide("reject")}>Reject booking</Button>
      </div>
    </Card>
  );
}

export default function OrganiserBookingsPage() {
  const { state, loading, act, toast } = useReal();
  if (loading || !state) return <div className="py-20 text-center text-[12.5px] text-muted">Loading bookings…</div>;

  const requests = state.events.filter((e) => (e.bookingStatus ?? "accepted") === "requested");
  const events = state.events.filter((e) => (e.bookingStatus ?? "accepted") !== "requested");

  async function ack(eventId: string, ack: "accepted" | "cannot-fulfil") {
    const res = await act("ack", { eventId, ack });
    if (res.ok) toast(ack === "accepted" ? "Final order accepted" : "Shortfall flagged", ack === "accepted" ? "success" : "error", res.message);
  }

  async function kitchen(eventId: string, status: "preparing" | "ready" | "completed") {
    const res = await act("kitchen", { eventId, status });
    if (res.ok) toast("Kitchen queue updated", "success", res.message);
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Event bookings"
        title="Booking requests and final counts"
        description="Accept your booking requests, acknowledge the locked final count, then move the order through preparation. Your invoice covers event meals and the reservation fee only; student surplus purchases are paid separately by students."
      />

      {requests.length > 0 && (
        <div className="space-y-3">
          <div>
            <p className="real-eyebrow text-orange-dark">Action needed</p>
            <h2 className="mt-1 font-grotesk text-[18px] font-semibold text-ink">{requests.length} booking request{requests.length === 1 ? "" : "s"} waiting</h2>
          </div>
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
            {requests.map((event) => (
              <BookingRequestCard key={event.id} event={event} />
            ))}
          </div>
        </div>
      )}

      {events.length === 0 && requests.length === 0 ? (
        <Card>
          <EmptyState icon={<Clock className="size-4" />} title="No event bookings yet" description="When you create an event booking, it appears here for acceptance." />
        </Card>
      ) : events.length > 0 ? (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
          {events.map((event) => {
            const stats = eventStats(event, state.checkIns);
            const finance = realFinance(event, stats.lunch);
            const paid = paidTotal(event.id, state.payments);
            const purchases = studentPurchases(event.id, state.orders);
            const isLocked = event.status === "locked" || event.status === "completed";
            const bookingStatus = event.bookingStatus ?? "accepted";
            return (
              <Card key={event.id} className="overflow-hidden">
                <div className="flex flex-wrap items-start justify-between gap-2 border-b border-line px-5 py-4">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <EventStatusBadge status={event.status} />
                      <BookingBadge status={bookingStatus} />
                      {isLocked && <AckBadge ack={event.restaurantAck} />}
                    </div>
                    <h2 className="mt-2 font-grotesk text-[16px] font-semibold leading-tight text-ink">{event.name}</h2>
                    <p className="mt-1 text-[11.5px] text-muted">{dateLabel(event.date)} · {event.mealName} · pickup {clock(event.collectionTime)}</p>
                  </div>
                  <span className="num text-[12px] font-medium text-ink">{event.approvedGuaranteed ?? event.guaranteedMeals} + {event.approvedFlexible ?? event.flexibleCapacity}</span>
                </div>

                <div className="space-y-2.5 px-5 py-4">
                  <DataRow label="Approved guaranteed + flexible" value={`${event.approvedGuaranteed ?? event.guaranteedMeals} + ${event.approvedFlexible ?? event.flexibleCapacity} meals`} />
                  <DataRow label="Requested originally" value={`${event.requestedGuaranteed ?? event.guaranteedMeals} + ${event.requestedFlexible ?? event.flexibleCapacity}`} />
                  <DataRow label="Menu" value={event.menuItems.length ? event.menuItems.map((m) => m.name).join(", ") : event.mealName} />
                  {bookingStatus === "rejected" ? (
                    <p className="rounded-[14px] border border-danger/30 bg-danger-tint/40 px-3 py-2 text-[11.5px] text-ink-600">This booking was rejected. No preparation is needed.</p>
                  ) : isLocked ? (
                    <>
                      <DataRow label="Final event meals locked" value={`${event.finalQuantity ?? event.guaranteedMeals} meals`} />
                      <DataRow label="Eligible meal requests at lock" value={`${stats.lunch} students requested a meal`} />
                      {(event.shortfall ?? 0) > 0 && <DataRow label="Shortfall beyond approved capacity" value={`${event.shortfall} meals`} />}
                      <DataRow label="Student purchases (separate)" value={`${purchases.count} paid · ${money(purchases.revenue)}`} />
                      <DataRow label="Organiser invoice" value={money(finance.finalBill)} />
                      <DataRow label="Paid on this bill" value={`${money(paid)}${paid >= finance.finalBill && finance.finalBill > 0 ? " · settled" : finance.finalBill > 0 ? ` · ${money(finance.finalBill - paid)} due` : ""}`} />
                    </>
                  ) : (
                    <p className="rounded-[14px] border border-line bg-sand/50 px-3 py-2 text-[11.5px] leading-relaxed text-ink-600">
                      You have not locked the final count yet. At current demand ({stats.lunch} meal requests) the final event order would be {Math.min(Math.max(event.approvedGuaranteed ?? event.guaranteedMeals, stats.lunch), event.approvedGuaranteed ?? event.guaranteedMeals) + (event.approvedFlexible ?? event.flexibleCapacity)} meals, leaving {Math.max(0, (event.approvedGuaranteed ?? event.guaranteedMeals) + (event.approvedFlexible ?? event.flexibleCapacity) - Math.min(Math.max(event.approvedGuaranteed ?? event.guaranteedMeals, stats.lunch), (event.approvedGuaranteed ?? event.guaranteedMeals) + (event.approvedFlexible ?? event.flexibleCapacity)))} unused slots.
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 border-t border-line bg-sand/30 px-5 py-3.5">
                  {event.status === "locked" && event.restaurantAck === "awaiting" && (
                    <>
                      <Button size="sm" onClick={() => void ack(event.id, "accepted")} icon={<CheckCircle2 className="size-3.5" />}>Accept final count</Button>
                      <Button size="sm" variant="secondary" onClick={() => void ack(event.id, "cannot-fulfil")}>Cannot fulfil</Button>
                    </>
                  )}
                  {event.restaurantAck === "accepted" && event.status === "locked" && (
                    <>
                      <Button size="sm" variant="secondary" onClick={() => void kitchen(event.id, "preparing")} icon={<ChefHat className="size-3.5" />}>Start preparing</Button>
                      <Button size="sm" variant="secondary" onClick={() => void kitchen(event.id, "ready")}>Mark ready</Button>
                      <Button size="sm" variant="ghost" onClick={() => void kitchen(event.id, "completed")}>Complete</Button>
                    </>
                  )}
                  {isLocked && (
                    <Link href="/organiser/capacity" className="inline-flex h-8 items-center gap-1.5 rounded-[12px] border border-line-strong bg-paper px-3 text-[12.5px] font-medium text-ink hover:bg-sand">
                      <Store className="size-3.5" /> Release unused capacity
                    </Link>
                  )}
                  {event.restaurantAck === "cannot-fulfil" && <Badge tone="danger">Renegotiate the count before preparation</Badge>}
                </div>
              </Card>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
