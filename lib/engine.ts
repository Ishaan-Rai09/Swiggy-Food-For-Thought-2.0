import type {
  ComparableEvent,
  EventStats,
  FestEvent,
  Forecast,
  ForecastFactor,
} from "./types";
import { clamp } from "./utils";

const CATEGORY_FACTOR: Record<string, number> = {
  Hackathon: 1,
  "Tech Fest": 0.98,
  "Cultural Fest": 0.96,
  Workshop: 0.92,
  Seminar: 0.84,
  Sports: 0.88,
  Conference: 0.86,
  "Society Meetup": 0.9,
};

const TIMING_FACTOR: Record<string, number> = {
  breakfast: 0.84,
  lunch: 1,
  evening: 0.9,
  dinner: 0.97,
};

function timingBand(collectionTime: string) {
  const hour = Number(collectionTime.split(":")[0]);
  if (hour < 11) return "breakfast";
  if (hour < 15) return "lunch";
  if (hour < 18) return "evening";
  return "dinner";
}

function historicalRatio(comparables: ComparableEvent[]) {
  const attended = comparables.reduce((sum, c) => sum + c.attended, 0);
  const meals = comparables.reduce((sum, c) => sum + c.mealRequests, 0);
  if (!attended) return null;
  return meals / attended;
}

export interface ForecastInput {
  registrations: number;
  confirmations: number;
  category: string;
  startTime: string;
  endTime: string;
  collectionTime: string;
  comparables: ComparableEvent[];
  maxExtraCapacity: number;
}

/**
 * Deterministic heuristic forecast. This is an explainable estimate built from
 * organiser inputs and comparable campus events — not a trained ML model.
 */
export function buildForecast(input: ForecastInput): Forecast {
  const {
    registrations,
    confirmations,
    category,
    startTime,
    endTime,
    collectionTime,
    comparables,
  } = input;

  const hist = historicalRatio(comparables);
  const method: Forecast["method"] = hist === null ? "baseline" : "historical";
  const baseRatio = hist === null ? 0.85 : hist;

  const categoryFactor = CATEGORY_FACTOR[category] ?? 0.9;
  const start = Number(startTime.split(":")[0]) + Number(startTime.split(":")[1] ?? 0) / 60;
  const end = Number(endTime.split(":")[0]) + Number(endTime.split(":")[1] ?? 0) / 60;
  const hours = Math.max(1, end - start);
  const durationFactor = clamp(0.9 + (hours - 4) * 0.025, 0.9, 1.03);
  const band = timingBand(collectionTime);
  const timingFactor = TIMING_FACTOR[band];

  const appliedRatio = clamp(baseRatio * categoryFactor * durationFactor * timingFactor, 0.5, 0.97);
  const predicted = Math.max(0, Math.round(confirmations * appliedRatio));
  const spread = method === "historical" ? 0.07 : 0.11;
  const lower = Math.max(0, Math.round(predicted * (1 - spread)));
  const upper = Math.round(predicted * (1 + spread));

  const recommendedGuaranteed = clamp(
    Math.round(predicted * 0.88),
    Math.max(1, Math.round(confirmations * 0.5)),
    confirmations,
  );
  const recommendedFlexible = clamp(
    Math.round(predicted * 0.3),
    0,
    Math.max(0, registrations - recommendedGuaranteed),
  );

  const confidence = clamp(
    0.6 + 0.03 * Math.min(comparables.length, 10) + (method === "historical" ? 0.04 : 0),
    0.55,
    0.94,
  );

  const factors: ForecastFactor[] = [
    {
      label: "Attendance base",
      detail: `${confirmations} of ${registrations} registrations confirmed attendance`,
      value: `${Math.round((confirmations / Math.max(1, registrations)) * 100)}% show-up`,
    },
    {
      label: method === "historical" ? "Historical meal rate" : "Baseline meal rate",
      detail:
        method === "historical"
          ? `${comparables.length} comparable campus events, ${Math.round(baseRatio * 100)}% of attendees requested a meal`
          : "No comparable history for this campus, so a 85% baseline is used",
      value: `${Math.round(baseRatio * 100)}%`,
    },
    {
      label: "Event profile",
      detail: `${category}, ${hours.toFixed(0)} hour event`,
      value: `${categoryFactor * durationFactor >= 1 ? "+" : ""}${Math.round((categoryFactor * durationFactor - 1) * 100)}%`,
    },
    {
      label: "Meal timing",
      detail: `${band === "lunch" ? "Lunch" : band === "breakfast" ? "Breakfast" : band === "evening" ? "Evening snack" : "Dinner"} collection at ${collectionTime}`,
      value: `${timingFactor >= 1 ? "+" : ""}${Math.round((timingFactor - 1) * 100)}%`,
    },
  ];

  const explanation =
    method === "historical"
      ? `Comparable campus events show that about ${Math.round(baseRatio * 100)}% of confirmed attendees request a meal. Based on ${confirmations} confirmations, estimated meal demand is ${predicted}. With a ±${Math.round(spread * 100)}% planning range, the model suggests guaranteeing ${recommendedGuaranteed} meals and reserving flexible capacity for the remaining ${Math.max(0, upper - recommendedGuaranteed)}.`
      : `There is no comparable meal history for this campus yet, so this is a baseline estimate from your inputs. A ${Math.round(baseRatio * 100)}% meal-request rate applied to ${confirmations} confirmations gives ${predicted} meals. Treat the range ${lower}–${upper} as a planning guide until more history is available.`;

  return {
    method,
    registrations,
    confirmations,
    baseMealRatio: baseRatio,
    appliedRatio,
    predicted,
    lower,
    upper,
    recommendedGuaranteed,
    recommendedFlexible,
    confidence,
    comparableCount: comparables.length,
    factors,
    explanation,
    generatedAt: new Date().toISOString(),
  };
}

