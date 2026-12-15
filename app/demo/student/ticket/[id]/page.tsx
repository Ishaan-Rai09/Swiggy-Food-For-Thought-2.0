"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, CheckCircle2, Clock, MapPin, UtensilsCrossed } from "lucide-react";
import { Badge, Button, Card, EmptyState } from "@/components/ui";
import { QrPlate } from "@/components/shared";
import { mealPayload } from "@/lib/qr";
import { useApp } from "@/lib/store";
import { clock, dateLabel, money, timeOfDay } from "@/lib/utils";

export default function StudentTicketRoute() {
  const { id } = useParams<{ id: string }>();
  const { state } = useApp();
  const student = state.students.find((s) => s.id === state.currentStudentId);

  // Accept ticket id, order id, or a raw token.
  const ticket =
    state.tickets.find((t) => t.id === id || t.token === id) ??
    state.tickets.find((t) => state.orders.some((o) => o.id === id && o.token === t.token));
  const order = ticket ? state.orders.find((o) => o.token === ticket.token) : undefined;
  const event = ticket ? state.events.find((e) => e.id === ticket.eventId) : undefined;
  const offer = order ? state.offers.find((o) => o.id === order.offerId) : undefined;
  const restaurant = state.restaurants.find((r) => r.id === (order?.restaurantId ?? event?.restaurantId));

  if (!ticket) {
    return (
      <div className="mx-auto max-w-[560px]">
        <Card>
          <EmptyState
            icon={<UtensilsCrossed className="size-4" />}
            title="Token not found"
            description="This meal token does not exist in the demo state, or it was reset."
            action={
              <Link href="/demo/student/orders">
                <Button variant="secondary">Back to orders</Button>
              </Link>
            }
          />
        </Card>
      </div>
    );
  }

  const isOffer = ticket.source === "offer";
  const redeemed = ticket.status === "redeemed";
  const title = isOffer ? offer?.title ?? "Discounted campus meal" : event?.mealName ?? "Event meal";
  const pickupLeft = isOffer
    ? `${offer ? `${clock(offer.pickupStart)}–${clock(offer.pickupEnd)}` : "See counter"}`
    : event
      ? `${clock(event.collectionTime)} · ${dateLabel(event.date)}`
      : "—";

  return (
    <div className="mx-auto max-w-[560px] space-y-4">
      <Link href="/demo/student/orders" className="inline-flex items-center gap-1.5 text-[11.5px] font-medium text-muted hover:text-ink">
        <ArrowLeft className="size-3.5" /> My orders
      </Link>

      <Card className="overflow-hidden">
        <div className="flex items-center justify-between gap-2 bg-ink px-4 py-3.5 text-ivory">
          <div>
            <p className="text-[10px] uppercase tracking-[0.14em] text-orange">
              {isOffer ? "Surplus meal token" : "Event meal token"}
            </p>
            <p className="mt-0.5 font-display text-[15px] font-semibold">{title}</p>
          </div>
          <Badge tone={redeemed ? "neutral" : "positive"} dot>
            {redeemed ? "Redeemed" : "Valid"}
          </Badge>
        </div>

        <div className="flex flex-col items-center gap-3 px-4 py-5">
          <QrPlate value={mealPayload(ticket.token)} size={176} label="Show this at the counter" />
          <div className="rounded-lg border border-dashed border-line-strong bg-sand/60 px-4 py-2 text-center">
            <p className="label-xs">Pickup token</p>
            <p className="num mt-1 text-[28px] font-medium leading-none tracking-tight">{ticket.token}</p>
          </div>
          {redeemed && (
            <p className="flex items-center gap-1.5 text-[11px] font-medium text-positive">
              <CheckCircle2 className="size-3.5" /> Collected at {ticket.redeemedAt ? timeOfDay(ticket.redeemedAt) : "the counter"}
            </p>
          )}
        </div>

        <div className="border-t border-line px-4 py-3.5">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <p className="label-xs">Student</p>
              <p className="mt-1 text-[12px] font-medium">{student?.name}</p>
              <p className="num text-[10.5px] text-muted">{student?.rollNo}</p>
            </div>
            <div>
              <p className="label-xs">Restaurant</p>
              <p className="mt-1 text-[12px] font-medium">{restaurant?.name}</p>
              <p className="flex items-center gap-1 text-[10.5px] text-muted">
                <MapPin className="size-3" /> {restaurant?.area}
              </p>
            </div>
            <div>
              <p className="label-xs">{isOffer ? "Pickup window" : "Collection time"}</p>
              <p className="num mt-1 flex items-center gap-1 text-[12px] font-medium">
                <Clock className="size-3 text-muted" /> {pickupLeft}
              </p>
            </div>
            <div>
              <p className="label-xs">{isOffer ? "Paid (simulated)" : "Included in event"}</p>
              <p className="num mt-1 text-[12px] font-medium">
                {isOffer && order ? money(order.amount) : event ? `${event.mealName}` : "—"}
              </p>
            </div>
          </div>
        </div>

        <div className="border-t border-line bg-sand/55 px-4 py-3 text-[10.5px] leading-relaxed text-muted">
          {isOffer
            ? "This meal comes from unused kitchen capacity released by the restaurant. It is separate from the organiser's bill. The counter scans this QR or types the token to mark it collected."
            : "Your meal is part of the organiser's locked event count. The counter scans this QR or types the token to mark it collected. Each token works once."}
        </div>
      </Card>

      <div className="flex gap-2">
        <Link href="/demo/student/orders" className="flex-1">
          <Button variant="secondary" className="w-full">All orders</Button>
        </Link>
        <Link href="/demo/student/offers" className="flex-1">
          <Button variant="dark" className="w-full">Discounted meals</Button>
        </Link>
      </div>
    </div>
  );
}
