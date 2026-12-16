# Swiggy FlexiFest

Flexible meal booking for campus events. This repo now has two parts:

- **Real app at `/`** — Google sign-in, roles in MongoDB, real shared data, real one-time QR tokens, Swiggy MCP menu import, and online/offline payments.
- **Original demo at `/demo`** — the unchanged browser-only pitch walkthrough (LocalStorage, scripted scenario).

## Real app: roles and login

Google sign-in only proves **who you are** (verified email). The role is stored separately on the user record in MongoDB and checked on the server for every page and API call.

1. User signs in with Google → user record created in `users` with no role.
2. No role → redirected to `/onboarding`.
3. User picks a role: Student, Event Organiser or Swiggy Partner.
4. Role saved in MongoDB. Session cookie only holds the user id, signed with `AUTH_SECRET`.
5. Each area (`/organiser/*`, `/student/*`, `/restaurant/*`) checks the role in its server layout and redirects wrong roles to their own home.

Role rules:

- **Student** is open to any signed-in user. Profile: roll number, department, year, campus.
- **Organiser**: the very first organiser account needs the server setup code (`SETUP_CODE`). Later organisers need an invite code.
- **Swiggy Partner**: the very first partner account needs the server setup code (`SETUP_CODE`). Later partners need an invite code.
- Invite codes are created by an organiser in **Settings → Invite codes**. One use, 7-day expiry.
- One Google account can hold several roles. Add a role from the user menu → **Add another role**, and switch from the account menu.

## Real app: what is real

- **MongoDB** collections: `users`, `restaurants`, `events`, `checkins`, `tickets`, `offers`, `orders`, `payments`, `payment_intents`, `payment_locks`, `setup_locks`, `activity`, `notifications`, `invites`, `swiggy_connections`, `swiggy_clients`.
- **Server-validated actions** in `lib/server/service.ts`. Every write checks the signed-in user, active role and ownership.
- **Unique indexes** prevent duplicate check-ins, duplicate event tickets, duplicate student orders and duplicate redemption.
- **Atomic token redemption**: `findOneAndUpdate({ token, status: "valid" })`. Two phones scanning at once cannot both succeed.
- **Snapshots scoped by role**: students get only their own record, check-ins, tickets and orders; organisers see only students registered to their events; partners see only students who checked in or claimed meals at their kitchen. Student emails and kitchen phone numbers are hidden from other roles. Valid meal tokens are masked for organisers and partners, so a token only works when the student shows it.
- **Signed gate passes**: the student check-in QR is signed with HMAC using `AUTH_SECRET` and tied to one event and student. The organiser QR scan is rejected unless the pass verifies and has not expired.
- **Booking workflow**: the organiser creates a booking request (guaranteed meals + flexible capacity). The event stays `requested` and students cannot register until the kitchen accepts, revises the capacity down, or rejects it. Only accepted capacity becomes `guaranteedMeals` + `flexibleCapacity` / `maxApprovedCapacity`.
- **Final quantity**: the server computes it from real demand: `min(max(approvedGuaranteed, eligibleMealRequests), maxApprovedCapacity)` — a client-submitted quantity is ignored. If demand exceeds approved capacity, locking fails unless the organiser explicitly confirms the shortfall, and the shortfall is stored and shown to both sides.
- **Payments (two independent flows)**:
  - **Organiser invoice** = locked final event meals × meal price + agreed reservation fee. It never includes student purchases. Online: built-in sandbox checkout (`/api/payment/online/intent` then `/api/payment/online/confirm`) with bill recheck and per-event lock. Offline: organiser records cash/UPI; it stays `pending` until the kitchen taps **Confirm received** in Earnings. Payments have a unique reference index.
  - **Student surplus purchases** = separate order records (`orders` collection) with their own sandbox checkout (`claimOffer` reserves a slot, `payOrder` succeeds or fails). Students pay the discounted offer price directly; the organiser is never charged and the kitchen sees the order as separate student revenue.
- **Security**: `AUTH_SECRET` must be at least 32 characters in production (sign-in is refused otherwise); 7-day sessions; rate limits on sign-in, actions, payments and Swiggy calls; 64 KB request body cap; security headers (CSP, frame deny, nosniff, referrer and permissions policy); Swiggy tokens encrypted at rest; signed invite/claim/redemption rules; service worker never caches role pages.
- **Surplus meals / unused flexible capacity**: after the organiser locks the final count, only unused flexible capacity (`approvedFlexible − additional event meals confirmed`) can be released by the kitchen as discounted campus offers, and only before the preparation cutoff. Offers need explicit kitchen approval, have limited quantity and an expiry. Any campus-eligible student (event registration not required) can reserve a slot atomically for 15 minutes, then pay through the clearly labelled FlexiFest sandbox checkout. Failed, cancelled or expired payments release the slot safely. Concurrent reservations cannot oversell. A one-time pickup token is issued only after payment; each paid order adds one meal to the kitchen queue, and duplicate redemption is blocked atomically.
- **Swiggy MCP** (`mcp.swiggy.com/food`, OAuth 2.1 + PKCE with dynamic client registration): only an active partner kitchen can connect, search or import.
  - Partner goes to **Swiggy Link → Connect Swiggy account**, authorises on Swiggy with phone + OTP.
  - Tokens are encrypted with AES-256-GCM before they are stored in MongoDB, never sent to the browser.
  - Discover live tools with MCP `tools/list` (`GET /api/swiggy/tools`, cached briefly) and only call tools that the connected account actually exposes.
  - Search restaurants via `search_restaurants` (after `get_addresses` when the account has a saved address).
  - Import a live menu via `get_restaurant_menu`, preserving dish prices. Imported dishes become selectable items for events.
  - FlexiFest's own event reservations, surplus offers and student sandbox checkout are not presented as Swiggy orders; cart/order tools appear in the UI only if Swiggy actually exposes them for that account.
  - Localhost works without production approval. Production HTTPS needs the exact redirect URI allowlisted by Swiggy Builders Club.

