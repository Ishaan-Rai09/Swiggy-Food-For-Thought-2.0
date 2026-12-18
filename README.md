# Swiggy FlexiFest

Flexible meal booking for campus events.

- One app with two roles: **organiser** and **student**.
- Google sign-in. Roles are saved in MongoDB.
- Organiser runs the event, kitchen queue, check-ins, surplus offers and bills.
- Organiser connects their own Swiggy account to import menus and place real Swiggy orders.
- Students confirm attendance, check in, get a one-time meal token and can buy discounted surplus meals.
- Works as a phone app (PWA) with bottom tabs, safe-area spacing and offline fallback.

The old `/demo`, `/restaurant` area, partner role, setup code and invite codes are removed.

## Roles

- **Student**: any signed-in user can join. Profile: roll number, department, year, campus.
- **Organiser**: any signed-in user can join. No code needed. Each organiser sees only their own events and kitchens.
- One Google account can hold both roles and switch from the account menu.
- The server checks the role and ownership on every page and action.

## Real vs test mode

| Area | Status |
| --- | --- |
| Login, roles, events, check-ins, tokens, offers, orders, bills | Real, stored in MongoDB |
| Gate passes and meal tokens | Real, signed and one-time |
| Swiggy connect, search, menu import, cart, coupons, payment options, order, tracking | Real Swiggy calls, using the organiser's own account |
| Online checkout for event bills and student surplus meals | Test mode. No real money moves |
| Offline payment | Organiser records it, then confirms receipt |
| Demand estimate | Simple calculation from inputs and past campus events |

Swiggy order rules:

- The app never pretends an order is placed.
- `PENDING_PAYMENT` stays "payment pending" until confirmed.
- Placing an order needs an explicit confirmation tick.
- Swiggy order history is separate from FlexiFest event bills and student surplus orders.

## Main features

- **Booking flow**: organiser creates a request, accepts or revises it, then registration opens.
- **Final count**: the server calculates the final meals. The client cannot set it.
- **Shortfall**: if demand is above approved capacity, the organiser must confirm it first.
- **Kitchen queue**: shows locked event meals plus paid student surplus meals.
- **Surplus offers**: unused flexible slots go on sale at a discount after the count locks. Only paid orders enter the kitchen queue.
- **Tokens**: each meal gets one QR token. Redemption is atomic, so two scans cannot both succeed.
- **Gate pass**: signed QR tied to one event and one student.
- **Billing**: organiser invoice = final event meals × meal price + reservation fee. Student purchases never appear on it.
- **Data privacy**: students see only their own data. Organisers see only their events, kitchens and related students.
- **Phone app**: fixed bottom navigation, no hamburger, a "More" sheet for extra organiser pages, 16px inputs, and safe-area support.
- **Swiggy page**: connects with OAuth, encrypts tokens, imports menus, builds carts, applies coupons, places orders and tracks them.

## Security

- All actions check the signed-in user, active role and ownership on the server.
- JSON writes reject cross-origin requests. Cookies are `httpOnly`, `SameSite=Lax`, signed, and `secure` in production.
- OAuth state checks use constant-time comparison.
- Swiggy tokens are encrypted before storage and never sent to the browser.
- Body size is capped in bytes. Rate limits apply per user.
- Pending payments, duplicate tokens and overselling are blocked.
- Strict security headers are set, including CSP, HSTS and frame denial.
- Frontend copy does not expose env names, redirect URIs, database names, OAuth details or internal tool names.

Known limits:

- Rate limits live in memory per server instance. Use a shared store for strict global limits.
- Online checkout is test mode and has no real payment gateway.
- Offline payments are confirmed by the same organiser account.
- Production needs an `AUTH_SECRET` of at least 32 characters.

## Setup

1. Install packages and create the env file:

```bash
npm install
cp .env.example .env.local
```

2. Set these values in `.env.local`:

- `MONGODB_URI`: your MongoDB Atlas connection string.
- `MONGODB_DB`: database name, for example `flexifest`.
- `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`: from Google Cloud Console.
- `AUTH_SECRET`: a random string of 32+ characters.
- `APP_URL`: public base URL, for example `http://localhost:3000`.

Generate a secret:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

3. Google OAuth redirect URI:

```text
http://localhost:3000/api/auth/google/callback
```

4. Run the app:

```bash
npm run build
npm start
```

Open `http://localhost:3000`.

Notes:

- No setup code, invite code or Swiggy API key is needed in env.
- Each organiser connects their own Swiggy account on the **Swiggy Link** page.
- For production, allowlist the exact Swiggy redirect URI on your Swiggy Builders Club account.

## First run

1. Sign in with Google and pick **Organiser**.
2. Open **Swiggy Link** and connect your Swiggy account.
3. Search a restaurant and import its menu.
4. Create an event with that kitchen.
5. Accept the booking, then sign in as a student to register and check in.
6. Lock the final count, release surplus slots, redeem tokens and settle the bill.

To try both roles with one account: open the account menu, choose **Add another role**, then switch roles.

## Routes

- Public: `/`, `/login`, `/onboarding`, `/offline`
- Organiser: `/organiser`, `/organiser/events`, `/organiser/events/new`, `/organiser/events/[id]`, `/organiser/bookings`, `/organiser/check-in`, `/organiser/kitchen`, `/organiser/capacity`, `/organiser/pickups`, `/organiser/earnings`, `/organiser/analytics`, `/organiser/swiggy`, `/organiser/settings`
- Student: `/student`, `/student/offers`, `/student/orders`, `/student/ticket/[id]`
- API: `/api/auth/*`, `/api/session`, `/api/session/role`, `/api/onboarding`, `/api/state`, `/api/action`, `/api/payment/online/*`, `/api/swiggy/*`

## Verify

```bash
npm run lint        # 0 errors, some warnings
npm run build       # production build
npm run smoke:real  # 208 checks
```

`smoke:real` starts a temporary memory MongoDB and the production server on port 3100. It tests:

- Auth guards, role redirects and onboarding.
- Booking, check-in, passes, count lock and shortfall.
- Surplus reservation, payment and oversell protection.
- Token redemption and bill separation.
- Snapshot privacy between users and organisers.
- Security headers, cross-origin blocking, body limits and Swiggy guards.
- All pages in headless Chromium, mobile overflow, bottom navigation and console errors.

Not verified by the test:

- Live Google sign-in needs your Google credentials.
- Live Swiggy OTP and real order placement need a real Swiggy account.
- Camera QR scanning and PWA install need a real phone.
- Online checkout is test mode and moves no money.

## Tech

Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4, MongoDB driver 7, `jose`, Swiggy MCP, Playwright.
