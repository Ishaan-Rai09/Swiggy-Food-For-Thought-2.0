# Swiggy FlexiFest

Flexible meal booking for campus events. FlexiFest is a real, server-backed app:

- Google sign-in, two roles (**organiser** and **student**) stored in MongoDB.
- Shared live state, real one-time QR pick-up tokens, signed gate passes.
- Organiser-owned kitchen — there is **no separate "Swiggy Partner Kitchen" role** and no `/restaurant/*` area. The organiser handles kitchen-side operations directly from the organiser workspace (bookings, kitchen queue, surplus offers, pickups, billing).
- Swiggy MCP is attached directly to the organiser: real OAuth connection, saved addresses, restaurant search, live menu import, dish search, cart, coupons, payment options, order placement, payment status, confirmation, and tracking.
- Built-in sandbox online checkout for event bills and student surplus purchases, plus offline cash/UPI recording.

The old browser-only `/demo` was removed completely. The legacy setup code (`SETUP_CODE`) and invite codes were also removed — they were onboarding gates from the three-role version and are no longer needed. Any signed-in Google user can choose organiser or student on onboarding.

## Roles and login

Google sign-in only proves **who you are** (verified email). The role is stored separately on the user record in MongoDB and checked on the server for every page and API call.

1. User signs in with Google → user record created in `users` with no role.
2. No role → redirected to `/onboarding`.
3. User picks **Organiser** or **Student** — no setup code, no invite code, no kitchen profile form.
4. Role saved in MongoDB. Session cookie only holds the user id, signed with `AUTH_SECRET`.
5. `/organiser/*` and `/student/*` check the role in their server layout and redirect wrong roles to their own home.

Role rules:

- **Student** is open to any signed-in user. Profile: roll number, department, year, campus.
- **Organiser** is open to any signed-in user. No shared setup code or invite code is required. Organisers only see and control events and kitchens they own.
- One Google account can still hold both roles and switch from the account menu (`/api/session/role` checks the role is already on the user record).
- **Removed concepts**: `restaurant` / "Swiggy Partner" role, `SETUP_CODE`, invite codes, the `/restaurant/*` route tree, and `/demo`.

## Real vs sandbox: be clear

| Area | Status |
| --- | --- |
| Auth, roles, ownership checks, events, check-ins, tickets, offers, orders, payments ledger | **Real**, persisted in MongoDB and enforced server-side |
| Gate passes and meal tokens | **Real** HMAC-signed passes and unique one-time tokens |
| Swiggy MCP connection, addresses, menu search, menu import, dish search, cart, coupons, payment options, order placement/status/confirm/track | **Real Swiggy MCP calls** through OAuth 2.1 + PKCE, when the organiser has connected a real Swiggy account |
| Online payment checkout | **Sandbox** — realistic UI and state transitions, no real gateway, no money moves |
| Offline payment | Recorded as pending by the organiser, then confirmed by the organiser (same account, since the partner role was removed) |
| Demand forecast | Deterministic heuristic, not a trained model and not live Swiggy data |

Swiggy order placement is never faked. If the organiser has no connected Swiggy account, or Swiggy returns `PENDING_PAYMENT`, the app says so honestly:

- `PENDING_PAYMENT` is stored as **pending**, never shown as "placed".
- A real `place_food_order` call requires the explicit confirmation checkbox (`confirm: true`) in the UI and API.
- The stored Swiggy order history in `swiggy_orders` is only what Swiggy accepted; it is separate from FlexiFest's own event bills and student surplus orders.

## What is in the app

