"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  ArrowRight,
  CheckCircle2,
  Info,
  Lock,
  Store,
  Ticket,
  UtensilsCrossed,
  XCircle,
} from "lucide-react";
import { Badge, Button, Card, CardHeader, EmptyState, Field, Input } from "@/components/ui";
import { DataRow, OfferStatusBadge, PageHeader } from "@/components/shared";
import { capacityView, computeFinance, eventStats } from "@/lib/engine";
import { useApp } from "@/lib/store";
import type { FestEvent } from "@/lib/types";
import { clamp, clock, countdown, money, uid } from "@/lib/utils";

function localInput(ms: number) {
  const d = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function addMinutes(hhmm: string, minutes: number) {
  const [h, m] = hhmm.split(":").map(Number);
  const total = Math.min(23 * 60 + 59, h * 60 + m + minutes);
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}

export default function CapacityPage() {
  const { state } = useApp();
  const restaurant = state.restaurants.find((r) => r.id === state.currentRestaurantId) ?? state.restaurants[0];
  const myEvents = state.events.filter((e) => e.restaurantId === restaurant.id);
  const [mounted, setMounted] = useState(false);
  const [eventId, setEventId] = useState<string>("");

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (eventId || myEvents.length === 0) return;
    const preferred = myEvents.find((e) => e.id === "evt-hackathon-2026") ?? myEvents[0];
    setEventId(preferred.id);
  }, [myEvents, eventId]);

  const event = myEvents.find((e) => e.id === eventId) ?? myEvents[0];

  if (!event) {
    return (
      <div className="space-y-5">
        <PageHeader eyebrow={restaurant.name} title="Capacity management" description="Release unused kitchen slots to campus students." />
        <Card>
          <EmptyState
            icon={<Store className="size-4" />}
            title="No event capacity yet"
            description="Capacity release becomes available after an event booking is created for this kitchen."
          />
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow={`${restaurant.name} · capacity`}
        title="Capacity management"
        description="After the organiser locks the final count, release unused reserved slots to nearby students at a discount."
        actions={
          myEvents.length > 1 ? (
            <select
              value={event.id}
              onChange={(e) => setEventId(e.target.value)}
              className="h-9 rounded-lg border border-line-strong bg-paper px-2.5 text-[12px] text-ink"
            >
              {myEvents.map((e) => (
                <option key={e.id} value={e.id}>{e.name}</option>
              ))}
            </select>
          ) : (
            <Badge tone="neutral">{event.name}</Badge>
          )
        }
      />

      <CapacityBody key={event.id} event={event} mounted={mounted} />
    </div>
  );
}

