"use client";

import { Lock, Store, Ticket } from "lucide-react";
import { useState } from "react";
import { Badge, Button, Card, CardHeader, EmptyState, Field, Input, Select, Textarea } from "@/components/real/ui";
import { MetricCard, OfferStatusBadge, PageHeader } from "@/components/real/shared";
import { useReal } from "@/lib/real/store";
import { capacityView } from "@/lib/engine";
import { clock, dateTimeLabel, money, plural } from "@/lib/utils";
import type { FestEvent } from "@/lib/types";

function localInput(d: Date) {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export default function OrganiserCapacityPage() {
  const { state, loading } = useReal();
  const [selectedId, setSelectedId] = useState("");
  if (loading || !state) return <div className="py-20 text-center text-[12.5px] text-muted">Loading capacity…</div>;

  const events = state.events;
  const event = events.find((e) => e.id === selectedId) ?? events.find((e) => e.status === "locked") ?? events[0];

  if (!event) {
    return (
      <div className="space-y-6">
        <PageHeader eyebrow="Capacity" title="Capacity management" description="No event bookings yet." />
        <Card>
          <EmptyState icon={<Store className="size-4" />} title="No bookings to manage" description="Capacity release is available after you lock an event final count." />
        </Card>
      </div>
    );
  }

  const lunch = state.checkIns.filter((c) => c.eventId === event.id && c.meal === "collect").length;
  const capacity = capacityView(event, lunch, state.offers);
  const isLocked = event.status === "locked" || event.status === "completed";
  const prepDeadline = event.prepDeadline ?? `${event.date}T${event.lockDeadline}:00`;
  const cutoffPassed = new Date(prepDeadline).getTime() <= new Date(state.meta.serverTime).getTime();

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Capacity"
        title="Unused flexible capacity"
        description="After you lock the final count, release unused flexible slots as discounted campus offers. Students buy them directly and pay for them — these purchases are never added to your event invoice."
        actions={
          <Select value={event.id} onChange={(e) => setSelectedId(e.target.value)} className="h-9 w-auto min-w-[220px]">
            {events.map((e) => (
              <option key={e.id} value={e.id}>
                {e.name}
              </option>
            ))}
          </Select>
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <MetricCard label="Reserved capacity" value={capacity.reserved} hint={`${event.guaranteedMeals} guaranteed + ${event.flexibleCapacity} flexible`} />
        <MetricCard label="Event requirement" value={capacity.requirement} hint={isLocked ? "Locked final event meals" : "Current meal requests"} />
        <MetricCard label="Unused flexible" value={capacity.unused} hint="Prepared only if students buy" emphasis />
        <MetricCard label="Already released" value={capacity.released} hint="Pending + live offers" />
        <MetricCard label="Available to release" value={capacity.releasable} hint="Right now" />
      </div>

      {!isLocked ? (
        <Card className="border-warn/30 bg-warn-tint/40">
          <div className="flex items-start gap-3 px-4 py-3.5">
            <Lock className="mt-0.5 size-4 shrink-0 text-warn" />
            <div>
              <p className="text-[12.5px] font-semibold">Capacity release unlocks after the final event count is locked</p>
              <p className="mt-1 text-[11.5px] leading-relaxed text-ink-600">
                Unused flexible capacity is calculated as approved flexible capacity minus additional event meals confirmed. At current demand this would leave {capacity.unused} of {event.flexibleCapacity} flexible slots.
              </p>
            </div>
          </div>
        </Card>
      ) : cutoffPassed ? (
        <Card className="border-warn/30 bg-warn-tint/40">
          <p className="px-4 py-3.5 text-[12px] leading-relaxed text-ink-600">
            The preparation cutoff ({dateTimeLabel(prepDeadline)}) has passed. No new surplus offers can be released. Existing paid student orders still appear in the kitchen queue.
          </p>
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-[1.1fr_0.9fr]">
          <CapacityForm key={event.id} event={event} capacity={capacity} prepDeadline={prepDeadline} />
          <div className="space-y-4">
            <Card>
              <CardHeader eyebrow="Ledger" title="Capacity ledger" description={event.name} />
              <div className="space-y-2 px-5 py-4 text-[12px]">
                <div className="flex justify-between"><span className="text-muted">Total capacity reserved</span><span className="num font-medium">{plural(capacity.reserved, "meal")}</span></div>
                <div className="flex justify-between"><span className="text-muted">Guaranteed minimum</span><span className="num font-medium">{plural(event.guaranteedMeals, "meal")}</span></div>
                <div className="flex justify-between"><span className="text-muted">Final event meals (locked)</span><span className="num font-medium">{plural(capacity.requirement, "meal")}</span></div>
                <div className="flex justify-between"><span className="text-muted">Unused flexible capacity</span><span className="num font-medium">{plural(capacity.unused, "slot")}</span></div>
                <div className="flex justify-between"><span className="text-muted">Already released</span><span className="num font-medium">{plural(capacity.released, "slot")}</span></div>
                <div className="flex justify-between border-t border-line pt-2.5"><span className="font-semibold">Releasable now</span><span className="num font-semibold">{plural(capacity.releasable, "slot")}</span></div>
                <p className="mt-2 rounded-[14px] border border-line bg-sand/50 px-3 py-2 text-[11px] leading-relaxed text-muted">
                  You pay {money(event.mealPrice)} per event meal plus the reservation fee. Students pay the discounted offer price directly for each surplus meal they buy.
                </p>
              </div>
            </Card>
            <Card>
              <CardHeader eyebrow="How release works" title="Simple flow" />
              <div className="space-y-2 px-5 py-4 text-[11.5px] leading-relaxed text-ink-600">
                <p><span className="num font-semibold text-orange">01</span> You lock the final event meal count.</p>
                <p><span className="num font-semibold text-orange">02</span> Stage unused flexible slots at a discount before the cutoff.</p>
                <p><span className="num font-semibold text-orange">03</span> Approve the offer; campus students see it instantly.</p>
                <p><span className="num font-semibold text-orange">04</span> A student reserves a slot, then pays through the FlexiFest test checkout.</p>
                <p><span className="num font-semibold text-orange">05</span> Only paid orders enter the kitchen queue. Failed payments release the slot.</p>
              </div>
            </Card>
          </div>
        </div>
      )}

      <OffersCard eventId={event.id} />
    </div>
  );
}

function CapacityForm({
  event,
  capacity,
  prepDeadline,
}: {
  event: FestEvent;
  capacity: ReturnType<typeof capacityView>;
  prepDeadline: string;
}) {
  const { act, toast } = useReal();
  const [slots, setSlots] = useState(String(capacity.releasable));
  const [price, setPrice] = useState(String(Math.max(1, event.mealPrice - 20)));
  const [pickupStart, setPickupStart] = useState("13:15");
  const [pickupEnd, setPickupEnd] = useState("14:00");
  const [expiry, setExpiry] = useState(() => {
    const cutoff = new Date(prepDeadline).getTime();
    const soon = Date.now() + 2 * 60 * 60 * 1000;
    return localInput(new Date(Math.min(soon, Number.isFinite(cutoff) ? cutoff - 5 * 60 * 1000 : soon)));
  });
  const [title, setTitle] = useState(`${event.mealName} · surplus`);
  const [mealType, setMealType] = useState<"Veg" | "Non-veg">(event.mealType === "Non-veg" ? "Non-veg" : "Veg");
  const [description, setDescription] = useState("Unused kitchen preparation capacity released to campus students at a discount.");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const expiresAt = new Date(expiry);
    const res = await act("createOffer", {
      eventId: event.id,
      slots: Number(slots),
      price: Number(price),
      pickupStart,
      pickupEnd,
      expiresAt: Number.isNaN(expiresAt.getTime()) ? "" : expiresAt.toISOString(),
      title,
      mealType,
      description,
    });
    setBusy(false);
    if (res.ok) toast("Offer staged for approval", "info", "Approve it below to publish the slots to students.");
  }

  return (
    <Card>
      <CardHeader
        eyebrow="Release control"
        title="Offer unused flexible slots to students"
        description="Set how many slots to release, the discounted price and the pickup window. The offer stays hidden until you approve it, and it must close before your preparation cutoff."
        action={<Badge tone={capacity.releasable > 0 ? "positive" : "neutral"} dot>{capacity.releasable > 0 ? "Ready" : "No slots"}</Badge>}
      />
      <form onSubmit={submit} className="space-y-3.5 px-5 py-4">
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          <Field label="Slots to release" hint={`max ${capacity.releasable}`}>
            <Input type="number" min={1} max={capacity.releasable} value={slots} onChange={(e) => setSlots(e.target.value)} required />
          </Field>
          <Field label="Discounted price (₹)" hint={`original ${money(event.mealPrice)}`}>
            <Input type="number" min={1} max={event.mealPrice} value={price} onChange={(e) => setPrice(e.target.value)} required />
          </Field>
          <Field label="Pickup window opens">
            <Input type="time" value={pickupStart} onChange={(e) => setPickupStart(e.target.value)} required />
          </Field>
          <Field label="Pickup window closes">
            <Input type="time" value={pickupEnd} onChange={(e) => setPickupEnd(e.target.value)} required />
          </Field>
          <Field label="Offer title">
            <Input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={90} />
          </Field>
          <Field label="Meal type">
            <Select value={mealType} onChange={(e) => setMealType(e.target.value as "Veg" | "Non-veg")}>
              <option value="Veg">Veg</option>
              <option value="Non-veg">Non-veg</option>
            </Select>
          </Field>
          <Field label="Offer expiry" hint={`Must be before cutoff ${dateTimeLabel(prepDeadline)}`}>
            <Input type="datetime-local" value={expiry} onChange={(e) => setExpiry(e.target.value)} required />
          </Field>
        </div>
        <Field label="Description for students">
          <Textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={2} maxLength={200} />
        </Field>
        <div className="rounded-[14px] border border-line bg-sand/50 px-3.5 py-3 text-[11.5px] leading-relaxed text-ink-600">
          <p className="text-[12px] font-semibold text-ink">Offer preview</p>
          <p className="mt-1">{title} · {plural(Number(slots) || 0, "slot")} at {money(Number(price) || 0)}</p>
          <p className="num mt-0.5 text-muted">Potential student revenue {money((Number(slots) || 0) * (Number(price) || 0))} · pickup {clock(pickupStart)}–{clock(pickupEnd)} · hidden until approved</p>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="max-w-[340px] text-[11px] leading-relaxed text-muted">Students pay for their own surplus meals. Slots can never exceed unused flexible capacity, and unpaid reservations never consume inventory permanently.</p>
          <Button type="submit" loading={busy} disabled={capacity.releasable < 1} icon={<Store className="size-4" />}>
            Stage offer for approval
          </Button>
        </div>
      </form>
    </Card>
  );
}

