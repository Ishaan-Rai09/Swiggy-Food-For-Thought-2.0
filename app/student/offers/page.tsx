"use client";

import Link from "next/link";
import { ShoppingBag, Ticket } from "lucide-react";
import { useState } from "react";
import { Badge, Button, Card, EmptyState } from "@/components/real/ui";
import { PageHeader } from "@/components/real/shared";
import { useReal } from "@/lib/real/store";
import { clock, countdown, dateLabel, money } from "@/lib/utils";

export default function StudentOffersPage() {
  const { state, loading, act, toast } = useReal();
  const [busyId, setBusyId] = useState("");

  if (loading || !state) return <div className="py-20 text-center text-[12.5px] text-muted">Loading surplus meals…</div>;
  const userId = state.meta.user.id;
  const offers = state.offers.filter(
    (o) => o.status === "live" && o.slotsRemaining > 0 && new Date(o.expiresAt).getTime() > new Date(state.meta.serverTime).getTime(),
  );

  async function claim(offerId: string) {
    setBusyId(offerId);
    const res = await act<{ token: string }>("claimOffer", { offerId });
    setBusyId("");
    if (res.ok) toast("Meal claimed", "success", res.message);
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Surplus meals"
        title="Claim a discounted surplus meal"
        description="Partner kitchens release unused capacity after the final count locks. You claim a meal with one tap and show the token at the counter. Your organiser is billed — you never pay in this app."
      />

      <div className="flex items-start gap-2.5 rounded-[20px] border border-orange/25 bg-orange-tint/40 px-4 py-3 text-[12px] leading-relaxed text-ink-600">
        <Ticket className="mt-0.5 size-4 shrink-0 text-orange-dark" />
        <span>Meals are covered by the organiser of the event. Claiming creates a one-time meal token. It does not create a payment for you.</span>
      </div>

      {offers.length === 0 ? (
        <Card>
          <EmptyState
            icon={<ShoppingBag className="size-4" />}
            title="No surplus meals are live right now"
            description="When a partner kitchen releases unused slots, the offer appears here. Check back after the organiser locks a final count."
          />
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {offers.map((offer) => {
            const event = state.events.find((e) => e.id === offer.eventId);
            const restaurant = state.restaurants.find((r) => r.id === offer.restaurantId);
            const claimedOrder = state.orders.find((o) => o.offerId === offer.id && o.studentId === userId);
            const ticket = claimedOrder ? state.tickets.find((t) => t.token === claimedOrder.token) : undefined;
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
                  {claimedOrder ? (
                    <div className="space-y-2">
                      <div className="rounded-[14px] border border-positive/25 bg-positive-tint px-3 py-2 text-[11.5px] text-ink-600">
                        Claimed · token <span className="num font-semibold">{claimedOrder.token}</span>
                      </div>
                      {ticket && (
                        <Link href={`/student/ticket/${ticket.id}`} className="block">
                          <Button className="w-full" variant={ticket.status === "redeemed" ? "secondary" : "primary"} icon={<Ticket className="size-4" />}>
                            {ticket.status === "redeemed" ? "View collected token" : "Show meal token"}
                          </Button>
                        </Link>
                      )}
                    </div>
                  ) : (
                    <Button className="w-full" loading={busyId === offer.id} onClick={() => void claim(offer.id)} icon={<ShoppingBag className="size-4" />}>
                      Claim meal · {money(offer.price)}
                    </Button>
                  )}
                  <p className="text-center text-[10px] leading-relaxed text-muted">Billed to your organiser. No payment by you.</p>
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
