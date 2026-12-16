import { chromium } from "playwright";

const BASE = "http://localhost:3000";
const KEY = "flexifest.state.v3";
const results = [];
const consoleErrors = [];

function ok(name, condition, detail = "") {
  results.push({ name, pass: Boolean(condition), detail });
  console.log(`${condition ? "PASS" : "FAIL"}  ${name}${detail ? " — " + detail : ""}`);
}

async function getState(page) {
  return page.evaluate((key) => JSON.parse(localStorage.getItem(key) || "null"), KEY);
}

async function reset(page) {
  await page.goto(BASE + "/");
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.waitForLoadState("networkidle");
}

const browser = await chromium.launch({ channel: "chrome", headless: true });
const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page = await context.newPage();
page.on("console", (msg) => {
  if (msg.type() === "error") consoleErrors.push(`${page.url()} :: ${msg.text()}`);
});
page.on("pageerror", (err) => consoleErrors.push(`${page.url()} :: PAGEERROR ${err.message}`));

const routes = [
  "/",
  "/offline",
  "/demo/organiser/dashboard",
  "/demo/organiser/events",
  "/demo/organiser/events/new",
  "/demo/organiser/events/evt-hackathon-2026",
  "/demo/organiser/check-in",
  "/demo/organiser/bookings",
  "/demo/organiser/analytics",
  "/demo/organiser/settings",
  "/demo/student/home",
  "/demo/student/check-in",
  "/demo/student/offers",
  "/demo/student/orders",
  "/demo/restaurant/dashboard",
  "/demo/restaurant/orders",
  "/demo/restaurant/capacity",
  "/demo/restaurant/offers",
  "/demo/restaurant/kitchen",
  "/demo/restaurant/pickups",
  "/demo/restaurant/earnings",
];

// 1. All routes load without console/page errors
await reset(page);
for (const route of routes) {
  await page.goto(BASE + route, { waitUntil: "networkidle" });
  await page.waitForTimeout(350);
  const hasContent = (await page.locator("body").innerText()).trim().length > 60;
  ok(`route loads ${route}`, hasContent);
}

// 2. Landing page content
await page.goto(BASE + "/demo", { waitUntil: "networkidle" });
const landing = await page.locator("body").innerText();
ok("landing explains the product", landing.includes("Order the right number of meals") && landing.includes("Enter the live demo"));
ok("landing has honest economics note", landing.includes("FlexiFest is not always cheaper"));

// 3. Dashboard opening numbers (100 / 80 / 60 / 20, 6200 vs 8000)
await page.goto(BASE + "/demo/organiser/dashboard", { waitUntil: "networkidle" });
await page.waitForSelector("text=Good morning, Event Organiser");
const dash = await page.locator("body").innerText();
ok("dashboard greeting", dash.includes("Good morning, Event Organiser"));
ok("dashboard event name", dash.includes("Chitkara Tech Hackathon 2026"));
ok("dashboard commitment ₹6,200", dash.includes("₹6,200"));
ok("dashboard predicts 68", dash.includes("68"));
const opening = await getState(page);
ok("opening state seeded 100/80/60/20", opening.events[0].registeredStudentIds.length === 100 && opening.events[0].confirmedStudentIds.length === 80 && opening.events[0].guaranteedMeals === 60 && opening.events[0].flexibleCapacity === 20);
ok("forecast predicts 68 from 80 confirmations", opening.events[0].forecast.predicted === 68);
ok("forecast recommends 60 + 20", opening.events[0].forecast.recommendedGuaranteed === 60 && opening.events[0].forecast.recommendedFlexible === 20);

