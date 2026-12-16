import { computeFinance, isPaidOrder, type Finance } from "@/lib/engine";
import type { FestEvent, Order } from "@/lib/types";
import type { RealPayment } from "./types";

/**
 * Total of independently paid student surplus purchases for an event.
 * This is restaurant revenue and is NEVER part of the organiser's invoice.
 */
export function studentPurchases(eventId: string, orders: Order[]) {
  const paid = orders.filter((o) => o.eventId === eventId && isPaidOrder(o));
  return {
    count: paid.length,
    revenue: paid.reduce((sum, o) => sum + o.amount, 0),
    orders: paid,
  };
}

/** Backwards-compatible alias: surplus purchase value (student-paid, not organiser-billed). */
export function claimsTotal(eventId: string, orders: Order[]) {
  return studentPurchases(eventId, orders).revenue;
}

export function paidTotal(eventId: string, payments: RealPayment[]) {
  return payments
    .filter((p) => p.eventId === eventId && p.status !== "pending")
    .reduce((sum, p) => sum + p.amount, 0);
}

/**
 * Organiser invoice model. Only event meals (final quantity × meal price) plus
 * the agreed reservation fee are billed to the organiser. Student surplus
 * purchases are separate transactions paid directly by students.
 */
export function realFinance(event: FestEvent, lunchRequests: number): Finance {
  return computeFinance(event, lunchRequests);
}

export function eventDueReal(event: FestEvent, lunchRequests: number) {
  if (event.status !== "locked" && event.status !== "completed") return 0;
  return realFinance(event, lunchRequests).finalBill;
}
