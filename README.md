# Worli Dairy

A daily milk subscription app with three roles (Consumer, Rider and Admin) in one React Native app,
sharing one hosted backend.

## Try it

| What | Link |
| --- | --- |
| Android APK | Expo build page (link shared in the submission form) |
| Web app (all three roles, admin panel included) | https://worli-dairy.expo.app |
| API | https://worli-dairy-api-hl0o.onrender.com (`/health`) |

The API runs on Render's free plan. After 15 idle minutes it sleeps, and the first request then takes
up to a minute while it wakes. After that, it responds quickly.

### Logins

Sign in with the phone number and the OTP **123456**. No SMS is sent; the code is fixed for every number.

| Role | Account state | Login (phone) | OTP |
| --- | --- | --- | --- |
| Consumer | Active subscription, wallet balance, a running streak, 7 days of history | 9000000101 | 123456 |
| Consumer | New account with no subscription | 9000000200 (or any new 10-digit number) | 123456 |
| Rider | Has a route assigned for today | 9000000011 (second rider: 9000000012) | 123456 |
| Admin | Full access | 9000000001 | 123456 |

Razorpay is in test mode: pay with card `4111 1111 1111 1111` (any future expiry and CVV) or UPI ID
`success@razorpay`. No real money moves.

Customers can also sign in with an email code, with an email and password, or with Google. On the web,
Google sign-in works only for accounts added as test users, because the consent screen is in testing mode.

## Architecture

```
 Expo app (Android APK + web)             Express API (Render, Singapore)        Postgres (Neon, Singapore)
 ┌──────────────────────────────┐  HTTPS  ┌───────────────────────────────┐  SQL  ┌──────────────────┐
 │ customer/  rider/  admin/    │ ──────▶ │ auth · customer · rider ·     │ ────▶ │ Prisma schema,   │
 │ one app, role-guarded stacks │  JSON   │ wallet · admin · offers       │       │ 10 migrations    │
 │ rider queue in device storage│         │ delivery engine (on demand)   │       └──────────────────┘
 └──────────────────────────────┘         └──────────────┬────────────────┘
                                                         │ orders, signature check, webhook
                                                         ▼
                                                  Razorpay (test mode)
```

- **One app, three roles.** Expo Router sends each role to its own screens (`src/app/customer`, `rider`,
  `admin`). The server checks the role from the database on every request; the app's own check is only
  for display.
- **One source of truth.** There are no copies of orders. A customer's skip, the rider's route and the
  admin's demand sheet are all read from the same subscriptions, pauses and add-ons. Before the cutoff,
  the demand sheet uses the same planner that locks orders (`planDay`); after it, the locked stops.
- **Delivery engine without a cron job** (`backend/src/delivery/engine.ts`). Any request that needs
  stops first brings them up to date with the server clock. From the cutoff, it locks the day's orders
  into stops at frozen prices. A stop the wallet cannot pay for is held back as `LOW_BALANCE`. From the
  lockout, open stops become Not delivered (missed window). This is idempotent and safe to run in
  parallel: concurrent requests share one run, and the fixed stop ids make duplicates impossible.
- **Money.** Amounts are integer paise. The customer is charged only when a stop is marked Delivered, in
  the same transaction as the stop change and the wallet line. Each wallet line has a unique idempotency
  key (`delivery:<stop>`, `razorpay:<payment>`, `milestone:<customer>:<days>`), so a second charge or
  credit fails at the database.
- **Razorpay.** The server creates the order and fixes its amount (and any offer bonus). The app opens
  Razorpay's checkout, and the server credits the wallet only after checking the payment signature (or a
  signed webhook). The key secret never leaves the server.
- **Time.** All dates are IST `YYYY-MM-DD` strings and every rule uses the server's clock. The cutoff
  (20:00) and lockout (07:00) are admin settings.
- **Offline rider.** Each tap gets a `clientActionId` and is queued on the phone until the server accepts
  it. See question 3.

| Folder | Stack |
| --- | --- |
| `frontend/` | Expo SDK 58, React Native 0.88, Expo Router, TypeScript |
| `backend/` | Node 22, Express 5, zod, Prisma 7, PostgreSQL (Neon), vitest (198 tests) |

## Setup

Requires Node 22+ and a PostgreSQL connection string (for example a free Neon database).

```bash
# Server
cd backend
npm install
cp .env.example .env        # DATABASE_URL, JWT_SECRET; RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET for payments
npx prisma migrate deploy   # creates the tables
npm run db:seed             # demo data (add -- --reset to wipe and seed again)
npm run dev                 # http://localhost:4000/health
npm test                    # unit and route tests

# App
cd frontend
npm install
npm start                   # a phone on the same Wi-Fi finds the server by itself
```