// 4. Student check-in flow (student role)
await page.goto(BASE + "/demo/student/check-in", { waitUntil: "networkidle" });
await page.waitForSelector("text=Show this QR at the check-in desk");
await page.click("text=Demo fallback: simulate scanning the event QR");
await page.waitForSelector("text=Event QR detected");
await page.click("button:has-text('Confirm check-in')");
await page.waitForSelector("text=You're checked in!");
await page.click("button:has-text(\"I'll collect lunch\")");
await page.waitForSelector("text=Lunch confirmed");
const afterStudent = await getState(page);
const myCheckIn = afterStudent.checkIns.find((c) => c.studentId === "stu-001");
ok("student check-in stored with collect choice", myCheckIn?.meal === "collect");
ok("student meal ticket generated", afterStudent.tickets.some((t) => t.studentId === "stu-001" && t.source === "event"));
const myTicketLink = await page.locator("a[href^='/demo/student/ticket/']").first().getAttribute("href");
await page.goto(BASE + myTicketLink, { waitUntil: "networkidle" });
ok("student ticket page shows token", /pickup token/i.test(await page.locator("body").innerText()));

// 5. Reset, then organiser check-in simulation to 68
await reset(page);
await page.goto(BASE + "/demo/organiser/check-in", { waitUntil: "networkidle" });
await page.click("button:has-text('Simulate gate check-ins')");
await page.waitForTimeout(500);
const afterSim = await getState(page);
const event = afterSim.events.find((e) => e.id === "evt-hackathon-2026");
const lunch = afterSim.checkIns.filter((c) => c.eventId === event.id && c.meal === "collect").length;
const checked = afterSim.checkIns.filter((c) => c.eventId === event.id).length;
ok("simulated check-ins reach 68 lunch requests", lunch === 68, `lunch=${lunch}, checkedIn=${checked}`);
ok("meal counter visible on check-in page", (await page.locator("body").innerText()).includes("68"));

// duplicate scan prevention at organiser desk
const firstChecked = afterSim.checkIns.find((c) => c.eventId === event.id && c.method !== "simulated");
await page.fill("input[aria-label='Manual code entry']", `flexifest://checkin?event=evt-hackathon-2026&student=${firstChecked.studentId}`);
await page.click("form button[type=submit]");
await page.waitForSelector("text=Duplicate scan blocked");
ok("duplicate QR scan is blocked", true);
await page.keyboard.press("Escape");

// 6. Lock 68
await page.goto(BASE + "/demo/organiser/events/evt-hackathon-2026?lock=1", { waitUntil: "networkidle" });
await page.waitForSelector("text=Final meal quantity");
const qtyValue = await page.locator("input[type=number]").first().inputValue();
ok("lock panel defaults to demand 68", qtyValue === "68", `value=${qtyValue}`);
await page.click("text=I reviewed the financial impact");
await page.click("button:has-text('Lock 68 meals')");
await page.click("button:has-text('Confirm final quantity')");
await page.waitForTimeout(400);
const afterLock = await getState(page);
const lockedEvent = afterLock.events.find((e) => e.id === "evt-hackathon-2026");
ok("event locked at 68", lockedEvent.status === "locked" && lockedEvent.finalQuantity === 68);
ok("locked event awaiting kitchen ack", lockedEvent.restaurantAck === "awaiting");
await page.reload({ waitUntil: "networkidle" });
ok("lock persists after refresh", (await page.locator("body").innerText()).includes("Final order sent to kitchen"));

// 7. Restaurant receives and accepts
await page.goto(BASE + "/demo/restaurant/dashboard", { waitUntil: "networkidle" });
await page.waitForSelector("text=Final order received");
const restText = await page.locator("body").innerText();
ok("restaurant sees 60 + 8 = 68", restText.includes("60 guaranteed + 8 additional = 68 meals"));
await page.click("button:has-text('Accept final quantity')");
await page.waitForTimeout(400);
const afterAck = await getState(page);
ok("restaurant acceptance stored", afterAck.events.find((e) => e.id === "evt-hackathon-2026").restaurantAck === "accepted");

