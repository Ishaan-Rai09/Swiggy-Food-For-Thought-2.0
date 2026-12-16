"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, CheckCircle2, Clock } from "lucide-react";
import { Badge, Card, CardHeader } from "@/components/real/ui";
import { PageHeader, QrPlate } from "@/components/real/shared";
import { useReal } from "@/lib/real/store";
import { mealPayload } from "@/lib/qr";
import { clock, dateLabel, money } from "@/lib/utils";

export default function StudentTicketPage() {
  const params = useParams<{ id: string }>();
  const { state, loading } = useReal();
  if (loading || !state) return <div className="py-20 text-center text-[12.5px] text-muted">Loading token…</div>;

  const ticket = state.tickets.find((t) => t.id === String(params.id));
  if (!ticket) {
    return (
      <Card className="px-5 py-10 text-center">
        <p className="text-[13px] font-semibold">Token not found</p>
        <p className="mt-1 text-[12px] text-muted">This token does not belong to your account or it was removed.</p>
        <Link href="/student/orders" className="mt-4 inline-block text-[12.5px] font-medium text-orange">Back to my meals</Link>
      </Card>
    );
  }
  const event = state.events.find((e) => e.id === ticket.eventId);
  const restaurant = state.restaurants.find((r) => r.id === event?.restaurantId);
  const order = state.orders.find((o) => o.token === ticket.token);
  const redeemed = ticket.status === "redeemed";

  return (
    <div className="mx-auto max-w-[560px] space-y-5">
      <Link href="/student/orders" className="inline-flex items-center gap-1.5 text-[12px] font-medium text-ink-600 hover:text-ink">
        <ArrowLeft className="size-3.5" /> My meals
      </Link>

      <PageHeader
        eyebrow={ticket.source === "offer" ? "Surplus meal token" : "Event meal token"}
        title={event?.name ?? "Meal token"}
        description={event ? `${dateLabel(event.date)} · ${clock(event.collectionTime)} lunch · ${restaurant?.name ?? "Partner kitchen"}` : ""}
      />

      <Card className="overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-5 py-3.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge tone={ticket.source === "offer" ? "orange" : "ink"}>{ticket.source === "offer" ? "Surplus meal" : "Event meal"}</Badge>
            <Badge tone={redeemed ? "neutral" : "positive"} dot>{redeemed ? "Collected" : "Valid"}</Badge>
          </div>
          <span className="num text-[11px] text-muted">Issued {new Date(ticket.issuedAt).toLocaleString("en-IN")}</span>
        </div>

        <div className="flex flex-col items-center px-5 py-6">
          <div className={redeemed ? "opacity-35" : ""}>
            <QrPlate value={mealPayload(ticket.token)} size={176} label="Scan at the kitchen counter" />
          </div>
          <p className="num mt-4 text-[20px] font-semibold tracking-[0.12em] text-ink">{ticket.token}</p>
          {redeemed ? (
            <p className="mt-3 flex items-center gap-1.5 rounded-[14px] border border-line bg-sand px-3 py-2 text-[11.5px] text-ink-600">
              <CheckCircle2 className="size-3.5 text-positive" /> Collected at {ticket.redeemedAt ? new Date(ticket.redeemedAt).toLocaleString("en-IN") : "the counter"}. This token cannot be used again.
            </p>
          ) : (
            <p className="mt-3 flex items-center gap-1.5 rounded-[14px] border border-line bg-sand px-3 py-2 text-[11.5px] text-ink-600">
              <Clock className="size-3.5 text-orange" /> Show this at the kitchen counter for your meal. It works once.
            </p>
          )}
        </div>

        <div className="border-t border-line bg-sand/40 px-5 py-3.5 text-[11.5px] leading-relaxed text-muted">
          {order
            ? `Surplus meal purchased by you for ${money(order.amount)}${order.paymentReference ? ` · ref ${order.paymentReference}` : ""}. This was paid directly by you and is separate from any event invoice.`
            : "This event meal is included with your registration. Your organiser pays the kitchen for it."}
        </div>
      </Card>
    </div>
  );
}
