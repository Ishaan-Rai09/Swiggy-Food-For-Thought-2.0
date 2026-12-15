import { chromium } from "playwright";
import { mkdirSync } from "node:fs";

const BASE = "http://localhost:3000";
const routes = [
  "/",
  "/organiser/dashboard",
  "/organiser/events",
  "/organiser/events/new",
  "/organiser/events/evt-hackathon-2026",
  "/organiser/check-in",
  "/organiser/bookings",
  "/organiser/analytics",
  "/organiser/settings",
  "/student/home",
  "/student/check-in",
  "/student/offers",
  "/student/orders",
  "/restaurant/dashboard",
  "/restaurant/orders",
  "/restaurant/capacity",
  "/restaurant/offers",
  "/restaurant/kitchen",
  "/restaurant/pickups",
  "/restaurant/earnings",
];

mkdirSync("screenshots", { recursive: true });
const browser = await chromium.launch({ channel: "chrome", headless: true });
const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const page = await context.newPage();
const errors = [];
page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
page.on("pageerror", (e) => errors.push(e.message));

await page.goto(BASE + "/");
await page.evaluate(() => localStorage.clear());

let fails = 0;
for (const width of [360, 390, 414]) {
  await page.setViewportSize({ width, height: 844 });
  for (const route of routes) {
    await page.goto(BASE + route, { waitUntil: "networkidle" });
    await page.waitForTimeout(350);
    const m = await page.evaluate(() => {
      const doc = document.documentElement;
      const overflow = doc.scrollWidth - doc.clientWidth;
      const sidebarVisible = Array.from(document.querySelectorAll("aside")).some((a) => {
        const r = a.getBoundingClientRect();
        return r.width > 200 && r.left >= 0 && getComputedStyle(a).display !== "none" && r.height > 100;
      });
      const menuButton = Boolean(document.querySelector("button[aria-label='Open menu']"));
      const bottomNav = Boolean(document.querySelector("nav.fixed.inset-x-0.bottom-0"));
      return { overflow, sidebarVisible, menuButton, bottomNav };
    });
    const needsMenu = route !== "/";
    const bad = m.overflow > 1 || m.sidebarVisible || (needsMenu && !m.menuButton);
    if (bad) {
      fails++;
      console.log(`FAIL ${width}px ${route}`, JSON.stringify(m));
    }
    if (width === 390 && route.startsWith("/student")) {
      if (!m.bottomNav) {
        fails++;
        console.log(`FAIL ${width}px ${route} missing bottom nav`);
      }
    }
  }
}

// Capture key mobile screens for review
await page.setViewportSize({ width: 390, height: 844 });
await page.goto(BASE + "/organiser/check-in", { waitUntil: "networkidle" });
await page.waitForTimeout(400);
await page.screenshot({ path: "screenshots/mobile-checkin.png", fullPage: false });
await page.click("button[aria-label='Open menu']");
await page.waitForTimeout(300);
await page.screenshot({ path: "screenshots/mobile-drawer.png", fullPage: false });
await page.goto(BASE + "/restaurant/capacity", { waitUntil: "networkidle" });
await page.waitForTimeout(500);
await page.screenshot({ path: "screenshots/mobile-capacity.png", fullPage: true });
await page.goto(BASE + "/student/check-in", { waitUntil: "networkidle" });
await page.waitForTimeout(500);
await page.screenshot({ path: "screenshots/mobile-student-checkin.png", fullPage: true });

console.log(fails === 0 ? "MOBILE_OK: 60 route/width checks passed" : `MOBILE_FAILS=${fails}`);
console.log("Console errors:", errors.length ? errors : "none");
await browser.close();
