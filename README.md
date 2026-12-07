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
cp .env.example .env   # then set DATABASE_URL (or run `neon link`, which writes .env.local)
npm run db:generate
npx prisma migrate deploy   # creates the tables
npm run dev            # http://localhost:4000/health

# App
cd frontend
npm install
cp .env.example .env   # then set EXPO_PUBLIC_API_URL
npm start
```

## Status

Project skeleton only. Features, architecture notes, assumptions and business answers will be
added as they are built.

## Brand assets

This is a take-home prototype. The logo and product photos in `frontend/assets/brand/` belong to
Worli Dairy and were taken from worlidairy.com. The rider, route-complete, curd and butter
illustrations were drawn for this app.
