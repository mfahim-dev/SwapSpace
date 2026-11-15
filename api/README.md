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
4. Set `SUPABASE_URL` to `https://<project-ref>.supabase.co` (Project Settings -> API). It is public, not a secret. The API uses it to download Supabase's **public** signing keys and check login tokens.
5. Run `npx prisma migrate dev` to create the tables.
6. Restart `npm run dev`. `GET /health` should now show `"database": "connected"`.
7. **Profile photos (optional):** set `SUPABASE_SECRET_KEY` to the project's **secret** key (Project Settings -> API Keys: `sb_secret_...`, or the legacy `service_role` key). It stays in `api/.env` only, never in the website. Then run `npm run storage:setup` once: it creates the **private** bucket `profile-photos`. Without the key, photo uploads answer `503 PHOTOS_NOT_CONFIGURED` and everything else works. `PHOTO_REVIEW=on` makes new photos wait for a moderator; the default `off` (pilot) puts them on the profile at once, and moderators can remove them.

### Authentication

Clients sign in with Supabase Auth and send the access token on every protected request:

```
Authorization: Bearer <access_token>
```

The API checks the token's signature (ES256, keys from `<SUPABASE_URL>/auth/v1/.well-known/jwks.json`), issuer, audience and expiry. The user id always comes from the token, never from the request.

**Campus only:** the token's email domain must match exactly one of `ALLOWED_EMAIL_DOMAINS` (default `cuiatd.edu.pk`), otherwise `403 EMAIL_DOMAIN_NOT_ALLOWED`. Supabase's **Confirm email** setting must stay on, so nobody can sign up with a campus address they don't own.

**Suspended accounts:** every request gets `403 ACCOUNT_SUSPENDED`. Set `SUPPORT_EMAIL` in `api/.env` so the message (and the public `GET /auth/config`) tells the student where to write; the app sends no emails, the admin answers by hand and reinstates.
**Roles and suspension:** on every signed-in request the API reads the user's `role` and `account_status` from `profiles` (never from the token). Suspended users get `403 ACCOUNT_SUSPENDED` everywhere. Routes for staff use `requireRole("moderator", "admin")`, others get `403 FORBIDDEN`. Changes take effect on the next request.

**First admin:** sign in to SwapSpace once (so your profile exists), then run `npm run account:set -- --email <you>@cuiatd.edu.pk --role admin`. Only someone with the database credentials in `.env` can do this.

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Run with auto-reload |
| `npm test` | Run tests (Vitest + Supertest) |
| `npm run typecheck` | Type-check without building |
| `npm run build` / `npm start` | Compile to `dist/` and run it |
| `npx prisma migrate dev --name <name>` | Create and apply a migration |
| `npm run account:set -- --email <email> --role admin` | Change a user's role (`member`/`moderator`/`admin`) |
| `npm run account:set -- --email <email> --status suspended` | Suspend (or `active` to reinstate) a user |
| `npm run account:relink -- --email <email>` | Recovery: the sign-in was deleted in the Supabase dashboard and the student signed up again (`409 EMAIL_IN_USE`). Re-creates the sign-in with the profile's id and asks for a new password; needs `SUPABASE_SECRET_KEY` |
| `npm run storage:setup` | Create the private Supabase Storage bucket for profile photos (once; safe to repeat) |
| `npm run contacts:purge` | Delete shared contacts of cancelled/rejected exchanges and of ones completed over 7 days ago (run daily) |
| `npm run spots -- list` | Campus meeting places (`add --name "..." [--description "..."] [--order n]`, `hide --name`, `show --name`). Real places only |

## Structure

```
src/
  server.ts        starts the HTTP server
  app.ts           builds the Express app (middleware, routes, errors)
  config/env.ts    validates environment variables with Zod
  lib/prisma.ts    shared Prisma client
  lib/auth/        checks Supabase login tokens (JWT)
  routes/          URL -> controller
  controllers/     read request, call service, send response
  services/        business rules (the only place they live)
  schemas/         Zod schemas: what each endpoint accepts
  middleware/      requireAuth, requireRole, 404, central error handler
  utils/           AppError, parseInput (Zod -> 400 VALIDATION_ERROR)
scripts/           developer commands (account:set, account:relink, spots, contacts:purge)
tests/             API tests
```

