"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  Info,
  MapPin,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Ticket,
  UtensilsCrossed,
  XCircle,
} from "lucide-react";
import { Badge, Button, Card, Dialog, EmptyState, Progress, Tabs } from "@/components/ui";
import { OfferStatusBadge, PageHeader } from "@/components/shared";
import { useApp, useCurrentStudent } from "@/lib/store";
import type { Offer } from "@/lib/types";
import { clock, countdown, money, pct } from "@/lib/utils";

export default function StudentOffersPage() {
  const { state, purchase, simulatePurchases, toast } = useApp();
  const student = useCurrentStudent();
  const [tab, setTab] = useState<"available" | "all">("available");
  const [now, setNow] = useState<number | null>(null);
  const [selected, setSelected] = useState<Offer | null>(null);
  const [payState, setPayState] = useState<"idle" | "processing" | "success">("idle");
  const [successToken, setSuccessToken] = useState<string | null>(null);
  const [successOrderId, setSuccessOrderId] = useState<string | null>(null);
  const [payError, setPayError] = useState<string | null>(null);

  useEffect(() => {
    setNow(Date.now());
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const isAvailable = (offer: Offer) =>
    offer.status === "live" &&
    offer.slotsRemaining > 0 &&
    (now === null || new Date(offer.expiresAt).getTime() > now);

  const sorted = [...state.offers].sort((a, b) => {
    const aLive = isAvailable(a) ? 0 : 1;
    const bLive = isAvailable(b) ? 0 : 1;
    return aLive - bLive || new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
  });
  const offers = sorted.filter((offer) => (tab === "available" ? isAvailable(offer) : true));
  const liveCount = state.offers.filter(isAvailable).length;

  function startPurchase(offer: Offer) {
    if (!isAvailable(offer)) return;
    setSelected(offer);
    setPayState("idle");
    setSuccessToken(null);
    setSuccessOrderId(null);
    setPayError(null);
  }

  function pay() {
    if (!selected) return;
    setPayState("processing");
    setPayError(null);
    window.setTimeout(() => {
      const result = purchase(selected.id, student.id);
      if (!result.ok) {
        setPayState("idle");
        setPayError(result.message);
        toast("Payment not completed", "error", result.message);
        return;
      }
      setSuccessToken(result.token ?? null);
      setSuccessOrderId(result.orderId ?? null);
      setPayState("success");
      toast("Payment simulated successfully", "success", "Your redemption token is ready.");
    }, 900);
  }

  const ownedOrder = (offer: Offer) =>
    state.orders.find((o) => o.offerId === offer.id && o.studentId === student.id);

  return (
    <div className="mx-auto max-w-2xl space-y-5 lg:max-w-none">
      <PageHeader
        eyebrow="FlexiFest campus offers"
        title="Good food. Better prices."
        description="Extra meals from nearby campus events, available before preparation."
        actions={
          <Button variant="secondary" size="sm" icon={<Sparkles className="size-3.5" />} onClick={() => simulatePurchases(5)}>
            Simulate 5 purchases
          </Button>
        }
      />

      <div className="rounded-[10px] border border-line bg-paper px-4 py-3">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-[11px] text-muted">
          <span className="inline-flex items-center gap-1.5">
            <span className="size-1.5 rounded-full bg-positive" /> {liveCount} live offer{liveCount === 1 ? "" : "s"}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck className="size-3.5" /> One meal per student per offer
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Info className="size-3.5" /> Payments are simulated — no money is charged
          </span>
        </div>
      </div>

      <Tabs
        tabs={[
          { value: "available", label: "Available now", count: liveCount },
          { value: "all", label: "All offers", count: state.offers.length },
        ]}
        value={tab}
        onChange={(v) => setTab(v as "available" | "all")}
        className="border-none"
      />

      {offers.length === 0 ? (
        <Card>
          <EmptyState
            icon={<ShoppingBag className="size-4" />}
            title={tab === "available" ? "No discounted meals are live right now" : "No offers yet"}
            description={
              tab === "available"
                ? "Once the organiser locks the final count, the kitchen can release unused capacity here at a discount."
                : "Offers from campus kitchens will appear here."
            }
            action={
              tab === "available" ? (
                <Link href="/demo/student/home">
                  <Button size="sm" variant="secondary">Back to home</Button>
                </Link>
              ) : undefined
            }
          />
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {offers.map((offer) => {
            const available = isAvailable(offer);
            const restaurant = state.restaurants.find((r) => r.id === offer.restaurantId);
            const event = state.events.find((e) => e.id === offer.eventId);
            const order = ownedOrder(offer);
            const soldPct = pct(offer.slots - offer.slotsRemaining, offer.slots);

            return (
              <Card key={offer.id} className={`overflow-hidden ${available ? "" : "opacity-[0.82]"}`}>
                <div className="relative h-[152px] w-full bg-sand">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={offer.image} alt={offer.title} className="size-full object-cover" />
                  <div className="absolute left-2.5 top-2.5 flex items-center gap-1.5">
                    <Badge tone="neutral" className="bg-paper/95">{offer.mealType}</Badge>
                    <OfferStatusBadge status={available ? "live" : offer.status} />
                  </div>
                  <div className="absolute bottom-2.5 right-2.5 rounded-md bg-ink px-2 py-1">
                    <span className="num text-[13px] font-medium text-white">{money(offer.price)}</span>
                  </div>
                </div>

                <div className="space-y-2.5 px-4 py-3.5">
                  <div>
                    <h3 className="font-display text-[14.5px] font-semibold leading-snug">{offer.title}</h3>
                    <p className="mt-0.5 flex items-center gap-1 text-[11px] text-muted">
                      <UtensilsCrossed className="size-3" /> {restaurant?.name}
                      <span className="mx-1">·</span>
                      <span className="num">{offer.mealType === "Veg" ? "Veg" : "Non-veg"}</span>
                    </p>
                  </div>
                  <p className="text-[11.5px] leading-relaxed text-muted">{offer.description}</p>

                  <div className="flex items-baseline gap-2">
                    <span className="num text-[20px] font-medium leading-none text-orange-dark">{money(offer.price)}</span>
                    <span className="num text-[12px] text-muted line-through">{money(offer.originalPrice)}</span>
                    <span className="num ml-auto rounded bg-positive-tint px-1.5 py-0.5 text-[10.5px] font-semibold text-positive">
                      Save {money(offer.originalPrice - offer.price)}
                    </span>
                  </div>

                  <div>
                    <div className="mb-1 flex items-center justify-between text-[10.5px] text-muted">
                      <span>Available slots</span>
                      <span className="num font-medium text-ink">
                        {offer.slotsRemaining} of {offer.slots}
                      </span>
                    </div>
                    <Progress value={soldPct} tone={offer.slotsRemaining === 0 ? "ink" : "orange"} height={5} />
                  </div>

                  <div className="grid grid-cols-2 gap-2 rounded-[8px] border border-line bg-sand/45 px-2.5 py-2 text-[10.5px]">
                    <div>
                      <p className="label-xs">Pickup window</p>
                      <p className="num mt-0.5 text-[11px] font-medium text-ink">
                        {clock(offer.pickupStart)}–{clock(offer.pickupEnd)}
                      </p>
                    </div>
                    <div>
                      <p className="label-xs">Offer closes</p>
                      <p className="num mt-0.5 text-[11px] font-medium text-ink">
                        {now === null ? "…" : countdown(offer.expiresAt, now)}
                      </p>
                    </div>
                  </div>
                  <p className="flex items-center gap-1 text-[10px] text-muted">
                    <MapPin className="size-3" /> {restaurant?.area}
                    {event ? <span>· surplus from {event.name.split(" — ")[0]}</span> : null}
                  </p>

                  {order ? (
                    <Link href={`/demo/student/ticket/${order.id}`} className="block">
                      <Button variant="secondary" className="w-full" icon={<Ticket className="size-4" />}>
                        Purchased · {order.token} {order.status === "redeemed" ? "(collected)" : ""}
                      </Button>
                    </Link>
                  ) : available ? (
                    <Button className="w-full" icon={<ShoppingBag className="size-4" />} onClick={() => startPurchase(offer)}>
                      Buy at {money(offer.price)}
                    </Button>
                  ) : (
                    <Button variant="secondary" className="w-full" disabled>
                      {offer.status === "expired" ? "Offer expired" : offer.status === "sold-out" || offer.slotsRemaining === 0 ? "Sold out" : "Not available"}
                    </Button>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 rounded-[10px] border border-line bg-sand/50 px-4 py-3 text-[10.5px] leading-relaxed text-muted">
        <span>
          Sold-out and expired offers update automatically. Each purchase reduces the kitchen&apos;s remaining capacity.
        </span>
        <Link href="/demo/student/orders" className="inline-flex items-center gap-1 font-medium text-ink-600 hover:text-ink">
          View my orders <ArrowRight className="size-3" />
        </Link>
      </div>

      <Dialog
        open={Boolean(selected)}
        onClose={() => {
          if (payState === "processing") return;
          setSelected(null);
          setPayState("idle");
        }}
        title={payState === "success" ? "Payment successful" : "Confirm your meal"}
        description={
          payState === "success"
            ? "This is a simulated payment. No real money was charged."
            : "Check the pickup details before paying."
        }
        size="sm"
        footer={
          payState === "success" ? (
            <>
              <Button variant="secondary" onClick={() => { setSelected(null); setPayState("idle"); }}>
                Keep browsing
              </Button>
              {successOrderId && (
                <Link href={`/demo/student/ticket/${successOrderId}`}>
                  <Button icon={<Ticket className="size-4" />}>View meal token</Button>
                </Link>
              )}
            </>
          ) : (
            <>
              <Button variant="secondary" disabled={payState === "processing"} onClick={() => setSelected(null)}>
                Cancel
              </Button>
              <Button loading={payState === "processing"} onClick={pay}>
                {payState === "processing" ? "Processing payment…" : "Pay " + money(selected?.price ?? 0) + " (simulated)"}
              </Button>
            </>
          )
        }
      >
        {selected && payState !== "success" && (
          <div className="space-y-3">
            <div className="flex gap-3 rounded-[10px] border border-line bg-sand/50 p-2.5">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={selected.image} alt={selected.title} className="size-16 rounded-md border border-line object-cover" />
              <div className="min-w-0">
                <p className="text-[12.5px] font-semibold">{selected.title}</p>
                <p className="text-[10.5px] text-muted">
                  {state.restaurants.find((r) => r.id === selected.restaurantId)?.name}
                </p>
                <p className="mt-1 flex items-center gap-1 text-[10.5px] text-muted">
                  <Clock className="size-3" /> Pickup {clock(selected.pickupStart)}–{clock(selected.pickupEnd)}
                </p>
              </div>
            </div>
            <div className="space-y-1.5 text-[12px]">
              <div className="flex justify-between">
                <span className="text-muted">Original price</span>
                <span className="num line-through text-muted">{money(selected.originalPrice)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted">FlexiFest price</span>
                <span className="num font-medium">{money(selected.price)}</span>
              </div>
              <div className="flex justify-between border-t border-line pt-1.5">
                <span className="font-medium">You save</span>
                <span className="num font-medium text-positive">{money(selected.originalPrice - selected.price)}</span>
              </div>
            </div>
            {payError && (
              <p className="flex items-start gap-1.5 rounded-md border border-danger/25 bg-danger-tint px-2.5 py-2 text-[11px] text-danger">
                <XCircle className="mt-0.5 size-3.5 shrink-0" /> {payError}
              </p>
            )}
            <p className="flex items-start gap-1.5 text-[10.5px] leading-relaxed text-muted">
              <Info className="mt-0.5 size-3 shrink-0" />
              One meal per student per offer. Slots are limited to {selected.slotsRemaining} remaining.
            </p>
          </div>
        )}

        {payState === "success" && selected && (
          <div className="space-y-3 text-center">
            <span className="mx-auto grid size-11 place-items-center rounded-full bg-positive-tint text-positive">
              <CheckCircle2 className="size-5" />
            </span>
            <div>
              <p className="num text-[28px] font-medium leading-none">{successToken}</p>
              <p className="mt-1.5 text-[11px] text-muted">Your redemption token · {money(selected.price)} paid (simulated)</p>
            </div>
            <div className="rounded-[10px] border border-line bg-sand/50 px-3 py-2.5 text-left text-[11px] leading-relaxed text-muted">
              <p><span className="font-medium text-ink">Collect from</span> {state.restaurants.find((r) => r.id === selected.restaurantId)?.name}</p>
              <p className="mt-0.5"><span className="font-medium text-ink">Pickup window</span> {clock(selected.pickupStart)}–{clock(selected.pickupEnd)}</p>
              <p className="mt-0.5">Show the QR on your ticket at the counter. Each token can be redeemed once.</p>
            </div>
          </div>
        )}
      </Dialog>
    </div>
  );
}