## Real app: setup

1. Install and create `.env.local` (see `.env.example`):

```bash
npm install
cp .env.example .env.local
```

2. **MongoDB Atlas**: create a free cluster, add a database user, whitelist your IP, and paste the connection string into `MONGODB_URI`.

3. **Google OAuth** (Google Cloud Console → APIs & Services → Credentials → Create credentials → OAuth client ID → Web application):
   - Authorised JavaScript origin: `http://localhost:3000`
   - Authorised redirect URI: `http://localhost:3000/api/auth/google/callback`
   - Put the client ID and secret in `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`.

4. Set `AUTH_SECRET` to a long random string (32 characters or more):

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

5. Set `SETUP_CODE` to a private code. The first organiser and the first partner kitchen must enter it on onboarding. Share it only with them.

6. Online payments need no keys: the sandbox checkout works out of the box.

7. Run:

```bash
npm run build
npm start
```

Open `http://localhost:3000`. The guided demo is at `http://localhost:3000/demo`.

### First-run walkthrough

1. Sign in with Google → choose **Swiggy Partner** → enter `SETUP_CODE` → create the kitchen profile.
2. Sign in with another Google account → choose **Event Organiser** → enter `SETUP_CODE` → create an event with that kitchen.
3. Sign in as a student → choose **Student** → confirm attendance, check in, choose lunch, show the token.
4. To test all roles with one Google account: as organiser, create an invite code in Settings, then use the account menu → **Add another role** and enter the code.

## Demo (`/demo`)

The original prototype stays at `/demo` and still uses LocalStorage only. It does not read or write MongoDB.

```bash
npm run smoke        # 70 checks, Playwright + Chrome, production build
npm run visual       # screenshots + PWA checks
node scripts/mobile-check.mjs   # 60 route/width checks
```

Demo scenario: 100 registered, 80 confirmed, 60 guaranteed + 20 flexible, 68 lunch requests, lock 68, release 12 slots at ₹80, 5 purchases, kitchen 73 meals, organiser bill ₹7,000 vs ₹8,000 fixed, saving ₹1,000. It also shows the case where FlexiFest is not cheaper (80 meals → ₹8,200).

## Real app test

```bash
npm run smoke:real
```

Starts a temporary in-memory MongoDB, runs the production server on port 3100, and runs 177 checks: auth guards, setup code and invite rules, role redirects, booking request → kitchen accept/revise/reject, signed gate passes, duplicate check-in, server-computed lock quantity and shortfall confirmation, unused flexible capacity limits, independent student reservation/payment success and failure, concurrent oversell prevention, atomic redemption, organiser bill excluding student purchases, sandbox online/offline payments, snapshot scoping, security headers, Swiggy OAuth redirect and tool-discovery guards, all real pages in headless Chromium (falls back from Chrome), mobile overflow and console errors. No real Google or Swiggy account is needed for this test.

## Known limits

- Real Google callback was not tested here because it needs your Google client ID and secret.
- Online payment is a realistic sandbox checkout, not a real gateway. It records a confirmed payment in MongoDB and shows a receipt, but no bank or UPI money moves.
- Rate limits are kept in server memory. On Vercel each instance counts separately; use a shared store (for example Upstash) if you need strict global limits.
- Swiggy OAuth start and dynamic client registration were tested live. A full Swiggy connect and menu import needs a Swiggy account to complete the phone + OTP step.
- The demand forecast is a deterministic heuristic, not a trained model and not live Swiggy data.
- Camera QR scanning and the install prompt still need a real phone to confirm.

## Routes

| Area | Routes |
| --- | --- |
| Public | `/`, `/login`, `/onboarding`, `/offline` |
| Organiser | `/organiser`, `/organiser/events`, `/organiser/events/new`, `/organiser/events/[id]`, `/organiser/check-in`, `/organiser/analytics`, `/organiser/settings` |
| Student | `/student`, `/student/offers`, `/student/orders`, `/student/ticket/[id]` |
| Partner | `/restaurant`, `/restaurant/orders`, `/restaurant/kitchen`, `/restaurant/capacity`, `/restaurant/pickups`, `/restaurant/earnings`, `/restaurant/swiggy` |
| Demo | `/demo`, `/demo/organiser/*`, `/demo/student/*`, `/demo/restaurant/*` |
| API | `/api/auth/*`, `/api/session*`, `/api/onboarding`, `/api/state`, `/api/action`, `/api/payment/online/*`, `/api/swiggy/*` |

## Tech

Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4, MongoDB Node driver 7, `jose` for signed sessions, Lenis smooth scroll, Swiggy MCP over streamable HTTP, Playwright for tests.
