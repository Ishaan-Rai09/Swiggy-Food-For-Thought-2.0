import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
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
    SETUP_CODE: "test-setup-code",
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
  const demo = await api("/demo");
  ok("demo landing still loads at /demo", demo.status === 200);
  const loginPage = await api("/login");
  ok("login page explains missing config", loginPage.status === 200);

  // --- 2. onboarding: first restaurant and organiser need no invite, student open ---
  const restUser = { _id: "user-rest-1", googleId: "g-rest-1", email: "kitchen@example.com", name: "Kitchen Owner", roles: [], activeRole: null, profile: {}, restaurantId: null, createdAt: now };
  const orgUser = { _id: "user-org-1", googleId: "g-org-1", email: "organiser@example.com", name: "Org One", roles: [], activeRole: null, profile: {}, restaurantId: null, createdAt: now };
  const stuUser = { _id: "user-stu-1", googleId: "g-stu-1", email: "student1@example.com", name: "Aarav Student", roles: [], activeRole: null, profile: {}, restaurantId: null, createdAt: now };
  const stu2 = { _id: "user-stu-2", googleId: "g-stu-2", email: "student2@example.com", name: "Meera Student", roles: [], activeRole: null, profile: {}, restaurantId: null, createdAt: now };
  const stu3 = { _id: "user-stu-3", googleId: "g-stu-3", email: "student3@example.com", name: "Rohan Student", roles: [], activeRole: null, profile: {}, restaurantId: null, createdAt: now };
  await db.collection("users").insertMany([restUser, orgUser, stuUser, stu2, stu3]);

  const restCookie = await cookieFor(restUser._id);
  const orgCookie = await cookieFor(orgUser._id);
  const stuCookie = await cookieFor(stuUser._id);
  const stu2Cookie = await cookieFor(stu2._id);
  const stu3Cookie = await cookieFor(stu3._id);

  const restProfile = { restaurantName: "Campus Kitchen Co.", area: "Gate 2", cuisine: "North Indian", phone: "9999999999" };
  const onbRestNoCode = await api("/api/onboarding", {
    cookie: restCookie,
    method: "POST",
    body: { role: "restaurant", profile: restProfile },
  });
  ok("first partner cannot onboard without setup code", onbRestNoCode.status === 400 && /setup code/i.test(onbRestNoCode.json?.message || ""), onbRestNoCode.json?.message);
  const onbRestBadCode = await api("/api/onboarding", {
    cookie: restCookie,
    method: "POST",
    body: { role: "restaurant", setupCode: "wrong-code", profile: restProfile },
  });
  ok("first partner is blocked with a wrong setup code", onbRestBadCode.status === 400 && /setup code/i.test(onbRestBadCode.json?.message || ""), onbRestBadCode.json?.message);
  const onbRest = await api("/api/onboarding", {
    cookie: restCookie,
    method: "POST",
    body: { role: "restaurant", setupCode: "test-setup-code", profile: restProfile },
  });
  ok("first partner onboarding succeeds with setup code", onbRest.status === 200 && onbRest.json?.ok === true, onbRest.json?.message);
  const restDoc = await db.collection("users").findOne({ _id: restUser._id });
  const restaurantId = restDoc?.restaurantId;
  const restaurantDoc = restaurantId ? await db.collection("restaurants").findOne({ _id: restaurantId }) : null;
  ok("restaurant profile created in MongoDB", Boolean(restaurantDoc && restaurantDoc.name === "Campus Kitchen Co."), `restaurantId=${restaurantId}`);

  const onbOrgNoCode = await api("/api/onboarding", {
    cookie: orgCookie,
    method: "POST",
    body: { role: "organiser", profile: { campus: "Chitkara University, Punjab" } },
  });
  ok("first organiser cannot onboard without setup code", onbOrgNoCode.status === 400 && /setup code/i.test(onbOrgNoCode.json?.message || ""), onbOrgNoCode.json?.message);
  const onbOrg = await api("/api/onboarding", {
    cookie: orgCookie,
    method: "POST",
    body: { role: "organiser", setupCode: "test-setup-code", profile: { campus: "Chitkara University, Punjab" } },
  });
  ok("first organiser onboarding succeeds with setup code", onbOrg.status === 200 && onbOrg.json?.ok === true, onbOrg.json?.message);

  const onbStu = await api("/api/onboarding", {
    cookie: stuCookie,
    method: "POST",
    body: { role: "student", profile: { rollNo: "STU-001", department: "B.Tech CSE", year: "2nd year", campus: "Chitkara University, Punjab" } },
  });
  ok("student onboarding succeeds", onbStu.status === 200 && onbStu.json?.ok === true, onbStu.json?.message);
  // remaining students onboard directly to DB for speed
  await db.collection("users").updateMany(
    { _id: { $in: [stu2._id, stu3._id] } },
    { $set: { roles: ["student"], activeRole: "student", profile: { rollNo: "STU-00X", department: "B.Tech CSE", year: "2nd year", campus: "Chitkara University, Punjab" } } },
  );

  const stu4 = { _id: "user-stu-4", googleId: "g-stu-4", email: "student4@example.com", name: "Nisha Student", roles: ["student"], activeRole: "student", profile: { rollNo: "STU-004", department: "B.Tech ECE", year: "1st year", campus: "Chitkara University, Punjab" }, restaurantId: null, createdAt: now };
  await db.collection("users").insertOne(stu4);
  const stu4Cookie = await cookieFor(stu4._id);

  // second organiser must need an invite code
  const org2 = { _id: "user-org-2", googleId: "g-org-2", email: "org2@example.com", name: "Org Two", roles: [], activeRole: null, profile: {}, restaurantId: null, createdAt: now };
  await db.collection("users").insertOne(org2);
  const org2Cookie = await cookieFor(org2._id);
  const onbOrg2Fail = await api("/api/onboarding", { cookie: org2Cookie, method: "POST", body: { role: "organiser", profile: {} } });
  ok("second organiser is blocked without invite code", onbOrg2Fail.status === 400 && /invite/i.test(onbOrg2Fail.json?.message || ""), onbOrg2Fail.json?.message);

  // --- 3. invite + role enforcement ---
  const inv = await act(orgCookie, "createInvite", { role: "organiser", note: "Org Two" });
  const code = inv.json?.data?.code;
  ok("organiser creates invite code", inv.status === 200 && /^FF-/.test(code || ""), code);
  const onbOrg2 = await api("/api/onboarding", { cookie: org2Cookie, method: "POST", body: { role: "organiser", inviteCode: code, profile: { campus: "Chitkara University, Punjab" } } });
  ok("second organiser succeeds with invite code", onbOrg2.status === 200 && onbOrg2.json?.ok === true, onbOrg2.json?.message);
  const reuse = await api("/api/onboarding", { cookie: restCookie, method: "POST", body: { role: "organiser", inviteCode: code, profile: {} } });
  ok("invite code cannot be reused", reuse.status === 400, reuse.json?.message);

  // role guards
  const orgPageAsStudent = await api("/organiser", { cookie: stuCookie });
  ok("student cannot open /organiser", orgPageAsStudent.status === 307 && (orgPageAsStudent.headers.get("location") || "").includes("/student"), `status=${orgPageAsStudent.status} loc=${orgPageAsStudent.headers.get("location")}`);
  const restPageAsOrg = await api("/restaurant", { cookie: orgCookie });
  ok("organiser cannot open /restaurant", restPageAsOrg.status === 307 && (restPageAsOrg.headers.get("location") || "").includes("/organiser"), `status=${restPageAsOrg.status}`);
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
  ok("event stores forecast and confirmed status", evtDoc?.status === "confirmed" && typeof evtDoc?.forecast?.predicted === "number", `predicted=${evtDoc?.forecast?.predicted}`);

  // student visible event
  const stuState = await api("/api/state", { cookie: stuCookie });
  ok("student sees event from MongoDB", stuState.json?.state?.events?.some((e) => e.id === eventId));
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
  const lock = await act(orgCookie, "lock", { eventId, quantity: 7 });
  ok("organiser locks final quantity", lock.status === 200 && lock.json?.ok === true, lock.json?.message);
  const evtLocked = await db.collection("events").findOne({ _id: eventId });
  ok("locked quantity clamped and saved", evtLocked?.status === "locked" && evtLocked?.finalQuantity === 7, `final=${evtLocked?.finalQuantity}`);
  const studentCheckInAfterLock = await act(stu2Cookie, "chooseMeal", { eventId, meal: "skip" });
  ok("meal change blocked after lock", studentCheckInAfterLock.status === 400 && /locked/i.test(studentCheckInAfterLock.json?.message || ""), studentCheckInAfterLock.json?.message);

  const restCookieAfter = restCookie;
  const ackWrong = await act(orgCookie, "ack", { eventId, ack: "accepted" });
  ok("organiser cannot acknowledge as kitchen", ackWrong.status === 400, ackWrong.json?.message);
  const ack = await act(restCookieAfter, "ack", { eventId, ack: "accepted" });
  ok("kitchen accepts final order", ack.status === 200 && ack.json?.ok === true, ack.json?.message);
  const kitchen = await act(restCookieAfter, "kitchen", { eventId, status: "preparing" });
  ok("kitchen status updates", kitchen.status === 200 && kitchen.json?.ok === true, kitchen.json?.message);

  // --- 7. capacity release + surplus claim + redeem ---
  const offer = await act(restCookieAfter, "createOffer", {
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
  ok("kitchen stages surplus offer", offer.status === 200 && Boolean(offerId), offer.json?.message || offerId);
  const overRelease = await act(restCookieAfter, "createOffer", {
    eventId,
    slots: 99,
    price: 80,
    pickupStart: "13:15",
    pickupEnd: "14:00",
    expiresAt: new Date(Date.now() + 3600000).toISOString(),
  });
  ok("over-release is blocked", overRelease.status === 400 && /available/i.test(overRelease.json?.message || ""), overRelease.json?.message);

  const claimBeforeLive = await act(stuCookie, "claimOffer", { offerId });
  ok("pending offer cannot be claimed", claimBeforeLive.status === 400, claimBeforeLive.json?.message);
  const live = await act(restCookieAfter, "offerStatus", { offerId, status: "live" });
  ok("kitchen publishes offer", live.status === 200 && live.json?.ok === true, live.json?.message);
  const claimUnregistered = await act(stu4Cookie, "claimOffer", { offerId });
  ok("unregistered student cannot claim a surplus meal", claimUnregistered.status === 400 && /register/i.test(claimUnregistered.json?.message || ""), claimUnregistered.json?.message);
  const claim = await act(stu2Cookie, "claimOffer", { offerId });
  const claimToken = claim.json?.data?.token;
  ok("student claims surplus meal", claim.status === 200 && /^FF-/.test(claimToken || ""), claim.json?.message);
  const claimDup = await act(stu2Cookie, "claimOffer", { offerId });
  ok("same student cannot claim twice", claimDup.status === 400, claimDup.json?.message);
  const claimByOrg = await act(orgCookie, "claimOffer", { offerId });
  ok("organiser cannot claim student meal", claimByOrg.status === 400 && /students/i.test(claimByOrg.json?.message || ""), claimByOrg.json?.message);

  const offersLeft = await db.collection("offers").findOne({ _id: offerId });
  ok("offer slot decremented atomically", offersLeft?.slotsRemaining === 2, `left=${offersLeft?.slotsRemaining}`);

  const redeem = await act(restCookieAfter, "redeem", { token: claimToken });
  ok("kitchen redeems claim token", redeem.status === 200 && redeem.json?.ok === true, redeem.json?.message);
  const redeemDup = await act(restCookieAfter, "redeem", { token: claimToken });
  ok("duplicate redemption blocked", redeemDup.status === 400 && /duplicate|already/i.test(redeemDup.json?.message || ""), redeemDup.json?.message);
  const redeemEventToken = await act(restCookieAfter, "redeem", { token: ticket1?.token });
  ok("event meal token redeems once", redeemEventToken.status === 200, redeemEventToken.json?.message);
  const redeemEventTokenAgain = await act(restCookieAfter, "redeem", { token: ticket1?.token });
  ok("event meal token cannot redeem twice", redeemEventTokenAgain.status === 400, redeemEventTokenAgain.json?.message);

  // --- 8. payments: offline needs kitchen confirmation; online is a sandbox checkout ---
  const payOff = await act(orgCookie, "payOffline", { eventId });
  ok("organiser records offline payment", payOff.status === 200 && payOff.json?.ok === true, payOff.json?.message);
  const pays = await db.collection("payments").find({ eventId }).toArray();
  ok("offline payment is pending until the kitchen confirms", pays.length === 1 && pays[0].method === "offline" && pays[0].status === "pending", `status=${pays[0]?.status}`);
  ok("offline payment amount is 7*100 + 200 + 1*80 = 980", pays[0]?.amount === 980, `amount=${pays[0]?.amount}`);
  const orgConfirm = await act(orgCookie, "confirmOffline", { paymentId: pays[0]._id });
  ok("organiser cannot confirm their own offline payment", orgConfirm.status === 400, orgConfirm.json?.message);
  const payAgainPending = await act(orgCookie, "payOffline", { eventId });
  ok("second payment is blocked while one is pending", payAgainPending.status === 400 && /already|waiting/i.test(payAgainPending.json?.message || ""), payAgainPending.json?.message);
  const orgStateUnpaid = await api("/api/state", { cookie: orgCookie });
  ok("pending offline payment is not counted as paid", (orgStateUnpaid.json?.state?.payments || []).every((p) => p.status === "pending"));
  const confirmOff = await act(restCookieAfter, "confirmOffline", { paymentId: pays[0]._id });
  ok("kitchen confirms receipt of offline payment", confirmOff.status === 200 && confirmOff.json?.ok === true, confirmOff.json?.message);
  const paysAfter = await db.collection("payments").find({ eventId }).toArray();
  ok("offline payment becomes confirmed after kitchen check", paysAfter[0]?.status === "confirmed" && Boolean(paysAfter[0]?.confirmedBy), `status=${paysAfter[0]?.status}`);
  const confirmTwice = await act(restCookieAfter, "confirmOffline", { paymentId: pays[0]._id });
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
  const ack2 = await act(restCookieAfter, "ack", { eventId: event2, ack: "accepted" });
  ok("kitchen accepts second event", ack2.status === 200 && ack2.json?.ok === true, ack2.json?.message);

  const tokensVisible = await api("/api/state", { cookie: orgCookie });
  const validForOrg = (tokensVisible.json?.state?.tickets || []).filter((t) => t.eventId === event2 && t.status === "valid");
  ok("valid meal tokens are masked for the organiser", validForOrg.length === 1 && validForOrg[0].token === "FF-••••••", `token=${validForOrg[0]?.token}`);
  const ownState = await api("/api/state", { cookie: stu3Cookie });
  const ownToken = (ownState.json?.state?.tickets || []).find((t) => t.eventId === event2);
  ok("student still sees their own real token", /^FF-[A-Z0-9]{8}$/.test(ownToken?.token || ""), `token=${ownToken?.token}`);

  const intentAsKitchen = await api("/api/payment/online/intent", { cookie: restCookieAfter, method: "POST", body: { eventId: event2 } });
  ok("only the organiser can open a payment session", intentAsKitchen.status === 400 && /organiser/i.test(intentAsKitchen.json?.message || ""), intentAsKitchen.json?.message);
  const intentRes = await api("/api/payment/online/intent", { cookie: orgCookie, method: "POST", body: { eventId: event2 } });
  const intentId = intentRes.json?.intent?.intentId;
  ok("sandbox checkout session opens with the server bill", intentRes.status === 200 && /^pay_/.test(intentId || "") && intentRes.json?.intent?.amount === 250, `intent=${intentId} amount=${intentRes.json?.intent?.amount}`);
  const confirmAsKitchen = await api("/api/payment/online/confirm", { cookie: restCookieAfter, method: "POST", body: { intentId } });
  ok("only the organiser can confirm the online payment", confirmAsKitchen.status === 400 && /organiser/i.test(confirmAsKitchen.json?.message || ""), confirmAsKitchen.json?.message);
  const confirmOnline = await api("/api/payment/online/confirm", { cookie: orgCookie, method: "POST", body: { intentId } });
  ok("online payment confirms with the sandbox checkout", confirmOnline.status === 200 && confirmOnline.json?.ok === true, confirmOnline.json?.message);
  const onlinePay = await db.collection("payments").findOne({ reference: intentId });
  ok("online payment stored as confirmed with its reference", onlinePay?.status === "confirmed" && onlinePay?.method === "online" && onlinePay?.amount === 250, `amount=${onlinePay?.amount} status=${onlinePay?.status}`);
  const replayOnline = await api("/api/payment/online/confirm", { cookie: orgCookie, method: "POST", body: { intentId } });
  ok("online payment cannot be confirmed twice", replayOnline.status === 400, replayOnline.json?.message);
  const payAgain2 = await act(orgCookie, "payOffline", { eventId: event2 });
  ok("online settled bill blocks offline payment", payAgain2.status === 400 && /already paid/i.test(payAgain2.json?.message || ""), payAgain2.json?.message);

  // old gateway route is gone, oversized bodies are blocked
  const oldRoute = await api("/api/payment/razorpay/order", { cookie: orgCookie, method: "POST", body: { eventId } });
  ok("old razorpay route is removed", oldRoute.status === 404, `status=${oldRoute.status}`);
  const oversized = await api("/api/action", { cookie: orgCookie, method: "POST", body: { type: "createInvite", payload: { role: "organiser", pad: "x".repeat(70000) } } });
  ok("oversized request body is rejected", oversized.status === 413, `status=${oversized.status}`);

  // --- 9. scoped snapshots + pages SSR ---
  const restState = await api("/api/state", { cookie: restCookieAfter });
  ok("kitchen snapshot includes own orders and payments only", restState.json?.state?.orders?.length === 1 && restState.json?.state?.payments?.length === 2, `orders=${restState.json?.state?.orders?.length} payments=${restState.json?.state?.payments?.length}`);
  ok("kitchen sees only its own restaurant", restState.json?.state?.restaurants?.length === 1);
  const restStudents = restState.json?.state?.students || [];
  ok("kitchen sees only students from its events", restStudents.length === 4 && !restStudents.some((x) => x.id === stu4._id), `count=${restStudents.length}`);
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
    ["restaurant home", "/restaurant", restCookieAfter],
    ["restaurant orders", "/restaurant/orders", restCookieAfter],
    ["restaurant kitchen", "/restaurant/kitchen", restCookieAfter],
    ["restaurant capacity", "/restaurant/capacity", restCookieAfter],
    ["restaurant pickups", "/restaurant/pickups", restCookieAfter],
    ["restaurant earnings", "/restaurant/earnings", restCookieAfter],
    ["restaurant swiggy", "/restaurant/swiggy", restCookieAfter],
  ]) {
    const pageRes = await api(path, { cookie });
    ok(`real page loads: ${label}`, pageRes.status === 200, `status=${pageRes.status}`);
  }

  // --- 10. Swiggy routes wired (no token stored yet -> clean error) ---
  const swiggySearch = await api("/api/swiggy/search", { cookie: restCookieAfter, method: "POST", body: { query: "thali" } });
  ok("swiggy search requires a connected account", swiggySearch.status === 400 && /not connected/i.test(swiggySearch.json?.message || ""), swiggySearch.json?.message);
  const swiggySearchStu = await api("/api/swiggy/search", { cookie: stuCookie, method: "POST", body: { query: "thali" } });
  ok("student cannot call swiggy search", swiggySearchStu.status === 403, `status=${swiggySearchStu.status}`);
  const swiggyConnectStu = await api("/api/swiggy/connect", { cookie: stuCookie });
  ok("student cannot start swiggy connect", swiggyConnectStu.status === 307 && (swiggyConnectStu.headers.get("location") || "").includes("swiggy_error="), `loc=${(swiggyConnectStu.headers.get("location") || "").slice(0, 80)}`);
  const swiggyConnect = await api("/api/swiggy/connect", { cookie: restCookieAfter });
  const loc = swiggyConnect.headers.get("location") || "";
  ok("swiggy connect starts OAuth PKCE redirect", swiggyConnect.status === 307 && loc.startsWith("https://mcp.swiggy.com/auth/authorize"), `status=${swiggyConnect.status} loc=${loc.slice(0, 90)}`);
  ok("swiggy authorize URL has PKCE challenge and state", loc.includes("code_challenge=") && loc.includes("code_challenge_method=S256") && loc.includes("state=") && loc.includes("client_id="));

  // --- 11. browser rendering pass (client errors, mobile overflow, screenshots) ---
  const { chromium } = await import("playwright");
  const browser = await chromium.launch({ channel: "chrome", headless: true });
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
    ["organiser", orgCookie, ["/organiser", "/organiser/events", `/organiser/events/${eventId}`, "/organiser/analytics", "/organiser/check-in", "/organiser/settings"]],
    ["student", stuCookie, ["/student", "/student/offers", "/student/orders", `/student/ticket/${ticket1?.id}`]],
    ["restaurant", restCookieAfter, ["/restaurant", "/restaurant/orders", "/restaurant/kitchen", "/restaurant/capacity", "/restaurant/pickups", "/restaurant/earnings", "/restaurant/swiggy"]],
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
    if (role === "restaurant") {
      await bpage.goto(BASE + "/restaurant/capacity", { waitUntil: "networkidle" });
      await bpage.screenshot({ path: "screenshots/real-restaurant-capacity.png", fullPage: true });
      await bpage.goto(BASE + "/restaurant/swiggy", { waitUntil: "networkidle" });
      await bpage.screenshot({ path: "screenshots/real-swiggy.png", fullPage: true });
    }
  }
  await bpage.setViewportSize({ width: 390, height: 844 });
  for (const [role, cookie, paths] of roles) {
    await ctx.addCookies([{ name: "ff_session", value: cookie.slice("ff_session=".length), domain: "localhost", path: "/" }]);
    for (const path of paths) {
      await bpage.goto(BASE + path, { waitUntil: "networkidle" });
      await bpage.waitForTimeout(200);
      const overflow = await bpage.evaluate(() => Math.max(0, document.documentElement.scrollWidth - window.innerWidth));
      ok(`no mobile overflow: ${path}`, overflow <= 1, `overflow=${overflow}`);
    }
  }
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
