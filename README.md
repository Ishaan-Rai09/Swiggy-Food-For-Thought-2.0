# Swiggy FlexiFest

An interactive prototype for flexible group food booking at campus events. Three roles — Event Organiser, Student and Restaurant Partner — share one live application state: demand forecast, QR check-in, final quantity lock, surplus capacity release and discounted student meals.

All data, payments, QR scans and kitchen updates are simulated in the browser. No live Swiggy API is used.

## Run it

```bash
npm install
npm run dev
```

Open http://localhost:3000.

Production build and local PWA test:

```bash
npm run build
npm start
```

The service worker registers only in production builds. Camera QR scanning needs `localhost` or HTTPS.

## Demo walkthrough (90 seconds)

Reset any time from **Demo tools** in the header, the sidebar, or Settings.

| Phase | Where | What to do |
| --- | --- | --- |
| 1. Booking | `/organiser/dashboard` | Opening scenario: 100 registered, 80 confirmed, 60 guaranteed + 20 flexible, ₹6,200 commitment vs ₹8,000 fixed, forecast of 68 meals. |
| 2. Live check-in | `/organiser/check-in` | Click **Simulate gate check-ins** → 68 lunch requests, 79 check-ins. Then `/organiser/events/evt-hackathon-2026?lock=1` → review, tick approval, lock 68 meals. |
| 3. Kitchen ack | `/restaurant/dashboard` | **Final order received**: 60 + 8 = 68. Click **Accept final quantity**. |
| 4. Surplus market | `/restaurant/capacity` | Unused capacity 12. Stage 12 slots at ₹80, then **Approve offer**. |
| 5. Student purchase | `/student/offers` | Offer is live for students. Buy one as Aarav, or click **Simulate 5 purchases**. |
| 6. Kitchen queue | `/restaurant/kitchen` | 68 event meals + 5 discounted student meals = 73 to prepare. |
| 7. Pickups | `/restaurant/pickups` | Redeem a token; scan or type the same token again to see duplicate redemption blocked. |
| 8. Impact | `/organiser/analytics` | Fixed ₹8,000 vs FlexiFest ₹7,000 → ₹1,000 saved. Student purchases are separate from the organiser bill. |

Role switch: use the profile menu in the header. The demo student can be changed there too.

## Routes

- Organiser: `/organiser/dashboard`, `/organiser/events`, `/organiser/events/new`, `/organiser/events/:id`, `/organiser/check-in`, `/organiser/bookings`, `/organiser/analytics`, `/organiser/settings`
- Student: `/student/home`, `/student/check-in`, `/student/offers`, `/student/orders`, `/student/ticket/:id`
- Restaurant: `/restaurant/dashboard`, `/restaurant/orders`, `/restaurant/capacity`, `/restaurant/offers`, `/restaurant/kitchen`, `/restaurant/pickups`, `/restaurant/earnings`
- Public: `/` (landing), `/offline` (PWA fallback)

## Business logic

- `lib/engine.ts` — deterministic demand forecast (comparable campus events + event profile), financial engine and capacity/kitchen views.
- `lib/store.tsx` — shared state, LocalStorage persistence (`flexifest.state.v3`), multi-tab sync, validation and demo actions.
- `lib/seed.ts` — seeded scenario: Chitkara Tech Hackathon 2026, 100 students, 80 confirmations, 60 guaranteed, 20 flexible, ₹100 meal, ₹200 reservation fee, 11:00 check-in, 12:00 lock deadline, 1:00 PM lunch.

Pricing is illustrative:

| Demand | Fixed order | FlexiFest bill |
| --- | --- | --- |
| 60 | ₹8,000 | ₹6,200 |
| 68 | ₹8,000 | ₹7,000 |
| 78 | ₹8,000 | ₹8,000 |
| 80 | ₹8,000 | ₹8,200 |

FlexiFest is not always cheaper. At full demand the fixed order costs less.

The forecast is a transparent heuristic, not a trained machine-learning model. Restaurant commission (10%) is an illustrative rate.

## Stack

Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS v4, Lucide icons, Recharts, Framer Motion, React Hook Form + Zod, `qrcode.react`, `@zxing/browser`, LocalStorage. The Next.js App Router is used for routing instead of React Router.

Brand: Ink Navy `#172B3A`, Warm Ivory `#F7F5F0`, Swiggy Orange `#F36B35`. Fonts: Manrope (headings), Inter (body), IBM Plex Mono (figures).

## PWA

- `public/manifest.webmanifest` — standalone display, icons, shortcuts
- `public/sw.js` — precached shell, page cache and offline fallback
- `public/icons/` — generated app icons
- Install prompt appears in the header when the browser allows installation

## Verification scripts

With the production server running on port 3000:

```bash
npm run smoke    # 70 browser checks across all routes and the full demo flow
npm run visual   # writes screenshots to screenshots/
```

Both scripts drive the installed Chrome through Playwright.