// 8. Capacity release: 12 slots at ₹80
await page.goto(BASE + "/demo/restaurant/capacity", { waitUntil: "networkidle" });
await page.waitForSelector("text=Offer unused slots to campus students");
await page.waitForTimeout(600);
const capText = await page.locator("body").innerText();
ok("capacity shows unused 12", capText.includes("Unused capacity") && capText.includes("12"));
const numberInputs = page.locator("form input[type=number]");
await numberInputs.nth(0).fill("12");
await numberInputs.nth(1).fill("80");
await page.click("button:has-text('Stage offer for approval')");
await page.waitForSelector("text=Approve offer");
const staged = await getState(page);
const stagedOffer = staged.offers.find((o) => o.eventId === "evt-hackathon-2026");
ok("offer staged as pending for 12 slots at ₹80", stagedOffer?.status === "pending" && stagedOffer.slots === 12 && stagedOffer.price === 80);
ok("pending offer is not visible to students yet", stagedOffer?.status !== "live");
// student cannot see pending offer
await page.goto(BASE + "/demo/student/offers", { waitUntil: "networkidle" });
ok("student marketplace hides pending offer", !(await page.locator("body").innerText()).includes("12 of 12"));

await page.goto(BASE + "/demo/restaurant/capacity", { waitUntil: "networkidle" });
await page.click("button:has-text('Approve offer')");
await page.waitForTimeout(400);
const approved = await getState(page);
ok("approved offer is live", approved.offers.find((o) => o.eventId === "evt-hackathon-2026")?.status === "live");

// 9. Student sees offer and buys one, then simulate 5
await page.goto(BASE + "/demo/student/offers", { waitUntil: "networkidle" });
const offersText = await page.locator("body").innerText();
ok("student sees Good food. Better prices.", offersText.includes("Good food. Better prices."));
const buyButton = page.locator("button:has-text('Buy at ₹75')").first();
ok("discounted offer buy button visible", (await buyButton.count()) > 0);
await buyButton.click();
await page.waitForSelector("text=Confirm your meal");
await page.click("button:has-text('Pay ₹75 (simulated)')");
await page.waitForSelector("text=Payment successful");
const afterBuy = await getState(page);
ok("student purchase recorded with token", afterBuy.orders.length === 1 && /^FF-/.test(afterBuy.orders[0].token));
ok("offer quantity decremented", afterBuy.offers.find((o) => o.price === 75)?.slotsRemaining === 5);
await page.click("button:has-text('Keep browsing')");

// buy again by same student must be blocked (button becomes purchased)
ok("student cannot buy same offer twice", (await page.locator("button:has-text('Buy at ₹75')").count()) === 0);
ok("main event offer still available to student", (await page.locator("button:has-text('Buy at ₹80')").count()) === 1);

// simulate five purchases
await page.click("button:has-text('Simulate 5 purchases')");
await page.waitForTimeout(400);
const afterFive = await getState(page);
const mainOrders = afterFive.orders.filter((o) => o.eventId === "evt-hackathon-2026");
const mainOffer = afterFive.offers.find((o) => o.eventId === "evt-hackathon-2026");
ok("exactly five discounted purchases exist", mainOrders.length === 5, `orders=${mainOrders.length}`);
ok("offer sold quantity respects capacity", mainOffer.slots - mainOffer.slotsRemaining === mainOrders.length);

// 10. Kitchen queue 68 + 5 = 73
await page.goto(BASE + "/demo/restaurant/kitchen", { waitUntil: "networkidle" });
const kitchenText = await page.locator("body").innerText();
ok("kitchen shows 68 event meals", kitchenText.includes("68"));
ok("kitchen total to prepare 73", kitchenText.includes("68 organiser meals + 5 discounted student meals = 73 meals"));
ok("kitchen shows 5 offer purchases", /offer purchases/i.test(kitchenText));

