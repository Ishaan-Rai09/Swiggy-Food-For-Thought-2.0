import { computeFinance, type Finance } from "@/lib/engine";
import type { FestEvent, Order } from "@/lib/types";
import type { RealPayment } from "./types";

export function claimsTotal(eventId: string, orders: Order[]) {
  return orders.filter((o) => o.eventId === eventId).reduce((sum, o) => sum + o.amount, 0);
}

export function paidTotal(eventId: string, payments: RealPayment[]) {
  return payments
    .filter((p) => p.eventId === eventId && p.status !== "pending")
    .reduce((sum, p) => sum + p.amount, 0);
}

/** Finance model with organiser-billed surplus claims added to the FlexiFest bill. */
export function realFinance(event: FestEvent, lunchRequests: number, claims: number): Finance {
  const base = computeFinance(event, lunchRequests);
  if (!claims) return base;
  const finalBill = base.finalBill + claims;
  return {
    ...base,
    finalBill,
    savings: base.traditionalTotal - finalBill,
    savingsPct: base.traditionalTotal ? Math.round(((base.traditionalTotal - finalBill) / base.traditionalTotal) * 100) : 0,
  };
}

export function eventDueReal(event: FestEvent, lunchRequests: number, claims: number) {
  if (event.status !== "locked" && event.status !== "completed") return 0;
  return realFinance(event, lunchRequests, claims).finalBill;
}
