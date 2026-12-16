"use client";

import Link from "next/link";
import { AlertCircle, CheckCircle2, ShoppingBag, Ticket } from "lucide-react";
import { useState } from "react";
import { Badge, Button, Card, EmptyState } from "@/components/real/ui";
import { OrderStatusBadge, PageHeader } from "@/components/real/shared";
import { useReal } from "@/lib/real/store";
import { clock, countdown, dateLabel, money } from "@/lib/utils";

export default function StudentOffersPage() {
  const { state, loading, act, toast, refresh } = useReal();
  const [busyId, setBusyId] = useState("");

  if (loading || !state) return <div className="py-20 text-center text-[12.5px] text-muted">Loading campus offers…</div>;
  const userId = state.meta.user.id;
  const serverNow = new Date(state.meta.serverTime).getTime();
  const offers = state.offers.filter(
    (o) => o.status === "live" && o.slotsRemaining > 0 && new Date(o.expiresAt).getTime() > serverNow,
  );

  async function reserve(offerId: string) {
    setBusyId(offerId);
    const res = await act<{ orderId: string; amount: number }>("claimOffer", { offerId });
    setBusyId("");
    if (res.ok) toast("Slot reserved", "info", "Complete payment within 15 minutes to confirm your meal.");
  }

  async function pay(orderId: string, outcome: "success" | "fail") {
    setBusyId(orderId);
    const res = await act<{ token: string }>("payOrder", { orderId, outcome });
    setBusyId("");
    if (res.ok) {
      toast("Payment confirmed", "success", res.message);
    } else if (outcome === "fail") {
      toast("Payment failed", "error", res.message);
    }
    // On failure/expiry the server releases inventory; refresh so the UI reflects it.
    await refresh();
  }

  async function cancel(orderId: string) {
    setBusyId(orderId);
    const res = await act("cancelOrder", { orderId });
    setBusyId("");
    if (res.ok) toast("Reservation cancelled", "info", res.message);
    await refresh();
  }

  const myOrders = state.orders
    .filter((o) => o.studentId === userId && !["cancelled", "refunded"].includes(o.status))
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Campus food marketplace"
        title="Buy a discounted surplus meal"
        description="Partner kitchens release unused preparation capacity after the event count locks. These meals are separate from your event meal — you reserve one and pay for it yourself."
      />

      <div className="flex items-start gap-2.5 rounded-[20px] border border-orange/25 bg-orange-tint/40 px-4 py-3 text-[12px] leading-relaxed text-ink-600">
        <AlertCircle className="mt-0.5 size-4 shrink-0 text-orange-dark" />
        <span>
          This is a FlexiFest prototype checkout (sandbox). No real money moves. Your payment is recorded separately from the event organiser&apos;s invoice — your organiser is never charged for this order.
        </span>
      </div>

      {offers.length === 0 ? (
        <Card>
          <EmptyState
            icon={<ShoppingBag className="size-4" />}
            title="No surplus meals are live right now"
            description="When your organiser releases unused capacity, the offer appears here. Check back after a final count is locked."
          />
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {offers.map((offer) => {
            const event = state.events.find((e) => e.id === offer.eventId);
            const restaurant = state.restaurants.find((r) => r.id === offer.restaurantId);
            const myOrder = state.orders.find((o) => o.offerId === offer.id && o.studentId === userId && o.status !== "cancelled" && o.status !== "refunded");
            const ticket = myOrder ? state.tickets.find((t) => t.token === myOrder.token) : undefined;
            const pending = myOrder?.status === "pending";
            const paid = myOrder && !pending;
            return (
              <Card key={offer.id} className="overflow-hidden">
                <div className="flex items-start justify-between gap-2 border-b border-line px-4 py-3.5">
                  <div className="min-w-0">
                    <p className="real-eyebrow truncate">{restaurant?.name ?? "Partner kitchen"}</p>
                    <h2 className="mt-1 font-grotesk text-[15px] font-semibold leading-snug text-ink">{offer.title}</h2>
                    <p className="mt-0.5 text-[11px] text-muted">{event ? `${event.name} · ${dateLabel(event.date)}` : ""}</p>
                  </div>
                  <Badge tone="positive" dot>Live</Badge>
                </div>
                <div className="space-y-3 px-4 py-4">
                  <p className="text-[11.5px] leading-relaxed text-ink-600">{offer.description}</p>
                  <div className="flex items-end gap-2">
                    <span className="num text-[24px] font-medium leading-none text-orange-dark">{money(offer.price)}</span>
                    <span className="num pb-0.5 text-[11.5px] text-muted line-through">{money(offer.originalPrice)}</span>
                    <Badge tone="orange" className="mb-0.5 ml-auto">{Math.round((1 - offer.price / offer.originalPrice) * 100)}% off</Badge>
                  </div>
                  <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-muted">
                    <span>Pickup {clock(offer.pickupStart)}–{clock(offer.pickupEnd)}</span>
                    <span>{offer.mealType}</span>
                    <span>{offer.slotsRemaining} of {offer.slots} left</span>
                  </div>
                  <p className="text-[10.5px] text-muted">Offer closes in {countdown(offer.expiresAt).toLowerCase()}.</p>

                  {pending && myOrder ? (
                    <div className="space-y-2 rounded-[14px] border border-warn/35 bg-warn-tint/40 p-3">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-[11.5px] font-semibold text-ink">Complete payment · {money(myOrder.amount)}</p>
                        <OrderStatusBadge status={myOrder.status} />
                      </div>
                      <p className="text-[10.5px] leading-relaxed text-ink-600">
                        Slot reserved{myOrder.reservedUntil ? ` until ${new Date(myOrder.reservedUntil).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" })}` : ""}. Unpaid reservations release automatically.
                      </p>
                      <Button className="w-full" loading={busyId === myOrder.id} onClick={() => void pay(myOrder.id, "success")} icon={<CheckCircle2 className="size-4" />}>
                        Pay {money(myOrder.amount)} (sandbox)
                      </Button>
                      <div className="grid grid-cols-2 gap-2">
                        <Button size="sm" variant="secondary" loading={busyId === myOrder.id} onClick={() => void pay(myOrder.id, "fail")}>
                          Simulate failed payment
                        </Button>
                        <Button size="sm" variant="ghost" loading={busyId === myOrder.id} onClick={() => void cancel(myOrder.id)}>
                          Cancel reservation
                        </Button>
                      </div>
                    </div>
                  ) : paid && myOrder ? (
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2 rounded-[14px] border border-positive/25 bg-positive-tint px-3 py-2 text-[11.5px] text-ink-600">
                        <span>
                          Paid {money(myOrder.amount)} · token <span className="num font-semibold">{myOrder.token}</span>
                        </span>
                        <OrderStatusBadge status={myOrder.status} />
                      </div>
                      {ticket && (
                        <Link href={`/student/ticket/${ticket.id}`} className="block">
                          <Button className="w-full" variant={ticket.status === "redeemed" ? "secondary" : "primary"} icon={<Ticket className="size-4" />}>
                            {ticket.status === "redeemed" ? "View collected token" : "Show pickup token"}
                          </Button>
                        </Link>
                      )}
                    </div>
                  ) : (
                    <Button className="w-full" loading={busyId === offer.id} onClick={() => void reserve(offer.id)} icon={<ShoppingBag className="size-4" />}>
                      Reserve meal · {money(offer.price)}
                    </Button>
                  )}
                  <p className="text-center text-[10px] leading-relaxed text-muted">Paid by you directly to the kitchen. Not added to any organiser&apos;s bill.</p>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {myOrders.length > 0 && (
        <Card>
          <div className="border-b border-line px-5 py-4">
            <p className="real-eyebrow">My surplus orders</p>
            <h2 className="mt-1 font-grotesk text-[15px] font-semibold text-ink">Purchase history</h2>
          </div>
          <div className="divide-y divide-line">
            {myOrders.map((o) => {
              const offer = state.offers.find((x) => x.id === o.offerId);
              const ticket = state.tickets.find((t) => t.token === o.token);
              return (
                <div key={o.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
                  <div className="min-w-0">
                    <p className="truncate text-[12.5px] font-semibold text-ink">{offer?.title ?? "Surplus meal"}</p>
                    <p className="num mt-0.5 text-[10.5px] text-muted">
                      {money(o.amount)} paid by you{o.paymentReference ? ` · ${o.paymentReference}` : ""} · {new Date(o.createdAt).toLocaleString("en-IN")}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <OrderStatusBadge status={o.status} />
                    {ticket && o.status !== "pending" && (
                      <Link href={`/student/ticket/${ticket.id}`} className="text-[11.5px] font-medium text-orange">
                        Open token
                      </Link>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </Card>
      )}
    </div>
  );
}