// 11. Pickup redemption + duplicate block
await page.goto(BASE + "/demo/restaurant/pickups", { waitUntil: "networkidle" });
const validBefore = (await getState(page)).tickets.filter((t) => t.status === "valid").length;
const firstRedeem = page.locator("button:has-text('Mark collected')").first();
await firstRedeem.click();
await page.waitForSelector("text=Meal redeemed");
const afterRedeem = await getState(page);
ok("token redeemed", afterRedeem.tickets.filter((t) => t.status === "redeemed").length === 1 && afterRedeem.tickets.filter((t) => t.status === "valid").length === validBefore - 1);
const redeemedToken = afterRedeem.tickets.find((t) => t.status === "redeemed").token;
await page.fill("input[aria-label='Manual code entry']", redeemedToken);
await page.locator("form button[type=submit]").click();
await page.waitForSelector("text=Redemption blocked");
ok("duplicate redemption blocked", (await page.locator("body").innerText()).includes("already redeemed"));

// 12. Analytics
await page.goto(BASE + "/demo/organiser/analytics", { waitUntil: "networkidle" });
const analytics = await page.locator("body").innerText();
ok("analytics shows FlexiFest bill ₹7,000", analytics.includes("₹7,000"));
ok("analytics shows ₹8,000 fixed", analytics.includes("₹8,000"));
ok("analytics shows ₹1,000 saved", analytics.includes("₹1,000"));
ok("analytics separates student purchases", analytics.includes("not part of the organiser"));

// 13. Create event wizard
await page.goto(BASE + "/demo/organiser/events/new", { waitUntil: "networkidle" });
await page.click("button:has-text('Continue to food requirements')");
await page.waitForSelector("text=Food requirements");
await page.click("button:has-text('Continue to restaurant')");
await page.waitForSelector("text=Restaurant selection");
await page.click("button:has-text('Continue to review')");
await page.waitForSelector("text=Why this recommendation?");
const beforeCreate = (await getState(page)).events.length;
await page.click("text=I approve this booking");
await page.click("button:has-text('Approve and book')");
await page.waitForURL(/\/demo\/organiser\/events\/evt-/);
await page.waitForTimeout(500);
const afterCreate = await getState(page);
ok("wizard creates a new event", afterCreate.events.length === beforeCreate + 1, `url=${page.url()}`);

// 14. Role switcher
await page.click("button[aria-label='Switch role']");
await page.click("button:has-text('Restaurant Partner')");
await page.waitForURL(/\/demo\/restaurant\/dashboard/);
ok("role switcher navigates to restaurant", page.url().includes("/demo/restaurant/dashboard"));
await page.click("button[aria-label='Switch role']");
await page.click("button:has-text('Student')");
await page.waitForURL(/\/demo\/student\/home/);
ok("role switcher navigates to student", page.url().includes("/demo/student/home"));

// 15. Responsive mobile check (student)
await page.setViewportSize({ width: 390, height: 844 });
await page.goto(BASE + "/demo/student/home", { waitUntil: "networkidle" });
await page.waitForTimeout(400);
const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
ok("student mobile has no horizontal overflow", overflow <= 1, `overflow=${overflow}`);
await page.goto(BASE + "/demo/organiser/dashboard", { waitUntil: "networkidle" });
await page.waitForTimeout(400);
const overflow2 = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
ok("organiser mobile has no horizontal overflow", overflow2 <= 1, `overflow=${overflow2}`);

// 16. Reset demo
await page.setViewportSize({ width: 1440, height: 900 });
await page.goto(BASE + "/demo/organiser/dashboard", { waitUntil: "networkidle" });
await page.click("button:has-text('Demo tools')");
await page.click("[role=dialog] button:has-text('Reset demo data')");
await page.waitForTimeout(400);
const resetState = await getState(page);
ok("reset restores opening scenario", resetState.events.find((e) => e.id === "evt-hackathon-2026").status === "confirmed" && resetState.orders.length === 0);

const failed = results.filter((r) => !r.pass);
console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
if (consoleErrors.length) {
  console.log("\nConsole/page errors:");
  for (const e of [...new Set(consoleErrors)]) console.log(" - " + e);
} else {
  console.log("\nNo console or page errors recorded.");
}

await browser.close();
process.exit(failed.length ? 1 : 0);
