import type { Db, Filter } from "mongodb";
import type {
  AckStatus,
  ActivityItem,
  AppState,
  BookingStatus,
  CheckIn,
  EventStatus,
  FestEvent,
  Forecast,
  KitchenStatus,
  MealChoice,
  MealTicket,
  MenuItem,
  Notification,
  Offer,
  Order,
  OrderStatus,
  RealRole,
  Role,
  Student,
} from "@/lib/types";
import { buildForecast } from "@/lib/engine";
import { CAMPUSES } from "@/lib/seed";
import { makeToken, plural, uid } from "@/lib/utils";
import { googleConfigured } from "./auth";
import { authSecretConfigured, encryptSecret, randomCode } from "./crypto";
import { passExpiryForEvent, signCheckInPass, verifyCheckInPass } from "./pass";
import type { PaymentDoc, UserDoc } from "./collections";
import type { RealMeta, RealPayment, RealSnapshot } from "@/lib/real/types";
import { isRole } from "@/lib/role";

export class ActionError extends Error {}

export interface EventDoc extends FestEvent {
  _id: string;
  createdBy: string;
}
export interface OfferDoc extends Offer {
  _id: string;
}
export interface OrderDoc extends Order {
  _id: string;
}
export interface TicketDoc extends MealTicket {
  _id: string;
}
export interface CheckInDoc extends CheckIn {
  _id: string;
}
export interface RestaurantDoc {
  _id: string;
  ownerUserId: string;
  name: string;
  area: string;
  cuisine: string;
  rating: number;
  prepMinutes: number;
  maxExtraCapacity: number;
  phone: string;
  manager: string;
  image: string;
  menu?: MenuItem[];
  swiggy?: { restaurantId?: string; name?: string; syncedAt?: string };
  createdAt?: string;
}
interface ActivityDoc extends ActivityItem {
  _id: string;
  audience: string;
}
interface NotificationDoc {
  _id: string;
  id: string;
  at: string;
  title: string;
  body: string;
  read: boolean;
  tone: "info" | "success" | "warn";
  audience: string;
}
interface SwiggyConnectionDoc {
  _id: string;
  userId: string;
  accessToken: string;
  refreshToken: string;
  expiresAt: string;
  userName?: string;
  connectedAt: string;
}

function now() {
  return new Date().toISOString();
}

function audience(role: Role, scope: string) {
  return `${role}:${scope}`;
}

function toStudent(user: UserDoc, includeEmail = false): Student {
  return {
    id: user._id,
    name: user.name,
    rollNo: user.profile.rollNo || "—",
    email: includeEmail ? user.email : "",
    department: user.profile.department || "—",
    year: user.profile.year || "—",
    campus: user.profile.campus || CAMPUSES[0],
  };
}

