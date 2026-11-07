# SwapSpace: Learning Notes

Revision notes for my evaluation. One section is added for each milestone or slice: what was built, the concepts behind it, and questions I should be able to answer.

**Contents**
1. [The big picture](#1-the-big-picture)
2. [Folder structure](#2-folder-structure)
3. [Following one request](#3-following-one-request)
4. [Technologies and why](#4-technologies-and-why)
5. [The database](#5-the-database)
6. [Git, PRs and CI](#6-git-prs-and-ci)
7. [Slice log](#7-slice-log)

---

## 1. The big picture

```
┌──────────────┐   HTTP + JSON    ┌──────────────┐    SQL     ┌──────────────┐
│   Website    │ ───────────────> │     API      │ ─────────> │   Database   │
│ React (web/) │ <─────────────── │ Express(api/)│ <───────── │  PostgreSQL  │
│  "the face"  │                  │ "the brain"  │            │ (Supabase)   │
└──────────────┘                  └──────────────┘            └──────────────┘
  (a future Flutter app plugs in here, using the same API)
```

In classic PHP, one file queries MySQL **and** prints HTML. Here the jobs are split:
- The **API** returns only data (JSON) and holds **all** business rules.
- The **website** only displays data and calls the API. It never touches the database.

This is a **client–server architecture with a REST API**.

**Why split?**
1. **Multiple clients:** a mobile app can reuse the same API later without rewriting logic.
2. **Security:** DB passwords never reach the browser, and rules are checked on the server, where users can't tamper with them.
3. **One source of truth:** a rule like "only the recipient can accept a request" exists in one place.

---

## 2. Folder structure

```
SwapSpace/
├── CLAUDE.md                project guide: rules, scope, decisions
├── .gitignore               files git never uploads (.env, node_modules, dist…)
├── .github/workflows/
│   └── api-ci.yml           GitHub Actions: runs checks on every PR
├── docs/                    documentation (these notes, later ERD, HCI evidence)
└── api/
    ├── package.json         dependencies + scripts (like composer.json / .csproj)
    ├── package-lock.json    exact installed versions (reproducible installs)
    ├── .env                 MY secrets. Never committed
    ├── .env.example         template of required variables. Committed
    ├── tsconfig*.json       TypeScript compiler settings
    ├── vitest.config.ts     test runner settings
    ├── prisma.config.ts     where Prisma finds the schema and DB
    ├── prisma/schema.prisma database table definitions
    ├── tests/               automated tests
    └── src/
        ├── server.ts        entry point: starts listening on port 4000
        ├── app.ts           assembles middleware, routes, error handling
        ├── config/env.ts    reads + validates .env with Zod
        ├── lib/prisma.ts    one shared DB client
        ├── routes/          URL + method → controller
        ├── controllers/     read request, call service, send response
        ├── services/        business rules (the important part)
        ├── middleware/      code that runs around every request (404, errors)
        ├── utils/AppError.ts our custom error type
        └── generated/       written by Prisma. Never edit, never commit
```

**Useful scripts** (run inside `api/`):

| Command | Does |
|---|---|
| `npm run dev` | Start server, auto-restart on save |
| `npm test` | Run automated tests |
| `npm run typecheck` | Check types without running |
| `npm run build` | Compile TypeScript → JavaScript in `dist/` |

**Secrets:** `.env` holds the real values and is gitignored. `.env.example` is the committed template. Keeping config separate from code is a *twelve-factor app* principle.

---

## 3. Following one request

`GET http://localhost:4000/health`:

```
Browser ──GET /health──> server.ts (listening on :4000)
                            │
                         app.ts
                            ├─ helmet()        security headers
                            ├─ cors()          is this website allowed?
                            ├─ express.json()  parse JSON body
                            ▼
                routes/health.routes.ts          GET / → getHealth
                            ▼
                controllers/health.controller.ts  call service, choose 200 or 503
                            ▼
                services/health.service.ts        "SELECT 1" with a 5 s limit
                            ▼
                lib/prisma.ts ──> Supabase PostgreSQL
                            │
Browser <── 200 {"status":"ok","database":"connected",...}
```

### Three layers

| Layer | Job | Analogy |
|---|---|---|
| Route | Map URL + method to a function | Reception desk |
| Controller | Read request, call service, send HTTP response | Waiter (doesn't cook) |
| Service | Business rules + database work | Kitchen |

This is **separation of concerns**. Services don't know about HTTP, so rules are written once, are easy to test, and survive a framework change.

### Middleware
Functions that run in a chain around every request, in the order of `app.use(...)`. Similar to a PHP file `include`d at the top of every page, but configured once.

- `notFound`: no route matched → 404 error.
- `errorHandler`: catches every error and returns one consistent shape:
  ```json
  { "error": { "code": "NOT_FOUND", "message": "...", "details": null } }
  ```
  Unexpected crashes become a generic 500, so internal details never leak (a security point).

---

## 4. Technologies and why

| Technology | What it is | Why chosen | My comparison |
|---|---|---|---|
| **Node.js** | JavaScript on the server | One language for web + API; huge ecosystem | Plays PHP's role, but one long-running process using an *event loop* + `async/await` instead of a fresh run per request |
| **TypeScript** | JavaScript + static types | Catches bugs at compile time; strict mode forces `null` handling | Feels like C# |
| **Express** | Minimal web framework | Most used Node framework, simple, well documented | Routing + middleware |
| **PostgreSQL** | Relational SQL database | UUIDs, CHECK constraints, enums, strong transactions | Like MySQL, stricter |
| **Supabase** | Hosted Postgres + Auth + Storage | No local DB install; auth and uploads included; free tier | Hosting + login system in one |
| **Prisma** | ORM | Type-safe queries, no SQL injection, migrations | Like Entity Framework; replaces PDO queries |
| **Zod** | Runtime validation | TS types vanish at runtime; Zod checks real incoming data | Like server-side form validation |
| **helmet** | Security headers | Blocks clickjacking, MIME sniffing, etc. | |
| **cors** | Cross-Origin Resource Sharing | Browser on :5173 may call API on :4000 only if allowed. Mobile apps aren't affected | |
| **Vitest + Supertest** | Test runner + fake HTTP requests | Automated proof that things work | Like PHPUnit / xUnit |

**Prisma vs raw SQL:**
```php
// PHP + PDO
$stmt = $pdo->prepare("SELECT * FROM listings WHERE owner_id = ?");
```
```ts
// Prisma
await prisma.listing.findMany({ where: { ownerId: userId } });
```

**Zod example** (`config/env.ts`): if `PORT=abc`, the server refuses to start with a clear message instead of failing strangely later.

---

## 5. The database

**Status (M1):** connected, no tables yet. `/health` proves the connection with `SELECT 1`.

### Two connection strings

| Variable | Port | Used by | Why |
|---|---|---|---|
| `DATABASE_URL` | 6543 | Running API | Through a **connection pooler** (PgBouncer). It reuses a few open connections, because opening new ones is slow |
| `DIRECT_URL` | 5432 | Prisma migrations | Schema changes need a dedicated direct connection |

### Planned tables (M2–M4)

```
profiles ──owns──> listings ──category──> categories
   │                  │
   └─creates─> needs  └─is about─> exchange_requests ──< exchange_events
reports ─── about a listing or user
```

| Design decision | Why |
|---|---|
| UUID primary keys | Can't be guessed (`/listings/6`), safe to generate anywhere |
| Foreign keys | DB refuses references to rows that don't exist |
| Archive, don't delete | Keeps exchange history intact |
| `exchange_events` | Audit trail of every status change; supports "visibility of status" (HCI) |
| Transactions | Status change + event row save together or not at all |
| No passwords stored | Supabase Auth handles credentials securely |

### Migrations
Instead of editing tables by hand (phpMyAdmin), I change `schema.prisma` and run `npx prisma migrate dev --name <name>`. Prisma writes an SQL migration file that gets committed. The database structure then has version history like code, and anyone can rebuild it exactly.

---

## 6. Git, PRs and CI

| Concept | Meaning |
|---|---|
| **Branch** | A separate line of work; keeps unfinished code off `main` |
| **Commit** | A saved snapshot with a message (`feat:`, `fix:`, `chore:`, `docs:`) |
| **Pull request (PR)** | A request to merge a branch into `main`, showing every change |
| **Merge** | Adding the branch's work into `main` |
| **CI** | GitHub Actions runs install, type-check, tests and build on a clean machine for every PR (the ✓ on the PR) |

**Workflow per slice:** branch → build → push → PR → checks pass → test it myself → merge → `git checkout main && git pull`.

**When to merge:** checks green, I tried the feature and an error case myself, no secrets in "Files changed", and I can explain the code.

---

## 7. Slice log

### M1a: API skeleton + health check (PR #1)
**Built:** Express + TS API, Supabase connection via Prisma, `GET /health`, central error handling, 3 tests, CI.

**Example:**
```
GET /health                → 200 {"status":"ok","database":"connected",...}
GET /api/v1/does-not-exist → 404 {"error":{"code":"NOT_FOUND",...}}
POST with broken JSON      → 400 {"error":{"code":"MALFORMED_JSON",...}}
```

**Lesson learned:** the first health check said `unreachable` because a cold connection to a distant region took more than 3 s. The timeout was raised to 5 s. Network distance matters.

**Questions I should be able to answer:**
1. *Why separate frontend and backend?* Multiple clients, server-side rules, secrets stay on the server.
2. *Walk me through a request.* Middleware → route → controller → service → Prisma → DB, and back (section 3).
3. *Why validate on the server if the form already validates?* Anyone can bypass the browser with Postman or curl. The server is the only place I control.
4. *How are secrets protected?* `.env` is gitignored, `.env.example` is committed, Zod validates at startup, and nothing secret is in frontend code.
5. *What is an ORM, and why use one?* Section 4.
6. *How do you know it works?* Automated tests + CI on every PR + a manual checklist before merging.
7. *Why Postgres over MySQL?* UUIDs, stricter constraints, transactions; Supabase adds auth and storage.

**Try it:** change `"ok"` to `"healthy"` in `services/health.service.ts`, run `npm test`, watch it fail, then revert.
