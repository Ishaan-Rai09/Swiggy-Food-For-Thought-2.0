import { spawn } from "node:child_process";
import { MongoMemoryServer } from "mongodb-memory-server";
import { MongoClient } from "mongodb";
import { SignJWT } from "jose";

const PORT = 3100;
const BASE = `http://localhost:${PORT}`;
const AUTH_SECRET = "test-secret-for-flexifest-real-smoke";
const results = [];
let failed = 0;

function ok(name, pass, detail = "") {
  results.push({ name, pass, detail });
  if (!pass) failed++;
  console.log(`${pass ? "PASS" : "FAIL"}  ${name}${detail ? ` — ${detail}` : ""}`);
}

async function waitFor(url, ms = 45000) {
  const start = Date.now();
  while (Date.now() - start < ms) {
    try {
      const res = await fetch(url);
      if (res.status < 500) return;
    } catch {
      /* not ready */
    }
    await new Promise((r) => setTimeout(r, 400));
  }
  throw new Error(`Server not ready at ${url}`);
}

async function cookieFor(uid) {
  const token = await new SignJWT({ uid, role: null })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("1d")
    .sign(new TextEncoder().encode(AUTH_SECRET));
  return `ff_session=${token}`;
}

async function api(path, { cookie, method = "GET", body } = {}) {
  const res = await fetch(BASE + path, {
    method,
    headers: {
      ...(cookie ? { Cookie: cookie } : {}),
      ...(body ? { "Content-Type": "application/json" } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
    redirect: "manual",
  });
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    /* html or redirect */
  }
  return { status: res.status, json, text, headers: res.headers };
}

async function act(cookie, type, payload = {}) {
  return api("/api/action", { cookie, method: "POST", body: { type, payload } });
}

const mongod = await MongoMemoryServer.create({ binary: { version: "7.0.14" } });
const uri = mongod.getUri();
const client = new MongoClient(uri);
await client.connect();
const db = client.db("flexifest");

const server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-p", String(PORT)], {
  env: {
    ...process.env,
    MONGODB_URI: uri,
    MONGODB_DB: "flexifest",
    AUTH_SECRET,
    APP_URL: BASE,
    GOOGLE_CLIENT_ID: "",
    GOOGLE_CLIENT_SECRET: "",
  },
  stdio: ["ignore", "pipe", "pipe"],
});
let serverLog = "";
server.stdout.on("data", (d) => (serverLog += d.toString()));
server.stderr.on("data", (d) => (serverLog += d.toString()));

