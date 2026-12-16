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
- **Organiser**: the first organiser account needs no code. Later organisers need an invite code.
- **Swiggy Partner**: the first partner account needs no code. Later partners need an invite code.
- Invite codes are created by an organiser in **Settings → Invite codes**. One use, 7-day expiry.
- One Google account can hold several roles. Add a role from the user menu → **Add another role**, and switch from the account menu.

## Real app: what is real

- **MongoDB** collections: `users`, `restaurants`, `events`, `checkins`, `tickets`, `offers`, `orders`, `payments`, `activity`, `notifications`, `invites`, `swiggy_connections`, `swiggy_clients`.
- **Server-validated actions** in `lib/server/service.ts`. Every write checks the signed-in user, active role and ownership.
- **Unique indexes** prevent duplicate check-ins, duplicate event tickets, duplicate surplus claims and duplicate redemption.
- **Atomic token redemption**: `findOneAndUpdate({ token, status: "valid" })`. Two phones scanning at once cannot both succeed.
- **Snapshots scoped by role**: students get only their own record, check-ins, tickets and orders; organisers see only their own events; partners see only their kitchen's bookings.
- **Payments**: organiser pays the Swiggy partner kitchen. Students never pay or order.
  - Bill = locked meals × meal price + reservation fee + surplus claims (claim price × claims).
  - Online: Razorpay Checkout + server-side HMAC signature verification.
  - Offline: organiser records cash/UPI with a generated reference. Partner sees it in Earnings.
  - Without `RAZORPAY_KEY_ID` / `RAZORPAY_KEY_SECRET`, the online button is disabled with a note and offline still works.
- **Surplus meals**: after the organiser locks the final count, the partner kitchen can release unused slots at a discount. The kitchen approves the offer, students claim a meal (free for them), and the claim price is added to the organiser's bill. Each claim adds one meal to the kitchen queue.
- **Swiggy MCP** (`mcp.swiggy.com/food`, OAuth 2.1 + PKCE with dynamic client registration):
  - Partner goes to **Swiggy Link → Connect Swiggy account**, authorises on Swiggy with phone + OTP.
  - Tokens are stored only in MongoDB, never sent to the browser.
  - Search restaurants via `search_restaurants` (after `get_addresses` when the account has a saved address).
  - Import a live menu via `get_restaurant_menu`. Imported dishes become selectable items for events.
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

4. Set `AUTH_SECRET` to a long random string:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

5. Optional: add `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET` from a Razorpay account to enable online checkout.

6. Run:

```bash
npm run build
npm start
```

Open `http://localhost:3000`. The guided demo is at `http://localhost:3000/demo`.

### First-run walkthrough

1. Sign in with Google → choose **Swiggy Partner** (first partner needs no code) → create the kitchen profile.
2. Sign in with another Google account → choose **Event Organiser** (first organiser needs no code) → create an event with that kitchen.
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

Starts a temporary in-memory MongoDB, runs the production server on port 3100, and checks 106 items: auth guards, onboarding and invite rules, role redirects, event creation, duplicate check-in, lock, acknowledgement, capacity limits, claims, atomic redemption, offline payments, bill maths, Swiggy OAuth redirect, all real pages in Chrome, mobile overflow and console errors. No real Google, Razorpay or Swiggy account is needed for this test.

## Known limits

- Real Google callback was not tested here because it needs your Google client ID and secret.
- Razorpay checkout was tested only for the "not configured" path; live payment needs your Razorpay keys and a test payment.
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
| API | `/api/auth/*`, `/api/session*`, `/api/onboarding`, `/api/state`, `/api/action`, `/api/payment/razorpay/*`, `/api/swiggy/*` |

## Tech

Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4, MongoDB Node driver 7, `jose` for signed sessions, Razorpay Checkout, Swiggy MCP over streamable HTTP, Playwright for tests.