export function eventStats(event: FestEvent, checkIns: { eventId: string; meal: string | null }[]): EventStats {
  const rows = checkIns.filter((c) => c.eventId === event.id);
  const lunch = rows.filter((c) => c.meal === "collect").length;
  const skip = rows.filter((c) => c.meal === "skip").length;
  const checkedIn = rows.length;
  const registered = event.registeredStudentIds.length;
  const confirmed = event.confirmedStudentIds.length;
  return {
    registered,
    confirmed,
    checkedIn,
    lunch,
    skip,
    pendingChoice: rows.filter((c) => !c.meal).length,
    pendingCheckIn: Math.max(0, confirmed - checkedIn),
    attendanceRate: confirmed ? Math.round((checkedIn / confirmed) * 100) : 0,
    mealRate: checkedIn ? Math.round((lunch / checkedIn) * 100) : 0,
  };
}

export interface Finance {
  demand: number;
  isLocked: boolean;
  guaranteed: number;
  flexible: number;
  mealPrice: number;
  reservationFee: number;
  mealsBilled: number;
  additionalNeeded: number;
  unusedCapacity: number;
  traditionalTotal: number;
  commitmentTotal: number;
  finalBill: number;
  savings: number;
  savingsPct: number;
  maxExposure: number;
}

export function computeFinance(
  event: FestEvent,
  lunchRequests: number,
  options: { scenarioDemand?: number } = {},
): Finance {
  const isLocked = event.status === "locked" || event.status === "completed";
  const rawDemand = options.scenarioDemand ?? (isLocked ? event.finalQuantity ?? lunchRequests : lunchRequests);
  const demand = clamp(rawDemand, 0, event.guaranteedMeals + event.flexibleCapacity);
  const mealsBilled = clamp(demand, event.guaranteedMeals, event.guaranteedMeals + event.flexibleCapacity);
  const traditionalTotal = (event.guaranteedMeals + event.flexibleCapacity) * event.mealPrice;
  const commitmentTotal = event.guaranteedMeals * event.mealPrice + event.reservationFee;
  const finalBill = mealsBilled * event.mealPrice + event.reservationFee;
  const savings = traditionalTotal - finalBill;

  return {
    demand,
    isLocked,
    guaranteed: event.guaranteedMeals,
    flexible: event.flexibleCapacity,
    mealPrice: event.mealPrice,
    reservationFee: event.reservationFee,
    mealsBilled,
    additionalNeeded: Math.max(0, mealsBilled - event.guaranteedMeals),
    unusedCapacity: Math.max(0, event.guaranteedMeals + event.flexibleCapacity - mealsBilled),
    traditionalTotal,
    commitmentTotal,
    finalBill,
    savings,
    savingsPct: traditionalTotal ? Math.round((savings / traditionalTotal) * 100) : 0,
    maxExposure: traditionalTotal,
  };
}

/** Capacity released (live or pending) from an event's spare kitchen capacity. */
export function releasedSlots(offers: { eventId: string; slots: number; status: string; releasedFromCapacity: boolean }[], eventId: string) {
  return offers
    .filter((o) => o.eventId === eventId && o.releasedFromCapacity && o.status !== "declined")
    .reduce((sum, o) => sum + o.slots, 0);
}

export function capacityView(event: FestEvent, lunchRequests: number, offers: Parameters<typeof releasedSlots>[0]) {
  const reserved = event.guaranteedMeals + event.flexibleCapacity;
  const requirement = event.status === "locked" || event.status === "completed"
    ? event.finalQuantity ?? event.guaranteedMeals
    : clamp(lunchRequests, event.guaranteedMeals, reserved);
  // Only unused flexible capacity (never guaranteed meals) can be resold.
  const unusedFlexible = Math.max(0, event.flexibleCapacity - Math.max(0, requirement - event.guaranteedMeals));
  const released = releasedSlots(offers, event.id);
  return {
    reserved,
    requirement,
    unused: unusedFlexible,
    unusedTotal: Math.max(0, reserved - requirement),
    released,
    releasable: Math.max(0, unusedFlexible - released),
  };
}

const PAID_ORDER_STATUSES = new Set(["paid", "preparing", "ready", "collected", "valid", "redeemed"]);

/** True when a student surplus order has been paid for (or already collected). */
export function isPaidOrder(order: { status?: string }) {
  return Boolean(order.status && PAID_ORDER_STATUSES.has(order.status));
}

export function kitchenView(
  event: FestEvent,
  lunchRequests: number,
  offers: { id: string; eventId: string }[],
  orders: { offerId: string; eventId: string; status?: string }[],
) {
  const eventMeals = event.status === "locked" || event.status === "completed"
    ? event.finalQuantity ?? event.guaranteedMeals
    : clamp(lunchRequests, event.guaranteedMeals, event.guaranteedMeals + event.flexibleCapacity);
  // Only paid student purchases add to kitchen preparation. Pending or failed orders do not.
  const offerMeals = orders.filter((o) => o.eventId === event.id && isPaidOrder(o)).length;
  return { eventMeals, offerMeals, total: eventMeals + offerMeals };
}

export function scenarioTable(event: FestEvent) {
  return [55, 60, 68, 78, 80].map((demand) => {
    const f = computeFinance(event, demand, { scenarioDemand: demand });
    return { demand, bill: f.finalBill, saving: f.savings };
  });
}