try {
  await waitFor(`${BASE}/login`);
  console.log("server + memory mongo ready");

  const now = new Date().toISOString();

  // --- 1. unauthenticated access is blocked ---
  const anonState = await api("/api/state");
  ok("unauthenticated /api/state returns 401", anonState.status === 401, `status=${anonState.status}`);
  const anonAction = await act("", "createEvent", {});
  ok("unauthenticated action returns 401", anonAction.status === 401, `status=${anonAction.status}`);
  const anonPage = await api("/organiser");
  ok("unauthenticated /organiser redirects to login", anonPage.status === 307 && (anonPage.headers.get("location") || "").includes("/login"), `status=${anonPage.status} location=${anonPage.headers.get("location")}`);
  const landing = await api("/");
  ok("landing page loads with sign in", landing.status === 200 && landing.text.includes("Sign in with Google"));
  ok(
    "security headers are set on pages",
    ["x-content-type-options", "x-frame-options", "content-security-policy", "referrer-policy", "permissions-policy"].every((h) => Boolean(landing.headers.get(h))),
  );
  const loginPage = await api("/login");
  ok("login page explains missing config", loginPage.status === 200);

  // --- 2. onboarding: organiser and student need no setup code or invite code ---
  const orgUser = { _id: "user-org-1", googleId: "g-org-1", email: "organiser@example.com", name: "Org One", roles: [], activeRole: null, profile: {}, restaurantId: null, createdAt: now };
  const org2 = { _id: "user-org-2", googleId: "g-org-2", email: "org2@example.com", name: "Org Two", roles: [], activeRole: null, profile: {}, restaurantId: null, createdAt: now };
  const stuUser = { _id: "user-stu-1", googleId: "g-stu-1", email: "student1@example.com", name: "Aarav Student", roles: [], activeRole: null, profile: {}, restaurantId: null, createdAt: now };
  const stu2 = { _id: "user-stu-2", googleId: "g-stu-2", email: "student2@example.com", name: "Meera Student", roles: [], activeRole: null, profile: {}, restaurantId: null, createdAt: now };
  const stu3 = { _id: "user-stu-3", googleId: "g-stu-3", email: "student3@example.com", name: "Rohan Student", roles: [], activeRole: null, profile: {}, restaurantId: null, createdAt: now };
  const stu4 = { _id: "user-stu-4", googleId: "g-stu-4", email: "student4@example.com", name: "Nisha Student", roles: [], activeRole: null, profile: {}, restaurantId: null, createdAt: now };
  await db.collection("users").insertMany([orgUser, org2, stuUser, stu2, stu3, stu4]);

  const orgCookie = await cookieFor(orgUser._id);
  const org2Cookie = await cookieFor(org2._id);
  const stuCookie = await cookieFor(stuUser._id);
  const stu2Cookie = await cookieFor(stu2._id);
  const stu3Cookie = await cookieFor(stu3._id);
  const stu4Cookie = await cookieFor(stu4._id);

  const onbRestRole = await api("/api/onboarding", {
    cookie: stuCookie,
    method: "POST",
    body: { role: "restaurant", profile: {} },
  });
  ok("removed restaurant role is rejected at onboarding", onbRestRole.status === 400 && /valid role/i.test(onbRestRole.json?.message || ""), onbRestRole.json?.message);

  const onbOrg = await api("/api/onboarding", {
    cookie: orgCookie,
    method: "POST",
    body: { role: "organiser", profile: { campus: "Chitkara University, Punjab" } },
  });
  ok("organiser onboarding succeeds without any setup code", onbOrg.status === 200 && onbOrg.json?.ok === true, onbOrg.json?.message);
  const onbOrg2 = await api("/api/onboarding", {
    cookie: org2Cookie,
    method: "POST",
    body: { role: "organiser", profile: { campus: "Chitkara University, Punjab" } },
  });
  ok("second organiser onboarding succeeds without any invite code", onbOrg2.status === 200 && onbOrg2.json?.ok === true, onbOrg2.json?.message);
  const orgDoc = await db.collection("users").findOne({ _id: orgUser._id });
  ok("organiser role persisted in MongoDB", orgDoc?.roles?.includes("organiser") && orgDoc?.activeRole === "organiser");

  const onbStu = await api("/api/onboarding", {
    cookie: stuCookie,
    method: "POST",
    body: { role: "student", profile: { rollNo: "STU-001", department: "B.Tech CSE", year: "2nd year", campus: "Chitkara University, Punjab" } },
  });
  ok("student onboarding succeeds", onbStu.status === 200 && onbStu.json?.ok === true, onbStu.json?.message);
  await db.collection("users").updateMany(
    { _id: { $in: [stu2._id, stu3._id, stu4._id] } },
    { $set: { roles: ["student"], activeRole: "student", profile: { rollNo: "STU-00X", department: "B.Tech CSE", year: "2nd year", campus: "Chitkara University, Punjab" } } },
  );

  // The organiser owns a kitchen imported from Swiggy. There is no separate partner account.
  const restaurantId = "rest-org-kitchen";
  await db.collection("restaurants").insertOne({
    _id: restaurantId,
    ownerUserId: orgUser._id,
    name: "Campus Kitchen Co.",
    area: "Gate 2",
    cuisine: "North Indian",
    rating: 4.5,
    prepMinutes: 25,
    maxExtraCapacity: 20,
    phone: "9999999999",
    manager: "Org One",
    image: "/food/veg-meal-box.jpg",
    menu: [{ name: "Veg Meal Box", type: "Veg", price: 100 }],
    swiggy: { restaurantId: "sw-1", name: "Campus Kitchen Co.", syncedAt: now },
    createdAt: now,
  });

  // --- 3. role enforcement ---
  const orgPageAsStudent = await api("/organiser", { cookie: stuCookie });
  ok("student cannot open /organiser", orgPageAsStudent.status === 307 && (orgPageAsStudent.headers.get("location") || "").includes("/student"), `status=${orgPageAsStudent.status} loc=${orgPageAsStudent.headers.get("location")}`);
  const oldRestaurantRoute = await api("/restaurant", { cookie: orgCookie });
  ok("removed /restaurant route is gone", oldRestaurantRoute.status === 404, `status=${oldRestaurantRoute.status}`);
  const removedDemo = await api("/demo", { cookie: orgCookie });
  ok("removed /demo route is gone", removedDemo.status === 404, `status=${removedDemo.status}`);
  const stuLock = await act(stuCookie, "lock", { eventId: "x", quantity: 1 });
  ok("student cannot call lock action", stuLock.status === 400 && /only the organiser/i.test(stuLock.json?.message || ""), stuLock.json?.message);
  const orgState = await api("/api/state", { cookie: orgCookie });
  ok("organiser state loads from MongoDB", orgState.status === 200 && orgState.json?.state?.meta?.user?.roles?.includes("organiser"), orgState.json?.message);

  // --- 4. organiser creates event ---
  const create = await act(orgCookie, "createEvent", {
    name: "Chitkara Tech Hackathon 2026",
    category: "Hackathon",
    campus: "Chitkara University, Punjab",
    date: new Date(Date.now() + 86400000).toISOString().slice(0, 10),
    startTime: "09:00",
    endTime: "18:00",
    checkInTime: "11:00",
    lockDeadline: "12:00",
    collectionTime: "13:00",
    expectedRegistrations: 10,
    confirmedAttendees: 8,
    guaranteedMeals: 6,
    flexibleCapacity: 4,
    mealName: "Veg Meal Box",
    mealType: "Veg",
    mealPrice: 100,
    reservationFee: 200,
    restaurantId,
    menuItems: [{ name: "Veg Meal Box", type: "Veg" }],
  });
  const eventId = create.json?.data?.eventId;
  ok("organiser creates event in MongoDB", create.status === 200 && Boolean(eventId), create.json?.message || eventId);
  const evtDoc = await db.collection("events").findOne({ _id: eventId });
  ok(
    "event starts as a booking request with forecast",
    evtDoc?.status === "requested" && evtDoc?.bookingStatus === "requested" && typeof evtDoc?.forecast?.predicted === "number",
    `status=${evtDoc?.status} predicted=${evtDoc?.forecast?.predicted}`,
  );
  const registerBeforeAccept = await act(stuCookie, "register", { eventId });
  ok("students cannot register before the organiser accepts", registerBeforeAccept.status === 400 && /confirmed|closed|organiser/i.test(registerBeforeAccept.json?.message || ""), registerBeforeAccept.json?.message);
  const stuDecision = await act(stuCookie, "bookingDecision", { eventId, decision: "accept" });
  ok("student cannot accept a booking", stuDecision.status === 400, stuDecision.json?.message);
  const accept1 = await act(orgCookie, "bookingDecision", { eventId, decision: "accept" });
  ok("organiser accepts booking with approved capacity", accept1.status === 200 && accept1.json?.data?.maxApprovedCapacity === 10, accept1.json?.message);
  const accepted1 = await db.collection("events").findOne({ _id: eventId });
  ok(
    "accepted event stores approved guaranteed/flexible and confirmed status",
    accepted1?.status === "confirmed" && accepted1?.bookingStatus === "accepted" && accepted1?.approvedGuaranteed === 6 && accepted1?.approvedFlexible === 4 && accepted1?.maxApprovedCapacity === 10,
    `approved=${accepted1?.approvedGuaranteed}+${accepted1?.approvedFlexible}`,
  );
  const acceptAgain = await act(orgCookie, "bookingDecision", { eventId, decision: "accept" });
  ok("booking cannot be accepted twice", acceptAgain.status === 400, acceptAgain.json?.message);

  // student visible event
  const stuState = await api("/api/state", { cookie: stuCookie });
  ok("student sees accepted event from MongoDB", stuState.json?.state?.events?.some((e) => e.id === eventId));
  ok("student state hides other students", stuState.json?.state?.students?.length === 1, `students=${stuState.json?.state?.students?.length}`);

  // --- 5. register + check-in + meal choices ---
  const checkInBeforeRegister = await act(stuCookie, "checkIn", { eventId, meal: null, method: "student-app" });
  ok("check-in blocked before registration", checkInBeforeRegister.status === 400, checkInBeforeRegister.json?.message);
  for (const c of [stuCookie, stu2Cookie, stu3Cookie]) {
    const r = await act(c, "register", { eventId });
    if (!r.json?.ok) ok("student register failed", false, r.json?.message);
  }
  const regCount = await db.collection("events").findOne({ _id: eventId });
  ok("three students registered", regCount?.registeredStudentIds?.length === 3, `registered=${regCount?.registeredStudentIds?.length}`);
  const stuIdsState = await api("/api/state", { cookie: stuCookie });
  const stuVisibleEvent = (stuIdsState.json?.state?.events || []).find((e) => e.id === eventId);
  ok(
    "student snapshot exposes only their own event membership ids",
    Array.isArray(stuVisibleEvent?.registeredStudentIds) &&
      stuVisibleEvent.registeredStudentIds.length === 1 &&
      stuVisibleEvent.registeredStudentIds[0] === stuUser._id &&
      (stuVisibleEvent.confirmedStudentIds || []).every((id) => id === stuUser._id),
    `ids=${JSON.stringify(stuVisibleEvent?.registeredStudentIds)}`,
  );
  const orgScoped = await api("/api/state", { cookie: orgCookie });
  const orgStudents = orgScoped.json?.state?.students || [];
  ok(
    "organiser sees only students registered for their events",
    orgStudents.length === 4 && !orgStudents.some((x) => x.id === stu4._id) && orgStudents.every((x) => x.email === "" || x.id === orgUser._id),
    `count=${orgStudents.length}`,
  );

  const ci1 = await act(stuCookie, "checkIn", { eventId, meal: null, method: "student-app" });
  ok("student 1 checks in", ci1.status === 200 && ci1.json?.ok === true, ci1.json?.message);
  const dupCi = await act(stuCookie, "checkIn", { eventId, meal: null, method: "student-app" });
  ok("duplicate check-in blocked", dupCi.status === 400 && /already checked in/i.test(dupCi.json?.message || ""), dupCi.json?.message);
  const meal1 = await act(stuCookie, "chooseMeal", { eventId, meal: "collect" });
  ok("student 1 chooses collect", meal1.status === 200 && meal1.json?.ok === true, meal1.json?.message);
  await act(stu2Cookie, "checkIn", { eventId, meal: null, method: "qr-scan" });
  await act(stu2Cookie, "chooseMeal", { eventId, meal: "collect" });
  await act(stu3Cookie, "checkIn", { eventId, meal: null, method: "manual" });
  await act(stu3Cookie, "chooseMeal", { eventId, meal: "skip" });

  const lunchCount = await db.collection("checkins").countDocuments({ eventId, meal: "collect" });
  ok("two collect and one skip stored", lunchCount === 2, `lunch=${lunchCount}`);
  const ticket1 = await db.collection("tickets").findOne({ eventId, studentId: stuUser._id, source: "event" });
  ok("student 1 event token issued", Boolean(ticket1?.token && ticket1.status === "valid"), ticket1?.token);

  // --- 6. lock, ack, kitchen ---
  // Final quantity is computed server-side: max(guaranteed 6, eligible lunch requests 2) = 6.
  // A client-supplied quantity is ignored.
  const lock = await act(orgCookie, "lock", { eventId, quantity: 7 });
  ok("organiser locks server-computed final quantity", lock.status === 200 && lock.json?.ok === true, lock.json?.message);
  const evtLocked = await db.collection("events").findOne({ _id: eventId });
  ok("locked quantity is max(guaranteed, requests) = 6, not client quantity 7", evtLocked?.status === "locked" && evtLocked?.finalQuantity === 6, `final=${evtLocked?.finalQuantity}`);
  const lockAgain = await act(orgCookie, "lock", { eventId });
  ok("final quantity cannot be locked twice", lockAgain.status === 400, lockAgain.json?.message);
  const studentCheckInAfterLock = await act(stu2Cookie, "chooseMeal", { eventId, meal: "skip" });
  ok("meal change blocked after lock", studentCheckInAfterLock.status === 400 && /locked/i.test(studentCheckInAfterLock.json?.message || ""), studentCheckInAfterLock.json?.message);

  const stuAck = await act(stuCookie, "ack", { eventId, ack: "accepted" });
  ok("student cannot accept the final order", stuAck.status === 400, stuAck.json?.message);
  const ack = await act(orgCookie, "ack", { eventId, ack: "accepted" });
  ok("organiser accepts final order", ack.status === 200 && ack.json?.ok === true, ack.json?.message);
  const kitchen = await act(orgCookie, "kitchen", { eventId, status: "preparing" });
  ok("kitchen status updates", kitchen.status === 200 && kitchen.json?.ok === true, kitchen.json?.message);

  // --- 7. capacity release + surplus claim + redeem ---
  const offer = await act(orgCookie, "createOffer", {
    eventId,
    slots: 3,
    price: 80,
    pickupStart: "13:15",
    pickupEnd: "14:00",
    expiresAt: new Date(Date.now() + 3600000).toISOString(),
    title: "Veg Meal Box · surplus",
    mealType: "Veg",
    description: "Surplus meals",
  });
  const offerId = offer.json?.data?.offerId;
  ok("organiser stages surplus offer", offer.status === 200 && Boolean(offerId), offer.json?.message || offerId);
  const overRelease = await act(orgCookie, "createOffer", {
    eventId,
    slots: 99,
    price: 80,
    pickupStart: "13:15",
    pickupEnd: "14:00",
    expiresAt: new Date(Date.now() + 3600000).toISOString(),
  });
  ok("over-release is blocked", overRelease.status === 400 && /available/i.test(overRelease.json?.message || ""), overRelease.json?.message);

  const claimBeforeLive = await act(stuCookie, "claimOffer", { offerId });
  ok("pending offer cannot be reserved", claimBeforeLive.status === 400, claimBeforeLive.json?.message);
  const live = await act(orgCookie, "offerStatus", { offerId, status: "live" });
  ok("organiser publishes offer", live.status === 200 && live.json?.ok === true, live.json?.message);

  // A student independently reserves a slot. No ticket is issued until the sandbox payment succeeds.
  const claim = await act(stu2Cookie, "claimOffer", { offerId });
  const orderId1 = claim.json?.data?.orderId;
  ok("student reserves a surplus slot", claim.status === 200 && Boolean(orderId1) && claim.json?.data?.amount === 80, claim.json?.message);
  ok("reservation does not issue a meal token before payment", !claim.json?.data?.token);
  const reservedOrder1 = await db.collection("orders").findOne({ _id: orderId1 });
  ok("reserved order is pending payment", reservedOrder1?.status === "pending" && !reservedOrder1?.paidAt, `status=${reservedOrder1?.status}`);
  const offersLeft = await db.collection("offers").findOne({ _id: offerId });
  ok("offer slot reserved atomically", offersLeft?.slotsRemaining === 2, `left=${offersLeft?.slotsRemaining}`);
  const noTicketYet = await db.collection("tickets").findOne({ eventId, studentId: stu2._id, source: "offer" });
  ok("no ticket exists for an unpaid order", !noTicketYet);

  const claimDup = await act(stu2Cookie, "claimOffer", { offerId });
  ok("same student cannot reserve twice while pending", claimDup.status === 400, claimDup.json?.message);
  const claimByOrg = await act(orgCookie, "claimOffer", { offerId });
  ok("organiser cannot buy a student meal", claimByOrg.status === 400 && /students/i.test(claimByOrg.json?.message || ""), claimByOrg.json?.message);
  const payOther = await act(stu3Cookie, "payOrder", { orderId: orderId1, outcome: "success" });
  ok("another student cannot pay someone else's order", payOther.status === 400 && /another student/i.test(payOther.json?.message || ""), payOther.json?.message);

  // Campus-eligible students do not need an event registration to buy a surplus offer.
  // A failed payment must release the reserved slot safely and record no paid order.
  const claimFail = await act(stu4Cookie, "claimOffer", { offerId });
  const orderIdFail = claimFail.json?.data?.orderId;
  ok("unregistered campus student can reserve a surplus offer", claimFail.status === 200 && Boolean(orderIdFail), claimFail.json?.message);
  const beforeFail = await db.collection("offers").findOne({ _id: offerId });
  ok("second reservation takes the slot", beforeFail?.slotsRemaining === 1, `left=${beforeFail?.slotsRemaining}`);
  const payFail = await act(stu4Cookie, "payOrder", { orderId: orderIdFail, outcome: "fail" });
  ok("failed student payment is rejected", payFail.status === 400 && /failed|released/i.test(payFail.json?.message || ""), payFail.json?.message);
  const afterFail = await db.collection("offers").findOne({ _id: offerId });
  ok("failed payment releases the inventory slot", afterFail?.slotsRemaining === 2, `left=${afterFail?.slotsRemaining}`);
  const failedOrder = await db.collection("orders").findOne({ _id: orderIdFail });
  const failTicket = await db.collection("tickets").findOne({ eventId, studentId: stu4._id, source: "offer" });
  ok("failed payment leaves a cancelled order and no ticket", failedOrder?.status === "cancelled" && !failedOrder?.paidAt && !failTicket, `status=${failedOrder?.status}`);

  const payOk = await act(stu2Cookie, "payOrder", { orderId: orderId1, outcome: "success" });
  const claimToken = payOk.json?.data?.token;
  const payRef = payOk.json?.data?.reference;
  ok("student payment succeeds and issues a token", payOk.status === 200 && /^FF-/.test(claimToken || "") && /^STU-/.test(payRef || ""), payOk.json?.message);
  const paidOrder1 = await db.collection("orders").findOne({ _id: orderId1 });
  ok("paid order stores payment reference and paid time", paidOrder1?.status === "paid" && paidOrder1?.paymentReference === payRef && Boolean(paidOrder1?.paidAt), `status=${paidOrder1?.status}`);
  const payDuplicate = await act(stu2Cookie, "payOrder", { orderId: orderId1, outcome: "success" });
  ok("student order cannot be paid twice", payDuplicate.status === 400, payDuplicate.json?.message);
  const offersAfterPay = await db.collection("offers").findOne({ _id: offerId });
  ok("paid order does not decrement the slot again", offersAfterPay?.slotsRemaining === 2, `left=${offersAfterPay?.slotsRemaining}`);

  // Concurrency / overselling: 5 students race for the remaining 2 slots.
  const raceUsers = [];
  for (let i = 0; i < 5; i++) {
    const id = `user-race-${i}`;
    raceUsers.push({
      _id: id,
      googleId: `g-race-${i}`,
      email: `race${i}@example.com`,
      name: `Race Student ${i}`,
      roles: ["student"],
      activeRole: "student",
      profile: { rollNo: `RACE-${i}`, department: "B.Tech CSE", year: "2nd year", campus: "Chitkara University, Punjab" },
      restaurantId: null,
      createdAt: now,
    });
  }
  await db.collection("users").insertMany(raceUsers);
  const raceCookies = await Promise.all(raceUsers.map((u) => cookieFor(u._id)));
  const raceResults = await Promise.all(raceCookies.map((cookie) => act(cookie, "claimOffer", { offerId })));
  const raceWins = raceResults.filter((r) => r.status === 200 && r.json?.data?.orderId);
  ok("simultaneous reservations never oversell", raceWins.length === 2, `wins=${raceWins.length} of ${raceResults.length}`);
  const orderAfterRace = await db.collection("offers").findOne({ _id: offerId });
  ok("offer is sold out with zero remaining and never negative", orderAfterRace?.slotsRemaining === 0 && orderAfterRace?.status === "sold-out", `left=${orderAfterRace?.slotsRemaining} status=${orderAfterRace?.status}`);
  const racePays = await Promise.all(
    raceWins.map((win) => {
      const idx = raceResults.findIndex((r) => r === win);
      return act(raceCookies[idx], "payOrder", { orderId: win.json.data.orderId, outcome: "success" });
    }),
  );
  ok("race winners can pay their reserved orders", racePays.every((p) => p.status === 200 && p.json?.ok === true), racePays.map((p) => p.json?.message).join(" | "));
  const paidStudentOrders = await db.collection("orders").find({ offerId, status: "paid" }).toArray();
  ok("three paid student orders exist for the offer", paidStudentOrders.length === 3, `paid=${paidStudentOrders.length}`);
  const raceResell = await act(stu3Cookie, "claimOffer", { offerId });
  ok("sold-out offer rejects further reservations", raceResell.status === 400, raceResell.json?.message);

  const redeem = await act(orgCookie, "redeem", { token: claimToken });
  ok("organiser redeems student order token", redeem.status === 200 && redeem.json?.ok === true, redeem.json?.message);
  const collectedOrder = await db.collection("orders").findOne({ _id: orderId1 });
  ok("redeeming marks the student order collected", collectedOrder?.status === "collected", `status=${collectedOrder?.status}`);
  const redeemDup = await act(orgCookie, "redeem", { token: claimToken });
  ok("duplicate redemption blocked", redeemDup.status === 400 && /duplicate|already/i.test(redeemDup.json?.message || ""), redeemDup.json?.message);
  const redeemEventToken = await act(orgCookie, "redeem", { token: ticket1?.token });
  ok("event meal token redeems once", redeemEventToken.status === 200, redeemEventToken.json?.message);
  const redeemEventTokenAgain = await act(orgCookie, "redeem", { token: ticket1?.token });
  ok("event meal token cannot redeem twice", redeemEventTokenAgain.status === 400, redeemEventTokenAgain.json?.message);

  // --- 8. payments: offline is recorded and confirmed by the organiser; online is a sandbox checkout ---
  const payOff = await act(orgCookie, "payOffline", { eventId });
  ok("organiser records offline payment", payOff.status === 200 && payOff.json?.ok === true, payOff.json?.message);
  const pays = await db.collection("payments").find({ eventId }).toArray();
  ok("offline payment is pending until confirmed", pays.length === 1 && pays[0].method === "offline" && pays[0].status === "pending", `status=${pays[0]?.status}`);
  ok("offline payment amount is event meals only: 6*100 + 200 = 800 (student purchases excluded)", pays[0]?.amount === 800, `amount=${pays[0]?.amount}`);
  const stuConfirm = await act(stuCookie, "confirmOffline", { paymentId: pays[0]._id });
  ok("student cannot confirm an offline payment", stuConfirm.status === 400, stuConfirm.json?.message);
  const payAgainPending = await act(orgCookie, "payOffline", { eventId });
  ok("second payment is blocked while one is pending", payAgainPending.status === 400 && /already|waiting/i.test(payAgainPending.json?.message || ""), payAgainPending.json?.message);
  const orgStateUnpaid = await api("/api/state", { cookie: orgCookie });
  ok("pending offline payment is not counted as paid", (orgStateUnpaid.json?.state?.payments || []).every((p) => p.status === "pending"));
  const confirmOff = await act(orgCookie, "confirmOffline", { paymentId: pays[0]._id });
  ok("organiser confirms receipt of offline payment", confirmOff.status === 200 && confirmOff.json?.ok === true, confirmOff.json?.message);
  const paysAfter = await db.collection("payments").find({ eventId }).toArray();
  ok("offline payment becomes confirmed with confirmer recorded", paysAfter[0]?.status === "confirmed" && Boolean(paysAfter[0]?.confirmedBy), `status=${paysAfter[0]?.status}`);
  const confirmTwice = await act(orgCookie, "confirmOffline", { paymentId: pays[0]._id });
  ok("offline payment cannot be confirmed twice", confirmTwice.status === 400, confirmTwice.json?.message);
  const payAgain = await act(orgCookie, "payOffline", { eventId });
  ok("second offline payment is blocked when settled", payAgain.status === 400 && /already paid/i.test(payAgain.json?.message || ""), payAgain.json?.message);

  // second event: signed gate pass + simulated online checkout
  const create2 = await act(orgCookie, "createEvent", {
    name: "Online Payment Check",
    category: "Workshop",
    campus: "Chitkara University, Punjab",
    date: new Date(Date.now() + 86400000).toISOString().slice(0, 10),
    startTime: "09:00",
    endTime: "17:00",
    checkInTime: "11:00",
    lockDeadline: "12:00",
    collectionTime: "13:00",
    expectedRegistrations: 2,
    confirmedAttendees: 2,
    guaranteedMeals: 2,
    flexibleCapacity: 0,
    mealName: "Paneer Wrap",
    mealType: "Veg",
    mealPrice: 100,
    reservationFee: 50,
    restaurantId,
    menuItems: [{ name: "Paneer Wrap", type: "Veg" }],
  });
  const event2 = create2.json?.data?.eventId;
  ok("second event created", create2.status === 200 && Boolean(event2), create2.json?.message || event2);
  const accept2 = await act(orgCookie, "bookingDecision", { eventId: event2, decision: "accept" });
  ok("organiser accepts second booking", accept2.status === 200 && accept2.json?.ok === true, accept2.json?.message);
  const passBefore = await api("/api/state", { cookie: stu3Cookie });
  ok("no gate pass before registration", !passBefore.json?.state?.meta?.passes?.[event2]);
  const reg2 = await act(stu3Cookie, "register", { eventId: event2 });
  ok("student registers for second event", reg2.status === 200 && reg2.json?.ok === true, reg2.json?.message);
  const stu3State = await api("/api/state", { cookie: stu3Cookie });
  const passToken = stu3State.json?.state?.meta?.passes?.[event2] || "";
  ok("student gets a signed gate pass", passToken.split(".").length === 2, passToken.slice(0, 50));
  const forged = await act(orgCookie, "checkIn", { eventId: event2, studentId: stu3._id, meal: null, method: "qr-scan", pass: "forged.signature" });
  ok("organiser QR check-in rejects a forged pass", forged.status === 400 && /pass/i.test(forged.json?.message || ""), forged.json?.message);
  const noPass = await act(orgCookie, "checkIn", { eventId: event2, studentId: stu3._id, meal: null, method: "qr-scan" });
  ok("organiser QR check-in rejects a missing pass", noPass.status === 400, noPass.json?.message);
  const qrCheckIn = await act(orgCookie, "checkIn", { eventId: event2, studentId: stu3._id, meal: null, method: "qr-scan", pass: passToken });
  ok("organiser QR check-in accepts the signed pass", qrCheckIn.status === 200 && qrCheckIn.json?.ok === true, qrCheckIn.json?.message);
  const meal2 = await act(stu3Cookie, "chooseMeal", { eventId: event2, meal: "collect" });
  ok("student chooses lunch on second event", meal2.status === 200 && meal2.json?.ok === true, meal2.json?.message);
  const lock2 = await act(orgCookie, "lock", { eventId: event2, quantity: 2 });
  ok("second event locks quantity 2", lock2.status === 200 && lock2.json?.ok === true, lock2.json?.message);
  const ack2 = await act(orgCookie, "ack", { eventId: event2, ack: "accepted" });
  ok("organiser accepts second event", ack2.status === 200 && ack2.json?.ok === true, ack2.json?.message);

  const tokensVisible = await api("/api/state", { cookie: orgCookie });
  const validForOrg = (tokensVisible.json?.state?.tickets || []).filter((t) => t.eventId === event2 && t.status === "valid");
  ok("valid meal tokens are masked for the organiser", validForOrg.length === 1 && validForOrg[0].token === "FF-••••••", `token=${validForOrg[0]?.token}`);
  const ownState = await api("/api/state", { cookie: stu3Cookie });
  const ownToken = (ownState.json?.state?.tickets || []).find((t) => t.eventId === event2);
  ok("student still sees their own real token", /^FF-[A-Z0-9]{8}$/.test(ownToken?.token || ""), `token=${ownToken?.token}`);

  const intentAsStudent = await api("/api/payment/online/intent", { cookie: stuCookie, method: "POST", body: { eventId: event2 } });
  ok("only the organiser can open a payment session", intentAsStudent.status === 400 && /organiser/i.test(intentAsStudent.json?.message || ""), intentAsStudent.json?.message);
  const intentRes = await api("/api/payment/online/intent", { cookie: orgCookie, method: "POST", body: { eventId: event2 } });
  const intentId = intentRes.json?.intent?.intentId;
  ok("sandbox checkout session opens with the server bill", intentRes.status === 200 && /^pay_/.test(intentId || "") && intentRes.json?.intent?.amount === 250, `intent=${intentId} amount=${intentRes.json?.intent?.amount}`);
  const confirmAsStudent = await api("/api/payment/online/confirm", { cookie: stuCookie, method: "POST", body: { intentId } });
  ok("only the organiser can confirm the online payment", confirmAsStudent.status === 400 && /organiser/i.test(confirmAsStudent.json?.message || ""), confirmAsStudent.json?.message);
  const confirmOnline = await api("/api/payment/online/confirm", { cookie: orgCookie, method: "POST", body: { intentId } });
  ok("online payment confirms with the sandbox checkout", confirmOnline.status === 200 && confirmOnline.json?.ok === true, confirmOnline.json?.message);
  const onlinePay = await db.collection("payments").findOne({ reference: intentId });
  ok("online payment stored as confirmed with its reference", onlinePay?.status === "confirmed" && onlinePay?.method === "online" && onlinePay?.amount === 250, `amount=${onlinePay?.amount} status=${onlinePay?.status}`);
  const replayOnline = await api("/api/payment/online/confirm", { cookie: orgCookie, method: "POST", body: { intentId } });
  ok("online payment cannot be confirmed twice", replayOnline.status === 400, replayOnline.json?.message);
  const payAgain2 = await act(orgCookie, "payOffline", { eventId: event2 });
  ok("online settled bill blocks offline payment", payAgain2.status === 400 && /already paid/i.test(payAgain2.json?.message || ""), payAgain2.json?.message);

  // shortfall beyond approved capacity needs an explicit organiser decision and is never silently exceeded
  const create3 = await act(orgCookie, "createEvent", {
    name: "Shortfall Decision Test",
    category: "Seminar",
    campus: "Chitkara University, Punjab",
    date: new Date(Date.now() + 86400000).toISOString().slice(0, 10),
    startTime: "09:00",
    endTime: "17:00",
    checkInTime: "11:00",
    lockDeadline: "12:00",
    collectionTime: "13:00",
    expectedRegistrations: 5,
    confirmedAttendees: 5,
    guaranteedMeals: 1,
    flexibleCapacity: 0,
    mealName: "Snack Box",
    mealType: "Veg",
    mealPrice: 100,
    reservationFee: 0,
    restaurantId,
    menuItems: [{ name: "Snack Box", type: "Veg" }],
  });
  const event3 = create3.json?.data?.eventId;
  ok("shortfall test event created", create3.status === 200 && Boolean(event3), create3.json?.message || event3);
  await act(orgCookie, "bookingDecision", { eventId: event3, decision: "accept" });
  await act(stuCookie, "register", { eventId: event3 });
  await act(stu2Cookie, "register", { eventId: event3 });
  await act(stuCookie, "checkIn", { eventId: event3, meal: null, method: "student-app" });
  await act(stuCookie, "chooseMeal", { eventId: event3, meal: "collect" });
  await act(stu2Cookie, "checkIn", { eventId: event3, meal: null, method: "student-app" });
  await act(stu2Cookie, "chooseMeal", { eventId: event3, meal: "collect" });
  const lockShort = await act(orgCookie, "lock", { eventId: event3 });
  ok("lock refuses to silently exceed approved capacity", lockShort.status === 400 && /exceeds|shortfall/i.test(lockShort.json?.message || ""), lockShort.json?.message);
  const lockShortConfirm = await act(orgCookie, "lock", { eventId: event3, acceptShortfall: true });
  const shortEventDoc = await db.collection("events").findOne({ _id: event3 });
  ok(
    "explicit shortfall confirmation caps final quantity at approved capacity",
    lockShortConfirm.status === 200 && shortEventDoc?.finalQuantity === 1 && shortEventDoc?.shortfall === 1,
    `final=${shortEventDoc?.finalQuantity} shortfall=${shortEventDoc?.shortfall}`,
  );

  // old gateway route is gone, oversized bodies are blocked
  const oldRoute = await api("/api/payment/razorpay/order", { cookie: orgCookie, method: "POST", body: { eventId } });
  ok("old razorpay route is removed", oldRoute.status === 404, `status=${oldRoute.status}`);
  const oversized = await api("/api/action", { cookie: orgCookie, method: "POST", body: { type: "lock", payload: { pad: "x".repeat(70000) } } });
  ok("oversized request body is rejected", oversized.status === 413, `status=${oversized.status}`);
  const crossOrigin = await fetch(BASE + "/api/action", {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: "https://evil.example", Cookie: orgCookie },
    body: JSON.stringify({ type: "lock", payload: {} }),
  });
  const crossOriginJson = await crossOrigin.json().catch(() => ({}));
  ok("cross-origin write request is blocked", crossOrigin.status === 403 && /cross-origin/i.test(crossOriginJson?.message || ""), `status=${crossOrigin.status}`);
  for (const path of ["/api/auth/logout", "/api/swiggy/disconnect"]) {
    const res = await fetch(BASE + path, { method: "POST", headers: { Origin: "https://evil.example", Cookie: orgCookie } });
    ok(`cross-origin POST blocked: ${path}`, res.status === 403, `status=${res.status}`);
  }
  const stillSignedIn = await api("/api/state", { cookie: orgCookie });
  ok("blocked cross-origin logout keeps the session", stillSignedIn.status === 200, `status=${stillSignedIn.status}`);
  const removedInviteAction = await act(orgCookie, "createInvite", { role: "organiser" });
  ok("removed createInvite action is rejected", removedInviteAction.status === 400, removedInviteAction.json?.message);

  // --- 9. scoped snapshots + pages SSR ---
  const lurker = { _id: "user-lurker", googleId: "g-lurker", email: "lurker@example.com", name: "Lurker Student", roles: ["student"], activeRole: "student", profile: { rollNo: "LURK-1", department: "BBA", year: "1st year", campus: "Chitkara University, Punjab" }, restaurantId: null, createdAt: now };
  await db.collection("users").insertOne(lurker);
  const fullState = await api("/api/state", { cookie: orgCookie });
  const fullOrders = fullState.json?.state?.orders || [];
  ok(
    "organiser snapshot includes only orders for their own events and payments",
    fullOrders.length >= 4 && fullOrders.every((o) => o.eventId === eventId || o.eventId === event2) && fullState.json?.state?.payments?.length === 2,
    `orders=${fullOrders.length} payments=${fullState.json?.state?.payments?.length}`,
  );
  ok("organiser snapshot includes separate student purchases", fullOrders.some((o) => o.status === "paid" || o.status === "collected"), `orders=${fullOrders.length}`);
  ok("organiser sees only their own kitchen", fullState.json?.state?.restaurants?.length === 1);
  const orgVisibleStudents = fullState.json?.state?.students || [];
  ok(
    "organiser sees only students who participated in their events",
    orgVisibleStudents.length >= 4 && !orgVisibleStudents.some((x) => x.id === lurker._id) && orgVisibleStudents.every((x) => x.email === "" || x.id === orgUser._id),
    `count=${orgVisibleStudents.length}`,
  );
  const org2State = await api("/api/state", { cookie: org2Cookie });
  ok(
    "second organiser sees no events, orders, or kitchens from the first organiser",
    (org2State.json?.state?.events || []).length === 0 && (org2State.json?.state?.orders || []).length === 0 && (org2State.json?.state?.restaurants || []).length === 0,
    `events=${(org2State.json?.state?.events || []).length} orders=${(org2State.json?.state?.orders || []).length}`,
  );
  for (const [label, path, cookie] of [
    ["organiser", "/organiser", orgCookie],
    ["organiser events", "/organiser/events", orgCookie],
    ["organiser event detail", `/organiser/events/${eventId}`, orgCookie],
    ["organiser analytics", "/organiser/analytics", orgCookie],
    ["organiser settings", "/organiser/settings", orgCookie],
    ["organiser check-in", "/organiser/check-in", orgCookie],
    ["student home", "/student", stuCookie],
    ["student offers", "/student/offers", stuCookie],
    ["student orders", "/student/orders", stuCookie],
    ["organiser bookings", "/organiser/bookings", orgCookie],
    ["organiser kitchen", "/organiser/kitchen", orgCookie],
    ["organiser capacity", "/organiser/capacity", orgCookie],
    ["organiser pickups", "/organiser/pickups", orgCookie],
    ["organiser earnings", "/organiser/earnings", orgCookie],
    ["organiser swiggy", "/organiser/swiggy", orgCookie],
  ]) {
    const pageRes = await api(path, { cookie });
    ok(`real page loads: ${label}`, pageRes.status === 200, `status=${pageRes.status}`);
  }

  // --- 10. Swiggy routes wired (no token stored yet -> clean error) ---
  const swiggySearch = await api("/api/swiggy/search", { cookie: orgCookie, method: "POST", body: { query: "thali" } });
  ok("swiggy search requires a connected account", swiggySearch.status === 400 && /not connected/i.test(swiggySearch.json?.message || ""), swiggySearch.json?.message);
  const swiggyTools = await api("/api/swiggy/tools", { cookie: orgCookie });
  ok("swiggy tools requires a connected account", swiggyTools.status === 400 && /not connected/i.test(swiggyTools.json?.message || ""), swiggyTools.json?.message);
  const swiggyToolsStu = await api("/api/swiggy/tools", { cookie: stuCookie });
  ok("student cannot inspect swiggy tools", swiggyToolsStu.status === 403, `status=${swiggyToolsStu.status}`);
  const swiggySearchStu = await api("/api/swiggy/search", { cookie: stuCookie, method: "POST", body: { query: "thali" } });
  ok("student cannot call swiggy search", swiggySearchStu.status === 403, `status=${swiggySearchStu.status}`);
  const swiggyConnectStu = await api("/api/swiggy/connect", { cookie: stuCookie });
  ok("student cannot start swiggy connect", swiggyConnectStu.status === 307 && (swiggyConnectStu.headers.get("location") || "").includes("swiggy_error="), `loc=${(swiggyConnectStu.headers.get("location") || "").slice(0, 80)}`);
  const swiggyConnect = await api("/api/swiggy/connect", { cookie: orgCookie });
  const loc = swiggyConnect.headers.get("location") || "";
  ok("swiggy connect starts OAuth PKCE redirect", swiggyConnect.status === 307 && loc.startsWith("https://mcp.swiggy.com/auth/authorize"), `status=${swiggyConnect.status} loc=${loc.slice(0, 90)}`);
  ok("swiggy authorize URL has PKCE challenge and state", loc.includes("code_challenge=") && loc.includes("code_challenge_method=S256") && loc.includes("state=") && loc.includes("client_id="));

  // New ordering endpoints: all require an organiser with a connected Swiggy account.
  const swiggyNewGuards = [
    ["addresses", "GET", "/api/swiggy/addresses", undefined],
    ["menu search", "POST", "/api/swiggy/menu", { query: "thali", addressId: "x" }],
    ["cart", "POST", "/api/swiggy/cart", { action: "fetch" }],
    ["coupons", "POST", "/api/swiggy/coupons", { action: "fetch" }],
    ["payment options", "POST", "/api/swiggy/payment-options", {}],
    ["place order", "POST", "/api/swiggy/order", { action: "place", confirm: true, cart: { items: [] } }],
    ["order history", "GET", "/api/swiggy/order", undefined],
  ];
  for (const [label, method, path, body] of swiggyNewGuards) {
    const res = await api(path, { cookie: orgCookie, method, body });
    ok(`swiggy ${label} requires a connected account`, res.status === 400 && /not connected/i.test(res.json?.message || ""), `status=${res.status} msg=${res.json?.message}`);
    const stuRes = await api(path, { cookie: stuCookie, method, body });
    ok(`student blocked from swiggy ${label}`, stuRes.status === 403, `status=${stuRes.status}`);
  }
  const orderPlaceNoConfirm = await api("/api/swiggy/order", { cookie: orgCookie, method: "POST", body: { action: "place", cart: { items: [] } } });
  ok("swiggy place order requires explicit confirmation", orderPlaceNoConfirm.status === 400 && /confirm|connected/i.test(orderPlaceNoConfirm.json?.message || ""), orderPlaceNoConfirm.json?.message);

  // --- 11. browser rendering pass (client errors, mobile overflow, screenshots) ---
  const { chromium } = await import("playwright");
  let browser;
  try {
    browser = await chromium.launch({ channel: "chrome", headless: true });
  } catch {
    // Fall back to Playwright's bundled Chromium when Chrome is not installed.
    browser = await chromium.launch({ headless: true });
  }
  const browserErrors = [];
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  const bpage = await ctx.newPage();
  bpage.on("console", (m) => {
    if (m.type() === "error") browserErrors.push(m.text());
  });
  bpage.on("pageerror", (e) => browserErrors.push("pageerror: " + e.message));
  await bpage.goto(BASE + "/", { waitUntil: "networkidle" });
  const landingText = (await bpage.locator("body").innerText()).trim();
  ok("browser renders landing", landingText.length > 400, `len=${landingText.length}`);
  for (let y = 0; y < 9000; y += 500) {
    await bpage.evaluate((v) => window.scrollTo(0, v), y);
    await bpage.waitForTimeout(140);
  }
  await bpage.waitForTimeout(900);
  await bpage.evaluate(() => window.scrollTo(0, 0));
  await bpage.waitForTimeout(500);
  await bpage.screenshot({ path: "screenshots/real-landing.png", fullPage: true });
  await bpage.goto(BASE + "/login", { waitUntil: "networkidle" });
  await bpage.waitForTimeout(300);
  await bpage.screenshot({ path: "screenshots/real-login.png" });
  const roles = [
    ["organiser", orgCookie, ["/organiser", "/organiser/events", `/organiser/events/${eventId}`, "/organiser/analytics", "/organiser/check-in", "/organiser/bookings", "/organiser/kitchen", "/organiser/capacity", "/organiser/pickups", "/organiser/earnings", "/organiser/swiggy", "/organiser/settings"]],
    ["student", stuCookie, ["/student", "/student/offers", "/student/orders", `/student/ticket/${ticket1?.id}`]],
  ];
  for (const [role, cookie, paths] of roles) {
    await ctx.addCookies([{ name: "ff_session", value: cookie.slice("ff_session=".length), domain: "localhost", path: "/" }]);
    for (const path of paths) {
      await bpage.goto(BASE + path, { waitUntil: "networkidle" });
      await bpage.waitForTimeout(300);
      const text = (await bpage.locator("body").innerText()).trim();
      ok(`browser renders ${path}`, text.length > 80, `len=${text.length}`);
    }
    if (role === "organiser") {
      await bpage.goto(BASE + "/organiser", { waitUntil: "networkidle" });
      await bpage.screenshot({ path: "screenshots/real-organiser.png", fullPage: true });
      await bpage.goto(BASE + `/organiser/events/${eventId}`, { waitUntil: "networkidle" });
      await bpage.screenshot({ path: "screenshots/real-organiser-event.png", fullPage: true });
    }
    if (role === "student") {
      await bpage.goto(BASE + "/student", { waitUntil: "networkidle" });
      await bpage.screenshot({ path: "screenshots/real-student.png", fullPage: true });
    }
    if (role === "organiser") {
      await bpage.goto(BASE + "/organiser/capacity", { waitUntil: "networkidle" });
      await bpage.screenshot({ path: "screenshots/real-organiser-capacity.png", fullPage: true });
      await bpage.goto(BASE + "/organiser/swiggy", { waitUntil: "networkidle" });
      await bpage.screenshot({ path: "screenshots/real-swiggy.png", fullPage: true });
    }
  }
  await bpage.setViewportSize({ width: 390, height: 844 });
  for (const [, cookie, paths] of roles) {
    await ctx.addCookies([{ name: "ff_session", value: cookie.slice("ff_session=".length), domain: "localhost", path: "/" }]);
    for (const path of paths) {
      await bpage.goto(BASE + path, { waitUntil: "networkidle" });
      await bpage.waitForTimeout(200);
      const overflow = await bpage.evaluate(() => Math.max(0, document.documentElement.scrollWidth - window.innerWidth));
      ok(`no mobile overflow: ${path}`, overflow <= 1, `overflow=${overflow}`);
      const bottomNav = await bpage.locator('nav[aria-label="Primary navigation"]').isVisible();
      const hamburgerCount = await bpage.locator('button[aria-label="Open menu"]').count();
      ok(`mobile app navigation without hamburger: ${path}`, bottomNav && hamburgerCount === 0, `nav=${bottomNav} hamburger=${hamburgerCount}`);
    }
  }
  await ctx.addCookies([{ name: "ff_session", value: orgCookie.slice("ff_session=".length), domain: "localhost", path: "/" }]);
  await bpage.goto(BASE + "/organiser", { waitUntil: "networkidle" });
  await bpage.waitForTimeout(200);
  await bpage.screenshot({ path: "screenshots/mobile-organiser.png", fullPage: true });
  await bpage.locator('button[aria-label="More pages"]').click();
  await bpage.waitForTimeout(200);
  const moreDialog = await bpage.locator('[role="dialog"][aria-label="More pages"]').isVisible();
  const moreHasSwiggy = (await bpage.locator('[role="dialog"][aria-label="More pages"] a[href="/organiser/swiggy"]').count()) === 1;
  ok("organiser More sheet opens with extra pages", moreDialog && moreHasSwiggy, `dialog=${moreDialog} swiggy=${moreHasSwiggy}`);
  await bpage.screenshot({ path: "screenshots/mobile-organiser-more.png" });
  await bpage.locator('button[aria-label="Close menu"]').click();
  await bpage.goto(BASE + "/organiser/swiggy", { waitUntil: "networkidle" });
  await bpage.waitForTimeout(250);
  await bpage.screenshot({ path: "screenshots/mobile-swiggy.png", fullPage: true });
  await ctx.addCookies([{ name: "ff_session", value: stuCookie.slice("ff_session=".length), domain: "localhost", path: "/" }]);
  await bpage.goto(BASE + "/student", { waitUntil: "networkidle" });
  await bpage.waitForTimeout(250);
  await bpage.screenshot({ path: "screenshots/mobile-student.png", fullPage: true });
  await bpage.goto(BASE + "/student/offers", { waitUntil: "networkidle" });
  await bpage.waitForTimeout(250);
  await bpage.screenshot({ path: "screenshots/mobile-offers.png", fullPage: true });
  await ctx.addCookies([{ name: "ff_session", value: orgCookie.slice("ff_session=".length), domain: "localhost", path: "/" }]);
  await bpage.goto(BASE + `/organiser/events/${eventId}`, { waitUntil: "networkidle" });
  await bpage.waitForTimeout(250);
  await bpage.screenshot({ path: "screenshots/mobile-event.png", fullPage: true });
  await ctx.clearCookies();
  await bpage.goto(BASE + "/", { waitUntil: "networkidle" });
  await bpage.waitForTimeout(250);
  for (let y = 0; y < 7500; y += 420) {
    await bpage.evaluate((v) => window.scrollTo(0, v), y);
    await bpage.waitForTimeout(110);
  }
  await bpage.waitForTimeout(500);
  await bpage.evaluate(() => window.scrollTo(0, 0));
  await bpage.waitForTimeout(300);
  const mobileLandingText = (await bpage.locator("body").innerText()).trim();
  const mobileLandingFlat = mobileLandingText.toLowerCase().replace(/\s+/g, " ");
  ok(
    "mobile landing reveals all sections after scrolling",
    mobileLandingFlat.includes("four steps") && mobileLandingFlat.includes("connected to") && mobileLandingFlat.includes("ready for your"),
    `len=${mobileLandingText.length}`,
  );
  await bpage.screenshot({ path: "screenshots/mobile-landing.png", fullPage: true });
  await bpage.goto(BASE + "/login", { waitUntil: "networkidle" });
  await bpage.waitForTimeout(250);
  await bpage.screenshot({ path: "screenshots/mobile-login.png", fullPage: true });
  await ctx.clearCookies();
  for (const path of ["/", "/login"]) {
    await bpage.goto(BASE + path, { waitUntil: "networkidle" });
    await bpage.waitForTimeout(250);
    const overflow = await bpage.evaluate(() => Math.max(0, document.documentElement.scrollWidth - window.innerWidth));
    ok(`no mobile overflow: ${path}`, overflow <= 1, `overflow=${overflow}`);
  }
  ok("no browser console or page errors on real pages", browserErrors.length === 0, browserErrors.slice(0, 3).join(" | "));
  await browser.close();

  console.log(`\n${results.filter((r) => r.pass).length}/${results.length} real checks passed`);
  if (failed) {
    console.log("\nServer log tail:\n" + serverLog.slice(-1500));
    process.exitCode = 1;
  }
} catch (err) {
  console.error("real-smoke error:", err);
  console.error("Server log tail:\n" + serverLog.slice(-2000));
  process.exitCode = 1;
} finally {
  server.kill();
  await client.close();
  await mongod.stop();
}
