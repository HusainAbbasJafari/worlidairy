# Worli Dairy

Daily milk subscription app with three roles (Consumer, Rider, Admin) in a single mobile app,
backed by one server.

| Folder | What it is |
| --- | --- |
| `frontend/` | Expo (React Native, TypeScript) app using Expo Router |
| `backend/` | Node + Express (TypeScript) API with PostgreSQL via Prisma |

## Setup

Requires Node 22+ and a PostgreSQL connection string (for example a free Neon database).

```bash
# Server
cd backend
npm install
cp .env.example .env   # set DATABASE_URL (or run `neon link`) and JWT_SECRET
npm run db:generate
npx prisma migrate deploy   # creates the tables
npm run dev            # http://localhost:4000/health

# App
cd frontend
npm install
# A phone on the same Wi-Fi finds the server by itself; set EXPO_PUBLIC_API_URL only for a hosted server.
npm start
```

## Status

Done: database, demo data, sign-in, and the customer subscription flow (subscribe, skip, pause,
change quantity, one-time extras, delivery details). Architecture notes and business answers will be
added as they are built.

## Brand assets

This is a take-home prototype. The logo and product photos in `frontend/assets/brand/` belong to
Worli Dairy and were taken from worlidairy.com. The rider, route-complete, curd and butter
illustrations were drawn for this app.

## Demo data

```bash
cd backend
npm run db:seed              # on an empty database
npm run db:seed -- --reset   # DELETES everything and seeds again, with today's routes
```

All names, phone numbers and addresses are made up.

| Account | Phone |
| --- | --- |
| Admin | 9000000001 |
| Rider 1 / Rider 2 | 9000000011 / 9000000012 |
| Consumer with history | 9000000101 |
| Consumer with low balance | 9000000102 |
| New consumer, no subscription | 9000000200 |

Sign in with any of these numbers and the OTP **123456**. No SMS is sent; the code is fixed for
everyone. An unknown number creates a new customer account.

## Assumptions

- Prices from worlidairy.com: milk ₹60, ghee 400 ml ₹840, paneer 200 g ₹150, butter ₹150.
- Assumed: the ₹60 milk is 500 ml, butter is 200 g; 1 L milk ₹110, curd ₹60 and yogurt ₹60.