- **MongoDB collections**: `users`, `restaurants` (one or more kitchens owned per organiser via `ownerUserId`), `events`, `checkins`, `tickets`, `offers`, `orders`, `payments`, `payment_intents`, `payment_locks`, `activity`, `notifications`, `swiggy_connections`, `swiggy_clients`, `swiggy_orders`.
- **Server-validated actions** in `lib/server/service.ts`. Every write checks the signed-in user, active role and ownership. Kitchen actions (`bookingDecision`, `ack`, `kitchen`, `createOffer`, `offerStatus`, `redeem`, `confirmOffline`) now require the organiser who owns the event/payment.
- **Unique indexes** prevent duplicate check-ins, duplicate event tickets, duplicate student orders and duplicate redemption.
- **Atomic token redemption**: `findOneAndUpdate({ token, status: "valid" })`. Two phones scanning at once cannot both succeed.
- **Snapshots scoped by role**:
  - Students get only their own record, check-ins, tickets and orders, plus campus events.
  - Organisers get only events they created, kitchens they own, orders/payments for those events, and students who registered for or checked in to their events.
  - Student emails and kitchen phone numbers are hidden from other roles. Valid meal tokens are masked for organisers so a token only works when the student shows it. Campus events sent to a student expose only that student's own membership ids, never other students' ids.
- **Installed-app navigation**: on phones and in the installed PWA the sidebar/hamburger is gone. A fixed bottom tab bar with safe-area padding gives direct access to Home, Events, Check-in, Billing (organiser) or Home, Offers, Meals (student), with a bottom **More** sheet for extra organiser pages. Form controls use 16px text on mobile to avoid browser zoom, and dialogs/sheets respect the home indicator.
- **Signed gate passes**: the student check-in QR is signed with HMAC using `AUTH_SECRET` and tied to one event and student. Organiser QR scan rejects forged or expired passes.
- **Booking workflow**: organiser creates a booking request (guaranteed meals + flexible capacity). Event stays `requested` until accepted/revised/rejected. Only accepted capacity becomes `guaranteedMeals` + `flexibleCapacity` / `maxApprovedCapacity`. The organiser performs this directly.
- **Final quantity**: server computes `min(max(approvedGuaranteed, eligibleMealRequests), maxApprovedCapacity)`; client-submitted quantity is ignored. If demand exceeds approved capacity, locking fails unless shortfall is explicitly confirmed; shortfall is stored and shown.
- **Payments (two independent flows)**:
  - **Organiser invoice** = locked final event meals × meal price + reservation fee. Never includes student purchases. Online: built-in sandbox checkout (`/api/payment/online/intent` + `/confirm`) with bill recheck and per-event lock. Offline: organiser records cash/UPI (stays `pending`) then confirms receipt in **Earnings**; marked `confirmed` with confirmer recorded. Unique reference index.
  - **Student surplus purchases** = separate `orders` records. `claimOffer` atomically reserves a slot for 15 minutes (no token yet); `payOrder` success issues a one-time token, failure/cancel/expiry releases the slot safely. Students pay the discounted price; the organiser is not charged.
- **Surplus meals / unused flexible capacity**: after lock, only unused flexible capacity (`approvedFlexible − additional event meals confirmed`) can be released as discounted campus offers, before the prep cutoff. Offers stay pending until the organiser publishes them. Any campus-eligible student (no event registration needed) can reserve. Concurrent reservations cannot oversell. Each paid order adds one meal to the kitchen queue; duplicate redemption is blocked atomically.
- **Swiggy MCP** (`mcp.swiggy.com/food`, OAuth 2.1 + PKCE with dynamic client registration):
  - Organiser goes to **Swiggy Link → Connect Swiggy account** in `/organiser/swiggy`, authorises on Swiggy with phone + OTP.
  - Tokens are encrypted with AES-256-GCM before storage and never sent to the browser. Only the owning user's connection is used.
  - Discover live tools with MCP `tools/list` and only call tools the connected account exposes.
  - **Import**: `get_addresses` → `search_restaurants` → `get_restaurant_menu`. Importing upserts a kitchen owned by the organiser and selects it as the current kitchen.
  - **Ordering**: **Swiggy Link** supports address selection, menu search (`search_menu`), cart add/refresh/clear, coupon fetch/apply, live payment options, explicit-confirmation `place_food_order`, payment status check, `confirm_order`, and tracking. Server-side routes validate the tool name, rate-limit, cap string/array sizes, and reject cross-origin writes.
  - Localhost works without production approval. Production HTTPS needs the exact redirect URI allowlisted by Swiggy Builders Club.

