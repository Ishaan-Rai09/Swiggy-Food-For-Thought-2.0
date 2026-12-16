"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, CheckCircle2, CreditCard, Lock, ScanLine, Users } from "lucide-react";
import { useState } from "react";
import { Badge, Button, Card, CardHeader, EmptyState, Field, Input } from "@/components/real/ui";
import { AckBadge, DataRow, EventStatusBadge, MetricCard, OfferStatusBadge, PageHeader } from "@/components/real/shared";
import { ForecastPanel } from "@/components/real/forecast-panel";
import { useReal } from "@/lib/real/store";
import { eventStats } from "@/lib/engine";
import { claimsTotal, paidTotal, realFinance } from "@/lib/real/finance";
import { clock, dateLabel, money } from "@/lib/utils";

interface RazorpayResponse {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
}

function loadRazorpayScript() {
  return new Promise<boolean>((resolve) => {
    if (typeof window === "undefined") return resolve(false);
    if ("Razorpay" in window) return resolve(true);
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

export default function OrganiserEventDetail() {
  const params = useParams<{ id: string }>();
  const eventId = String(params.id);
  const { state, loading, act, receiveState, toast } = useReal();
  const [quantity, setQuantity] = useState("");
  const [lockBusy, setLockBusy] = useState(false);
  const [payBusy, setPayBusy] = useState(false);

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
  const claims = claimsTotal(event.id, state.orders);
  const finance = realFinance(event, stats.lunch, claims);
  const paid = paidTotal(event.id, state.payments);
  const due = finance.isLocked ? Math.max(0, finance.finalBill - paid) : 0;
  const eventPayments = state.payments.filter((p) => p.eventId === event.id);
  const eventOffers = state.offers.filter((o) => o.eventId === event.id);
  const eventOrders = state.orders.filter((o) => o.eventId === event.id);
  const registered = event.registeredStudentIds
    .map((id) => state.students.find((s) => s.id === id))
    .filter((s): s is NonNullable<typeof s> => Boolean(s));
  const isLocked = event.status === "locked" || event.status === "completed";
  const defaultQty = Math.max(event.guaranteedMeals, Math.min(stats.lunch, event.guaranteedMeals + event.flexibleCapacity));

  async function lock() {
    setLockBusy(true);
    const result = await act("lock", { eventId: ev.id, quantity: Number(quantity || defaultQty) });
    setLockBusy(false);
    if (result.ok) toast("Final quantity locked", "success", result.message);
  }

  async function payOffline() {
    setPayBusy(true);
    const result = await act("payOffline", { eventId: ev.id });
    setPayBusy(false);
    if (result.ok) toast("Offline payment recorded", "success", result.message);
  }

  async function payOnline() {
    setPayBusy(true);
    try {
      const res = await fetch("/api/payment/razorpay/order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ eventId: ev.id }),
      });
      const json = (await res.json()) as { ok: boolean; message?: string; order?: { orderId: string; amount: number; keyId: string } };
      if (!json.ok || !json.order) {
        toast(json.message ?? "Could not start online payment.", "error");
        return;
      }
      const ready = await loadRazorpayScript();
      if (!ready) {
        toast("Razorpay checkout script could not load.", "error");
        return;
      }
      const RazorpayCtor = (window as unknown as { Razorpay: new (options: Record<string, unknown>) => { open: () => void } }).Razorpay;
      const rzp = new RazorpayCtor({
        key: json.order.keyId,
        amount: Math.round(json.order.amount * 100),
        currency: "INR",
        name: "Swiggy FlexiFest",
        description: `Meal bill · ${ev.name}`,
        order_id: json.order.orderId,
        theme: { color: "#F36B35" },
        handler: async (resp: RazorpayResponse) => {
          const verify = await fetch("/api/payment/razorpay/verify", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(resp),
          });
          const vj = (await verify.json()) as { ok: boolean; message?: string; state?: typeof state };
          if (vj.ok && vj.state) {
            receiveState(vj.state);
            toast("Online payment confirmed", "success", vj.message);
          } else {
            toast(vj.message ?? "Payment verification failed.", "error");
          }
        },
      });
      rzp.open();
    } catch {
      toast("Could not open Razorpay checkout.", "error");
    } finally {
      setPayBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <Link href="/organiser/events" className="inline-flex items-center gap-1.5 text-[12px] font-medium text-ink-600 hover:text-ink">
        <ArrowLeft className="size-3.5" /> All events
      </Link>

      <PageHeader
        eyebrow={`${event.category} · ${event.campus.split(",")[0]}`}
        title={event.name}
        description={`${dateLabel(event.date)} · ${restaurant?.name ?? "Kitchen"} · check-in ${clock(event.checkInTime)} · lock at ${clock(event.lockDeadline)} · lunch at ${clock(event.collectionTime)}`}
        actions={
          <>
            <EventStatusBadge status={event.status} />
            <AckBadge ack={event.restaurantAck} />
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

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <MetricCard label="Registered" value={stats.registered} hint={`${stats.confirmed} confirmed`} />
        <MetricCard label="Checked in" value={stats.checkedIn} hint={`${stats.pendingCheckIn} pending`} />
        <MetricCard label="Lunch requests" value={stats.lunch} hint={`${stats.skip} skipped · ${stats.pendingChoice} no choice`} icon={<Users className="size-4" />} />
        <MetricCard label="Meals billed" value={isLocked ? event.finalQuantity ?? event.guaranteedMeals : "—"} hint={isLocked ? "Final locked quantity" : `Limit ${event.guaranteedMeals + event.flexibleCapacity}`} />
        <MetricCard
          label={isLocked ? "Bill" : "Fixed exposure"}
          value={money(isLocked ? finance.finalBill : finance.traditionalTotal)}
          hint={isLocked ? `${money(finance.savings)} ${finance.savings >= 0 ? "saved" : "over"} vs fixed` : `${event.guaranteedMeals} guaranteed + ${event.flexibleCapacity} flexible`}
          emphasis
        />
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[1.1fr_0.9fr]">
        <div className="space-y-4">
          <Card>
            <CardHeader
              eyebrow="Lock control"
              title={isLocked ? "Final quantity locked" : "Lock the final meal count"}
              description={isLocked ? "New check-ins and meal choices are closed. The kitchen must acknowledge the final order." : `Students have requested ${stats.lunch} lunches. Choose the final quantity between ${event.guaranteedMeals} and ${event.guaranteedMeals + event.flexibleCapacity}.`}
              action={<Badge tone={isLocked ? "positive" : "orange"} dot>{isLocked ? "Locked" : "Open"}</Badge>}
            />
            <div className="space-y-3.5 px-5 py-4">
              {!isLocked ? (
                <>
                  <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                    <Field label="Final quantity" hint={`Default ${defaultQty} · max ${event.guaranteedMeals + event.flexibleCapacity}`}>
                      <Input type="number" min={event.guaranteedMeals} max={event.guaranteedMeals + event.flexibleCapacity} value={quantity} onChange={(e) => setQuantity(e.target.value)} placeholder={String(defaultQty)} />
                    </Field>
                    <div className="rounded-[14px] border border-line bg-sand/50 p-3.5 text-[11.5px] leading-relaxed text-ink-600">
                      <p className="font-semibold text-ink">Why lock?</p>
                      <p className="mt-1">The kitchen cooks the exact count and unlocks its unused capacity for discounted surplus meals.</p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-[11px] text-muted">Locking is final. Meal choices close for students after this step.</p>
                    <Button onClick={lock} loading={lockBusy} icon={<Lock className="size-4" />}>
                      Lock final quantity
                    </Button>
                  </div>
                </>
              ) : (
                <div className="space-y-2.5">
                  <DataRow label="Locked quantity" value={`${event.finalQuantity ?? event.guaranteedMeals} meals`} />
                  <DataRow label="Locked at" value={event.lockedAt ? new Date(event.lockedAt).toLocaleString("en-IN") : "—"} />
                  <DataRow label="Kitchen acknowledgement" value={event.restaurantAck === "accepted" ? "Accepted" : event.restaurantAck === "cannot-fulfil" ? "Cannot fulfil — renegotiate" : "Awaiting kitchen"} />
                  {event.finalQuantity !== null && stats.lunch > event.finalQuantity && (
                    <p className="rounded-[14px] border border-warn/30 bg-warn-tint/50 px-3 py-2 text-[11.5px] text-ink-600">
                      {stats.lunch - event.finalQuantity} lunch requests are above the locked quantity. Students may miss lunch unless the kitchen helps.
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
              description="Students register and check in themselves on the student app, or at your gate desk."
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
                          {checkin.meal === "collect" ? "Lunch" : checkin.meal === "skip" ? "Skipped" : "Needs choice"}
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
              eyebrow="Surplus meals"
              title="Released capacity and claims"
              description="The partner kitchen can release unused slots at a discount. Students claim them for free; the claim price is added to your bill."
            />
            {eventOffers.length === 0 ? (
              <EmptyState icon={<CreditCard className="size-4" />} title="No surplus offers" description="After you lock the count, the partner kitchen can release unused slots here." />
            ) : (
              <div className="divide-y divide-line">
                {eventOffers.map((offer) => {
                  const sold = offer.slots - offer.slotsRemaining;
                  return (
                    <div key={offer.id} className="flex flex-wrap items-center justify-between gap-2 px-5 py-3">
                      <div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <p className="text-[12.5px] font-semibold text-ink">{offer.title}</p>
                          <OfferStatusBadge status={offer.status} />
                        </div>
                        <p className="num mt-1 text-[11px] text-muted">
                          {money(offer.price)} per meal · pickup {clock(offer.pickupStart)}–{clock(offer.pickupEnd)} · {sold} of {offer.slots} claimed
                        </p>
                      </div>
                      {sold > 0 && <Badge tone="orange">{money(sold * offer.price)} added to bill</Badge>}
                    </div>
                  );
                })}
              </div>
            )}
            {eventOrders.length > 0 && (
              <div className="border-t border-line bg-sand/40 px-5 py-3">
                <p className="real-eyebrow mb-2">Claims</p>
                <div className="space-y-1.5">
                  {eventOrders.map((o) => {
                    const student = state.students.find((s) => s.id === o.studentId);
                    return (
                      <div key={o.id} className="flex items-center justify-between text-[11.5px]">
                        <span className="text-ink-600">{student?.name ?? "Student"} · <span className="num">{o.token}</span></span>
                        <span className="num text-ink-600">{money(o.amount)} · {o.status === "redeemed" ? "Collected" : "Valid"}</span>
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
              eyebrow="Payment"
              title="Pay the partner kitchen"
              description="Payment is between you and the Swiggy partner. Students never pay in this app."
              action={<Badge tone={due > 0 ? "warn" : finance.isLocked && finance.finalBill > 0 ? "positive" : "neutral"} dot>{due > 0 ? "Due" : finance.isLocked && finance.finalBill > 0 ? "Paid" : "Not billed"}</Badge>}
            />
            <div className="space-y-2.5 px-5 py-4">
              {!isLocked ? (
                <p className="text-[12px] leading-relaxed text-muted">Lock the final quantity first. The bill becomes payable after the kitchen accepts the final order.</p>
              ) : (
                <>
                  <DataRow label="Meals" value={`${event.finalQuantity ?? event.guaranteedMeals} × ${money(event.mealPrice)}`} />
                  <DataRow label="Reservation fee" value={money(event.reservationFee)} />
                  <DataRow label="Surplus claims" value={money(claims)} />
                  <DataRow label="Total bill" value={money(finance.finalBill)} />
                  <DataRow label="Paid so far" value={money(paid)} />
                  <DataRow label="Amount due" value={money(due)} />
                  {eventPayments.length > 0 && (
                    <div className="border-t border-line pt-2.5">
                      <p className="real-eyebrow mb-2">Payments</p>
                      {eventPayments.map((p) => (
                        <div key={p.id} className="flex items-center justify-between py-1 text-[11.5px]">
                          <span className="text-ink-600">{p.method === "online" ? "Online" : "Offline"} · <span className="num">{p.reference}</span></span>
                          <span className="num">{money(p.amount)}</span>
                        </div>
                      ))}
                    </div>
                  )}
                  {due > 0 && event.restaurantAck !== "accepted" && (
                    <p className="rounded-[14px] border border-warn/30 bg-warn-tint/50 px-3 py-2 text-[11.5px] leading-relaxed text-ink-600">
                      Waiting for the partner kitchen to accept the final order before payment.
                    </p>
                  )}
                  {due > 0 && event.restaurantAck === "accepted" && (
                    <div className="space-y-2 pt-2">
                      <Button onClick={payOnline} loading={payBusy} disabled={!state.meta.config.razorpay} className="w-full" icon={<CreditCard className="size-4" />}>
                        Pay {money(due)} online
                      </Button>
                      {!state.meta.config.razorpay && (
                        <p className="text-[10.5px] leading-relaxed text-muted">
                          Online checkout is off. Add RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET to .env.local to enable it.
                        </p>
                      )}
                      <Button onClick={payOffline} loading={payBusy} variant="secondary" className="w-full">
                        Record offline payment ({money(due)})
                      </Button>
                      <p className="text-[10.5px] leading-relaxed text-muted">
                        Offline records cash or UPI paid directly to the kitchen. The kitchen sees the reference. Online uses Razorpay checkout and verifies the signature on the server.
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
              <DataRow label="Menu items" value={event.menuItems.length ? event.menuItems.map((m) => m.name).join(", ") : "—"} />
              <DataRow label="Guaranteed + flexible" value={`${event.guaranteedMeals} + ${event.flexibleCapacity}`} />
              <DataRow label="Meal price" value={money(event.mealPrice)} />
              <DataRow label="Reservation fee" value={money(event.reservationFee)} />
              <DataRow label="Kitchen status" value={event.kitchenStatus} />
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
