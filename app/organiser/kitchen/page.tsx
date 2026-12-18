"use client";

import { ChefHat, UtensilsCrossed } from "lucide-react";
import { Badge, Button, Card, CardHeader, EmptyState } from "@/components/real/ui";
import { OrderStatusBadge, PageHeader } from "@/components/real/shared";
import { useReal } from "@/lib/real/store";
import { kitchenView, isPaidOrder } from "@/lib/engine";
import { clock, dateLabel, money, plural } from "@/lib/utils";

const STATUS_ORDER = [
  { value: "awaiting", label: "Awaiting" },
  { value: "preparing", label: "Preparing" },
  { value: "ready", label: "Ready for pickup" },
  { value: "completed", label: "Completed" },
] as const;

export default function OrganiserKitchenPage() {
  const { state, loading, act, toast } = useReal();
  if (loading || !state) return <div className="py-20 text-center text-[12.5px] text-muted">Loading kitchen queue…</div>;

  const events = state.events.filter((e) => e.status === "locked" || e.status === "completed");

  async function setStatus(eventId: string, status: (typeof STATUS_ORDER)[number]["value"]) {
    const res = await act("kitchen", { eventId, status });
    if (res.ok) toast("Kitchen queue updated", "success", res.message);
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Kitchen queue"
        title="What to prepare today"
        description="Locked event meals plus paid student surplus orders. One clear preparation total — unpaid or failed student orders are never counted."
      />

      {events.length === 0 ? (
        <Card>
          <EmptyState icon={<ChefHat className="size-4" />} title="Nothing in the kitchen queue" description="A booking joins the queue when you lock the final count and accept it in Event bookings." />
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
          {events.map((event) => {
            const lunch = state.checkIns.filter((c) => c.eventId === event.id && c.meal === "collect").length;
            const view = kitchenView(event, lunch, state.offers, state.orders);
            const paidOrders = state.orders.filter((o) => o.eventId === event.id && isPaidOrder(o));
            return (
              <Card key={event.id} className="overflow-hidden">
                <div className="flex flex-wrap items-start justify-between gap-2 border-b border-line px-5 py-4">
                  <div className="min-w-0">
                    <p className="real-eyebrow">{dateLabel(event.date)} · pickup {clock(event.collectionTime)}{event.collectionLocation ? ` · ${event.collectionLocation}` : ""}</p>
                    <h2 className="mt-1.5 font-grotesk text-[16px] font-semibold leading-tight text-ink">{event.name}</h2>
                    <p className="mt-1 text-[11.5px] text-muted">{event.mealName} · {event.menuItems.map((m) => m.name).join(", ") || "Menu not set"}</p>
                  </div>
                  <Badge tone={event.restaurantAck === "accepted" ? "positive" : "warn"} dot>
                    {event.restaurantAck === "accepted" ? "Accepted" : event.restaurantAck === "cannot-fulfil" ? "Cannot fulfil" : "Awaiting ack"}
                  </Badge>
                </div>

                <div className="px-5 py-4">
                  <div className="flex flex-wrap items-end justify-between gap-3">
                    <div>
                      <p className="real-eyebrow">Total to prepare</p>
                      <p className="num mt-1 text-[36px] font-medium leading-none text-ink">{view.total}</p>
                      <p className="num mt-2 text-[11.5px] text-muted">
                        {plural(view.eventMeals, "organiser event meal")} + {plural(view.offerMeals, "student-paid surplus meal")}
                      </p>
                    </div>
                    <div className="rounded-[14px] border border-line bg-sand/50 px-3 py-2 text-[11.5px] text-ink-600">
                      <p><span className="num font-semibold">{view.eventMeals}</span> event meals at {money(event.mealPrice)}</p>
                      <p className="mt-0.5"><span className="num font-semibold">{view.offerMeals}</span> student-paid surplus orders</p>
                    </div>
                  </div>

                  {paidOrders.length > 0 && (
                    <div className="mt-4 border-t border-line pt-3">
                      <p className="real-eyebrow mb-2">Paid surplus orders to hand out</p>
                      <div className="space-y-1.5">
                        {paidOrders.map((o) => {
                          const s = state.students.find((x) => x.id === o.studentId);
                          return (
                            <div key={o.id} className="flex flex-wrap items-center justify-between gap-2 text-[11.5px]">
                              <span className="text-ink-600">{s?.name ?? "Student"} · <span className="num">{o.token}</span> · {money(o.amount)} student-paid</span>
                              <OrderStatusBadge status={o.status} />
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  <div className="mt-4 border-t border-line pt-3.5">
                    <p className="real-eyebrow mb-2">Kitchen status</p>
                    <div className="flex flex-wrap gap-2">
                      {STATUS_ORDER.map((s) => (
                        <Button
                          key={s.value}
                          size="sm"
                          variant={event.kitchenStatus === s.value ? "primary" : "secondary"}
                          onClick={() => void setStatus(event.id, s.value)}
                        >
                          {s.label}
                        </Button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 border-t border-line bg-sand/30 px-5 py-3 text-[11px] text-muted">
                  <UtensilsCrossed className="size-3.5" /> Only tokens redeemed at pickups reduce the queue. Duplicate tokens are blocked automatically.
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
