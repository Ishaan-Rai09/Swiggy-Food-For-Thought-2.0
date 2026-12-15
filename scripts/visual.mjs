import { chromium } from "playwright";
import { mkdirSync } from "node:fs";

const BASE = "http://localhost:3000";
const KEY = "flexifest.state.v3";
mkdirSync("screenshots", { recursive: true });

const browser = await chromium.launch({ channel: "chrome", headless: true });
const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
const page = await context.newPage();
const errors = [];
page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
page.on("pageerror", (e) => errors.push(e.message));

async function reset() {
  await page.goto(BASE + "/");
  await page.evaluate(() => localStorage.clear());
  await page.reload({ waitUntil: "networkidle" });
}

// PWA checks
await page.goto(BASE + "/", { waitUntil: "networkidle" });
const pwa = await page.evaluate(async () => {
  const manifestHref = document.querySelector('link[rel="manifest"]')?.getAttribute("href");
  const theme = document.querySelector('meta[name="theme-color"]')?.getAttribute("content");
  const reg = "serviceWorker" in navigator ? await navigator.serviceWorker.getRegistration() : null;
  let manifest = null;
  try {
    manifest = await (await fetch(manifestHref || "/manifest.webmanifest")).json();
  } catch {}
  const iconStatuses = {};
  for (const icon of manifest?.icons ?? []) {
    iconStatuses[icon.src] = (await fetch(icon.src)).status;
  }
  return {
    manifestHref,
    theme,
    swRegistered: Boolean(reg),
    swActive: Boolean(reg?.active),
    display: manifest?.display,
    iconStatuses,
  };
});
console.log("PWA:", JSON.stringify(pwa));

// screenshots
await page.screenshot({ path: "screenshots/landing.png", fullPage: true });

await reset();
await page.goto(BASE + "/organiser/dashboard", { waitUntil: "networkidle" });
await page.waitForTimeout(500);
await page.screenshot({ path: "screenshots/organiser-dashboard.png", fullPage: true });

await page.goto(BASE + "/organiser/check-in", { waitUntil: "networkidle" });
await page.waitForTimeout(400);
await page.screenshot({ path: "screenshots/organiser-checkin.png", fullPage: false });

await page.click("button:has-text('Simulate gate check-ins')");
await page.waitForTimeout(500);
await page.screenshot({ path: "screenshots/organiser-checkin-68.png", fullPage: false });

await page.goto(BASE + "/organiser/events/evt-hackathon-2026?lock=1", { waitUntil: "networkidle" });
await page.waitForTimeout(700);
await page.screenshot({ path: "screenshots/lock-panel.png", fullPage: false });
await page.keyboard.press("Escape");
await page.locator("text=I reviewed the financial impact").scrollIntoViewIfNeeded();
await page.click("text=I reviewed the financial impact");
await page.click("button:has-text('Lock 68 meals')");
await page.click("button:has-text('Confirm final quantity')");
await page.waitForTimeout(500);

await page.goto(BASE + "/restaurant/dashboard", { waitUntil: "networkidle" });
await page.waitForTimeout(500);
await page.screenshot({ path: "screenshots/restaurant-final-order.png", fullPage: false });
await page.click("button:has-text('Accept final quantity')");
await page.waitForTimeout(400);

await page.goto(BASE + "/restaurant/capacity", { waitUntil: "networkidle" });
await page.waitForTimeout(700);
await page.screenshot({ path: "screenshots/restaurant-capacity.png", fullPage: true });
const numberInputs = page.locator("form input[type=number]");
await numberInputs.nth(0).fill("12");
await numberInputs.nth(1).fill("80");
await page.click("button:has-text('Stage offer for approval')");
await page.waitForSelector("text=Approve offer");
await page.click("button:has-text('Approve offer')");
await page.waitForTimeout(400);

// student mobile views
await page.setViewportSize({ width: 390, height: 844 });
await page.goto(BASE + "/student/home", { waitUntil: "networkidle" });
await page.waitForTimeout(500);
await page.screenshot({ path: "screenshots/student-home-mobile.png", fullPage: true });

await page.goto(BASE + "/student/offers", { waitUntil: "networkidle" });
await page.waitForTimeout(600);
await page.screenshot({ path: "screenshots/student-offers-mobile.png", fullPage: true });

await page.click("button:has-text('Simulate 5 purchases')");
await page.waitForTimeout(500);

await page.goto(BASE + "/student/orders", { waitUntil: "networkidle" });
await page.waitForTimeout(400);
await page.screenshot({ path: "screenshots/student-orders-mobile.png", fullPage: true });

// desktop kitchen + analytics
await page.setViewportSize({ width: 1440, height: 900 });
await page.goto(BASE + "/restaurant/kitchen", { waitUntil: "networkidle" });
await page.waitForTimeout(500);
await page.screenshot({ path: "screenshots/restaurant-kitchen.png", fullPage: true });

await page.goto(BASE + "/organiser/analytics", { waitUntil: "networkidle" });
await page.waitForTimeout(700);
await page.screenshot({ path: "screenshots/organiser-analytics.png", fullPage: true });

console.log("Console errors:", errors.length ? errors : "none");
await browser.close();
