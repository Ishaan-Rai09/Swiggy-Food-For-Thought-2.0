"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
} from "react";
import type {
  AckStatus,
  AppState,
  CheckIn,
  FestEvent,
  KitchenStatus,
  MealChoice,
  MealTicket,
  Offer,
  Order,
  Role,
} from "./types";
import { APP_VERSION, CAMPUSES, createSeedState, DEMO_EVENT_ID } from "./seed";
import { atTime, makeToken, uid } from "./utils";

const STORAGE_KEY = "flexifest.state.v3";

type Action =
  | { type: "hydrate"; state: AppState }
  | { type: "setRole"; role: Role }
  | { type: "setCampus"; campus: string }
  | { type: "setStudent"; id: string }
  | { type: "setRestaurant"; id: string }
  | { type: "checkIn"; eventId: string; studentId: string; meal: MealChoice; method: CheckIn["method"]; at?: string }
  | { type: "setMeal"; eventId: string; studentId: string; meal: Exclude<MealChoice, null> }
  | { type: "createEvent"; event: FestEvent }
  | { type: "lock"; eventId: string; quantity: number; missed?: boolean }
  | { type: "ack"; eventId: string; ack: AckStatus }
  | { type: "kitchen"; eventId: string; status: KitchenStatus }
  | { type: "createOffer"; offer: Offer }
  | { type: "offerStatus"; offerId: string; status: Offer["status"] }
  | { type: "purchase"; order: Order }
  | { type: "redeem"; token: string }
  | { type: "simulateCheckIns" }
  | { type: "simulatePurchases"; count: number }
  | { type: "expireOffers" }
  | { type: "readNotifications" }
  | { type: "reset" };

function log(state: AppState, item: Omit<AppState["activity"][number], "id" | "at">): AppState["activity"] {
  return [
    { id: uid("act"), at: new Date().toISOString(), ...item },
    ...state.activity,
  ].slice(0, 60);
}

function notify(
  state: AppState,
  n: Omit<AppState["notifications"][number], "id" | "at" | "read">,
): AppState["notifications"] {
  return [
    { id: uid("ntf"), at: new Date().toISOString(), read: false, ...n },
    ...state.notifications,
  ].slice(0, 16);
}

function ticketFor(state: AppState, eventId: string, studentId: string) {
  return state.tickets.find((t) => t.eventId === eventId && t.studentId === studentId);
}

function issueTicket(state: AppState, checkIn: CheckIn): MealTicket {
  const existing = ticketFor(state, checkIn.eventId, checkIn.studentId);
  if (existing) return existing;
  return {
    id: uid("tkt"),
    eventId: checkIn.eventId,
    studentId: checkIn.studentId,
    token: makeToken("FF"),
    issuedAt: checkIn.mealAt ?? new Date().toISOString(),
    status: "valid",
    redeemedAt: null,
    source: "event",
  };
}