Hosting: `render.yaml` deploys the API to Render. The web app goes to EAS Hosting with
`npx expo export -p web && npx eas-cli deploy --prod`. The APK is built with
`npx eas-cli build -p android --profile preview`. Builds take the API address from `EXPO_PUBLIC_API_URL`
in `frontend/eas.json`.

## What is built

**Consumer:**
- Sign-in (OTP).
- Catalogue with unit, price, photos, favourites and ratings.
- Subscriptions: daily, alternate days or chosen weekdays.
- Skip a day, pause a date range (vacation) or change quantity, with the first changeable day always shown.
- One-time add-ons.
- Wallet with Razorpay, a statement line for every charge, credit, bonus and saving, and a low-balance
  warning under 2 days.
- Delivery calendar.
- Structured address with a location pin, and delivery instructions.
- Delivery streak and milestone badges.

**Rider:**
- Ordered route with address, items and instructions.
- Hub load summary.
- Google Maps directions and call button.
- Delivered or Not delivered with a reason.
- Proof of delivery: GPS location and server timestamp.
- Server-enforced 7 AM lockout.
- Offline queue that syncs without duplicates.

**Admin:**
- Today's delivery status per route; it refreshes as riders work.
- Tomorrow's demand sheet (live before the cutoff, locked after), with CSV export.
- Customers with subscriptions and wallet, and manual credit or debit with a reason.
- Riders: add riders, assign customers, reorder a route.
- Products with photo upload.
- Offers with usage and total discount.
- Cutoff and lockout settings.
- Daily revenue and delivered rate.

**Offers and streaks** (all worked out on the server):
- Recharge bonus: ₹100 on a ₹2,000 recharge.
- Intro price: a "welcome week" of 500 ml milk at ₹1 for new customers.
- Streak rewards: ₹20 at 7 days, ₹60 at 30 and ₹200 at 90, each paid once ever.

### Vacation and the streak

A vacation pause **freezes** the streak; it does not break it. The streak counts delivered days in a
row:
- **Freezes:** a paused or skipped day, or a missed window. These are not the customer's failure.
- **Breaks:** a day the wallet could not pay for (`LOW_BALANCE`), or a delivery that failed on the
  customer's side: not available, gate locked, or address not found.

Pausing for a trip is exactly the behaviour we want: it saves milk that would be wasted, so it should
never cost a 25-day streak. If it did, customers would leave deliveries running while away, or cancel
and resubscribe. A failed payment is what the brief wants the streak to reward, so that breaks it.

## Assumptions

- Prices are from worlidairy.com: milk ₹60, ghee 400 ml ₹840, paneer 200 g ₹150, butter ₹150.
  I assumed the ₹60 milk is 500 ml and the butter 200 g. I chose 1 L milk at ₹110, curd ₹60 and
  yogurt ₹60.
- Deliveries are anywhere in India (any 6-digit PIN code). Routes are assigned by the admin.
- A stop is charged when delivered, not when it locks, so a missed delivery never needs a refund.
- A new number signing in becomes a customer. Riders and admins are created by an admin only.
- A customer needs a delivery address and a phone number before the first order.

## Business questions

**1. A customer taps "skip tomorrow" at 8:05 PM, 5 minutes after cutoff. What should the app do?**

Refuse to skip tomorrow, say so plainly, and offer the next day instead. At 8:00 PM tomorrow's stops were
locked: the dairy has ordered milk against them and the rider's load is fixed. After the cutoff, the
home screen shows "Locked at 8:00 PM. Changes now apply from Thu, 10 Dec", and the skip button changes
to "Skip Thu, 10 Dec". The server decides with its own clock. If an old screen still sends a request
for the locked day, it gets a clear refusal naming the first day that can change, never a silent change
to a different date. Being strict here protects procurement. If skips were honoured "just this once",
the demand sheet would stop being trustworthy, and wastage would grow.

**2. A rider marks a stop Not delivered. What happens to the wallet, the unsold milk and the notifications?**

- **Wallet:** nothing is deducted, because customers pay only for Delivered stops. There is never a
  refund to get wrong.
- **Customer:** the calendar shows the day as Not delivered with the reason (gate locked, unavailable,
  address not found). Those reasons are on the customer's side, so they end the streak. A missed
  window is the rider's fault, so it does not.
- **Unsold milk:** it goes back with the rider. The admin's Today screen counts not-delivered stops per
  route, so the hub knows what to expect back and can sell it the same morning.
- **Next:** a push notification with the reason and a one-tap "deliver tomorrow instead". Push
  notifications are not built yet (see 8).

**3. A rider marks Delivered offline at 6:55 AM and syncs at 7:20 AM. How do you decide, without trusting the phone's clock?**