function CapacityBody({ event, mounted }: { event: FestEvent; mounted: boolean }) {
  const { state, createOffer, setOfferStatus, acknowledge } = useApp();
  const stats = eventStats(event, state.checkIns);
  const finance = computeFinance(event, stats.lunch);
  const capacity = capacityView(event, stats.lunch, state.offers);
  const isLocked = event.status === "locked" || event.status === "completed";
  const accepted = event.restaurantAck === "accepted";
  const canRelease = isLocked && accepted && capacity.releasable > 0;
  const offers = state.offers.filter((o) => o.eventId === event.id);

  const [slots, setSlots] = useState("12");
  const [price, setPrice] = useState("80");
  const [pickupStart, setPickupStart] = useState("13:15");
  const [pickupEnd, setPickupEnd] = useState("14:00");
  const [expiry, setExpiry] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!mounted) return;
    setSlots(String(Math.max(1, capacity.releasable)));
    setPrice(String(Math.round(event.mealPrice * 0.8)));
    setPickupStart(addMinutes(event.collectionTime, 15));
    setPickupEnd(addMinutes(event.collectionTime, 60));
    setExpiry(localInput(Date.now() + 30 * 60 * 1000));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mounted, event.id]);

  // Keep suggested slots aligned with remaining releasable capacity.
  useEffect(() => {
    if (!mounted) return;
    setSlots((prev) => {
      const n = Number(prev);
      if (!Number.isFinite(n) || n < 1 || n > capacity.releasable) return String(Math.max(1, capacity.releasable));
      return prev;
    });
  }, [capacity.releasable, mounted]);

  const slotsNum = Number(slots);
  const priceNum = Number(price);
  const previewRevenue = Number.isFinite(slotsNum) && Number.isFinite(priceNum) ? slotsNum * priceNum : 0;
  const discountPct = event.mealPrice ? Math.round((1 - (priceNum || 0) / event.mealPrice) * 100) : 0;

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const next: Record<string, string> = {};
    if (!Number.isInteger(slotsNum) || slotsNum < 1) next.slots = "Enter at least 1 slot";
    else if (slotsNum > capacity.releasable) next.slots = `Only ${capacity.releasable} unused slots are available`;
    if (!Number.isFinite(priceNum) || priceNum < 1) next.price = "Enter a valid price";
    else if (priceNum > event.mealPrice) next.price = `Discounted price cannot exceed ${money(event.mealPrice)}`;
    if (!pickupStart || !pickupEnd || pickupEnd <= pickupStart) next.pickup = "Pickup end must be after pickup start";
    if (!expiry) next.expiry = "Set an offer expiry";
    else if (new Date(expiry).getTime() <= Date.now()) next.expiry = "Expiry must be in the future";
    setErrors(next);
    if (Object.keys(next).length > 0) return;

    createOffer({
      id: uid("off"),
      eventId: event.id,
      restaurantId: event.restaurantId,
      title: event.mealName,
      mealType: event.mealType === "Non-veg" ? "Non-veg" : "Veg",
      description: `Fresh ${event.mealName.toLowerCase()} from ${event.name}. Packed for pickup at ${state.restaurants.find((r) => r.id === event.restaurantId)?.name ?? "the kitchen"}.`,
      originalPrice: event.mealPrice,
      price: priceNum,
      slots: slotsNum,
      slotsRemaining: slotsNum,
      pickupStart,
      pickupEnd,
      expiresAt: new Date(expiry).toISOString(),
      status: "pending",
      createdAt: new Date().toISOString(),
      image: event.image,
      releasedFromCapacity: true,
    });
  }

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-5">
        {[
          { l: "Total capacity reserved", v: capacity.reserved, s: `${event.guaranteedMeals} guaranteed + ${event.flexibleCapacity} flexible` },
          { l: "Organiser requirement", v: capacity.requirement, s: isLocked ? "locked final quantity" : "current live demand" },
          { l: "Unused capacity", v: capacity.unused, s: "free kitchen slots", emphasis: capacity.unused > 0 },
          { l: "Released to campus", v: capacity.released, s: "pending + live offers" },
          { l: "Available to release", v: capacity.releasable, s: "right now" },
        ].map((item) => (
          <div
            key={item.l}
            className={`rounded-[10px] border bg-paper px-4 py-3.5 ${item.emphasis ? "border-orange/40" : "border-line"}`}
          >
            <p className="label-xs">{item.l}</p>
            <p className={`num mt-1.5 text-[24px] font-medium leading-none ${item.emphasis ? "text-orange-dark" : "text-ink"}`}>
              {item.v}
            </p>
            <p className="mt-1.5 text-[10.5px] leading-snug text-muted">{item.s}</p>
          </div>
        ))}
      </div>

      {!isLocked && (
        <Card className="border-warn/30 bg-warn-tint/40">
          <div className="flex items-start gap-3 px-4 py-3.5">
            <Lock className="mt-0.5 size-4 shrink-0 text-warn" />
            <div>
              <p className="text-[12.5px] font-semibold">Capacity release unlocks after the final count is locked</p>
              <p className="mt-1 text-[11.5px] leading-relaxed text-ink-600">
                The organiser has not locked the final quantity yet. At current demand ({capacity.requirement} meals)
                this kitchen would have {capacity.unused} unused slots out of {capacity.reserved} reserved. Switch to the
                organiser role, lock the final count, then come back to accept and release.
              </p>
            </div>
          </div>
        </Card>
      )}

      {isLocked && !accepted && (
        <Card className="border-orange/40 bg-orange-tint/30">
          <div className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-[12.5px] font-semibold">Accept the final order before releasing capacity</p>
              <p className="mt-0.5 text-[11.5px] text-ink-600">
                {event.finalQuantity} meals were locked ({event.guaranteedMeals} guaranteed +{" "}
                {Math.max(0, (event.finalQuantity ?? 0) - event.guaranteedMeals)} additional).
              </p>
            </div>
            <Button size="sm" icon={<CheckCircle2 className="size-3.5" />} onClick={() => acknowledge(event.id, "accepted")}>
              Accept final quantity
            </Button>
          </div>
        </Card>
      )}

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[1.15fr_1fr]">
        <Card>
          <CardHeader
            eyebrow="Release control"
            title="Offer unused slots to campus students"
            description="Set how many slots to release, the discounted price and the pickup window. The offer stays hidden until you approve it."
            action={<Badge tone={canRelease ? "positive" : "neutral"} dot>{canRelease ? "Ready" : "Locked"}</Badge>}
          />
          <form onSubmit={submit} className="space-y-3.5 px-5 py-4">
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <Field label="Slots to release" hint={`max ${capacity.releasable}`} error={errors.slots}>
                <Input
                  type="number"
                  min={1}
                  max={Math.max(1, capacity.releasable)}
                  value={slots}
                  onChange={(e) => setSlots(e.target.value)}
                  disabled={!canRelease}
                />
              </Field>
              <Field label="Discounted price (₹)" hint={`original ${money(event.mealPrice)}`} error={errors.price}>
                <Input
                  type="number"
                  min={1}
                  max={event.mealPrice}
                  value={price}
                  onChange={(e) => setPrice(e.target.value)}
                  disabled={!canRelease}
                />
              </Field>
              <Field label="Pickup window opens" error={errors.pickup}>
                <Input type="time" value={pickupStart} onChange={(e) => setPickupStart(e.target.value)} disabled={!canRelease} />
              </Field>
              <Field label="Pickup window closes">
                <Input type="time" value={pickupEnd} onChange={(e) => setPickupEnd(e.target.value)} disabled={!canRelease} />
              </Field>
              <Field label="Offer expiry" hint="students cannot buy after this" error={errors.expiry} className="sm:col-span-2">
                <Input type="datetime-local" value={expiry} onChange={(e) => setExpiry(e.target.value)} disabled={!canRelease} />
              </Field>
            </div>

            <div className="rounded-[8px] border border-line bg-sand/60 px-3.5 py-3">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <p className="label-xs">Offer preview</p>
                <Badge tone={discountPct > 0 ? "orange" : "neutral"}>{discountPct > 0 ? `${discountPct}% off` : "No discount"}</Badge>
              </div>
              <p className="mt-1.5 text-[12.5px] font-semibold">
                {event.mealName} · {Number.isFinite(slotsNum) ? slotsNum : 0} slots at{" "}
                {Number.isFinite(priceNum) ? money(priceNum) : "—"}
              </p>
              <p className="mt-0.5 text-[11px] text-muted">
                Potential surplus revenue <span className="num font-medium text-ink">{money(previewRevenue)}</span> ·
                pickup {clock(pickupStart || "00:00")}–{clock(pickupEnd || "00:00")} · hidden until approved
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="max-w-[300px] text-[10.5px] leading-relaxed text-muted">
                Approving a release publishes it to the student marketplace immediately. You can decline an offer if it
                is not commercially viable.
              </p>
              <Button type="submit" disabled={!canRelease} icon={<Store className="size-4" />}>
                Stage offer for approval
              </Button>
            </div>
          </form>
        </Card>

        <div className="space-y-4">
          <Card>
            <CardHeader title="Capacity ledger" description={event.name} />
            <div className="px-4 py-3.5">
              <DataRow label="Total capacity reserved" value={`${capacity.reserved} meals`} />
              <DataRow label={`Organiser requirement${isLocked ? " (locked)" : " (live)"}`} value={`${capacity.requirement} meals`} />
              <DataRow label="Unused capacity" value={`${capacity.unused} slots`} />
              <DataRow label="Already released" value={`${capacity.released} slots`} />
              <DataRow label="Releasable now" value={`${capacity.releasable} slots`} />
              <div className="mt-2 rounded-md border border-line bg-sand/50 px-2.5 py-2 text-[10.5px] leading-relaxed text-muted">
                Organiser bill is unaffected by surplus sales: {money(finance.finalBill)} for{" "}
                {finance.mealsBilled} event meals. Surplus revenue is paid by students directly.
              </div>
            </div>
          </Card>

          <Card>
            <CardHeader
              title="Offers for this event"
              action={<Link href="/demo/restaurant/offers" className="text-[11px] font-medium text-orange">All offers</Link>}
            />
            {offers.length === 0 ? (
              <EmptyState
                icon={<Store className="size-4" />}
                title="No offers staged yet"
                description="Release unused slots above. Each offer needs your explicit approval before students see it."
              />
            ) : (
              <div className="divide-y divide-line">
                {offers.map((offer) => {
                  const sold = offer.slots - offer.slotsRemaining;
                  return (
                    <div key={offer.id} className="px-4 py-3">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <p className="text-[12.5px] font-semibold">{offer.title}</p>
                          <p className="mt-0.5 text-[10.5px] text-muted">
                            {offer.slots} slots · {money(offer.price)} each · pickup {clock(offer.pickupStart)}–{clock(offer.pickupEnd)}
                          </p>
                        </div>
                        <OfferStatusBadge status={offer.status} />
                      </div>
                      <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                        <span className="num text-[10.5px] text-muted">
                          {sold} sold · {offer.slotsRemaining} remaining · expires{" "}
                          {mounted ? countdown(offer.expiresAt) : "…"}
                        </span>
                        {offer.status === "pending" && (
                          <div className="flex gap-1.5">
                            <Button size="sm" icon={<CheckCircle2 className="size-3.5" />} onClick={() => setOfferStatus(offer.id, "live")}>
                              Approve offer
                            </Button>
                            <Button size="sm" variant="secondary" icon={<XCircle className="size-3.5" />} onClick={() => setOfferStatus(offer.id, "declined")}>
                              Decline
                            </Button>
                          </div>
                        )}
                      </div>
                      {offer.status === "pending" && (
                        <p className="mt-2 flex items-start gap-1.5 text-[10.5px] leading-relaxed text-muted">
                          <Info className="mt-0.5 size-3 shrink-0" />
                          Not visible to students yet. Approve to publish {offer.slots} slots at {money(offer.price)}.
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </Card>

          <Card>
            <CardHeader title="How release works" />
            <div className="space-y-2 px-4 py-3.5">
              {[
                "Organiser locks the final meal count",
                "Kitchen accepts the final order",
                `Unused slots (${capacity.unused}) can be released at a discount`,
                "You approve the offer; students see it instantly",
                "Each sale adds one meal to the kitchen queue",
              ].map((text, i) => (
                <div key={text} className="flex items-start gap-2.5">
                  <span className="num mt-0.5 text-[10px] font-semibold text-orange">0{i + 1}</span>
                  <span className="text-[11.5px] leading-relaxed text-ink-600">{text}</span>
                </div>
              ))}
            </div>
            <div className="flex items-center gap-1.5 border-t border-line px-4 py-2.5 text-[10.5px] text-muted">
              <Ticket className="size-3" /> Slots cannot exceed unused capacity. Released slots are capped at{" "}
              {clamp(capacity.unused, 0, capacity.reserved)}.
            </div>
          </Card>
        </div>
      </div>

      <div className="flex items-center gap-1.5 text-[10.5px] text-muted">
        <UtensilsCrossed className="size-3" />
        All capacity figures update live from check-ins, the final lock and student purchases.
        <Link href="/demo/restaurant/offers" className="ml-1 inline-flex items-center gap-1 font-medium text-ink-600 hover:text-ink">
          Manage campus offers <ArrowRight className="size-3" />
        </Link>
      </div>
    </div>
  );
}