function reducer(state: AppState, action: Action): AppState {
  switch (action.type) {
    case "hydrate":
      return action.state;
    case "setRole":
      return { ...state, role: action.role };
    case "setCampus":
      return { ...state, campus: action.campus };
    case "setStudent":
      return { ...state, currentStudentId: action.id };
    case "setRestaurant":
      return { ...state, currentRestaurantId: action.id };
    case "checkIn": {
      if (state.checkIns.some((c) => c.eventId === action.eventId && c.studentId === action.studentId)) {
        return state;
      }
      const event = state.events.find((e) => e.id === action.eventId);
      const student = state.students.find((s) => s.id === action.studentId);
      if (!event || !student) return state;
      const at = action.at ?? new Date().toISOString();
      const checkIn: CheckIn = {
        id: uid("chk"),
        eventId: action.eventId,
        studentId: action.studentId,
        at,
        meal: action.meal,
        mealAt: action.meal ? at : null,
        method: action.method,
      };
      let tickets = state.tickets;
      if (action.meal === "collect") {
        tickets = [...state.tickets, issueTicket(state, checkIn)];
      }
      return {
        ...state,
        checkIns: [...state.checkIns, checkIn],
        tickets,
        activity: log(state, {
          role: action.method === "student-app" ? "student" : "organiser",
          kind: action.meal === "collect" ? "meal" : "checkin",
          text: `${student.name} checked in${
            action.meal === "collect"
              ? " and requested lunch"
              : action.meal === "skip"
                ? " and skipped lunch"
                : ""
          }`,
          meta: `${event.name} · ${action.method === "qr-scan" ? "QR scan" : action.method === "student-app" ? "Student app" : action.method === "simulated" ? "Simulated gate scan" : "Manual check-in"}`,
        }),
      };
    }
    case "setMeal": {
      const checkIn = state.checkIns.find((c) => c.eventId === action.eventId && c.studentId === action.studentId);
      if (!checkIn) return state;
      const existing = ticketFor(state, action.eventId, action.studentId);
      if (existing?.status === "redeemed") return state;
      const at = new Date().toISOString();
      const updated: CheckIn = { ...checkIn, meal: action.meal, mealAt: at };
      const student = state.students.find((s) => s.id === action.studentId);
      let tickets = state.tickets;
      if (action.meal === "collect") {
        tickets = existing ? state.tickets : [...state.tickets, issueTicket(state, updated)];
      } else {
        tickets = state.tickets.filter((t) => t.id !== existing?.id);
      }
      return {
        ...state,
        checkIns: state.checkIns.map((c) => (c.id === checkIn.id ? updated : c)),
        tickets,
        activity: log(state, {
          role: "student",
          kind: action.meal === "collect" ? "meal" : "checkin",
          text: `${student?.name ?? "Student"} ${action.meal === "collect" ? "confirmed lunch" : "skipped lunch"}`,
          meta: "Meal preference recorded",
        }),
      };
    }
    case "createEvent":
      return {
        ...state,
        events: [action.event, ...state.events],
        activity: log(state, {
          role: "organiser",
          kind: "event",
          text: `New booking created — ${action.event.name}`,
          meta: `${action.event.guaranteedMeals} guaranteed + ${action.event.flexibleCapacity} flexible`,
        }),
        notifications: notify(state, {
          role: "organiser",
          title: "Booking sent to kitchen",
          body: `${action.event.name} is confirmed with flexible capacity.`,
          tone: "success",
        }),
      };
    case "lock": {
      const event = state.events.find((e) => e.id === action.eventId);
      if (!event) return state;
      const quantity = Math.max(
        event.guaranteedMeals,
        Math.min(action.quantity, event.guaranteedMeals + event.flexibleCapacity),
      );
      const lunch = state.checkIns.filter((c) => c.eventId === event.id && c.meal === "collect").length;
      const shortfall = Math.max(0, lunch - quantity);
      return {
        ...state,
        events: state.events.map((e) =>
          e.id === event.id
            ? {
                ...e,
                status: "locked",
                finalQuantity: quantity,
                lockedAt: new Date().toISOString(),
                restaurantAck: "awaiting",
                deadlineMissed: Boolean(action.missed),
              }
            : e,
        ),
        activity: log(state, {
          role: "organiser",
          kind: action.missed ? "shortfall" : "lock",
          text: action.missed
            ? `Deadline missed — guaranteed quantity ${quantity} honoured`
            : `Final quantity locked at ${quantity} meals`,
          meta: action.missed ? `Potential shortfall of ${shortfall} meals` : `${event.name} · sent to kitchen`,
        }),
        notifications: notify(state, {
          role: "organiser",
          title: action.missed ? "Deadline missed" : "Final quantity locked",
          body: action.missed
            ? `Only the guaranteed ${quantity} meals are committed. ${shortfall} students may miss lunch — follow up with the kitchen.`
            : `You locked ${quantity} meals for ${event.name}. The kitchen will acknowledge next.`,
          tone: action.missed ? "warn" : "success",
        }),
      };
    }
    case "ack": {
      const event = state.events.find((e) => e.id === action.eventId);
      if (!event) return state;
      const restaurant = state.restaurants.find((r) => r.id === event.restaurantId);
      return {
        ...state,
        events: state.events.map((e) => (e.id === event.id ? { ...e, restaurantAck: action.ack } : e)),
        activity: log(state, {
          role: "restaurant",
          kind: "ack",
          text:
            action.ack === "accepted"
              ? `${restaurant?.name ?? "Kitchen"} accepted ${event.finalQuantity ?? event.guaranteedMeals} meals`
              : `${restaurant?.name ?? "Kitchen"} flagged the quantity as not fulfil-able`,
          meta: `${event.name} · final order acknowledgement`,
        }),
        notifications: notify(state, {
          role: "organiser",
          title: action.ack === "accepted" ? "Restaurant acknowledged the order" : "Restaurant cannot fulfil the quantity",
          body:
            action.ack === "accepted"
              ? `Preparation starts for ${event.finalQuantity ?? event.guaranteedMeals} meals.`
              : "Call the kitchen to renegotiate the count before the preparation window.",
          tone: action.ack === "accepted" ? "success" : "warn",
        }),
      };
    }
    case "kitchen": {
      const event = state.events.find((e) => e.id === action.eventId);
      if (!event) return state;
      const labels: Record<KitchenStatus, string> = {
        awaiting: "Awaiting preparation",
        preparing: "Preparing",
        ready: "Ready for pickup",
        completed: "Completed",
      };
      return {
        ...state,
        events: state.events.map((e) => (e.id === event.id ? { ...e, kitchenStatus: action.status } : e)),
        activity: log(state, {
          role: "restaurant",
          kind: "event",
          text: `Kitchen queue updated — ${labels[action.status]}`,
          meta: event.name,
        }),
      };
    }
    case "createOffer": {
      const event = state.events.find((e) => e.id === action.offer.eventId);
      const restaurant = state.restaurants.find((r) => r.id === action.offer.restaurantId);
      return {
        ...state,
        offers: [action.offer, ...state.offers],
        activity: log(state, {
          role: "restaurant",
          kind: "offer",
          text: `Offer drafted — ${action.offer.slots} slots of ${action.offer.title} at ₹${action.offer.price}`,
          meta: `${restaurant?.name ?? "Kitchen"} · awaiting approval`,
        }),
        notifications: notify(state, {
          role: "restaurant",
          title: "Offer needs your approval",
          body: `${action.offer.slots} slots from ${event?.name ?? "an event"} are staged. Approve to publish to students.`,
          tone: "info",
        }),
      };
    }
    case "offerStatus": {
      const offer = state.offers.find((o) => o.id === action.offerId);
      if (!offer) return state;
      const event = state.events.find((e) => e.id === offer.eventId);
      return {
        ...state,
        offers: state.offers.map((o) =>
          o.id === action.offerId
            ? {
                ...o,
                status: action.status,
                slotsRemaining: action.status === "declined" ? 0 : o.slotsRemaining,
              }
            : o,
        ),
        activity: log(state, {
          role: "restaurant",
          kind: "offer",
          text:
            action.status === "live"
              ? `${offer.slots} surplus slots released to campus at ₹${offer.price}`
              : `Offer declined — not commercially viable`,
          meta: event?.name,
        }),
        notifications:
          action.status === "live"
            ? notify(state, {
                role: "student",
                title: "Discounted campus meals are live",
                body: `${offer.title} at ₹${offer.price} — ${offer.slots} slots.`,
                tone: "success",
              })
            : state.notifications,
      };
    }
    case "purchase": {
      const offer = state.offers.find((o) => o.id === action.order.offerId);
      if (!offer) return state;
      const student = state.students.find((s) => s.id === action.order.studentId);
      return {
        ...state,
        offers: state.offers.map((o) =>
          o.id === offer.id
            ? {
                ...o,
                slotsRemaining: Math.max(0, o.slotsRemaining - 1),
                status: o.slotsRemaining - 1 === 0 ? "sold-out" : o.status,
              }
            : o,
        ),
        orders: [action.order, ...state.orders],
        tickets: [
          ...state.tickets,
          {
            id: uid("tkt"),
            eventId: offer.eventId,
            studentId: action.order.studentId,
            token: action.order.token,
            issuedAt: action.order.createdAt,
            status: "valid",
            redeemedAt: null,
            source: "offer",
          },
        ],
        activity: log(state, {
          role: "student",
          kind: "purchase",
          text: `${student?.name ?? "Student"} bought ${offer.title} at ₹${offer.price}`,
          meta: `Token ${action.order.token} · simulated payment`,
        }),
        notifications: notify(state, {
          role: "restaurant",
          title: "Discounted meal sold",
          body: `${student?.name ?? "A student"} purchased ${offer.title}. ${offer.slotsRemaining - 1} slots remain.`,
          tone: "success",
        }),
      };
    }
    case "redeem": {
      const ticket = state.tickets.find((t) => t.token === action.token);
      const order = state.orders.find((o) => o.token === action.token);
      if (!ticket && !order) return state;
      const at = new Date().toISOString();
      const studentId = ticket?.studentId ?? order?.studentId;
      const student = state.students.find((s) => s.id === studentId);
      return {
        ...state,
        tickets: state.tickets.map((t) =>
          t.id === ticket?.id ? { ...t, status: "redeemed", redeemedAt: at } : t,
        ),
        orders: state.orders.map((o) =>
          o.id === order?.id ? { ...o, status: "redeemed", redeemedAt: at } : o,
        ),
        activity: log(state, {
          role: "restaurant",
          kind: "redeem",
          text: `Meal redeemed — ${student?.name ?? "Student"}`,
          meta: `Token ${action.token}`,
        }),
      };
    }
    case "simulateCheckIns": {
      const event = state.events.find((e) => e.id === DEMO_EVENT_ID);
      if (!event) return state;
      const lunchNow = state.checkIns.filter((c) => c.eventId === event.id && c.meal === "collect").length;
      let lunch = lunchNow;
      const pending = event.confirmedStudentIds.filter(
        (id) => id !== state.currentStudentId && !state.checkIns.some((c) => c.eventId === event.id && c.studentId === id),
      );
      const newCheckIns: CheckIn[] = [];
      const newTickets: MealTicket[] = [];
      pending.forEach((studentId, i) => {
        const meal: Exclude<MealChoice, null> = lunch < 68 ? "collect" : "skip";
        if (meal === "collect") lunch += 1;
        const at = new Date(atTime(event.date, "11:08").getTime() + i * 27000).toISOString();
        const checkIn: CheckIn = {
          id: uid("chk"),
          eventId: event.id,
          studentId,
          at,
          meal,
          mealAt: at,
          method: "simulated",
        };
        newCheckIns.push(checkIn);
        if (meal === "collect") newTickets.push(issueTicket(state, checkIn));
      });
      return {
        ...state,
        checkIns: [...state.checkIns, ...newCheckIns],
        tickets: [...state.tickets, ...newTickets],
        activity: log(state, {
          role: "organiser",
          kind: "checkin",
          text: `${newCheckIns.length} gate check-ins processed`,
          meta: `${lunch} lunch requests · demo simulation`,
        }),
      };
    }
    case "simulatePurchases": {
      const liveOffers = state.offers.filter((o) => o.status === "live" && o.slotsRemaining > 0);
      const target = liveOffers.find((o) => o.eventId === DEMO_EVENT_ID) ?? liveOffers[0];
      if (!target) return state;
      const candidates = state.students.filter(
        (s) =>
          s.id !== state.currentStudentId &&
          !state.orders.some((o) => o.offerId === target.id && o.studentId === s.id),
      );
      const count = Math.min(action.count, target.slotsRemaining, candidates.length);
      const orders: Order[] = [];
      for (let i = 0; i < count; i++) {
        const student = candidates[i];
        orders.push({
          id: uid("ord"),
          offerId: target.id,
          eventId: target.eventId,
          restaurantId: target.restaurantId,
          studentId: student.id,
          token: makeToken("FF"),
          amount: target.price,
          createdAt: new Date().toISOString(),
          status: "valid",
          redeemedAt: null,
        });
      }
      const tickets: MealTicket[] = orders.map((o) => ({
        id: uid("tkt"),
        eventId: o.eventId,
        studentId: o.studentId,
        token: o.token,
        issuedAt: o.createdAt,
        status: "valid",
        redeemedAt: null,
        source: "offer",
      }));
      const remaining = target.slotsRemaining - orders.length;
      return {
        ...state,
        offers: state.offers.map((o) =>
          o.id === target.id
            ? { ...o, slotsRemaining: remaining, status: remaining === 0 ? "sold-out" : o.status }
            : o,
        ),
        orders: [...orders, ...state.orders],
        tickets: [...state.tickets, ...tickets],
        activity: log(state, {
          role: "student",
          kind: "purchase",
          text: `${orders.length} discounted meals purchased`,
          meta: `${target.title} · ₹${target.price} each (simulated)`,
        }),
      };
    }
    case "expireOffers": {
      const now = Date.now();
      let changed = false;
      const offers = state.offers.map((o) => {
        if (o.status === "live" && new Date(o.expiresAt).getTime() <= now) {
          changed = true;
          return { ...o, status: "expired" as const };
        }
        return o;
      });
      return changed ? { ...state, offers } : state;
    }
    case "readNotifications":
      return { ...state, notifications: state.notifications.map((n) => ({ ...n, read: true })) };
    case "reset":
      return { ...createSeedState(), role: state.role };
    default:
      return state;
  }
}

