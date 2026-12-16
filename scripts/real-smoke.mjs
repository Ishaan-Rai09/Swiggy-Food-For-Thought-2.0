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
    RAZORPAY_KEY_ID: "",
    RAZORPAY_KEY_SECRET: "",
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

  const onbRest = await api("/api/onboarding", {
    cookie: restCookie,
    method: "POST",
    body: { role: "restaurant", profile: { restaurantName: "Campus Kitchen Co.", area: "Gate 2", cuisine: "North Indian", phone: "9999999999" } },
  });
  ok("first partner onboarding succeeds without invite", onbRest.status === 200 && onbRest.json?.ok === true, onbRest.json?.message);
  const restDoc = await db.collection("users").findOne({ _id: restUser._id });
  const restaurantId = restDoc?.restaurantId;
  const restaurantDoc = restaurantId ? await db.collection("restaurants").findOne({ _id: restaurantId }) : null;
  ok("restaurant profile created in MongoDB", Boolean(restaurantDoc && restaurantDoc.name === "Campus Kitchen Co."), `restaurantId=${restaurantId}`);

  const onbOrg = await api("/api/onboarding", {
    cookie: orgCookie,
    method: "POST",
    body: { role: "organiser", profile: { campus: "Chitkara University, Punjab" } },
  });
  ok("first organiser onboarding succeeds without invite", onbOrg.status === 200 && onbOrg.json?.ok === true, onbOrg.json?.message);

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

  // --- 8. payments: offline + due calculation; online fails cleanly without keys ---
  await act(orgCookie, "payOffline", { eventId });
  const pays = await db.collection("payments").find({ eventId }).toArray();
  ok("offline payment recorded", pays.length === 1 && pays[0].method === "offline", `amount=${pays[0]?.amount}`);
  ok("offline payment amount is 7*100 + 200 + 1*80 = 980", pays[0]?.amount === 980, `amount=${pays[0]?.amount}`);
  const payAgain = await act(orgCookie, "payOffline", { eventId });
  ok("second offline payment is blocked when settled", payAgain.status === 400 && /already paid/i.test(payAgain.json?.message || ""), payAgain.json?.message);
  const onlineNoKeys = await api("/api/payment/razorpay/order", { cookie: orgCookie, method: "POST", body: { eventId } });
  ok("online payment fails cleanly without Razorpay keys", onlineNoKeys.status === 400 && /not configured/i.test(onlineNoKeys.json?.message || ""), onlineNoKeys.json?.message);

  // --- 9. scoped snapshots + pages SSR ---
  const restState = await api("/api/state", { cookie: restCookieAfter });
  ok("kitchen snapshot includes bill and claims", restState.json?.state?.orders?.length === 1 && restState.json?.state?.payments?.length === 1);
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
