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
import { razorpayConfigured, randomCode } from "./razorpay";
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

function toStudent(user: UserDoc): Student {
  return {
    id: user._id,
    name: user.name,
    rollNo: user.profile.rollNo || "—",
    email: user.email,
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
    .aggregate<{ total: number }>([{ $match: { eventId } }, { $group: { _id: null, total: { $sum: "$amount" } } }])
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

  const allRestaurants = await db.collection<RestaurantDoc>("restaurants").find({}).toArray();
  const restaurants = allRestaurants.map((r) => ({
    id: r._id,
    name: r.name,
    area: r.area,
    cuisine: r.cuisine,
    rating: r.rating,
    prepMinutes: r.prepMinutes,
    maxExtraCapacity: r.maxExtraCapacity,
    phone: r.phone,
    manager: r.manager,
    image: r.image,
    menu: r.menu ?? [],
    swiggyRestaurantId: r.swiggy?.restaurantId,
  }));

  let students: Student[];
  if (role === "student") {
    students = [toStudent(user)];
  } else {
    const studentUsers = await db
      .collection<UserDoc>("users")
      .find({ roles: "student" })
      .sort({ name: 1 })
      .toArray();
    students = studentUsers.map(toStudent);
    if (!students.some((s) => s.id === user._id)) students.unshift(toStudent(user));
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
    tickets,
    offers,
    orders,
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
    config: { mongo: true, google: googleConfigured(), razorpay: razorpayConfigured() },
    serverTime: now(),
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
      reference: p.reference,
      at: p.at,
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
      if (role === "organiser") {
        const organiserCount = await db.collection<UserDoc>("users").countDocuments({ roles: "organiser" });
        allowed = organiserCount === 0;
      } else {
        const restaurantCount = await db.collection<RestaurantDoc>("restaurants").countDocuments({});
        allowed = restaurantCount === 0;
      }
      const code = str(input.inviteCode, 40).toUpperCase();
      if (!allowed && code) {
        const invite = await db.collection<InviteDoc>("invites").findOne({
          code,
          role,
          $or: [{ usedBy: { $exists: false } }, { usedBy: null }],
        });
        if (!invite) throw new ActionError("Invite code is not valid, already used, or for another role.");
        if (new Date(invite.expiresAt).getTime() <= Date.now()) throw new ActionError("Invite code has expired.");
        await db.collection<InviteDoc>("invites").updateOne(
          { _id: invite._id, $or: [{ usedBy: { $exists: false } }, { usedBy: null }] },
          { $set: { usedBy: user._id, usedAt: now() } },
        );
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
      if (role === "organiser") {
        if (event.createdBy !== user._id) throw new ActionError("This event belongs to another organiser.");
        studentId = str(p.studentId, 60);
        if (!studentId) throw new ActionError("Choose a student.");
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
      const method: CheckIn["method"] = str(p.method, 20) === "qr-scan" ? "qr-scan" : str(p.method, 20) === "student-app" ? "student-app" : "manual";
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
      const event = await getEvent(db, offer.eventId);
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
        reference: ref,
        at,
        recordedBy: user._id,
      });
      await logActivity(db, eventAudiences(event), {
        role: "organiser",
        kind: "event",
        text: `Offline payment recorded — ₹${amount}`,
        meta: `${event.name} · ${ref}`,
      });
      await notify(db, [audience("restaurant", event.restaurantId), audience("organiser", user._id)], {
        title: "Offline payment recorded",
        body: `₹${amount} marked as paid offline for ${event.name}. Reference ${ref}.`,
        tone: "info",
      });
      return { message: `Offline payment of ₹${amount} recorded.` };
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

export async function createRazorpayOrderForEvent(db: Db, user: UserDoc, eventId: string) {
  if (user.activeRole !== "organiser") throw new ActionError("Only the organiser can pay for an event.");
  if (!razorpayConfigured()) {
    throw new ActionError("Online payments are not configured. Add RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET to .env.local, or record an offline payment.");
  }
  const event = await getEvent(db, eventId);
  if (!event || event.createdBy !== user._id) throw new ActionError("Event not found.");
  if (event.restaurantAck !== "accepted") throw new ActionError("Wait for the kitchen to accept the final order before paying.");
  const due = await eventDue(db, event);
  const paid = await paidTotal(db, event.id);
  const amount = due - paid;
  if (amount <= 0) throw new ActionError("This bill is already paid.");
  const { createRazorpayOrder } = await import("./razorpay");
  const order = await createRazorpayOrder({
    amount,
    receipt: event.id.slice(0, 30),
    notes: { eventId: event.id, userId: user._id },
  });
  await db.collection<{
    _id: string;
    razorpayOrderId: string;
    eventId: string;
    userId: string;
    amount: number;
    createdAt: string;
  }>("payment_orders").insertOne({
    _id: uid("pord"),
    razorpayOrderId: order.id,
    eventId: event.id,
    userId: user._id,
    amount,
    createdAt: now(),
  });
  return { orderId: order.id, amount, keyId: process.env.RAZORPAY_KEY_ID, eventId: event.id };
}

export async function confirmOnlinePayment(
  db: Db,
  user: UserDoc,
  payload: { razorpay_order_id?: string; razorpay_payment_id?: string; razorpay_signature?: string },
) {
  if (user.activeRole !== "organiser") throw new ActionError("Only the organiser can confirm payment.");
  const orderId = str(payload.razorpay_order_id, 80);
  const paymentId = str(payload.razorpay_payment_id, 80);
  const signature = str(payload.razorpay_signature, 200);
  if (!orderId || !paymentId || !signature) throw new ActionError("Missing payment confirmation fields.");
  const paymentOrder = await db.collection("payment_orders").findOne<{
    razorpayOrderId: string;
    eventId: string;
    userId: string;
    amount: number;
  }>({ razorpayOrderId: orderId, userId: user._id });
  if (!paymentOrder) throw new ActionError("Payment order not found.");
  const { verifyRazorpaySignature } = await import("./razorpay");
  if (!verifyRazorpaySignature(orderId, paymentId, signature)) throw new ActionError("Payment signature did not verify.");
  const event = await getEvent(db, paymentOrder.eventId);
  if (!event) throw new ActionError("Event not found.");
  await db.collection<PaymentDoc>("payments").insertOne({
    _id: uid("pay"),
    eventId: event.id,
    organiserId: user._id,
    restaurantId: event.restaurantId,
    amount: paymentOrder.amount,
    method: "online",
    reference: paymentId,
    at: now(),
    recordedBy: user._id,
  });
  await db.collection("payment_orders").deleteOne({ razorpayOrderId: orderId });
  await logActivity(db, eventAudiences(event), {
    role: "organiser",
    kind: "event",
    text: `Online payment received — ₹${paymentOrder.amount}`,
    meta: `${event.name} · Razorpay ${paymentId}`,
  });
  await notify(db, [audience("restaurant", event.restaurantId), audience("organiser", user._id)], {
    title: "Online payment received",
    body: `₹${paymentOrder.amount} paid online for ${event.name}. Razorpay payment ${paymentId}.`,
    tone: "success",
  });
  return { message: `Online payment of ₹${paymentOrder.amount} confirmed.` };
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
        accessToken: token.access_token,
        refreshToken: token.refresh_token ?? "",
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