## Security scan (results and fixes)

A focused security review of auth, APIs, DB and Swiggy integration was run. Fixed issues and verified controls:

- **Removed code gates**: `SETUP_CODE` and invite codes were removed from onboarding, actions, types, indexes, env and UI. They were not a security boundary once the partner role was removed; organiser access is now bounded by ownership checks (`event.createdBy`, `restaurant.ownerUserId`, payment `organiserId`) instead of a shared secret. Trade-off: any signed-in Google user can create an organiser account and manage their own events only.
- **CSRF defence in depth**: all JSON write requests go through `readJson`, which now rejects a request whose `Origin` header does not match the app host (`403 Cross-origin request blocked`). Combined with `SameSite=Lax` session cookies.
- **Body size cap in bytes**: the 64 KB cap now uses `Buffer.byteLength` instead of string length, so multibyte UTF-8 cannot exceed the intended byte limit.
- **More DB indexes** added for ownership/snapshot queries (`events.createdBy`, `events.campus`, `restaurants.ownerUserId`, `offers.eventId`, `swiggy_orders.userId`), and the obsolete `invites` index removed.
- **Token randomness**: `randomCode` now uses `crypto.randomInt` instead of modulo-biased random bytes.
- **Swiggy routes**: every ordering endpoint requires `activeRole === "organiser"` (students get 403), every tool call uses only the signed-in user's stored connection, and connection checks now run before body-field validation (no account-existence or tool-call leakage when disconnected). Supply-chain output fields are trimmed/capped before display. The payment-status endpoint no longer returns Swiggy's raw payload. Connect/callback failures return fixed user-safe messages; raw provider errors stay in server logs. Callback redirects use `appUrl()` so proxied deployments stay on the public host.
- **Order safety**: `PENDING_PAYMENT` is never presented as placed; `place` requires explicit `confirm: true`; optional `eventId` is checked to belong to the organiser; rate limits apply per user. Disconnecting Swiggy is rate-limited.
- **Auth**: OAuth state cookies are `httpOnly`, `SameSite=Lax`, `secure` in production, compared with a constant-time comparison on callback and bound to the signed-in user for Swiggy; Google requires `email_verified === true`; session cookie is signed and `httpOnly`. Production refuses to start sign-in without an `AUTH_SECRET` of at least 32 characters. Logout and Swiggy disconnect reject cross-origin POSTs and logout does not clear a session on a rejected request. Login error URLs no longer expose configuration key names.
- **Frontend text/data cleanup**: removed public UI mentions of env variable names, `.env.local`, redirect URIs, `MONGODB_URI`, `AUTH_SECRET`, session-cookie internals, Swiggy tool names/OAuth/PKCE/token storage details, stale `partner kitchen`/`prototype` wording, and removed `setup code`/`invite code` hints. The PWA manifest and service worker no longer list `/demo` or `/restaurant/kitchen`; the stale `/demo` shortcut was replaced with real app shortcuts and cache version was bumped.
- **Dependency audit**: `npm audit --omit=dev` reports 0 vulnerabilities at the time of this scan.
- **Payments/orders**: bill computed server-side, per-event lock + unique reference, ownership checks on pay/confirm/cancel/redeem, atomic reservations and redemptions, shortfall requires explicit organiser confirmation.
- **Headers**: CSP, `X-Frame-Options: DENY`, `nosniff`, HSTS, referrer and permissions policies; `poweredByHeader` disabled.
- **Known residual limits**: rate limiting is in-memory per server instance (use a shared store like Upstash for strict global limits); CSP allows `'unsafe-inline'` scripts/styles as required by Next.js inline hydration without nonce plumbing; `x-forwarded-for` is trusted for rate-limit keys (ensure deployment proxy sets it); offline payment self-confirmation is a deliberate consequence of removing the partner role; the event/student checkout is a clearly labelled test mode with no payment gateway, so payment success is simulated in the app; Swiggy links (`upiIntentUrl`/`bridgeUrl`) are accepted only for `https:`, `http:` or `upi:` schemes before storage or display.

## Setup

1. Install and create `.env.local` (see `.env.example`):

