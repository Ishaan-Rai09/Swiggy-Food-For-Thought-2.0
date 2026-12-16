import type { Db, Filter } from "mongodb";
import type {
  AckStatus,
  ActivityItem,
  AppState,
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
  Role,
  Student,
} from "@/lib/types";
import { buildForecast } from "@/lib/engine";
import { CAMPUSES } from "@/lib/seed";
import { makeToken, uid } from "@/lib/utils";
import { googleConfigured } from "./auth";
import { authSecretConfigured, encryptSecret, randomCode } from "./crypto";
import { passExpiryForEvent, signCheckInPass, verifyCheckInPass } from "./pass";
import type { PaymentDoc, InviteDoc, UserDoc } from "./collections";
import type { RealInvite, RealMeta, RealPayment, RealSnapshot } from "@/lib/real/types";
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
  return [audience("organiser", event.createdBy), audience("restaurant", event.restaurantId)];
}

export async function eventDue(db: Db, event: EventDoc) {
  if (event.status !== "locked" && event.status !== "completed") return 0;
  const base = (event.finalQuantity ?? event.guaranteedMeals) * event.mealPrice + event.reservationFee;
  const claimAgg = await db
    .collection<OrderDoc>("orders")
    .aggregate<{ total: number }>([{ $match: { eventId: event._id } }, { $group: { _id: null, total: { $sum: "$amount" } } }])
    .toArray();
  return base + (claimAgg[0]?.total ?? 0);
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
  const role: Role = user.activeRole ?? user.roles[0] ?? "student";
  const campus = user.profile.campus || CAMPUSES[0];

  const eventFilter: Filter<EventDoc> =
    role === "organiser"
      ? { createdBy: user._id }
      : role === "restaurant"
        ? { restaurantId: user.restaurantId ?? "__none__" }
        : {
            $or: [
              { campus, status: { $ne: "draft" } },
              { registeredStudentIds: user._id },
              { confirmedStudentIds: user._id },
            ],
          };

  const events = await db.collection<EventDoc>("events").find(eventFilter).sort({ date: 1, createdAt: 1 }).toArray();
  const eventIds = events.map((e) => e._id);

  const restaurantFilter = role === "restaurant" ? { _id: user.restaurantId ?? "__none__" } : {};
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
    // Only people who touch this workspace: registered students for organisers,
    // and checked-in or claiming students for the partner kitchen.
    let participantIds: string[] = [];
    if (role === "organiser") {
      participantIds = [...new Set(events.flatMap((e) => e.registeredStudentIds))];
    } else {
      const [checkinRows, ticketRows, orderRows] = await Promise.all([
        db.collection<CheckInDoc>("checkins").find({ eventId: { $in: eventIds } }).project<{ studentId: string }>({ studentId: 1 }).toArray(),
        db.collection<TicketDoc>("tickets").find({ eventId: { $in: eventIds } }).project<{ studentId: string }>({ studentId: 1 }).toArray(),
        db.collection<OrderDoc>("orders").find({ eventId: { $in: eventIds } }).project<{ studentId: string }>({ studentId: 1 }).toArray(),
      ]);
      participantIds = [...new Set([...checkinRows, ...ticketRows, ...orderRows].map((r) => r.studentId))];
    }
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

  const scope = role === "restaurant" ? user.restaurantId ?? "__none__" : user._id;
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
  const invites =
    role === "organiser"
      ? await db.collection<InviteDoc>("invites").find({ createdBy: user._id }).sort({ createdAt: -1 }).toArray()
      : [];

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
  const stateOrders = role === "student" ? orders : orders.map((o) => (o.status === "valid" ? { ...o, token: MASKED_TOKEN } : o));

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
    offers,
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
      roles: user.roles,
      activeRole: user.activeRole,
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
    invites: invites.map<RealInvite>((i) => ({
      id: i._id,
      code: i.code,
      role: i.role,
      note: i.note,
      usedBy: i.usedBy ?? null,
      usedAt: i.usedAt ?? null,
      expiresAt: i.expiresAt,
      createdAt: i.createdAt,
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
  inviteCode?: string;
  setupCode?: string;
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
    const alreadyHas = user.roles.includes(role);
    if (!alreadyHas) {
      let allowed = false;
      const existingCount =
        role === "organiser"
          ? await db.collection<UserDoc>("users").countDocuments({ roles: "organiser" })
          : await db.collection<RestaurantDoc>("restaurants").countDocuments({});

      if (existingCount === 0) {
        // First account of its kind: needs the server setup code, never open to the public.
        const expected = (process.env.SETUP_CODE || "").trim();
        if (!expected) {
          throw new ActionError("First-account setup is locked. Ask the server admin to set SETUP_CODE.");
        }
        const given = str(input.setupCode, 80);
        const { safeEqual } = await import("./crypto");
        if (!given || !safeEqual(given, expected)) {
          throw new ActionError("Setup code is not correct. Ask the admin for the first-account setup code.");
        }
        try {
          await db.collection<{ _id: string; usedBy: string; at: string }>("setup_locks").insertOne({ _id: role, usedBy: user._id, at: now() });
          allowed = true;
        } catch {
          throw new ActionError(
            role === "organiser"
              ? "An organiser account already exists. Ask an existing organiser for an invite code."
              : "A partner kitchen already exists. Ask the organiser for an invite code.",
          );
        }
      } else {
        const code = str(input.inviteCode, 40).toUpperCase();
        if (code) {
          const invite = await db.collection<InviteDoc>("invites").findOne({
            code,
            role,
            $or: [{ usedBy: { $exists: false } }, { usedBy: null }],
          });
          if (!invite) throw new ActionError("Invite code is not valid, already used, or for another role.");
          if (new Date(invite.expiresAt).getTime() <= Date.now()) throw new ActionError("Invite code has expired.");
          const claimed = await db.collection<InviteDoc>("invites").updateOne(
            { _id: invite._id, $or: [{ usedBy: { $exists: false } }, { usedBy: null }] },
            { $set: { usedBy: user._id, usedAt: now() } },
          );
          if (claimed.modifiedCount !== 1) throw new ActionError("Invite code was already used.");
          allowed = true;
        }
        if (!allowed) {
          throw new ActionError(
            role === "organiser"
              ? "An organiser invite code is needed. Ask an existing organiser for one."
              : "A partner invite code is needed. Ask the organiser for one.",
          );
        }
      }
    }

    if (role === "restaurant") {
      const name = str(profile.restaurantName, 80);
      const area = str(profile.area, 80);
      const cuisine = str(profile.cuisine, 80) || "Multi-cuisine";
      const phone = str(profile.phone, 20);
      if (!user.restaurantId) {
        if (!name || !area || !phone) throw new ActionError("Add the kitchen name, area and phone.");
        const restaurantId = uid("rest");
        const doc: RestaurantDoc = {
          _id: restaurantId,
          ownerUserId: user._id,
          name,
          area,
          cuisine,
          rating: 0,
          prepMinutes: 25,
          maxExtraCapacity: 20,
          phone,
          manager: user.name,
          image: "/food/veg-meal-box.jpg",
          menu: [],
          createdAt: now(),
        };
        await db.collection<RestaurantDoc>("restaurants").insertOne(doc);
        user.restaurantId = restaurantId;
      }
      nextProfile.phone = phone || user.profile.phone;
    } else {
      nextProfile.campus = CAMPUSES.includes(str(profile.campus, 80)) ? str(profile.campus, 80) : CAMPUSES[0];
      if (!user.roles.includes("organiser")) {
        const phone = str(profile.phone, 20);
        if (phone) nextProfile.phone = phone;
      }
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
      if (!restaurant) throw new ActionError("Choose a partner kitchen.");
      const name = str(p.name, 120);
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
      let menuItems: MenuItem[] = [];
      if (Array.isArray(p.menuItems)) {
        menuItems = p.menuItems
          .map((m) => (m && typeof m === "object" ? (m as Record<string, unknown>) : null))
          .filter((m): m is Record<string, unknown> => Boolean(m))
          .map((m) => ({ name: str(m.name, 80), type: m.type === "Non-veg" ? ("Non-veg" as const) : ("Veg" as const) }))
          .filter((m) => m.name)
          .slice(0, 20);
      }
      if (menuItems.length === 0 && restaurant.menu?.length) {
        menuItems = restaurant.menu.slice(0, 12).map((m) => ({ name: m.name, type: m.type }));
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
        spendingLimit: Math.max(0, int(p.spendingLimit, mealPrice * (guaranteedMeals + flexibleCapacity))),
        collectionTime,
        lockDeadline,
        restaurantId,
        menuItems,
        status: "confirmed" as EventStatus,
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
        text: `New booking created — ${doc.name}`,
        meta: `${doc.guaranteedMeals} guaranteed + ${doc.flexibleCapacity} flexible`,
      });
      await notify(db, [audience("restaurant", restaurantId), audience("organiser", user._id)], {
        title: "Booking sent to kitchen",
        body: `${doc.name} is confirmed with ${doc.guaranteedMeals} guaranteed + ${doc.flexibleCapacity} flexible meals.`,
        tone: "success",
      });
      return { message: `${doc.name} created.`, data: { eventId: id } };
    }

    case "lock": {
      if (role !== "organiser") throw new ActionError("Only the organiser can lock the final count.");
      const event = await getEvent(db, str(p.eventId, 60));
      if (!event) throw new ActionError("Event not found.");
      if (event.createdBy !== user._id) throw new ActionError("This event belongs to another organiser.");
      if (event.status !== "confirmed") throw new ActionError("This event is already locked or closed.");
      const lunch = await db.collection<CheckInDoc>("checkins").countDocuments({ eventId: event.id, meal: "collect" });
      const requested = int(p.quantity, event.guaranteedMeals);
      const quantity = Math.max(event.guaranteedMeals, Math.min(requested, event.guaranteedMeals + event.flexibleCapacity));
      const missed = Boolean(p.missed);
      const shortfall = Math.max(0, lunch - quantity);
      await db.collection<EventDoc>("events").updateOne(
        { _id: event._id, status: "confirmed" },
        {
          $set: {
            status: "locked",
            finalQuantity: quantity,
            lockedAt: now(),
            restaurantAck: "awaiting",
            deadlineMissed: missed,
          },
        },
      );
      await logActivity(db, eventAudiences(event), {
        role: "organiser",
        kind: missed ? "shortfall" : "lock",
        text: missed ? `Deadline missed — guaranteed quantity ${quantity} honoured` : `Final quantity locked at ${quantity} meals`,
        meta: missed ? `Potential shortfall of ${shortfall} meals` : `${event.name} · sent to kitchen`,
      });
      await notify(db, [audience("restaurant", event.restaurantId), audience("organiser", user._id)], {
        title: missed ? "Deadline missed" : "Final quantity locked",
        body: missed
          ? `Only ${quantity} guaranteed meals are committed. ${shortfall} students may miss lunch.`
          : `Final count locked at ${quantity} meals for ${event.name}. The kitchen must acknowledge next.`,
        tone: missed ? "warn" : "success",
      });
      return { message: `Final quantity locked at ${quantity} meals.` };
    }

    case "ack": {
      if (role !== "restaurant") throw new ActionError("Only the partner kitchen can acknowledge the final order.");
      const event = await getEvent(db, str(p.eventId, 60));
      if (!event) throw new ActionError("Event not found.");
      if (event.restaurantId !== user.restaurantId) throw new ActionError("This booking belongs to another kitchen.");
      if (event.status !== "locked" && event.status !== "completed") throw new ActionError("The organiser has not locked the count yet.");
      const ack: AckStatus = p.ack === "accepted" ? "accepted" : p.ack === "cannot-fulfil" ? "cannot-fulfil" : "awaiting";
      if (ack === "awaiting") throw new ActionError("Choose accepted or cannot fulfil.");
      await db.collection<EventDoc>("events").updateOne({ _id: event._id }, { $set: { restaurantAck: ack } });
      const restaurant = await db.collection<RestaurantDoc>("restaurants").findOne({ _id: event.restaurantId });
      await logActivity(db, eventAudiences(event), {
        role: "restaurant",
        kind: "ack",
        text:
          ack === "accepted"
            ? `${restaurant?.name ?? "Kitchen"} accepted ${event.finalQuantity ?? event.guaranteedMeals} meals`
            : `${restaurant?.name ?? "Kitchen"} flagged the quantity as not fulfil-able`,
        meta: `${event.name} · final order acknowledgement`,
      });
      await notify(db, [audience("organiser", event.createdBy)], {
        title: ack === "accepted" ? "Restaurant acknowledged the order" : "Restaurant cannot fulfil the quantity",
        body:
          ack === "accepted"
            ? `Preparation starts for ${event.finalQuantity ?? event.guaranteedMeals} meals.`
            : "Call the kitchen to renegotiate the count before the preparation window.",
        tone: ack === "accepted" ? "success" : "warn",
      });
      return { message: ack === "accepted" ? "Final order accepted." : "Shortfall flagged to the organiser." };
    }

    case "kitchen": {
      if (role !== "restaurant") throw new ActionError("Only the partner kitchen can update the kitchen queue.");
      const event = await getEvent(db, str(p.eventId, 60));
      if (!event) throw new ActionError("Event not found.");
      if (event.restaurantId !== user.restaurantId) throw new ActionError("This booking belongs to another kitchen.");
      const status = p.status as KitchenStatus;
      if (!["awaiting", "preparing", "ready", "completed"].includes(status)) throw new ActionError("Invalid kitchen status.");
      await db.collection<EventDoc>("events").updateOne({ _id: event._id }, { $set: { kitchenStatus: status } });
      const labels: Record<KitchenStatus, string> = {
        awaiting: "Awaiting preparation",
        preparing: "Preparing",
        ready: "Ready for pickup",
        completed: "Completed",
      };
      await logActivity(db, eventAudiences(event), {
        role: "restaurant",
        kind: "event",
        text: `Kitchen queue updated — ${labels[status]}`,
        meta: event.name,
      });
      return { message: `Kitchen status: ${labels[status]}.` };
    }

    case "createOffer": {
      if (role !== "restaurant") throw new ActionError("Only the partner kitchen can release surplus capacity.");
      const event = await getEvent(db, str(p.eventId, 60));
      if (!event) throw new ActionError("Event not found.");
      if (event.restaurantId !== user.restaurantId) throw new ActionError("This booking belongs to another kitchen.");
      if (event.status !== "locked" && event.status !== "completed") {
        throw new ActionError("Capacity release unlocks after the organiser locks the final count.");
      }
      const slots = Math.max(1, int(p.slots, 0));
      const price = Math.max(1, int(p.price, 0));
      if (!Number.isInteger(slots) || slots < 1) throw new ActionError("Enter at least 1 slot.");
      if (price > event.mealPrice) throw new ActionError(`Discounted price cannot exceed ₹${event.mealPrice}.`);
      const pickupStart = hhmm(p.pickupStart, "13:15");
      const pickupEnd = hhmm(p.pickupEnd, "14:00");
      if (pickupEnd <= pickupStart) throw new ActionError("Pickup end must be after pickup start.");
      const expiresAt = str(p.expiresAt, 40);
      if (!expiresAt || new Date(expiresAt).getTime() <= Date.now()) throw new ActionError("Expiry must be in the future.");
      const reserved = event.guaranteedMeals + event.flexibleCapacity;
      const lunch = await db.collection<CheckInDoc>("checkins").countDocuments({ eventId: event.id, meal: "collect" });
      const requirement =
        event.status === "locked" || event.status === "completed"
          ? event.finalQuantity ?? event.guaranteedMeals
          : Math.max(event.guaranteedMeals, Math.min(lunch, reserved));
      const unused = Math.max(0, reserved - requirement);
      const existingOffers = await db.collection<OfferDoc>("offers").find({ eventId: event.id }).toArray();
      const released = existingOffers
        .filter((o) => o.releasedFromCapacity && o.status !== "declined")
        .reduce((sum, o) => sum + o.slots, 0);
      const releasable = Math.max(0, unused - released);
      if (slots > releasable) throw new ActionError(`Only ${releasable} unused slots are available.`);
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
        description: str(p.description, 200) || "Surplus meal released by the partner kitchen for this event.",
        originalPrice: event.mealPrice,
        price,
        slots,
        slotsRemaining: slots,
        pickupStart,
        pickupEnd,
        expiresAt: new Date(expiresAt).toISOString(),
        status: "pending",
        createdAt: now(),
        image: event.image,
        releasedFromCapacity: true,
      };
      await db.collection<OfferDoc>("offers").insertOne(doc);
      await logActivity(db, eventAudiences(event), {
        role: "restaurant",
        kind: "offer",
        text: `Surplus offer staged — ${slots} slots at ₹${price}`,
        meta: `${event.name} · awaiting approval`,
      });
      await notify(db, [audience("organiser", event.createdBy), audience("restaurant", event.restaurantId)], {
        title: "Surplus offer staged",
        body: `${slots} unused slots at ₹${price} are ready for approval.`,
        tone: "info",
      });
      return { message: "Offer staged for approval.", data: { offerId: id } };
    }

    case "offerStatus": {
      if (role !== "restaurant") throw new ActionError("Only the partner kitchen can manage its offers.");
      const offer = await db.collection<OfferDoc>("offers").findOne({ _id: str(p.offerId, 60) });
      if (!offer) throw new ActionError("Offer not found.");
      const event = await getEvent(db, offer.eventId);
      if (!event || event.restaurantId !== user.restaurantId) throw new ActionError("This offer belongs to another kitchen.");
      const status = p.status as Offer["status"];
      if (status !== "live" && status !== "declined") throw new ActionError("Invalid offer status.");
      if (status === "live" && new Date(offer.expiresAt).getTime() <= Date.now()) throw new ActionError("This offer has expired.");
      await db.collection<OfferDoc>("offers").updateOne({ _id: offer._id }, { $set: { status } });
      await logActivity(db, eventAudiences(event), {
        role: "restaurant",
        kind: "offer",
        text: status === "live" ? `Offer published — ${offer.slots} slots at ₹${offer.price}` : "Offer declined",
        meta: event.name,
      });
      await notify(db, [audience("organiser", event.createdBy), audience("restaurant", event.restaurantId)], {
        title: status === "live" ? "Surplus offer live" : "Offer declined",
        body:
          status === "live"
            ? `${offer.slots} surplus meals at ₹${offer.price} are open for students to claim. Your organiser covers the cost.`
            : "The offer was declined and slots stay with the kitchen.",
        tone: status === "live" ? "success" : "info",
      });
      return { message: status === "live" ? "Offer is live." : "Offer declined." };
    }

    case "claimOffer": {
      if (role !== "student") throw new ActionError("Only students can claim surplus meals.");
      const offerId = str(p.offerId, 60);
      const offer = await db.collection<OfferDoc>("offers").findOne({ _id: offerId });
      if (!offer) throw new ActionError("Offer not found.");
      if (offer.status !== "live") throw new ActionError("This offer is not live.");
      if (new Date(offer.expiresAt).getTime() <= Date.now()) throw new ActionError("This offer has expired.");
      const offerEvent = await getEvent(db, offer.eventId);
      if (!offerEvent) throw new ActionError("This event is no longer available.");
      const studentCampus = user.profile.campus || CAMPUSES[0];
      if (offerEvent.campus !== studentCampus) throw new ActionError("This surplus offer is for a different campus.");
      if (!offerEvent.registeredStudentIds.includes(user._id)) {
        throw new ActionError("Register for this event before claiming its surplus meals.");
      }
      const existing = await db.collection<OrderDoc>("orders").findOne({ offerId, studentId: user._id });
      if (existing) throw new ActionError("You already claimed this meal.");
      const updated = await db.collection<OfferDoc>("offers").findOneAndUpdate(
        { _id: offerId, status: "live", slotsRemaining: { $gt: 0 } },
        { $inc: { slotsRemaining: -1 } },
        { returnDocument: "after" },
      );
      if (!updated) throw new ActionError("This offer is sold out.");
      if (updated.slotsRemaining <= 0) {
        await db.collection<OfferDoc>("offers").updateOne({ _id: offerId }, { $set: { status: "sold-out" } });
      }
      const token = makeToken("FF");
      const orderId = uid("ord");
      const at = now();
      const orderDoc: OrderDoc = {
        _id: orderId,
        id: orderId,
        offerId,
        eventId: offer.eventId,
        restaurantId: offer.restaurantId,
        studentId: user._id,
        token,
        amount: offer.price,
        createdAt: at,
        status: "valid",
        redeemedAt: null,
      };
      const ticketDoc: TicketDoc = {
        _id: uid("tkt"),
        id: uid("tkt"),
        eventId: offer.eventId,
        studentId: user._id,
        token,
        issuedAt: at,
        status: "valid",
        redeemedAt: null,
        source: "offer",
      };
      try {
        await db.collection<OrderDoc>("orders").insertOne(orderDoc);
        await db.collection<TicketDoc>("tickets").insertOne(ticketDoc);
      } catch {
        await db.collection<OfferDoc>("offers").updateOne({ _id: offerId }, { $inc: { slotsRemaining: 1 } });
        throw new ActionError("Could not claim this meal. Try again.");
      }
      const event = offerEvent;
      await logActivity(db, [
        audience("student", user._id),
        audience("organiser", event?.createdBy ?? "none"),
        audience("restaurant", offer.restaurantId),
      ], {
        role: "student",
        kind: "purchase",
        text: `${user.name} claimed ${offer.title} at ₹${offer.price}`,
        meta: `Token ${token} · meal covered by the organiser`,
      });
      await notify(db, [audience("restaurant", offer.restaurantId), ...(event ? [audience("organiser", event.createdBy)] : [])], {
        title: "Surplus meal claimed",
        body: `${user.name} claimed ${offer.title}. ${updated.slotsRemaining} slots remain. Add ₹${offer.price} to the organiser bill.`,
        tone: "success",
      });
      return { message: "Meal claimed. Show the token at the counter.", data: { token, orderId } };
    }

    case "redeem": {
      if (role !== "restaurant") throw new ActionError("Only the partner kitchen can redeem meal tokens.");
      const token = str(p.token, 40).toUpperCase();
      if (!token) throw new ActionError("Enter a token.");
      if (!/^FF-[A-Z0-9]{5,12}$/.test(token)) throw new ActionError("Invalid token. No meal matches this code.");
      const ticket = await db.collection<TicketDoc>("tickets").findOne({ token });
      if (!ticket) throw new ActionError("Invalid token. No meal matches this code.");
      const event = await getEvent(db, ticket.eventId);
      if (!event || event.restaurantId !== user.restaurantId) throw new ActionError("This token belongs to another kitchen.");
      const at = now();
      const result = await db.collection<TicketDoc>("tickets").findOneAndUpdate(
        { _id: ticket._id, status: "valid" },
        { $set: { status: "redeemed", redeemedAt: at } },
        { returnDocument: "after" },
      );
      if (!result) throw new ActionError("Duplicate redemption blocked. This meal token was already used.");
      await db.collection<OrderDoc>("orders").updateMany(
        { token, status: "valid" },
        { $set: { status: "redeemed", redeemedAt: at } },
      );
      const studentUser = await db.collection<UserDoc>("users").findOne({ _id: ticket.studentId });
      await logActivity(db, [...eventAudiences(event), audience("student", ticket.studentId)], {
        role: "restaurant",
        kind: "redeem",
        text: `Meal redeemed — ${studentUser?.name ?? "Student"}`,
        meta: `Token ${token}`,
      });
      return { message: `Meal redeemed for ${studentUser?.name ?? "student"}.`, data: { token, studentName: studentUser?.name } };
    }

    case "readNotifications": {
      const scope = role === "restaurant" ? user.restaurantId ?? "__none__" : user._id;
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
      if (event.restaurantAck !== "accepted") throw new ActionError("Wait for the kitchen to accept the final order before paying.");
      return withPaymentLock(db, event._id, async () => {
        const pending = await db.collection<PaymentDoc>("payments").findOne({ eventId: event._id, status: "pending" });
        if (pending) {
          throw new ActionError(
            pending.method === "offline"
              ? "An offline payment is already recorded and waiting for the kitchen to confirm."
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
          meta: `${event.name} · ${ref} · waiting for kitchen confirmation`,
        });
        await notify(db, [audience("restaurant", event.restaurantId), audience("organiser", user._id)], {
          title: "Offline payment needs kitchen confirmation",
          body: `₹${amount} was recorded as paid offline for ${event.name}. Reference ${ref}. The kitchen must confirm receipt.`,
          tone: "info",
        });
        return { message: `Offline payment of ₹${amount} recorded. Waiting for the kitchen to confirm.` };
      });
    }

    case "confirmOffline": {
      if (role !== "restaurant") throw new ActionError("Only the partner kitchen can confirm offline payments.");
      const paymentId = str(p.paymentId, 60);
      const payment = await db.collection<PaymentDoc>("payments").findOne({ _id: paymentId });
      if (!payment) throw new ActionError("Payment not found.");
      if (payment.restaurantId !== user.restaurantId) throw new ActionError("This payment belongs to another kitchen.");
      if (payment.method !== "offline") throw new ActionError("Only offline payments need kitchen confirmation.");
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
          role: "restaurant",
          kind: "event",
          text: `Offline payment confirmed — ₹${payment.amount}`,
          meta: `${event.name} · ${payment.reference}`,
        });
        await notify(db, [audience("organiser", event.createdBy)], {
          title: "Kitchen confirmed your offline payment",
          body: `₹${payment.amount} for ${event.name} is marked received. Reference ${payment.reference}.`,
          tone: "success",
        });
      }
      return { message: `Payment of ₹${payment.amount} confirmed as received.` };
    }

    case "createInvite": {
      if (role !== "organiser") throw new ActionError("Only organisers can create invite codes.");
      const inviteRole = p.role === "restaurant" ? "restaurant" : p.role === "organiser" ? "organiser" : null;
      if (!inviteRole) throw new ActionError("Choose organiser or restaurant partner.");
      const code = `FF-${randomCode(6)}`;
      const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
      const doc: InviteDoc = {
        _id: uid("inv"),
        code,
        role: inviteRole,
        note: str(p.note, 120) || undefined,
        createdBy: user._id,
        createdByName: user.name,
        usedBy: null,
        usedAt: null,
        expiresAt,
        createdAt: now(),
      };
      await db.collection<InviteDoc>("invites").insertOne(doc);
      return { message: `Invite code ${code} created.`, data: { code } };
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
  if (event.restaurantAck !== "accepted") throw new ActionError("Wait for the kitchen to accept the final order before paying.");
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
    payee: restaurant?.name ?? "Partner kitchen",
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
      await notify(db, [audience("restaurant", event.restaurantId), audience("organiser", user._id)], {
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

export async function importSwiggyMenuIntoRestaurant(
  db: Db,
  restaurantId: string,
  data: { swiggyRestaurantId?: string; name?: string; menu: MenuItem[] },
) {
  await db.collection<RestaurantDoc>("restaurants").updateOne(
    { _id: restaurantId },
    {
      $set: {
        menu: data.menu.slice(0, 40),
        swiggy: { restaurantId: data.swiggyRestaurantId, name: data.name, syncedAt: now() },
      },
    },
  );
}

