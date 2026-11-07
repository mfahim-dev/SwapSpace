# SwapSpace API

Express + TypeScript + Prisma (PostgreSQL on Supabase). This API is the single source of truth for all clients: the website now, possibly a Flutter app later.

## Setup

```bash
cd api
npm install            # also runs `prisma generate`
cp .env.example .env   # then fill in values (see below)
npm run dev            # http://localhost:4000
```

The API starts without a database. `/health` then reports `"database": "not_configured"`.

### Connecting Supabase

1. Create a free project at supabase.com.
2. Open **Connect** (or Project Settings -> Database) and copy the connection strings.
3. In `.env`, set `DATABASE_URL` to the pooled one (port 6543) and `DIRECT_URL` to the direct/session one (port 5432).
4. Restart `npm run dev`. `GET /health` should now show `"database": "connected"`.

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Run with auto-reload |
| `npm test` | Run tests (Vitest + Supertest) |
| `npm run typecheck` | Type-check without building |
| `npm run build` / `npm start` | Compile to `dist/` and run it |
| `npx prisma migrate dev --name <name>` | Create and apply a migration |

## Structure

```
src/
  server.ts        starts the HTTP server
  app.ts           builds the Express app (middleware, routes, errors)
  config/env.ts    validates environment variables with Zod
  lib/prisma.ts    shared Prisma client
  routes/          URL -> controller
  controllers/     read request, call service, send response
  services/        business rules (the only place they live)
  middleware/      404 + central error handler
  utils/AppError.ts
tests/             API tests
```

## Endpoints so far

| Route | Response |
|---|---|
| `GET /health` | `200 { status: "ok", database, uptimeSeconds, timestamp }`, or `503` with `status: "degraded"` if the DB is unreachable |

All errors use `{ "error": { "code", "message", "details" } }`.