function str(value: unknown, max = 200) {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

function num(value: unknown, fallback = NaN) {
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function int(value: unknown, fallback = NaN) {
  const n = num(value, fallback);
  return Number.isFinite(n) ? Math.round(n) : fallback;
}

function hhmm(value: unknown, fallback: string) {
  const s = str(value, 5);
  return /^\d{2}:\d{2}$/.test(s) ? s : fallback;
}

function isoDate(value: unknown) {
  const s = str(value, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : "";
}

async function logActivity(
  db: Db,
  audiences: string[],
  item: { role: Role | "system"; kind: ActivityItem["kind"]; text: string; meta?: string },
) {
  const at = now();
  const docs = audiences.map((a) => ({
    _id: uid("act") + Math.random().toString(36).slice(2, 5),
    id: uid("act"),
    at,
    audience: a,
    role: item.role,
    kind: item.kind,
    text: item.text,
    meta: item.meta,
  }));
  if (docs.length) await db.collection<ActivityDoc>("activity").insertMany(docs);
}

async function notify(
  db: Db,
  audiences: string[],
  item: { title: string; body: string; tone: "info" | "success" | "warn" },
) {
  const at = now();
  const docs = audiences.map((a) => ({
    _id: uid("ntf") + Math.random().toString(36).slice(2, 5),
    id: uid("ntf"),
    at,
    audience: a,
    read: false,
    title: item.title,
    body: item.body,
    tone: item.tone,
  }));
  if (docs.length) await db.collection<NotificationDoc>("notifications").insertMany(docs);
}

async function getEvent(db: Db, eventId: string) {
  return db.collection<EventDoc>("events").findOne({ _id: eventId });
}

function eventAudiences(event: EventDoc) {
  return [audience("organiser", event.createdBy)];
}

/**
 * Approved booking capacity. Events created before the booking workflow existed
 * have no bookingStatus/approved* fields and are treated as already accepted
 * at their requested quantities.
 */
export function approvedCapacity(event: EventDoc) {
  const legacyAccepted =
    event.bookingStatus === undefined &&
    (event.status === "confirmed" || event.status === "locked" || event.status === "completed");
  const accepted = event.bookingStatus === "accepted" || legacyAccepted;
  if (!accepted) {
    return { accepted: false, guaranteed: 0, flexible: 0, max: 0 };
  }
  const guaranteed = Math.max(0, event.approvedGuaranteed ?? event.guaranteedMeals);
  const flexible = Math.max(0, event.approvedFlexible ?? event.flexibleCapacity);
  return { accepted: true, guaranteed, flexible, max: guaranteed + flexible };
}

function bookingStatusOf(event: EventDoc): BookingStatus {
  if (event.bookingStatus) return event.bookingStatus;
  return event.status === "rejected"
    ? "rejected"
    : event.status === "confirmed" || event.status === "locked" || event.status === "completed"
      ? "accepted"
      : "requested";
}

/** Fill workflow fields on legacy rows before they reach the client. */
function normalizeEvent(event: EventDoc): EventDoc {
  const approved = approvedCapacity(event);
  const legacy = event.bookingStatus === undefined;
  return {
    ...event,
    description: event.description ?? "",
    collectionLocation: event.collectionLocation ?? "",
    prepDeadline: event.prepDeadline ?? `${event.date}T${event.lockDeadline}:00`,
    bookingStatus: bookingStatusOf(event),
    requestedGuaranteed: event.requestedGuaranteed ?? event.guaranteedMeals,
    requestedFlexible: event.requestedFlexible ?? event.flexibleCapacity,
    approvedGuaranteed: legacy ? approved.guaranteed : event.approvedGuaranteed ?? 0,
    approvedFlexible: legacy ? approved.flexible : event.approvedFlexible ?? 0,
    maxApprovedCapacity: legacy ? approved.max : event.maxApprovedCapacity ?? 0,
    shortfall: event.shortfall ?? 0,
  };
}

const PAID_ORDER_STATUSES: OrderStatus[] = ["paid", "preparing", "ready", "collected", "redeemed", "valid"];

function isPaidOrderStatus(status: OrderStatus | undefined) {
  return Boolean(status && PAID_ORDER_STATUSES.includes(status));
}

/** Generic short-lived DB lock so offer release and checkout transitions never race. */
async function withDbLock<T>(db: Db, key: string, work: () => Promise<T>): Promise<T> {
  const locks = db.collection<{ _id: string; at: string }>("payment_locks");
  let locked = false;
  for (let attempt = 0; attempt < 2 && !locked; attempt++) {
    try {
      await locks.insertOne({ _id: key, at: now() });
      locked = true;
    } catch {
      const existing = await locks.findOne({ _id: key });
      if (existing && Date.now() - new Date(existing.at).getTime() > 30_000) {
        await locks.deleteOne({ _id: key });
      } else {
        throw new ActionError("This operation is already in progress. Try again in a moment.");
      }
    }
  }
  if (!locked) throw new ActionError("This operation is already in progress. Try again in a moment.");
  try {
    return await work();
  } finally {
    await locks.deleteOne({ _id: key }).catch(() => undefined);
  }
}

/** Release a reserved offer slot and mark the pending order cancelled/failed. */
async function releasePendingOrder(db: Db, order: OrderDoc, status: OrderStatus = "cancelled") {
  const changed = await db.collection<OrderDoc>("orders").updateOne(
    { _id: order._id, status: "pending" },
    { $set: { status } },
  );
  if (changed.modifiedCount !== 1) return false;
  const offer = await db.collection<OfferDoc>("offers").findOneAndUpdate(
    { _id: order.offerId },
    { $inc: { slotsRemaining: 1 } },
    { returnDocument: "after" },
  );
  if (offer && offer.status === "sold-out" && offer.slotsRemaining > 0) {
    const event = await getEvent(db, order.eventId);
    const stillOpen = new Date(offer.expiresAt).getTime() > Date.now() && (!event?.prepDeadline || new Date(event.prepDeadline).getTime() > Date.now());
    if (stillOpen) await db.collection<OfferDoc>("offers").updateOne({ _id: offer._id }, { $set: { status: "live" } });
  }
  return true;
}

/** Release reservations whose payment window expired. Called before inventory reads/writes. */
async function expirePendingOrders(db: Db, offerId?: string) {
  const filter: Filter<OrderDoc> = {
    status: "pending",
    reservedUntil: { $lte: now() },
    ...(offerId ? { offerId } : {}),
  };
  const stale = await db.collection<OrderDoc>("orders").find(filter).limit(50).toArray();
  for (const order of stale) {
    await releasePendingOrder(db, order, "cancelled");
  }
}

export async function eventDue(db: Db, event: EventDoc) {
  if (event.status !== "locked" && event.status !== "completed") return 0;
  // Event invoice only: agreed final event meals + reservation fee.
  // Student surplus purchases are separate transactions and never added here.
  const approved = approvedCapacity(event);
  const finalMeals = event.finalQuantity ?? approved.guaranteed; 
  return Math.max(0, finalMeals) * event.mealPrice + event.reservationFee;
}

export async function paidTotal(db: Db, eventId: string) {
  const agg = await db
    .collection<PaymentDoc>("payments")
    .aggregate<{ total: number }>([{ $match: { eventId, status: { $ne: "pending" } } }, { $group: { _id: null, total: { $sum: "$amount" } } }])
    .toArray();
  return agg[0]?.total ?? 0;
}

async function getSwiggyConnection(db: Db, userId: string) {
  return db.collection<SwiggyConnectionDoc>("swiggy_connections").findOne({ userId });
}

export async function buildSnapshot(db: Db, user: UserDoc): Promise<RealSnapshot> {
  // Only the two real roles exist. Legacy restaurant accounts have no workspace to open.
  const role: RealRole =
    user.activeRole === "organiser" || user.activeRole === "student"
      ? user.activeRole
      : user.roles.includes("organiser")
        ? "organiser"
        : user.roles.includes("student")
          ? "student"
          : "student";
  const campus = user.profile.campus || CAMPUSES[0];

  const eventFilter: Filter<EventDoc> =
    role === "organiser"
      ? { createdBy: user._id }
      : {
          $or: [
            { campus, status: { $in: ["confirmed", "locked", "completed"] } },
            { registeredStudentIds: user._id },
            { confirmedStudentIds: user._id },
          ],
        };

  const rawEvents = await db.collection<EventDoc>("events").find(eventFilter).sort({ date: 1, createdAt: 1 }).toArray();
  const events = rawEvents.map(normalizeEvent).map((e) =>
    role === "student"
      ? {
          ...e,
          // Students only need to know their own membership; never expose other students' ids.
          registeredStudentIds: e.registeredStudentIds.includes(user._id) ? [user._id] : [],
          confirmedStudentIds: (e.confirmedStudentIds ?? []).includes(user._id) ? [user._id] : [],
        }
      : e,
  ) as EventDoc[];
  const eventIds = events.map((e) => e._id);

  // Defensive: release unpaid reservations that have expired so inventory is accurate.
  await expirePendingOrders(db);

  const eventRestaurantIds = [...new Set(events.map((e) => e.restaurantId).filter(Boolean))];
  const restaurantFilter: Filter<RestaurantDoc> =
    role === "organiser"
      ? { $or: [{ ownerUserId: user._id }, ...(eventRestaurantIds.length ? [{ _id: { $in: eventRestaurantIds } }] : [])] }
      : { _id: { $in: eventRestaurantIds } };
  const allRestaurants = await db.collection<RestaurantDoc>("restaurants").find(restaurantFilter).toArray();
  const restaurants = allRestaurants.map((r) => ({
    id: r._id,
    name: r.name,
    area: r.area,
    cuisine: r.cuisine,
    rating: r.rating,
    prepMinutes: r.prepMinutes,
    maxExtraCapacity: r.maxExtraCapacity,
    phone: role === "student" ? "" : r.phone,
    manager: role === "student" ? "" : r.manager,
    image: r.image,
    menu: r.menu ?? [],
    swiggyRestaurantId: r.swiggy?.restaurantId,
  }));

  let students: Student[];
  if (role === "student") {
    students = [toStudent(user, true)];
  } else {
    // Organisers only see students who registered for one of their own events.
    let participantIds: string[] = [...new Set(events.flatMap((e) => e.registeredStudentIds))];
    participantIds = participantIds.filter((id) => id !== user._id).slice(0, 1000);
    const studentUsers = participantIds.length
      ? await db.collection<UserDoc>("users").find({ _id: { $in: participantIds } }).sort({ name: 1 }).toArray()
      : [];
    students = [toStudent(user, false), ...studentUsers.map((u) => toStudent(u, false))];
  }

  const checkins = await db
    .collection<CheckInDoc>("checkins")
    .find(role === "student" ? { studentId: user._id } : { eventId: { $in: eventIds } })
    .toArray();
  const tickets = await db
    .collection<TicketDoc>("tickets")
    .find(role === "student" ? { studentId: user._id } : { eventId: { $in: eventIds } })
    .toArray();
  const offersQuery: Record<string, unknown> =
    role === "student"
      ? { eventId: { $in: eventIds }, status: { $in: ["live", "sold-out", "expired"] } }
      : { eventId: { $in: eventIds } };
  const offers = await db.collection<OfferDoc>("offers").find(offersQuery).sort({ createdAt: -1 }).toArray();
  const orders = await db
    .collection<OrderDoc>("orders")
    .find(role === "student" ? { studentId: user._id } : { eventId: { $in: eventIds } })
    .sort({ createdAt: -1 })
    .toArray();
  // Expose offers as expired once their deadline passes (read-side consistency).
  const nowMs = Date.now();
  const visibleOffers = offers.map((o) =>
    o.status === "live" && new Date(o.expiresAt).getTime() <= nowMs ? { ...o, status: "expired" as const } : o,
  );

  const scope = user._id;
  const aud = audience(role, scope);
  const activityDocs = await db.collection<ActivityDoc>("activity").find({ audience: aud }).sort({ at: -1 }).limit(60).toArray();
  const notificationDocs = await db
    .collection<NotificationDoc>("notifications")
    .find({ audience: aud })
    .sort({ at: -1 })
    .limit(16)
    .toArray();
  const payments =
    role === "student"
      ? []
      : await db.collection<PaymentDoc>("payments").find({ eventId: { $in: eventIds } }).sort({ at: -1 }).toArray();
  const swiggy = await getSwiggyConnection(db, user._id);

  // Signed gate passes exist only for the student's own confirmed registrations.
  const passes: Record<string, string> = {};
  if (role === "student") {
    for (const e of events) {
      if (e.status === "confirmed" && e.registeredStudentIds.includes(user._id)) {
        passes[e._id] = signCheckInPass(e._id, user._id, passExpiryForEvent(e.date));
      }
    }
  }

  const MASKED_TOKEN = "FF-••••••";
  const stateTickets = role === "student" ? tickets : tickets.map((t) => (t.status === "valid" ? { ...t, token: MASKED_TOKEN } : t));
  const stateOrders =
    role === "student"
      ? orders
      : orders.map((o) => (o.status === "valid" || isPaidOrderStatus(o.status) ? { ...o, token: MASKED_TOKEN } : o));

  const state: AppState = {
    role,
    campus,
    currentStudentId: user._id,
    currentRestaurantId: user.restaurantId ?? "",
    students,
    restaurants,
    comparables: [],
    events,
    checkIns: checkins,
    tickets: stateTickets,
    offers: visibleOffers,
    orders: stateOrders,
    activity: activityDocs,
    notifications: notificationDocs.map((n) => ({
      id: n.id,
      at: n.at,
      title: n.title,
      body: n.body,
      read: n.read,
      role,
      tone: n.tone,
    })) as Notification[],
    version: 3,
  };

  const meta: RealMeta = {
    user: {
      id: user._id,
      email: user.email,
      name: user.name,
      picture: user.picture,
      roles: user.roles.filter((r): r is RealRole => r === "organiser" || r === "student"),
      activeRole: role,
      restaurantId: user.restaurantId ?? null,
      campus,
    },
    config: { mongo: true, google: googleConfigured(), auth: authSecretConfigured(), online: true },
    serverTime: now(),
    passes,
    swiggy: {
      connected: Boolean(swiggy),
      userName: swiggy?.userName,
      connectedAt: swiggy?.connectedAt,
    },
  };

  return {
    ...state,
    payments: payments.map<RealPayment>((p) => ({
      id: p._id,
      eventId: p.eventId,
      amount: p.amount,
      method: p.method,
      status: p.status ?? "confirmed",
      reference: p.reference,
      at: p.at,
      confirmedAt: p.confirmedAt ?? null,
    })),
    meta,
  };
}

async function issueEventTicket(db: Db, eventId: string, studentId: string) {
  const tickets = db.collection<TicketDoc>("tickets");
  const existing = await tickets.findOne({ eventId, studentId, source: "event" });
  if (existing) return existing;
  for (let attempt = 0; attempt < 5; attempt++) {
    const doc: TicketDoc = {
      _id: uid("tkt"),
      id: uid("tkt"),
      eventId,
      studentId,
      token: makeToken("FF"),
      issuedAt: now(),
      status: "valid",
      redeemedAt: null,
      source: "event",
    };
    try {
      await tickets.insertOne(doc);
      return doc;
    } catch {
      /* token collision or concurrent insert — retry or re-read */
      const again = await tickets.findOne({ eventId, studentId, source: "event" });
      if (again) return again;
    }
  }
  throw new ActionError("Could not issue a unique meal token. Try again.");
}

/* -------------------------------------------------------------------------- */
/*                                onboarding                                  */
/* -------------------------------------------------------------------------- */

export interface OnboardingInput {
  role: string;
  profile?: Record<string, unknown>;
}

export async function completeOnboarding(db: Db, user: UserDoc, input: OnboardingInput) {
  const role = input.role;
  if (!isRole(role)) throw new ActionError("Choose a valid role.");
  const profile = input.profile ?? {};
  const nextProfile = { ...user.profile };

  if (role === "student") {
    const rollNo = str(profile.rollNo, 40);
    const department = str(profile.department, 80);
    const year = str(profile.year, 30);
    if (!rollNo || !department || !year) throw new ActionError("Add your roll number, department and year.");
    nextProfile.rollNo = rollNo;
    nextProfile.department = department;
    nextProfile.year = year;
    nextProfile.campus = CAMPUSES.includes(str(profile.campus, 80)) ? str(profile.campus, 80) : CAMPUSES[0];
  } else {
    // Organiser onboarding: any signed-in Google user can add the organiser role.
    nextProfile.campus = CAMPUSES.includes(str(profile.campus, 80)) ? str(profile.campus, 80) : CAMPUSES[0];
    if (!user.roles.includes("organiser")) {
      const phone = str(profile.phone, 20);
      if (phone) nextProfile.phone = phone;
    }
  }

  const roles = user.roles.includes(role) ? user.roles : [...user.roles, role];
  await db.collection<UserDoc>("users").updateOne(
    { _id: user._id },
    { $set: { roles, activeRole: role, profile: nextProfile, restaurantId: user.restaurantId ?? null } },
  );
  user.roles = roles;
  user.activeRole = role;
  user.profile = nextProfile;
  return user;
}

export async function switchActiveRole(db: Db, user: UserDoc, role: Role) {
  if (!user.roles.includes(role)) throw new ActionError("Your account does not have that role.");
  await db.collection<UserDoc>("users").updateOne({ _id: user._id }, { $set: { activeRole: role } });
  return { ...user, activeRole: role };
}

/* -------------------------------------------------------------------------- */
/*                                  actions                                   */
/* -------------------------------------------------------------------------- */

export async function performAction(db: Db, user: UserDoc, type: string, payload: Record<string, unknown>) {
  const role = user.activeRole;
  if (!role) throw new ActionError("Choose a role first.");
  const p = payload ?? {};

  switch (type) {
    case "register": {
      if (role !== "student") throw new ActionError("Only students can register for events.");
      const event = await getEvent(db, str(p.eventId, 60));
      if (!event) throw new ActionError("Event not found.");
      if (event.status !== "confirmed") throw new ActionError("Registration is closed for this event.");
      const studentCampus = user.profile.campus || CAMPUSES[0];
      if (event.campus !== studentCampus) throw new ActionError("This event is for a different campus.");
      if (event.date < new Date().toISOString().slice(0, 10)) throw new ActionError("This event has already passed.");
      await db.collection<EventDoc>("events").updateOne(
        { _id: event._id },
        { $addToSet: { registeredStudentIds: user._id, confirmedStudentIds: user._id } },
      );
      await logActivity(db, [audience("student", user._id), audience("organiser", event.createdBy)], {
        role: "student",
        kind: "event",
        text: `${user.name} registered for ${event.name}`,
        meta: "Attendance confirmed",
      });
      return { message: `You are confirmed for ${event.name}.` };
    }

    case "checkIn": {
      const eventId = str(p.eventId, 60);
      const event = await getEvent(db, eventId);
      if (!event) throw new ActionError("Event not found.");
      let studentId = user._id;
      const method: CheckIn["method"] = str(p.method, 20) === "qr-scan" ? "qr-scan" : str(p.method, 20) === "student-app" ? "student-app" : "manual";
      if (role === "organiser") {
        if (event.createdBy !== user._id) throw new ActionError("This event belongs to another organiser.");
        if (method === "qr-scan") {
          const verified = verifyCheckInPass(str(p.pass, 400));
          if (!verified || verified.eventId !== event._id) {
            throw new ActionError("Invalid or expired gate pass. Ask the student to refresh their pass and scan again.");
          }
          studentId = verified.studentId;
        } else {
          studentId = str(p.studentId, 60);
          if (!studentId) throw new ActionError("Choose a student.");
        }
      } else if (role !== "student") {
        throw new ActionError("Only the organiser desk or the student can check in.");
      } else if (studentId !== user._id) {
        throw new ActionError("Students can only check in themselves.");
      }
      if (event.status !== "confirmed") {
        throw new ActionError(
          event.status === "locked" || event.status === "completed"
            ? "Check-in is closed because the final count is locked."
            : "This event is not open for check-in.",
        );
      }
      if (!event.registeredStudentIds.includes(studentId)) {
        throw new ActionError("Register for this event before checking in.");
      }
      const mealRaw = p.meal;
      const meal: MealChoice = mealRaw === "collect" || mealRaw === "skip" ? mealRaw : null;
      const at = now();
      const studentUser = role === "student" ? user : await db.collection<UserDoc>("users").findOne({ _id: studentId });
      if (!studentUser) throw new ActionError("Student not found.");
      const doc: CheckInDoc = {
        _id: uid("chk"),
        id: uid("chk"),
        eventId: event.id,
        studentId,
        at,
        meal,
        mealAt: meal ? at : null,
        method,
      };
      try {
        await db.collection<CheckInDoc>("checkins").insertOne(doc);
      } catch {
        throw new ActionError(`${studentUser.name} has already checked in.`);
      }
      if (meal === "collect") await issueEventTicket(db, event.id, studentId);
      await logActivity(db, [...eventAudiences(event), audience("student", studentId)], {
        role: role === "student" ? "student" : "organiser",
        kind: meal === "collect" ? "meal" : "checkin",
        text: `${studentUser.name} checked in${meal === "collect" ? " and requested lunch" : meal === "skip" ? " and skipped lunch" : ""}`,
        meta: `${event.name} · ${method === "qr-scan" ? "QR scan" : method === "student-app" ? "Student app" : "Manual check-in"}`,
      });
      return { message: `${studentUser.name} checked in.`, data: { studentId } };
    }

    case "chooseMeal": {
      const eventId = str(p.eventId, 60);
      const event = await getEvent(db, eventId);
      if (!event) throw new ActionError("Event not found.");
      if (event.status !== "confirmed") throw new ActionError("Meal choice is closed because the final count is locked.");
      let studentId = user._id;
      if (role === "organiser") {
        if (event.createdBy !== user._id) throw new ActionError("This event belongs to another organiser.");
        studentId = str(p.studentId, 60);
      } else if (role !== "student") {
        throw new ActionError("Only students or the organiser desk can record a meal choice.");
      }
      const meal = p.meal === "collect" || p.meal === "skip" ? p.meal : null;
      if (!meal) throw new ActionError("Choose collect or skip.");
      const checkin = await db.collection<CheckInDoc>("checkins").findOne({ eventId: event.id, studentId });
      if (!checkin) throw new ActionError("Check in before choosing a meal.");
      const ticket = await db.collection<TicketDoc>("tickets").findOne({ eventId: event.id, studentId, source: "event" });
      if (ticket?.status === "redeemed") throw new ActionError("Meal already collected. The token is redeemed.");
      await db.collection<CheckInDoc>("checkins").updateOne(
        { _id: checkin._id },
        { $set: { meal, mealAt: now() } },
      );
      if (meal === "collect") {
        await issueEventTicket(db, event.id, studentId);
      } else if (ticket && ticket.status === "valid") {
        await db.collection<TicketDoc>("tickets").deleteOne({ _id: ticket._id });
      }
      const studentUser = role === "student" ? user : await db.collection<UserDoc>("users").findOne({ _id: studentId });
      await logActivity(db, [...eventAudiences(event), audience("student", studentId)], {
        role: "student",
        kind: meal === "collect" ? "meal" : "checkin",
        text: `${studentUser?.name ?? "Student"} ${meal === "collect" ? "confirmed lunch" : "skipped lunch"}`,
        meta: "Meal preference recorded",
      });
      return { message: meal === "collect" ? "Lunch confirmed." : "Lunch skipped." };
    }

    case "createEvent": {
      if (role !== "organiser") throw new ActionError("Only organisers can create events.");
      const restaurantId = str(p.restaurantId, 60);
      const restaurant = await db.collection<RestaurantDoc>("restaurants").findOne({ _id: restaurantId });
      if (!restaurant || restaurant.ownerUserId !== user._id) {
        throw new ActionError("Choose one of your kitchens. Connect Swiggy and import a restaurant first.");
      }
      const name = str(p.name, 120);
      const description = str(p.description, 240);
      const date = isoDate(p.date);
      const mealName = str(p.mealName, 80);
      if (!name || !date || !mealName) throw new ActionError("Event name, date and meal name are required.");
      const expectedRegistrations = Math.max(1, int(p.expectedRegistrations, 0));
      const confirmedAttendees = Math.min(expectedRegistrations, Math.max(0, int(p.confirmedAttendees, 0)));
      const guaranteedMeals = Math.max(0, int(p.guaranteedMeals, 0));
      const flexibleCapacity = Math.max(0, int(p.flexibleCapacity, 0));
      if (guaranteedMeals < 1) throw new ActionError("Guaranteed meals must be at least 1.");
      const mealPrice = Math.max(1, int(p.mealPrice, 1));
      const reservationFee = Math.max(0, int(p.reservationFee, 0));
      if (expectedRegistrations > 100000) throw new ActionError("Expected registrations is too large.");
      if (guaranteedMeals > 100000 || flexibleCapacity > 100000) throw new ActionError("Meal counts are too large.");
      if (mealPrice > 100000) throw new ActionError("Meal price is too large.");
      if (reservationFee > 1000000) throw new ActionError("Reservation fee is too large.");
      const category = str(p.category, 60) || "Hackathon";
      const startTime = hhmm(p.startTime, "09:00");
      const endTime = hhmm(p.endTime, "17:00");
      const checkInTime = hhmm(p.checkInTime, "11:00");
      const lockDeadline = hhmm(p.lockDeadline, "12:00");
      const collectionTime = hhmm(p.collectionTime, "13:00");
      const campus = CAMPUSES.includes(str(p.campus, 80)) ? str(p.campus, 80) : CAMPUSES[0];
      const mealType = p.mealType === "Non-veg" || p.mealType === "Mixed" ? p.mealType : "Veg";
      const collectionLocation = str(p.collectionLocation, 140);
      // Final preparation cutoff: explicit datetime, else the lock deadline on the event date.
      const defaultPrep = `${date}T${lockDeadline}:00`;
      const prepRaw = str(p.prepDeadline, 40);
      const prepDate = prepRaw ? new Date(prepRaw) : new Date(defaultPrep);
      if (Number.isNaN(prepDate.getTime())) throw new ActionError("Enter a valid preparation cutoff time.");
      if (prepDate.getTime() <= Date.now()) throw new ActionError("Preparation cutoff must be in the future.");
      const prepDeadline = prepDate.toISOString();
      if (new Date(`${date}T${lockDeadline}:00`).getTime() > prepDate.getTime()) {
        throw new ActionError("The reservation deadline must be before the preparation cutoff.");
      }
      const maxExposure = (guaranteedMeals + flexibleCapacity) * mealPrice + reservationFee;
      const rawBudget = p.spendingLimit === undefined || p.spendingLimit === null || p.spendingLimit === "" ? NaN : num(p.spendingLimit, NaN);
      if (Number.isFinite(rawBudget)) {
        if (rawBudget < guaranteedMeals * mealPrice + reservationFee) {
          throw new ActionError("Your maximum food budget does not cover the guaranteed meals and reservation fee.");
        }
      }
      const spendingLimit = Number.isFinite(rawBudget) ? Math.max(0, Math.round(rawBudget)) : maxExposure;
      let menuItems: MenuItem[] = [];
      if (Array.isArray(p.menuItems)) {
        menuItems = p.menuItems
          .map((m) => (m && typeof m === "object" ? (m as Record<string, unknown>) : null))
          .filter((m): m is Record<string, unknown> => Boolean(m))
          .map((m) => {
            const price = num(m.price, NaN);
            return {
              name: str(m.name, 80),
              type: m.type === "Non-veg" ? ("Non-veg" as const) : ("Veg" as const),
              ...(Number.isFinite(price) && price > 0 ? { price: Math.round(price) } : {}),
            };
          })
          .filter((m) => m.name)
          .slice(0, 20);
      }
      if (menuItems.length === 0 && restaurant.menu?.length) {
        menuItems = restaurant.menu.slice(0, 12).map((m) => ({ name: m.name, type: m.type, ...(m.price ? { price: m.price } : {}) }));
      }
      const forecast: Forecast = buildForecast({
        registrations: expectedRegistrations,
        confirmations: confirmedAttendees,
        category,
        startTime,
        endTime,
        collectionTime,
        comparables: [],
        maxExtraCapacity: restaurant.maxExtraCapacity,
      });
      const id = uid("evt");
      const doc: EventDoc = {
        _id: id,
        id,
        createdBy: user._id,
        name,
        description,
        category,
        campus,
        date,
        checkInTime,
        startTime,
        endTime,
        expectedRegistrations,
        confirmedAttendees,
        mealType,
        mealName,
        guaranteedMeals,
        flexibleCapacity,
        mealPrice,
        reservationFee,
        spendingLimit,
        collectionTime,
        lockDeadline,
        prepDeadline,
        collectionLocation,
        restaurantId,
        menuItems,
        status: "requested" as EventStatus,
        bookingStatus: "requested" as BookingStatus,
        requestedGuaranteed: guaranteedMeals,
        requestedFlexible: flexibleCapacity,
        approvedGuaranteed: 0,
        approvedFlexible: 0,
        maxApprovedCapacity: 0,
        shortfall: 0,
        restaurantAck: "awaiting",
        finalQuantity: null,
        lockedAt: null,
        kitchenStatus: "awaiting",
        deadlineMissed: false,
        forecast,
        registeredStudentIds: [],
        confirmedStudentIds: [],
        createdAt: now(),
        image: restaurant.image,
      };
      await db.collection<EventDoc>("events").insertOne(doc);
      await logActivity(db, eventAudiences(doc), {
        role: "organiser",
        kind: "event",
        text: `Booking request created — ${doc.name}`,
        meta: `${guaranteedMeals} guaranteed + ${flexibleCapacity} flexible · confirm it in Event bookings`,
      });
      return { message: `${doc.name} booking request created. Confirm it to open student registration.`, data: { eventId: id } };
    }

    case "bookingDecision": {
      if (role !== "organiser") throw new ActionError("Only the organiser can accept or reject a booking request.");
      const event = await getEvent(db, str(p.eventId, 60));
      if (!event) throw new ActionError("Event not found.");
      if (event.createdBy !== user._id) throw new ActionError("This event belongs to another organiser.");
      const current = bookingStatusOf(event);
      if (current !== "requested") {
        throw new ActionError(current === "accepted" ? "This booking was already accepted." : "This booking was already rejected.");
      }
      const decision = p.decision === "accept" ? "accept" : p.decision === "reject" ? "reject" : "";
      if (!decision) throw new ActionError("Choose accept or reject for the booking.");
      if (decision === "reject") {
        const result = await db.collection<EventDoc>("events").findOneAndUpdate(
          { _id: event._id, bookingStatus: "requested" },
          { $set: { bookingStatus: "rejected", status: "rejected" } },
          { returnDocument: "after" },
        );
        if (!result) throw new ActionError("This booking was already processed.");
        await logActivity(db, eventAudiences(event), {
          role: "organiser",
          kind: "event",
          text: `Booking rejected — ${event.name}`,
          meta: "Closed for registration",
        });
        return { message: "Booking rejected." };
      }
      const requestedG = event.requestedGuaranteed ?? event.guaranteedMeals;
      const requestedF = event.requestedFlexible ?? event.flexibleCapacity;
      const revisedG = p.guaranteedMeals === undefined ? requestedG : int(p.guaranteedMeals, requestedG);
      const revisedF = p.flexibleCapacity === undefined ? requestedF : int(p.flexibleCapacity, requestedF);
      if (revisedG < 1 || revisedF < 0) throw new ActionError("Approved capacity must include at least one guaranteed meal.");
      if (revisedG > requestedG || revisedF > requestedF) {
        throw new ActionError(`Approved capacity cannot exceed the requested quantity (${requestedG} guaranteed + ${requestedF} flexible).`);
      }
      const result = await db.collection<EventDoc>("events").findOneAndUpdate(
        { _id: event._id, bookingStatus: "requested" },
        {
          $set: {
            bookingStatus: "accepted",
            status: "confirmed",
            guaranteedMeals: revisedG,
            flexibleCapacity: revisedF,
            approvedGuaranteed: revisedG,
            approvedFlexible: revisedF,
            maxApprovedCapacity: revisedG + revisedF,
            restaurantAck: "awaiting",
          },
        },
        { returnDocument: "after" },
      );
      if (!result) throw new ActionError("This booking was already processed.");
      const revised = revisedG !== requestedG || revisedF !== requestedF;
      await logActivity(db, eventAudiences(event), {
        role: "organiser",
        kind: "ack",
        text: revised
          ? `Booking accepted with revised capacity — ${revisedG} guaranteed + ${revisedF} flexible`
          : `Booking accepted — ${revisedG} guaranteed + ${revisedF} flexible`,
        meta: `${event.name} · registration can open`,
      });
      return {
        message: `Booking accepted for ${revisedG} guaranteed + ${revisedF} flexible meals.`,
        data: { approvedGuaranteed: revisedG, approvedFlexible: revisedF, maxApprovedCapacity: revisedG + revisedF },
      };
    }

    case "lock": {
      if (role !== "organiser") throw new ActionError("Only the organiser can lock the final count.");
      const event = await getEvent(db, str(p.eventId, 60));
      if (!event) throw new ActionError("Event not found.");
      if (event.createdBy !== user._id) throw new ActionError("This event belongs to another organiser.");
      const booking = bookingStatusOf(event);
      if (booking !== "accepted") throw new ActionError("Confirm the booking before locking the final count.");
      if (event.status !== "confirmed") throw new ActionError("This event is already locked or closed.");
      const approved = approvedCapacity(event);
      const lunch = await db.collection<CheckInDoc>("checkins").countDocuments({ eventId: event.id, meal: "collect" });
      // Final quantity is computed on the server from real demand, never trusted from the client:
      // max(guaranteed, eligible meal requests), capped at the kitchen-approved capacity.
      const uncapped = Math.max(approved.guaranteed, lunch);
      const quantity = Math.min(uncapped, approved.max);
      const shortfall = Math.max(0, lunch - approved.max);
      if (shortfall > 0 && p.acceptShortfall !== true) {
        throw new ActionError(
          `Demand (${lunch}) exceeds the approved capacity (${approved.max}). Confirm a shortfall of ${plural(shortfall, "meal")} to continue, or revise the booking capacity.`,
        );
      }
      const at = now();
      const updated = await db.collection<EventDoc>("events").findOneAndUpdate(
        { _id: event._id, status: "confirmed" },
        {
          $set: {
            status: "locked",
            finalQuantity: quantity,
            lockedAt: at,
            restaurantAck: "awaiting",
            deadlineMissed: false,
            shortfall,
          },
        },
        { returnDocument: "after" },
      );
      if (!updated) throw new ActionError("This event is already locked or closed.");
      await logActivity(db, eventAudiences(event), {
        role: "organiser",
        kind: shortfall > 0 ? "shortfall" : "lock",
        text: shortfall > 0 ? `Final count locked at ${quantity} with a shortfall of ${shortfall}` : `Final quantity locked at ${quantity} meals`,
        meta: `${event.name} · ${lunch} eligible meal request${lunch === 1 ? "" : "s"} · ${approved.guaranteed} guaranteed`,
      });
      await notify(db, [audience("organiser", user._id)], {
        title: "Final quantity locked",
        body:
          shortfall > 0
            ? `Final count locked at ${quantity} meals (approved max ${approved.max}). ${shortfall} meal requests exceed approved capacity.`
            : `Final count locked at ${quantity} meals for ${event.name}. Acknowledge the final count in Event bookings.`,
        tone: shortfall > 0 ? "warn" : "success",
      });
      return { message: `Final quantity locked at ${quantity} meals.`, data: { finalQuantity: quantity, shortfall } };
    }

    case "ack": {
      if (role !== "organiser") throw new ActionError("Only the organiser can acknowledge the final order.");
      const event = await getEvent(db, str(p.eventId, 60));
      if (!event) throw new ActionError("Event not found.");
      if (event.createdBy !== user._id) throw new ActionError("This event belongs to another organiser.");
      if (event.status !== "locked" && event.status !== "completed") throw new ActionError("The organiser has not locked the count yet.");
      const ack: AckStatus = p.ack === "accepted" ? "accepted" : p.ack === "cannot-fulfil" ? "cannot-fulfil" : "awaiting";
      if (ack === "awaiting") throw new ActionError("Choose accepted or cannot fulfil.");
      const updated = await db.collection<EventDoc>("events").findOneAndUpdate(
        { _id: event._id, restaurantAck: "awaiting" },
        { $set: { restaurantAck: ack } },
        { returnDocument: "after" },
      );
      if (!updated) throw new ActionError("This final order was already acknowledged. Refresh before trying again.");
      await logActivity(db, eventAudiences(event), {
        role: "organiser",
        kind: "ack",
        text:
          ack === "accepted"
            ? `Final order accepted — ${event.finalQuantity ?? event.guaranteedMeals} meals`
            : `Final order flagged as not fulfil-able — ${event.finalQuantity ?? event.guaranteedMeals} meals`,
        meta: `${event.name} · final order acknowledgement`,
      });
      return { message: ack === "accepted" ? "Final order accepted." : "Shortfall flagged. Renegotiate the count before the preparation window." };
    }

    case "kitchen": {
      if (role !== "organiser") throw new ActionError("Only the organiser can update the kitchen queue.");
      const event = await getEvent(db, str(p.eventId, 60));
      if (!event) throw new ActionError("Event not found.");
      if (event.createdBy !== user._id) throw new ActionError("This event belongs to another organiser.");
      const status = p.status as KitchenStatus;
      if (!["awaiting", "preparing", "ready", "completed"].includes(status)) throw new ActionError("Invalid kitchen status.");
      await db.collection<EventDoc>("events").updateOne({ _id: event._id }, { $set: { kitchenStatus: status } });
      // Paid student purchases follow the kitchen queue for pickup preparation.
      if (status === "preparing") {
        await db.collection<OrderDoc>("orders").updateMany(
          { eventId: event.id, status: { $in: ["paid", "valid"] } },
          { $set: { status: "preparing" } },
        );
      } else if (status === "ready") {
        await db.collection<OrderDoc>("orders").updateMany(
          { eventId: event.id, status: { $in: ["paid", "preparing", "valid"] } },
          { $set: { status: "ready" } },
        );
      }
      const labels: Record<KitchenStatus, string> = {
        awaiting: "Awaiting preparation",
        preparing: "Preparing",
        ready: "Ready for pickup",
        completed: "Completed",
      };
      await logActivity(db, eventAudiences(event), {
        role: "organiser",
        kind: "event",
        text: `Kitchen queue updated — ${labels[status]}`,
        meta: event.name,
      });
      return { message: `Kitchen status: ${labels[status]}.` };
    }

    case "createOffer": {
      if (role !== "organiser") throw new ActionError("Only the organiser can release surplus capacity.");
      const eventId = str(p.eventId, 60);
      const event = await getEvent(db, eventId);
      if (!event) throw new ActionError("Event not found.");
      if (event.createdBy !== user._id) throw new ActionError("This event belongs to another organiser.");
      if (event.status !== "locked" && event.status !== "completed") {
        throw new ActionError("Capacity release unlocks after the organiser locks the final count.");
      }
      const approved = approvedCapacity(event);
      const prepDeadline = event.prepDeadline ?? `${event.date}T${event.lockDeadline}:00`;
      if (new Date(prepDeadline).getTime() <= Date.now()) {
        throw new ActionError("The preparation cutoff has passed. Surplus offers can no longer be released.");
      }
      const slots = int(p.slots, 0);
      const price = Math.max(1, int(p.price, 0));
      if (!Number.isInteger(slots) || slots < 1) throw new ActionError("Enter at least 1 slot.");
      if (price > event.mealPrice) throw new ActionError(`Discounted price cannot exceed ₹${event.mealPrice}.`);
      const pickupStart = hhmm(p.pickupStart, "13:15");
      const pickupEnd = hhmm(p.pickupEnd, "14:00");
      if (pickupEnd <= pickupStart) throw new ActionError("Pickup end must be after pickup start.");
      const expiresRaw = str(p.expiresAt, 40);
      const expiresMs = new Date(expiresRaw).getTime();
      if (!expiresRaw || Number.isNaN(expiresMs) || expiresMs <= Date.now()) throw new ActionError("Expiry must be in the future.");
      if (expiresMs > new Date(prepDeadline).getTime()) throw new ActionError("Offer expiry must be before the kitchen preparation cutoff.");

      // Only unused flexible capacity can be resold: approvedFlexible - additional event meals.
      const finalQty = event.finalQuantity ?? approved.guaranteed;
      const additionalEventMeals = Math.max(0, finalQty - approved.guaranteed);
      const unusedFlexible = Math.max(0, approved.flexible - additionalEventMeals);

      return withDbLock(db, `offer:${eventId}`, async () => {
        const existingOffers = await db.collection<OfferDoc>("offers").find({ eventId }).toArray();
        const released = existingOffers
          .filter((o) => o.releasedFromCapacity && o.status !== "declined")
          .reduce((sum, o) => sum + o.slots, 0);
        const releasable = Math.max(0, unusedFlexible - released);
        if (slots > releasable) throw new ActionError(`Only ${releasable} unused flexible slots are available.`);
        const mealType: Offer["mealType"] = p.mealType === "Non-veg" ? "Non-veg" : "Veg";
        const title = str(p.title, 90) || `${event.mealName} · ${slots} surplus slots`;
        const id = uid("off");
        const doc: OfferDoc = {
          _id: id,
          id,
          eventId: event.id,
          restaurantId: event.restaurantId,
          title,
          mealType,
          description: str(p.description, 200) || "Unused kitchen preparation capacity released for campus students at a discount.",
          originalPrice: event.mealPrice,
          price,
          slots,
          slotsRemaining: slots,
          pickupStart,
          pickupEnd,
          expiresAt: new Date(expiresMs).toISOString(),
          status: "pending",
          createdAt: now(),
          image: event.image,
          releasedFromCapacity: true,
        };
        await db.collection<OfferDoc>("offers").insertOne(doc);
        await logActivity(db, eventAudiences(event), {
          role: "organiser",
          kind: "offer",
          text: `Surplus offer staged — ${slots} slots at ₹${price}`,
          meta: `${event.name} · awaiting approval · students pay separately`,
        });
        await notify(db, [audience("organiser", event.createdBy)], {
          title: "Surplus offer staged",
          body: `${slots} unused flexible slots at ₹${price} are ready for approval. Student purchases are paid directly by students and never added to the organiser bill.`,
          tone: "info",
        });
        return { message: "Offer staged for approval.", data: { offerId: id } };
      });
    }

    case "offerStatus": {
      if (role !== "organiser") throw new ActionError("Only the organiser can manage surplus offers.");
      const offer = await db.collection<OfferDoc>("offers").findOne({ _id: str(p.offerId, 60) });
      if (!offer) throw new ActionError("Offer not found.");
      const event = await getEvent(db, offer.eventId);
      if (!event || event.createdBy !== user._id) throw new ActionError("This offer belongs to another organiser.");
      const status = p.status as Offer["status"];
      if (status !== "live" && status !== "declined") throw new ActionError("Invalid offer status.");
      if (offer.status !== "pending") throw new ActionError("This offer was already processed.");
      if (status === "live") {
        const prepDeadline = event.prepDeadline ?? `${event.date}T${event.lockDeadline}:00`;
        if (new Date(offer.expiresAt).getTime() <= Date.now()) throw new ActionError("This offer has expired.");
        if (new Date(prepDeadline).getTime() <= Date.now()) throw new ActionError("The preparation cutoff has passed. Offers can no longer be published.");
      }
      const updated = await db.collection<OfferDoc>("offers").findOneAndUpdate(
        { _id: offer._id, status: "pending" },
        { $set: { status } },
        { returnDocument: "after" },
      );
      if (!updated) throw new ActionError("This offer was already processed.");
      await logActivity(db, eventAudiences(event), {
        role: "organiser",
        kind: "offer",
        text: status === "live" ? `Offer published — ${offer.slots} slots at ₹${offer.price}` : "Offer declined",
        meta: event.name,
      });
      await notify(db, [audience("organiser", event.createdBy)], {
        title: status === "live" ? "Surplus offer live" : "Offer declined",
        body:
          status === "live"
            ? `${offer.slots} unused flexible slots at ₹${offer.price} are open for students to buy directly. Organiser invoices are unchanged.`
            : "The offer was declined and slots stay reserved.",
        tone: status === "live" ? "success" : "info",
      });
      return { message: status === "live" ? "Offer is live." : "Offer declined." };
    }

    case "claimOffer": {
      if (role !== "student") throw new ActionError("Only students can buy surplus meals.");
      const offerId = str(p.offerId, 60);
      const offer = await db.collection<OfferDoc>("offers").findOne({ _id: offerId });
      if (!offer) throw new ActionError("Offer not found.");
      if (offer.status !== "live") throw new ActionError("This offer is not live.");
      if (new Date(offer.expiresAt).getTime() <= Date.now()) throw new ActionError("This offer has expired.");
      const offerEvent = await getEvent(db, offer.eventId);
      if (!offerEvent) throw new ActionError("This event is no longer available.");
      const prepDeadline = offerEvent.prepDeadline ?? `${offerEvent.date}T${offerEvent.lockDeadline}:00`;
      if (new Date(prepDeadline).getTime() <= Date.now()) throw new ActionError("The kitchen preparation cutoff has passed.");
      const studentCampus = user.profile.campus || CAMPUSES[0];
      if (offerEvent.campus !== studentCampus) throw new ActionError("This campus offer is for a different campus.");

      await expirePendingOrders(db, offerId);
      const existing = await db.collection<OrderDoc>("orders").findOne({ offerId, studentId: user._id });
      if (existing && existing.status !== "cancelled" && existing.status !== "refunded") {
        throw new ActionError(
          existing.status === "pending"
            ? "You already have a reservation for this offer. Complete the payment or wait for it to expire."
            : "You already bought this offer.",
        );
      }

      // Atomically reserve one slot; concurrent buyers can never oversell.
      const updated = await db.collection<OfferDoc>("offers").findOneAndUpdate(
        { _id: offerId, status: "live", slotsRemaining: { $gt: 0 }, expiresAt: { $gt: now() } },
        { $inc: { slotsRemaining: -1 } },
        { returnDocument: "after" },
      );
      if (!updated) throw new ActionError("This offer is sold out.");
      if (updated.slotsRemaining <= 0) {
        await db.collection<OfferDoc>("offers").updateOne({ _id: offerId }, { $set: { status: "sold-out" } });
      }

      const at = now();
      const reservedUntil = new Date(Date.now() + 15 * 60 * 1000).toISOString();
      const orderId = existing?._id ?? uid("ord");
      const placeholderToken = `PENDING-${orderId}`;
      try {
        if (existing) {
          // Reuse the cancelled order row so the one-order-per-student index stays intact.
          const reset = await db.collection<OrderDoc>("orders").updateOne(
            { _id: existing._id, status: { $in: ["cancelled", "refunded"] } },
            {
              $set: {
                status: "pending",
                token: placeholderToken,
                amount: offer.price,
                createdAt: at,
                redeemedAt: null,
                paymentReference: null,
                paidAt: null,
                reservedUntil,
                collectedAt: null,
              },
            },
          );
          if (reset.modifiedCount !== 1) {
            await db.collection<OfferDoc>("offers").updateOne({ _id: offerId }, { $inc: { slotsRemaining: 1 } });
            throw new ActionError("Could not start checkout. Try again.");
          }
        } else {
          const orderDoc: OrderDoc = {
            _id: orderId,
            id: orderId,
            offerId,
            eventId: offer.eventId,
            restaurantId: offer.restaurantId,
            studentId: user._id,
            token: placeholderToken,
            amount: offer.price,
            createdAt: at,
            status: "pending",
            redeemedAt: null,
            paymentReference: null,
            paidAt: null,
            reservedUntil,
            collectedAt: null,
          };
          await db.collection<OrderDoc>("orders").insertOne(orderDoc);
        }
      } catch (err) {
        // Only restore the slot if we reserved it and failed to persist the order.
        if (!(err instanceof ActionError)) {
          await db.collection<OfferDoc>("offers").updateOne({ _id: offerId }, { $inc: { slotsRemaining: 1 } });
          throw new ActionError("Could not start checkout. Try again.");
        }
        throw err;
      }
      return {
        message: `Slot reserved for ${offer.title}. Complete the sandbox payment within 15 minutes.`,
        data: { orderId, amount: offer.price, reservedUntil, offerTitle: offer.title, checkout: "sandbox" },
      };
    }

    case "payOrder": {
      if (role !== "student") throw new ActionError("Only students can pay for their campus meal order.");
      const orderId = str(p.orderId, 60);
      const order = await db.collection<OrderDoc>("orders").findOne({ _id: orderId });
      if (!order) throw new ActionError("Order not found.");
      if (order.studentId !== user._id) throw new ActionError("This order belongs to another student.");
      if (order.status !== "pending") {
        throw new ActionError(order.status === "cancelled" ? "This order was cancelled or its payment failed." : "This order was already paid.");
      }
      if (order.reservedUntil && new Date(order.reservedUntil).getTime() <= Date.now()) {
        await releasePendingOrder(db, order, "cancelled");
        throw new ActionError("Your reservation expired and the slot was released. Start checkout again.");
      }
      const outcome = p.outcome === "fail" ? "fail" : "success";
      if (outcome === "fail") {
        await releasePendingOrder(db, order, "cancelled");
        throw new ActionError("Payment failed. Your reserved slot was released and no order was recorded as paid.");
      }

      const offer = await db.collection<OfferDoc>("offers").findOne({ _id: order.offerId });
      if (!offer) throw new ActionError("Offer not found.");
      if (new Date(offer.expiresAt).getTime() <= Date.now()) {
        await releasePendingOrder(db, order, "cancelled");
        throw new ActionError("This offer expired before payment completed. Your slot was released.");
      }

      const at = now();
      const reference = `STU-${randomCode(8)}`;
      let paidOrder: OrderDoc | null = null;
      for (let attempt = 0; attempt < 5 && !paidOrder; attempt++) {
        const token = makeToken("FF");
        const updated = await db.collection<OrderDoc>("orders").findOneAndUpdate(
          { _id: order._id, studentId: user._id, status: "pending" },
          { $set: { status: "paid", token, paidAt: at, paymentReference: reference, reservedUntil: null } },
          { returnDocument: "after" },
        );
        if (!updated) throw new ActionError("This order was already processed or cancelled.");
        try {
          const ticketDoc: TicketDoc = {
            _id: uid("tkt"),
            id: uid("tkt"),
            eventId: order.eventId,
            studentId: user._id,
            token,
            issuedAt: at,
            status: "valid",
            redeemedAt: null,
            source: "offer",
          };
          await db.collection<TicketDoc>("tickets").insertOne(ticketDoc);
          paidOrder = updated;
        } catch {
          // Token collision: revert the order and retry with a fresh token.
          await db.collection<OrderDoc>("orders").updateOne(
            { _id: order._id, token },
            { $set: { token: order.token, status: "pending" } },
          );
        }
      }
      if (!paidOrder) throw new ActionError("Could not issue a unique meal token. Try again.");

      const event = await getEvent(db, order.eventId);
      const remains = Math.max(0, offer.slotsRemaining);
      await logActivity(
        db,
        [audience("student", user._id), ...(event ? [audience("organiser", event.createdBy)] : [])],
        {
          role: "student",
          kind: "purchase",
          text: `${user.name} paid ₹${order.amount} for ${offer.title}`,
          meta: `Token ${paidOrder.token} · independent student purchase · ${reference}`,
        },
      );
      await notify(db, [...(event ? [audience("organiser", event.createdBy)] : [])], {
        title: "Student surplus meal paid",
        body:
          event
            ? `${user.name} paid ₹${order.amount} directly for ${offer.title}. ${remains} slot${remains === 1 ? "" : "s"} remain. This is separate from the organiser's event invoice.`
            : `${user.name} paid ₹${order.amount} for ${offer.title}.`,
        tone: "success",
      });
      return {
        message: `Payment of ₹${order.amount} confirmed. Show token ${paidOrder.token} at the counter.`,
        data: { token: paidOrder.token, orderId: order._id, reference, amount: order.amount },
      };
    }

    case "cancelOrder": {
      if (role !== "student") throw new ActionError("Only students can cancel their own order reservation.");
      const order = await db.collection<OrderDoc>("orders").findOne({ _id: str(p.orderId, 60) });
      if (!order) throw new ActionError("Order not found.");
      if (order.studentId !== user._id) throw new ActionError("This order belongs to another student.");
      if (order.status !== "pending") throw new ActionError("Only unpaid reservations can be cancelled.");
      const released = await releasePendingOrder(db, order, "cancelled");
      if (!released) throw new ActionError("This order was already processed.");
      return { message: "Reservation cancelled and the slot was released." };
    }

    case "redeem": {
      if (role !== "organiser") throw new ActionError("Only the organiser can redeem meal tokens.");
      const token = str(p.token, 40).toUpperCase();
      if (!token) throw new ActionError("Enter a token.");
      if (!/^FF-[A-Z0-9]{5,12}$/.test(token)) throw new ActionError("Invalid token. No meal matches this code.");
      const ticket = await db.collection<TicketDoc>("tickets").findOne({ token });
      if (!ticket) throw new ActionError("Invalid token. No meal matches this code.");
      const event = await getEvent(db, ticket.eventId);
      if (!event || event.createdBy !== user._id) throw new ActionError("This token belongs to another organiser's event.");
      const at = now();
      const result = await db.collection<TicketDoc>("tickets").findOneAndUpdate(
        { _id: ticket._id, status: "valid" },
        { $set: { status: "redeemed", redeemedAt: at } },
        { returnDocument: "after" },
      );
      if (!result) throw new ActionError("Duplicate redemption blocked. This meal token was already used.");
      await db.collection<OrderDoc>("orders").updateMany(
        { token, status: { $in: ["paid", "preparing", "ready", "valid"] } },
        { $set: { status: "collected", redeemedAt: at, collectedAt: at } },
      );
      const studentUser = await db.collection<UserDoc>("users").findOne({ _id: ticket.studentId });
      await logActivity(db, [...eventAudiences(event), audience("student", ticket.studentId)], {
        role: "organiser",
        kind: "redeem",
        text: `Meal redeemed — ${studentUser?.name ?? "Student"}`,
        meta: `Token ${token}`,
      });
      return { message: `Meal redeemed for ${studentUser?.name ?? "student"}.`, data: { token, studentName: studentUser?.name } };
    }

    case "readNotifications": {
      const scope = user._id;
      await db
        .collection<NotificationDoc>("notifications")
        .updateMany({ audience: audience(role, scope), read: false }, { $set: { read: true } });
      return { message: "Notifications marked read." };
    }

    case "payOffline": {
      if (role !== "organiser") throw new ActionError("Only the organiser can record payment.");
      const event = await getEvent(db, str(p.eventId, 60));
      if (!event) throw new ActionError("Event not found.");
      if (event.createdBy !== user._id) throw new ActionError("This event belongs to another organiser.");
      if (event.restaurantAck !== "accepted") throw new ActionError("Acknowledge the final order before paying.");
      return withPaymentLock(db, event._id, async () => {
        const pending = await db.collection<PaymentDoc>("payments").findOne({ eventId: event._id, status: "pending" });
        if (pending) {
          throw new ActionError(
            pending.method === "offline"
              ? "An offline payment is already recorded and waiting for confirmation."
              : "A payment for this event is already being processed.",
          );
        }
        const due = await eventDue(db, event);
        const paid = await paidTotal(db, event.id);
        const amount = due - paid;
        if (amount <= 0) throw new ActionError("This bill is already paid.");
        const at = now();
        const ref = `OFFLINE-${randomCode(6)}`;
        await db.collection<PaymentDoc>("payments").insertOne({
          _id: uid("pay"),
          eventId: event.id,
          organiserId: user._id,
          restaurantId: event.restaurantId,
          amount,
          method: "offline",
          status: "pending",
          reference: ref,
          at,
          recordedBy: user._id,
          confirmedBy: null,
          confirmedAt: null,
        });
        await logActivity(db, eventAudiences(event), {
          role: "organiser",
          kind: "event",
          text: `Offline payment recorded — ₹${amount}`,
          meta: `${event.name} · ${ref} · waiting for confirmation`,
        });
        await notify(db, [audience("organiser", user._id)], {
          title: "Offline payment needs confirmation",
          body: `₹${amount} was recorded as paid offline for ${event.name}. Reference ${ref}. Confirm receipt in Billing.`,
          tone: "info",
        });
        return { message: `Offline payment of ₹${amount} recorded. Confirm receipt in Billing to settle it.` };
      });
    }

    case "confirmOffline": {
      if (role !== "organiser") throw new ActionError("Only the organiser can confirm offline payments.");
      const paymentId = str(p.paymentId, 60);
      const payment = await db.collection<PaymentDoc>("payments").findOne({ _id: paymentId });
      if (!payment) throw new ActionError("Payment not found.");
      if (payment.organiserId !== user._id) throw new ActionError("This payment belongs to another organiser.");
      if (payment.method !== "offline") throw new ActionError("Only offline payments need confirmation.");
      if ((payment.status ?? "confirmed") !== "pending") throw new ActionError("This payment is already confirmed.");
      const at = now();
      const confirmed = await db.collection<PaymentDoc>("payments").updateOne(
        { _id: payment._id, status: "pending" },
        { $set: { status: "confirmed", confirmedBy: user._id, confirmedAt: at } },
      );
      if (confirmed.modifiedCount !== 1) throw new ActionError("This payment is already confirmed.");
      const event = await getEvent(db, payment.eventId);
      if (event) {
        await logActivity(db, eventAudiences(event), {
          role: "organiser",
          kind: "event",
          text: `Offline payment confirmed — ₹${payment.amount}`,
          meta: `${event.name} · ${payment.reference}`,
        });
      }
      return { message: `Payment of ₹${payment.amount} confirmed as received.` };
    }

    default:
      throw new ActionError(`Unknown action: ${type}`);
  }
}

/* -------------------------------------------------------------------------- */
/*                              online payments                               */
/* -------------------------------------------------------------------------- */

async function withPaymentLock<T>(db: Db, eventId: string, work: () => Promise<T>): Promise<T> {
  const locks = db.collection<{ _id: string; at: string }>("payment_locks");
  let locked = false;
  for (let attempt = 0; attempt < 2 && !locked; attempt++) {
    try {
      await locks.insertOne({ _id: eventId, at: now() });
      locked = true;
    } catch {
      const existing = await locks.findOne({ _id: eventId });
      if (existing && Date.now() - new Date(existing.at).getTime() > 30_000) {
        await locks.deleteOne({ _id: eventId });
      } else {
        throw new ActionError("A payment for this event is already being processed. Try again in a moment.");
      }
    }
  }
  if (!locked) throw new ActionError("A payment for this event is already being processed. Try again in a moment.");
  try {
    return await work();
  } finally {
    await locks.deleteOne({ _id: eventId }).catch(() => undefined);
  }
}

export interface OnlineIntentRecord {
  _id: string;
  eventId: string;
  userId: string;
  amount: number;
  status: "pending" | "processing";
  createdAt: string;
  expiresAt: string;
}

/** Opens a simulated online checkout session for an organiser's unpaid bill. */
export async function createOnlinePaymentIntent(db: Db, user: UserDoc, eventId: string) {
  if (user.activeRole !== "organiser") throw new ActionError("Only the organiser can pay for an event.");
  const event = await getEvent(db, str(eventId, 60));
  if (!event || event.createdBy !== user._id) throw new ActionError("Event not found.");
  if (event.restaurantAck !== "accepted") throw new ActionError("Acknowledge the final order before paying.");
  const pending = await db.collection<PaymentDoc>("payments").findOne({ eventId: event.id, status: "pending" });
  if (pending) throw new ActionError("A payment for this event is already waiting to settle. Refresh the page.");
  const due = await eventDue(db, event);
  const paid = await paidTotal(db, event.id);
  const amount = due - paid;
  if (amount <= 0) throw new ActionError("This bill is already paid.");
  const restaurant = await db.collection<RestaurantDoc>("restaurants").findOne({ _id: event.restaurantId });
  const intentId = `pay_${randomCode(14)}`;
  const createdAt = now();
  const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString();
  await db.collection<OnlineIntentRecord>("payment_intents").insertOne({
    _id: intentId,
    eventId: event.id,
    userId: user._id,
    amount,
    status: "pending",
    createdAt,
    expiresAt,
  });
  return {
    intentId,
    amount,
    currency: "INR",
    eventId: event.id,
    eventName: event.name,
    payee: restaurant?.name ?? "Kitchen",
  };
}

/** Confirms a simulated online payment once, atomically, with the current bill checked. */
export async function confirmOnlinePayment(db: Db, user: UserDoc, intentIdRaw: string) {
  if (user.activeRole !== "organiser") throw new ActionError("Only the organiser can confirm payment.");
  const intentId = str(intentIdRaw, 80);
  if (!intentId) throw new ActionError("Missing payment session.");
  const intents = db.collection<OnlineIntentRecord>("payment_intents");
  const intent = await intents.findOne({ _id: intentId, userId: user._id });
  if (!intent) throw new ActionError("Payment session not found. Start checkout again.");
  if (intent.status !== "pending") throw new ActionError("This payment was already processed. Start checkout again.");
  if (new Date(intent.expiresAt).getTime() < Date.now()) {
    await intents.deleteOne({ _id: intentId });
    throw new ActionError("Payment session expired. Start checkout again.");
  }
  const claimed = await intents.updateOne({ _id: intentId, status: "pending" }, { $set: { status: "processing" } });
  if (claimed.modifiedCount !== 1) throw new ActionError("This payment is already being processed.");

  try {
    return await withPaymentLock(db, intent.eventId, async () => {
      const event = await getEvent(db, intent.eventId);
      if (!event || event.createdBy !== user._id) throw new ActionError("Event not found.");
      const due = await eventDue(db, event);
      const paid = await paidTotal(db, event.id);
      const current = due - paid;
      if (current <= 0) throw new ActionError("This bill is already paid.");
      if (current !== intent.amount) {
        throw new ActionError("The bill changed since checkout opened. Close it and start the payment again.");
      }
      const at = now();
      await db.collection<PaymentDoc>("payments").insertOne({
        _id: uid("pay"),
        eventId: event.id,
        organiserId: user._id,
        restaurantId: event.restaurantId,
        amount: intent.amount,
        method: "online",
        status: "confirmed",
        reference: intentId,
        at,
        recordedBy: user._id,
        confirmedBy: user._id,
        confirmedAt: at,
      });
      await intents.deleteOne({ _id: intentId });
      await logActivity(db, eventAudiences(event), {
        role: "organiser",
        kind: "event",
        text: `Online payment received — ₹${intent.amount}`,
        meta: `${event.name} · ${intentId}`,
      });
      await notify(db, [audience("organiser", user._id)], {
        title: "Online payment received",
        body: `₹${intent.amount} paid online for ${event.name}. Reference ${intentId}.`,
        tone: "success",
      });
      return { message: `Online payment of ₹${intent.amount} confirmed. Reference ${intentId}.`, data: { reference: intentId } };
    });
  } catch (err) {
    await intents.updateOne({ _id: intentId, status: "processing" }, { $set: { status: "pending" } }).catch(() => undefined);
    throw err;
  }
}

export async function getRestaurantForUser(db: Db, user: UserDoc) {
  if (!user.restaurantId) return null;
  return db.collection<RestaurantDoc>("restaurants").findOne({ _id: user.restaurantId });
}

export async function storeSwiggyConnection(
  db: Db,
  userId: string,
  token: { access_token: string; refresh_token?: string; expires_in?: number; user_id?: string },
) {
  const expiresAt = new Date(Date.now() + (token.expires_in ?? 432000) * 1000).toISOString();
  await db.collection<SwiggyConnectionDoc>("swiggy_connections").updateOne(
    { userId },
    {
      $set: {
        userId,
        accessToken: encryptSecret(token.access_token),
        refreshToken: encryptSecret(token.refresh_token ?? ""),
        expiresAt,
        connectedAt: now(),
        userName: token.user_id,
      },
    },
    { upsert: true },
  );
}

export async function removeSwiggyConnection(db: Db, userId: string) {
  await db.collection("swiggy_connections").deleteOne({ userId });
}

/**
 * Import a real Swiggy restaurant into the organiser's own kitchens.
 * The organiser connects Swiggy directly — there is no separate partner role.
 * Creates or updates one kitchen record per Swiggy restaurant per organiser.
 */
export async function importSwiggyMenuForOrganiser(
  db: Db,
  user: UserDoc,
  data: {
    swiggyRestaurantId?: string;
    name?: string;
    area?: string;
    cuisine?: string;
    rating?: number;
    menu: MenuItem[];
  },
) {
  const swiggyRestaurantId = data.swiggyRestaurantId?.trim();
  const restaurants = db.collection<RestaurantDoc>("restaurants");
  let existing = swiggyRestaurantId
    ? await restaurants.findOne({ ownerUserId: user._id, "swiggy.restaurantId": swiggyRestaurantId })
    : null;
  if (!existing && user.restaurantId) {
    const current = await restaurants.findOne({ _id: user.restaurantId, ownerUserId: user._id });
    if (current && (!current.swiggy?.restaurantId || !swiggyRestaurantId)) existing = current;
  }
  const swiggy = { restaurantId: swiggyRestaurantId, name: data.name, syncedAt: now() };
  let restaurantId = existing?._id;
  if (existing) {
    await restaurants.updateOne(
      { _id: existing._id },
      {
        $set: {
          menu: data.menu.slice(0, 40),
          swiggy,
          ...(data.name ? { name: data.name } : {}),
          ...(data.area ? { area: data.area } : {}),
          ...(data.cuisine ? { cuisine: data.cuisine } : {}),
          ...(typeof data.rating === "number" && data.rating > 0 ? { rating: data.rating } : {}),
        },
      },
    );
  } else {
    restaurantId = uid("rest");
    const doc: RestaurantDoc = {
      _id: restaurantId,
      ownerUserId: user._id,
      name: data.name || "Swiggy kitchen",
      area: data.area || "Swiggy",
      cuisine: data.cuisine || "Multi-cuisine",
      rating: typeof data.rating === "number" && data.rating > 0 ? data.rating : 0,
      prepMinutes: 25,
      maxExtraCapacity: 20,
      phone: "",
      manager: user.name,
      image: "/food/veg-meal-box.jpg",
      menu: data.menu.slice(0, 40),
      swiggy,
      createdAt: now(),
    };
    await restaurants.insertOne(doc);
  }
  await db.collection<UserDoc>("users").updateOne({ _id: user._id }, { $set: { restaurantId } });
  user.restaurantId = restaurantId;
  return restaurantId;
}