function OffersCard({ eventId }: { eventId: string }) {
  const { state, act, toast } = useReal();
  if (!state) return null;
  const offers = state.offers.filter((o) => o.eventId === eventId);

  async function setStatus(offerId: string, status: "live" | "declined") {
    const res = await act("offerStatus", { offerId, status });
    if (res.ok) toast(status === "live" ? "Offer is live" : "Offer declined", status === "live" ? "success" : "info", res.message);
  }

  return (
    <Card>
      <CardHeader eyebrow="Offers for this event" title="Surplus offers" description="Approve a staged offer to publish it to campus students." action={<Badge tone="orange">{offers.length} offer{offers.length === 1 ? "" : "s"}</Badge>} />
      {offers.length === 0 ? (
        <EmptyState icon={<Store className="size-4" />} title="No offers staged yet" description="Release unused flexible slots above. Each offer needs your explicit approval before students see it." />
      ) : (
        <div className="divide-y divide-line">
          {offers.map((offer) => {
            const sold = offer.slots - offer.slotsRemaining;
            const paidOrders = state.orders.filter((o) => o.offerId === offer.id && !["pending", "cancelled", "refunded"].includes(o.status));
            const paidCount = paidOrders.length;
            const expired = new Date(offer.expiresAt).getTime() <= new Date(state.meta.serverTime).getTime();
            return (
              <div key={offer.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <p className="text-[12.5px] font-semibold text-ink">{offer.title}</p>
                    <OfferStatusBadge status={offer.status} />
                  </div>
                  <p className="num mt-1 text-[11px] text-muted">
                    {plural(offer.slots, "slot")} · {money(offer.price)} each · {paidCount} paid · {offer.slotsRemaining} left · pickup {clock(offer.pickupStart)}–{clock(offer.pickupEnd)}
                  </p>
                  <p className="mt-0.5 text-[10.5px] text-muted">{expired ? "Expired" : `Expires ${dateTimeLabel(offer.expiresAt)}`}</p>
                </div>
                {offer.status === "pending" && !expired && (
                  <div className="flex flex-wrap gap-2">
                    <Button size="sm" onClick={() => void setStatus(offer.id, "live")} icon={<Ticket className="size-3.5" />}>Approve & publish</Button>
                    <Button size="sm" variant="secondary" onClick={() => void setStatus(offer.id, "declined")}>Decline</Button>
                  </div>
                )}
                {paidCount > 0 && <Badge tone="positive">{money(paidCount * offer.price)} paid by students</Badge>}
              </div>
            );
          })}
        </div>
      )}
    </Card>
  );
}