```bash
npm install
cp .env.example .env.local
```

2. **MongoDB Atlas**: create a free cluster, add a database user, whitelist your IP, paste the connection string into `MONGODB_URI`.

3. **Google OAuth** (Google Cloud Console → APIs & Services → Credentials → Create credentials → OAuth client ID → Web application):
   - Authorised JavaScript origin: `http://localhost:3000`
   - Authorised redirect URI: `http://localhost:3000/api/auth/google/callback`
   - Put the client ID and secret in `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`.

4. Set `AUTH_SECRET` to a long random string (32+ characters):

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

5. `APP_URL` is the public base URL used for Google and Swiggy OAuth redirects (`http://localhost:3000` locally).

6. No `SETUP_CODE`, no invite codes, no Swiggy API keys are required in env. Each organiser connects their own Swiggy account in `/organiser/swiggy` via OAuth.

7. Run:

```bash
npm run build
npm start
```

Open `http://localhost:3000`.

### First-run walkthrough

1. Sign in with Google → choose **Organiser** (no code) → open **Swiggy Link** to connect your own Swiggy account, search restaurants, import a live menu, or use Swiggy ordering.
2. Create an event using your imported/owned kitchen.
3. Sign in as a student → choose **Student** → register, check in, choose lunch, show the token.
4. As the organiser: accept the booking request, lock final quantity, run the kitchen queue and token redemption from the organiser pages, and settle the bill in **Billing/Earnings**.
5. To test both roles with one Google account: account menu → **Add another role** (no code) and switch roles.

## Verification

```bash
npm run lint        # ESLint (0 errors)
npm run build       # production build
npm run smoke:real  # 208 checks, production server + memory MongoDB + Playwright
```

`smoke:real` starts a temporary in-memory MongoDB, runs the production server on port 3100, and checks: unauthenticated guards, no-code onboarding for organisers, removed role/route rejection, `/demo` and `/restaurant` returning 404, role redirects, booking request → organiser accept, signed gate passes, duplicate check-in, server-computed lock quantity and shortfall confirmation, independent student reservation/payment success/failure, concurrent oversell prevention, atomic redemption, organiser bill excluding student purchases, sandbox online/offline payments, snapshot scoping between organisers, student membership-id hiding, security headers, cross-origin write blocking (including logout and Swiggy disconnect), oversized body rejection, Swiggy OAuth redirect and ordering endpoint guards (student 403, disconnected 400), all real pages in headless Chromium, mobile overflow, bottom navigation without a hamburger, the organiser More sheet, and console errors. No real Google or Swiggy account is needed for this test.

### What is not verified here

- Live Google OAuth callback and real Google account sign-in require your Google client credentials.
- A full Swiggy connect + live ordering flow requires a real Swiggy account to complete phone + OTP and place an order; guards and OAuth start are tested, but real MCP responses/order placement are not exercised in CI.
- Online payment is a sandbox; no real money moves.
- Camera QR scanning and PWA install prompt need a real phone to confirm.

## Routes

| Area | Routes |
| --- | --- |
| Public | `/`, `/login`, `/onboarding`, `/offline` |
| Organiser | `/organiser`, `/organiser/events`, `/organiser/events/new`, `/organiser/events/[id]`, `/organiser/bookings`, `/organiser/check-in`, `/organiser/kitchen`, `/organiser/capacity`, `/organiser/pickups`, `/organiser/earnings`, `/organiser/analytics`, `/organiser/swiggy`, `/organiser/settings` |
| Student | `/student`, `/student/offers`, `/student/orders`, `/student/ticket/[id]` |
| API | `/api/auth/*`, `/api/session`, `/api/session/role`, `/api/onboarding`, `/api/state`, `/api/action`, `/api/payment/online/*`, `/api/swiggy/{connect,callback,disconnect,status,tools,search,import,addresses,menu,cart,coupons,payment-options,order}` |

## Tech

Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4, MongoDB Node driver 7, `jose` for signed sessions, Lenis smooth scroll, Swiggy MCP over streamable HTTP, Playwright for tests.