interface Toast {
  id: string;
  message: string;
  detail?: string;
  tone: "success" | "error" | "info";
}

interface Ctx {
  state: AppState;
  hydrated: boolean;
  toasts: Toast[];
  toast: (message: string, tone?: Toast["tone"], detail?: string) => void;
  dismissToast: (id: string) => void;
  setRole: (role: Role) => void;
  setCampus: (campus: string) => void;
  setStudent: (id: string) => void;
  setRestaurant: (id: string) => void;
  checkInStudent: (eventId: string, studentId: string, meal: MealChoice, method: CheckIn["method"]) => boolean;
  chooseMeal: (eventId: string, studentId: string, meal: Exclude<MealChoice, null>) => void;
  createEvent: (event: FestEvent) => void;
  lockQuantity: (eventId: string, quantity: number, missed?: boolean) => void;
  acknowledge: (eventId: string, ack: AckStatus) => void;
  setKitchen: (eventId: string, status: KitchenStatus) => void;
  createOffer: (offer: Offer) => void;
  setOfferStatus: (offerId: string, status: Offer["status"]) => void;
  purchase: (offerId: string, studentId: string) => { ok: boolean; message: string; token?: string; orderId?: string };
  redeem: (token: string) => { ok: boolean; message: string };
  simulateCheckIns: () => void;
  simulatePurchases: (count?: number) => void;
  readNotifications: () => void;
  resetDemo: () => void;
}