## Endpoints so far

| Route | Response |
|---|---|
| `GET /health` | `200 { status: "ok", database, uptimeSeconds, timestamp }`, or `503` with `status: "degraded"` if the DB is unreachable |
| `GET /api/v1/auth/config` | Public. `200 { allowedEmailDomains: ["cuiatd.edu.pk"] }` for the sign-up form |
| `GET /api/v1/categories` | Public. `200 { items: [{ id, slug, name, description }] }`, active categories in display order (cached 5 min) |
| `GET /api/v1/listing-options` | Public. `200 { types, exchangeModes, conditions, availability, availabilityDays, availabilityParts, limits }`: labels and form rules (which modes fit which type; availability as a 7-day × 3-part weekly grid) |
| `GET /api/v1/listings` | Signed in. Browse active listings of active students: `?q=sql joins&category=databases&type=skill&mode=free_help,skill_exchange&availability=tue_morning&sort=newest&page=1&limit=20`. Lists match ANY value; filters combine with AND; every search word must appear (title or description, literal match). `200` page; `400` for unknown values/category |
| `POST /api/v1/listings` | Signed in. Body `{ type, categoryId, title, description, exchangeModes, condition?, availability?, rightsDeclaration? }`. `201` listing + `Location`. `400 VALIDATION_ERROR` (incl. modes that don't fit the type, unknown/inactive category, `ownerId` sent), `409 PROFILE_INCOMPLETE` without a display name |
| `GET /api/v1/listings/:id` | Signed in. `200` listing with `viewerCan { edit, archive }`. Archived listings only for the owner (and moderators); others, missing and malformed ids get `404 NOT_FOUND` |
| `PATCH /api/v1/listings/:id` | Owner only, active only. Partial body; `type` can't change. Rules checked on the merged listing. `400` / `403 FORBIDDEN` / `404` / `409 LISTING_ARCHIVED` |
| `POST /api/v1/listings/:id/archive` | Owner only. `200` archived listing; `409 LISTING_ARCHIVED` if already archived |
| `GET /api/v1/me/listings` | Signed in. `?status=active\|archived&page=1&limit=20` (max 50). `200 { items, page, limit, total, totalPages }`, newest first. `400` for bad paging values |
| `GET /api/v1/needs` | Signed in. Browse open needs of active students; same filters as `GET /listings` (`type` = wanted types, `mode` = accepted modes) |
| `POST /api/v1/needs` | Signed in. Body `{ categoryId, title, description, desiredTypes[], acceptableModes[], availability? }`; every mode must fit a desired type. `201` + `Location`; `400`; `409 PROFILE_INCOMPLETE` |
| `GET /api/v1/needs/:id` | Signed in. Closed needs only for owner/staff, else `404` |
| `PATCH /api/v1/needs/:id` | Owner, open only. `400` / `403` / `404` / `409 NEED_CLOSED` |
| `POST /api/v1/needs/:id/close` | Owner. `200` closed need; `409 NEED_CLOSED` if already closed |
| `GET /api/v1/me/needs` | Signed in. `?status=open\|closed&page=` |
| `GET /api/v1/me` | Signed in. `200` own profile (created on first call). `401 UNAUTHENTICATED` / `INVALID_TOKEN` / `TOKEN_EXPIRED`, `403 EMAIL_DOMAIN_NOT_ALLOWED` |
| `PATCH /api/v1/me` | Signed in. Body `{ displayName?, bio? }` (at least one). `200` updated profile. `400 VALIDATION_ERROR` with `details.issues[]` for invalid or unknown fields (e.g. `role`) |

Full contract: [`docs/openapi.yaml`](../docs/openapi.yaml).

All errors use `{ "error": { "code", "message", "details" } }`.
