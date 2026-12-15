import { chromium } from "playwright";

const BASE = "http://localhost:3000";
const routes = ["/organiser/events/evt-hackathon-2026", "/organiser/analytics", "/restaurant/earnings"];
const browser = await chromium.launch({ channel: "chrome", headless: true });
const page = await browser.newPage({ viewport: { width: 390, height: 844 } });

for (const route of routes) {
  await page.goto(BASE + route, { waitUntil: "networkidle" });
  await page.waitForTimeout(600);
  const offenders = await page.evaluate(() => {
    const vw = document.documentElement.clientWidth;
    const out = [];
    document.querySelectorAll("body *").forEach((el) => {
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) return;
      if (r.right > vw + 1 || r.left < -1) {
        const style = getComputedStyle(el);
        if (style.position === "fixed") return;
        out.push({
          tag: el.tagName.toLowerCase(),
          cls: (el.className || "").toString().slice(0, 110),
          left: Math.round(r.left),
          right: Math.round(r.right),
          width: Math.round(r.width),
          text: (el.textContent || "").trim().slice(0, 50),
        });
      }
    });
    return out.slice(0, 12);
  });
  console.log("\n==", route, "vw=390");
  for (const o of offenders) console.log(JSON.stringify(o));
}
await browser.close();