const AppContext = createContext<Ctx | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [state, dispatch] = useReducer(reducer, undefined, createSeedState);
  const [hydrated, setHydrated] = useState(false);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const stateRef = useRef(state);
  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  const toast = useCallback((message: string, tone: Toast["tone"] = "success", detail?: string) => {
    const id = uid("toast");
    setToasts((prev) => [...prev.slice(-2), { id, message, detail, tone }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4200);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  // Hydrate from localStorage after first paint to keep SSR markup stable.
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as AppState;
        if (parsed?.version === APP_VERSION && Array.isArray(parsed.students)) {
          dispatch({ type: "hydrate", state: parsed });
        }
      }
    } catch {
      /* corrupted storage — fall back to seed */
    }
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      /* storage full or unavailable */
    }
  }, [state, hydrated]);

  // Keep other tabs in sync during a live demo.
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key !== STORAGE_KEY || !e.newValue) return;
      try {
        const parsed = JSON.parse(e.newValue) as AppState;
        if (parsed?.version === APP_VERSION) dispatch({ type: "hydrate", state: parsed });
      } catch {
        /* ignore */
      }
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  useEffect(() => {
    const id = window.setInterval(() => dispatch({ type: "expireOffers" }), 20000);
    dispatch({ type: "expireOffers" });
    return () => window.clearInterval(id);
  }, []);

  const checkInStudent = useCallback<Ctx["checkInStudent"]>(
    (eventId, studentId, meal, method) => {
      const already = stateRef.current.checkIns.find(
        (c) => c.eventId === eventId && c.studentId === studentId,
      );
      if (already) return false;
      dispatch({ type: "checkIn", eventId, studentId, meal, method });
      return true;
    },
    [],
  );

  const chooseMeal = useCallback<Ctx["chooseMeal"]>((eventId, studentId, meal) => {
    dispatch({ type: "setMeal", eventId, studentId, meal });
  }, []);

  const purchase = useCallback<Ctx["purchase"]>((offerId, studentId) => {
    const current = stateRef.current;
    const offer = current.offers.find((o) => o.id === offerId);
    if (!offer) return { ok: false, message: "Offer not found." };
    if (offer.status !== "live") return { ok: false, message: "This offer is not available any more." };
    if (new Date(offer.expiresAt).getTime() <= Date.now()) return { ok: false, message: "This offer has expired." };
    if (offer.slotsRemaining <= 0) return { ok: false, message: "All slots for this offer are sold." };
    if (current.orders.some((o) => o.offerId === offerId && o.studentId === studentId)) {
      return { ok: false, message: "You already bought a meal from this offer." };
    }
    const token = makeToken("FF");
    const orderId = uid("ord");
    dispatch({
      type: "purchase",
      order: {
        id: orderId,
        offerId,
        eventId: offer.eventId,
        restaurantId: offer.restaurantId,
        studentId,
        token,
        amount: offer.price,
        createdAt: new Date().toISOString(),
        status: "valid",
        redeemedAt: null,
      },
    });
    return { ok: true, message: "Payment simulated. Your meal token is ready.", token, orderId };
  }, []);

  const redeem = useCallback<Ctx["redeem"]>((token) => {
    const current = stateRef.current;
    const clean = token.trim().toUpperCase();
    const ticket = current.tickets.find((t) => t.token.toUpperCase() === clean);
    const order = current.orders.find((o) => o.token.toUpperCase() === clean);
    if (!ticket && !order) return { ok: false, message: `No meal token found for ${clean}.` };
    if ((ticket?.status ?? order?.status) === "redeemed") {
      return { ok: false, message: `Token ${clean} was already redeemed. Duplicate blocked.` };
    }
    dispatch({ type: "redeem", token: ticket?.token ?? order!.token });
    return { ok: true, message: `Meal redeemed for token ${clean}.` };
  }, []);

  const simulateCheckIns = useCallback(() => {
    dispatch({ type: "simulateCheckIns" });
    toast("Gate check-ins simulated", "success", "Confirmed students are checking in. Counters update live.");
  }, [toast]);

  const simulatePurchases = useCallback(
    (count = 5) => {
      dispatch({ type: "simulatePurchases", count });
      toast(`${count} discounted purchases simulated`, "success", "Kitchen queue and tokens update instantly.");
    },
    [toast],
  );

  const createEvent = useCallback<Ctx["createEvent"]>(
    (event) => {
      dispatch({ type: "createEvent", event });
      toast("Event booking confirmed", "success", `${event.name} is now live on the shared state.`);
    },
    [toast],
  );

  const lockQuantity = useCallback<Ctx["lockQuantity"]>(
    (eventId, quantity, missed) => {
      dispatch({ type: "lock", eventId, quantity, missed });
      toast(
        missed ? "Guaranteed quantity honoured" : `Final quantity locked at ${quantity}`,
        missed ? "error" : "success",
        missed ? "The kitchen deadline passed. Follow up on the shortfall." : "Campus Kitchen Co. has been notified.",
      );
    },
    [toast],
  );

  const acknowledge = useCallback<Ctx["acknowledge"]>(
    (eventId, ack) => {
      dispatch({ type: "ack", eventId, ack });
      toast(
        ack === "accepted" ? "Final order accepted" : "Kitchen flagged a shortfall",
        ack === "accepted" ? "success" : "error",
        ack === "accepted" ? "Preparation schedule updated." : "The organiser has been notified.",
      );
    },
    [toast],
  );

  const createOffer = useCallback<Ctx["createOffer"]>(
    (offer) => {
      dispatch({ type: "createOffer", offer });
      toast("Offer staged for approval", "info", "Approve it to publish the slots to students.");
    },
    [toast],
  );

  const setOfferStatus = useCallback<Ctx["setOfferStatus"]>(
    (offerId, status) => {
      dispatch({ type: "offerStatus", offerId, status });
      toast(
        status === "live" ? "Offer is live on campus" : "Offer declined",
        status === "live" ? "success" : "info",
        status === "live" ? "Students can now buy the released slots." : "Slots stay with the kitchen.",
      );
    },
    [toast],
  );

  const resetDemo = useCallback(() => {
    dispatch({ type: "reset" });
    toast("Demo data reset", "info", "The 100/80/60 scenario is back to its opening state.");
  }, [toast]);

  const value = useMemo<Ctx>(
    () => ({
      state: { ...state, campus: CAMPUSES.includes(state.campus) ? state.campus : CAMPUSES[0] },
      hydrated,
      toasts,
      toast,
      dismissToast,
      setRole: (role) => dispatch({ type: "setRole", role }),
      setCampus: (campus) => dispatch({ type: "setCampus", campus }),
      setStudent: (id) => dispatch({ type: "setStudent", id }),
      setRestaurant: (id) => dispatch({ type: "setRestaurant", id }),
      checkInStudent,
      chooseMeal,
      createEvent,
      lockQuantity,
      acknowledge,
      setKitchen: (eventId, status) => dispatch({ type: "kitchen", eventId, status }),
      createOffer,
      setOfferStatus,
      purchase,
      redeem,
      simulateCheckIns,
      simulatePurchases,
      readNotifications: () => dispatch({ type: "readNotifications" }),
      resetDemo,
    }),
    [
      state,
      hydrated,
      toasts,
      toast,
      dismissToast,
      checkInStudent,
      chooseMeal,
      createEvent,
      lockQuantity,
      acknowledge,
      createOffer,
      setOfferStatus,
      purchase,
      redeem,
      simulateCheckIns,
      simulatePurchases,
      resetDemo,
    ],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useApp must be used inside AppProvider");
  return ctx;
}

export function useDemoEvent() {
  const { state } = useApp();
  return state.events.find((e) => e.id === DEMO_EVENT_ID) ?? state.events[0];
}

export function useCurrentStudent() {
  const { state } = useApp();
  return state.students.find((s) => s.id === state.currentStudentId) ?? state.students[0];
}