The phone never says *when* the tap happened. It says *how long ago*. At the tap, the app records a
monotonic timer: time since the app started, which changing the clock does not affect. On sync it sends
`ageMs` (25 minutes). The server subtracts that from its own receive time: 7:20 − 25 min = 6:55, before
the 7:00 lockout, so the stop is accepted and charged once. The action's `clientActionId` makes retries
and duplicate syncs harmless.

If the app restarted before syncing, the age is lost. A late sync is then refused rather than guessed,
because a refusal is safer for the customer's wallet. The phone's wall-clock time is stored for audit
only.

**4. Beyond adding up subscriptions, how would you estimate tomorrow's demand more accurately?**

Today the sheet is the exact sum of subscriptions, minus skips and vacations, plus add-ons, minus orders
held back for low balance. On top of that:
- **New sign-ups:** use the recent conversion rate of new accounts to first delivery, since their orders
  appear late.
- **Late changes:** add a buffer from the history of last-minute changes, by weekday.
- **Vacations:** watch pause patterns. A spike in pauses for the same week signals a long weekend
  before the cutoff does.
- **Festivals:** a festival calendar (Diwali, Ganesh Chaturthi, Navratri), with each product's lift
  learnt from previous years' add-ons. Paneer, ghee and curd jump; milk may dip while families travel.
- **Weather:** curd and buttermilk rise in summer.
- **Rounding:** round up to crate size, and track forecast against actual each day.

**5. Which feature does most to reduce wastage?**

The 8 PM lock, and a demand sheet built from the same planner. Before the cutoff, the admin sees a live
projection that already removes every skip, vacation day and held-back low-balance order. After it,
the sheet is final and the rider routes match it stop for stop. Nothing is produced for an order that
can still change, and nothing is delivered to a wallet that cannot pay. The low-balance hold also
stops the dairy sending out milk it would never be paid for. The calendar and the clear "applies from"
messages help too: customers skip before 8 PM instead of leaving a crate at a locked door.

**6. Which single metric goes at the top of the admin home screen?**

**Delivered before the 7 AM lockout: X of Y stops today** (with the percentage).

It is the promise the business sells: milk at the door before 7. Every failure shows up in it, whether
a late rider, a wrong address, a gate locked or a stop never sent out. It updates live as riders work,
so at 6:30 the admin can see which route is behind and phone that rider while there is still time. Revenue
and demand are important, but they are known by 8 PM the night before. This is the number the admin can
still change in the morning.

**7. Which mechanic keeps customers subscribed, and how do you stop abuse?**

The **delivery streak with milestone rewards** (₹20, ₹60, ₹200 at 7, 30 and 90 days). It rewards
exactly what keeps the business healthy: staying subscribed and keeping the wallet topped up. A
low-balance day breaks the streak, so customers recharge on time.

**Against abuse:**
- Everything is worked out on the server from stops it delivered and charged. Nothing the app sends
  counts.
- Each milestone is paid once ever, enforced by a unique key.
- Offer uses are capped per customer at the database.
- **Many accounts:** welcome offers are only for customers with no delivered order, and an order needs
  an OTP-verified phone and a delivery address.
- **Next:** match the same address, pin or device across accounts, and pay intro discounts as a credit
  only after the first paid week.

**8. What did you cut, and what would you build next with one more week?**

**Cut:**
- Push notifications.
- Complaints with photos and the refund queue.
- Empty-bottle tracking.
- Cash on delivery.
- A monthly statement PDF.
- Referrals, levels and scratch cards.
- Photo proof of delivery: GPS and the server timestamp are recorded instead.
- iOS builds.

**Next week:**
1. Push notifications for delivered, not delivered and low balance. They drive both retention and
   on-time recharges.
2. Complaints with a photo and one-tap refund to wallet in an admin queue.
3. Bottle returns, counted at each stop.
4. Auto-recharge with UPI Autopay, so low-balance days disappear.
5. Route optimisation from the pinned locations.
6. Better hosting: a paid always-on instance, and real SMS OTP.

## AI tools

I used an AI coding assistant throughout:
- Scaffolding screens and routes.
- Writing and reviewing tests.
- Refactoring.
- Debugging.
- Drafting this README.

I decided the design myself and reviewed every change: the delivery engine, the offline timing rule,
the idempotency keys, the offer and streak rules, and the data model. The commit history shows the
work in small steps.

## Brand assets

This is a take-home prototype. The logo and product photos in `frontend/assets/brand/` belong to
Worli Dairy and were taken from worlidairy.com. The rider, route-complete, curd and butter illustrations
were drawn for this app. All names, phone numbers and addresses in the demo data are made up.
