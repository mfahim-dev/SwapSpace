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

**How students will connect (M4):** see [`exchange-flow.md`](exchange-flow.md): request first, meeting at a campus spot planned in the app, WhatsApp/Instagram shared only after acceptance with a mutual reveal.

**Status (after M3):** `profiles` (id = Supabase user id, private email, display name, bio, `role`, `account_status`) and `categories` (subject areas such as Databases or Physics, shared by offers and needs), both with Row Level Security on. `listings` (offers: physical items, digital notes, skills) and `needs` (what students are looking for).

### Two connection strings

| Variable | Port | Used by | Why |
|---|---|---|---|
| `DATABASE_URL` | 6543 | Running API | Through a **connection pooler** (PgBouncer). It reuses a few open connections, because opening new ones is slow |
| `DIRECT_URL` | 5432 | Prisma migrations | Schema changes need a dedicated direct connection |

### Tables: built (✅) and planned

```
profiles ✅ ──owns──> listings ✅ ──category──> categories ✅
   │                  │                              ▲
   └─creates─> needs ✅└─is about─> exchange_requests ──< exchange_events
   │                                                 │ category
   └─uploads─> past_papers (v2) ──course──> courses ─┘
reports ─── about a listing, user or past paper
moderation_actions ─── audit log of every moderator action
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

### M1b: Website skeleton (React + Vite + TypeScript)
**Built:** `web/` with a home page whose **System status** card calls `GET /health` and shows the API and database status. It covers the loading, success, partial-failure and offline states, with a retry button. 3 component tests, lint, CI.

**Example:**
```
API running, DB connected → card shows   API: Online   Database: Connected
API stopped               → card shows   Offline  "Can't reach the SwapSpace server…"  [Check again]
```

#### New concepts

**Vite** is the dev server and build tool. In development it serves files instantly and reloads on save. `npm run build` bundles everything into small optimised files in `dist/` that any static host can serve. (Like a compiler step for the website.)

**React** builds the UI out of **components**: functions that return what the screen should look like.
```tsx
function ApiStatus() {
  const [state, setState] = useState<State>({ kind: 'loading' })   // memory of this component
  ...
  return <section>...</section>                                     // JSX: HTML-like syntax in TS
}
```
| Concept | Meaning | PHP/C# comparison |
|---|---|---|
| Component | A reusable UI function (`<ApiStatus />`) | Like a PHP include/partial, but with its own logic |
| JSX | HTML-like syntax inside TypeScript (`className` instead of `class`) | Like echoing HTML, but type-checked |
| State (`useState`) | Data that, when changed, makes React redraw the component | No PHP equivalent: PHP reloads the whole page; React updates just what changed |
| Effect (`useEffect`) | Code that runs after the component appears, for talking to the outside world (API calls) | Like code in `window.onload` |
| Props | Inputs passed into a component, like function parameters | Method parameters |

**Why the state is modelled as one union type:**
```ts
type State =
  | { kind: 'loading' }
  | { kind: 'loaded'; report: HealthReport }
  | { kind: 'error'; message: string }
```
The screen can only ever be in one of these states, never "loading **and** error" at once. TypeScript forces every state to be handled. The same idea (a **state machine**) is used later for exchange requests: `pending → accepted → in_progress → completed`.

**One place for API calls (`api/client.ts`):** every request goes through `apiFetch()`. It turns the API's standard error format into one `ApiError` type and turns "server unreachable" into a friendly message. Screens never parse errors themselves, which keeps them consistent. When login arrives (M2), the auth token is added in this one function.

**Design tokens (`styles/tokens.css`):** colours, spacing and font sizes are defined once as CSS variables (`--color-primary`) and used everywhere. Change one value and the whole site follows. This supports the HCI principle of **consistency**, and Figma has the same concept, so the design and the code can share names.

**Accessibility built in from the start:**
| Feature | Where | Why |
|---|---|---|
| `role="status"` + `aria-live="polite"` | Status card | Screen readers announce "Online" or "Offline" when it changes |
| Skip link | Top of page | Keyboard users can jump straight to the content |
| `:focus-visible` outline | Global CSS | You can always see where keyboard focus is |
| `rem` font sizes | Tokens | Text scales with the user's browser font setting |
| 44px minimum button height | `.button` | Touch target size guideline |
| Colour pairs with AA contrast | Badges, text | Readable for low-vision users |

**CORS in practice:** the website (port 5173) and API (port 4000) are different **origins**, so the browser asks the API for permission. The API replies `Access-Control-Allow-Origin: http://localhost:5173` because `WEB_ORIGIN` in `api/.env` says so. Any other website gets blocked.

**Environment variables in the browser:** `VITE_API_ORIGIN` is **bundled into the JavaScript**, so anyone can read it in DevTools. Only public settings (like the API address) go there. Never put secrets in it. This is why the database password lives only in `api/.env`.

#### Tests
`ApiStatus.test.tsx` replaces the real `fetch` with a fake one (**mocking**), then checks that the card shows:
1. loading → Online + Connected (200)
2. Degraded + Unreachable (503: API up, DB down)
3. the offline message → after clicking "Check again" → Online

The tests found two real problems while this slice was being built: components leaking between tests, and an effect that caused an extra render. Both were fixed before the PR.

#### Questions I should be able to answer
1. *What is the difference between state and props?* State is data a component owns and changes; props are inputs given to it by its parent.
2. *Why use `useEffect` for the API call instead of calling it directly in the component?* The component function runs on every redraw. Calling the API there would fire a request on every render. An effect runs after the component appears, and its cleanup ignores late answers if the component is gone.
3. *How does the UI show the HCI principle "visibility of system status"?* Every state is visible: "Checking…", coloured badges, a clear offline message with a retry button, all announced to screen readers.
4. *Why is there no business logic in the website?* Rule 1 of the architecture: the API is authoritative, so a future mobile app gets the same behaviour, and users can't bypass rules by editing browser code.
5. *What does CORS protect against?* A malicious website using a visitor's browser to call our API. The browser only allows origins the API lists.

**Try it:** stop the API (Ctrl+C in its terminal), click **Check again** on the website, and watch the Offline state. Start it again and click once more.

### M2a: Profiles table + login-token check + `GET /api/v1/me`
**Built:** the first real table (`profiles`) via a Prisma migration, `requireAuth` middleware that checks Supabase login tokens, and `GET /api/v1/me`, which returns your profile and creates it on your first call. 17 new tests. First version of the API contract in `docs/openapi.yaml`.

**Example:**
```
GET /api/v1/me   (no header)                       → 401 {"error":{"code":"UNAUTHENTICATED",...}}
GET /api/v1/me   Authorization: Bearer <forged>    → 401 {"error":{"code":"INVALID_TOKEN",...}}
GET /api/v1/me   Authorization: Bearer <expired>   → 401 {"error":{"code":"TOKEN_EXPIRED",...}}
GET /api/v1/me   Authorization: Bearer <valid>     → 200 {"id":"0b6f…","email":"sara@…","displayName":null,
                                                          "role":"member","accountStatus":"active",...}
```
This meets the M2 goal: **a protected route rejects anonymous access.**

#### New concepts

**Who does what in login.** Supabase Auth handles sign-up, passwords (hashed, never stored by us), and email confirmation. After login it gives the client an **access token**. Our API never sees passwords. It only checks tokens. (PHP comparison: instead of `$_SESSION['user_id']` stored on the server, the client carries a signed note on every request.)

**JWT (JSON Web Token)** = three base64 parts separated by dots: `header.payload.signature`.
- *Payload* example: `{ "sub": "0b6f…", "email": "sara@…", "aud": "authenticated", "iss": "https://<ref>.supabase.co/auth/v1", "exp": 1762540800 }`
- Anyone can **read** the payload (it isn't encrypted). Nobody can **change** it without breaking the signature. A test proves this: it edits the payload to add `"role":"admin"` and gets 401.

**Public/private keys (ES256).** Supabase signs tokens with a **private** key that never leaves Supabase. It publishes the matching **public** key at `/auth/v1/.well-known/jwks.json` (a JWKS, "JSON Web Key Set"). The public key can only *check* signatures, not create them. So our `.env` needs only the public `SUPABASE_URL`, with no secret. `jose` downloads the keys once and caches them, so there is no network call per request.

**What the API checks on every token:** signature (made by Supabase's key?), `iss` (our Supabase project, not someone else's?), `aud` = `authenticated` (a signed-in user?), `exp` (not expired?), plus a `sub` and `email` present. Only asymmetric algorithms are accepted. That blocks the classic `"alg": "none"` attack.

**Why bearer tokens, not cookies:** a Flutter app has no browser cookies, but it can send a header. The same API works for both clients (see "Keep it app-ready" in CLAUDE.md).

**`req.auth` is the only source of identity.** The middleware puts `{ userId, email }` on the request. Controllers use that and ignore any `userId` in the URL or body (tested). This is architecture rule 3.

**Lazy profile creation (upsert).** Supabase stores the login; we need our own row for display name, role and status. Instead of a database trigger, `GET /me` does `upsert` (insert if missing, else leave alone). That keeps the logic in the API, where it can be tested. Defaults (`role = member`, `status = active`) come from the database, never from the client.

**Row Level Security (RLS).** Supabase automatically exposes every table in the `public` schema through its own REST API, which anyone holding the public "anon" key can call. Without protection, a stranger could read every email in `profiles`. The migration runs `ENABLE ROW LEVEL SECURITY` with **no policies**, which means "nobody gets in that way". Our API connects as the table owner, so it isn't affected. Every table we add gets the same line.

**Dependency injection in tests.** `createApp({ tokenVerifier })` lets a test pass its own token checker. The tests generate a real key pair, sign real tokens, and give the API only the public key, just like Supabase. So the real verification code is tested, not a fake. (C# comparison: constructor injection.)

**Database naming:** Postgres uses `snake_case` (`display_name`), TypeScript uses `camelCase` (`displayName`). `@map` / `@@map` in `schema.prisma` translate between them.

**Campus-only access (`@cuiatd.edu.pk`).** After the token is verified, `requireAuth` checks the email's domain against `ALLOWED_EMAIL_DOMAINS`. Outsiders get **403** `EMAIL_DOMAIN_NOT_ALLOWED` and never get a profile row.
- *Why 403 and not 401?* 401 = "I don't know who you are". 403 = "I know who you are, but you're not allowed". An outsider with a genuine Supabase token is the second case.
- *Exact match, not "ends with".* `email.endsWith("cuiatd.edu.pk")` would let in `ali@evilcuiatd.edu.pk`, a domain anyone could register. The tests include that case. I broke the check on purpose to an `endsWith` version and watched 3 tests fail.
- *Fail closed.* If the env variable is missing, the default is still `cuiatd.edu.pk`, not "allow everyone". A forgotten setting must never open the doors.
- *Why it depends on email confirmation.* The domain check only means something if the person really owns the address. Supabase's **Confirm email** setting sends a link to the inbox, and no session is given until it's clicked. Without it, anyone could type `fake@cuiatd.edu.pk` and get in.
- *Where outsiders are stopped:* someone can still create a Supabase login with a Gmail address, but every SwapSpace endpoint refuses them. The website will also check the domain on the sign-up form (M2d) for a friendlier message, but the API's check is the one that counts.

#### Lesson learned (a real bug)
The mocked tests passed, but a manual check against the real database fired two first requests at the same time, and the second one failed with `409 EMAIL_IN_USE`. Two problems:
1. Both requests saw "no row" and both tried to INSERT. The second hit the primary-key unique constraint. This is a **race condition**.
2. My code assumed *every* unique-constraint error meant "email taken", but this one was the primary key.

**Fix:** on a unique-constraint error, look the row up by id. If it exists, return it (we just lost a harmless race). Only if it doesn't exist is it really an email clash → 409. A unit test now covers both branches. **Takeaway:** mocks only test what you think the database does. Always try the real thing once.

#### Questions I should be able to answer
1. *How does the API know who is calling?* It checks the JWT signature with Supabase's public key, then reads `sub` (user id) from the verified payload. Nothing the client sends in the body or URL is trusted for identity.
2. *If anyone can read a JWT, can't someone make themselves admin?* They can read it but not change it: any edit breaks the signature, and they don't have Supabase's private key. Also, `role` comes from **our** `profiles` table, not from the token.
3. *Where are passwords stored?* In Supabase Auth, hashed. Our database has no password column at all.
4. *Why does the API return 401 for a bad token and not explain why?* Detailed reasons help attackers. The one exception is `TOKEN_EXPIRED`, which tells an honest client to refresh its session.
5. *What is RLS and why did you enable it?* Postgres row-level permissions. Supabase's auto-API would otherwise expose the table to anyone with the public key. RLS with no policies closes that door; all access goes through our API.
6. *What is a race condition? Give an example from your project.* Two first `GET /me` calls inserting the same profile at once (see "Lesson learned").
7. *How do you make sure only students from your campus join?* Supabase confirms the person owns the email; the API then allows only the exact domain `cuiatd.edu.pk` (403 otherwise). Both are needed: either one alone can be bypassed.

**Try it:**
1. `curl -i http://localhost:4000/api/v1/me` → 401.
2. Get a real token: in Supabase go to **Authentication → Users → Add user** (fictional `@cuiatd.edu.pk` email such as `swapspace.tester1@cuiatd.edu.pk`, tick auto-confirm). Then run the following (publishable/anon key from **Project Settings → API Keys**):
   ```bash
   curl -s -X POST "https://<ref>.supabase.co/auth/v1/token?grant_type=password" \
     -H "apikey: <publishable key>" -H "Content-Type: application/json" \
     -d '{"email":"swapspace.tester1@cuiatd.edu.pk","password":"<password>"}'
   ```
   Copy `access_token`, paste it into [jwt.io](https://jwt.io) to read the payload, then call
   `curl -H "Authorization: Bearer <token>" http://localhost:4000/api/v1/me`. Check the new row in Supabase's Table Editor.
3. Change one character in the token and call again → 401.
4. Add a second user with a `@gmail.com` email, get its token, call `/me` → 403 `EMAIL_DOMAIN_NOT_ALLOWED`.

### M2b: Edit your profile (`PATCH /api/v1/me`)
**Built:** `PATCH /api/v1/me` lets a signed-in student set their display name and bio. A Zod schema in `src/schemas/profile.schema.ts` decides exactly what is accepted. A shared helper (`parseInput` in `src/utils/validation.ts`) turns any Zod failure into our standard 400 error. 31 new tests (65 total). Test token setup moved to `tests/helpers/testAuth.ts` so every test file can sign in.

**Example:**
```
PATCH /api/v1/me  { "displayName": "  Sara   K. ", "bio": "3rd sem CS" }
  → 200 { ..., "displayName": "Sara K.", "bio": "3rd sem CS" }        (spaces cleaned up)

PATCH /api/v1/me  { "role": "admin" }
  → 400 { "error": { "code": "VALIDATION_ERROR", "message": "Some fields are invalid",
          "details": { "issues": [ { "field": "role", "message": "This field can't be set here" } ] } } }

PATCH /api/v1/me  { "displayName": "S" }
  → 400 ... { "field": "displayName", "message": "Display name must be at least 2 characters" }

PATCH /api/v1/me  { "bio": "" }   → 200, bio is now null (cleared)
```

#### New concepts

**PATCH vs PUT.** `PUT` replaces the whole resource, so leaving out `bio` would wipe it. `PATCH` changes only what you send. Prisma helps: a field set to `undefined` is skipped in the `UPDATE`, so unsent fields keep their values.

**Zod schema = the server's rulebook for one endpoint.** (PHP comparison: all the `if (strlen($_POST['name']) < 2) $errors[] = ...` checks, but written once as a description.) It does three jobs at once:
1. **Validates:** 2–50 characters, allowed characters only, bio ≤ 300.
2. **Cleans:** trims spaces, collapses `"Sara    K."` to `"Sara K."`, turns Windows `\r\n` into `\n`, turns `""` into `null`.
3. **Types:** `z.output<typeof schema>` gives TypeScript the exact shape of the cleaned data, so the service can't be called with unchecked input.

**`strictObject`: reject unknown fields, don't ignore them.** This blocks **mass assignment**, a classic vulnerability: the attacker adds `"role": "admin"` to a normal form submission and hopes the server saves the whole body. (In PHP terms, `UPDATE profiles SET ` built from every key in `$_POST`.) We reject the whole request with a clear message. Silently ignoring it would also be safe, but it would hide bugs in the client.

**Defence in depth.** Even after validation, the service writes `{ displayName, bio }` field by field instead of passing the whole input object to Prisma. A test passes a fake input containing `role: "admin"` straight to the service and checks that only `displayName` and `bio` reach the database. Two independent locks: if one has a bug, the other still holds.

**Validate on the server even though the website will validate too.** Website validation is for **user experience** (instant feedback). Server validation is for **security and correctness**, because anyone can skip the website and send requests with curl or Postman. The website form in M2e will show the same messages by reading `details.issues`.

**One message per field (`abort: true`).** The first version reported two errors for an empty name: "too short" *and* "invalid characters", which is confusing because there are no characters. A test caught it. `abort: true` stops at the first failed rule, so the user sees one clear, fixable message. This supports the HCI principle of **meaningful error messages**.

**Unicode-aware rules.** The display-name pattern uses `\p{L}` ("any letter in any language") instead of `[a-zA-Z]`, so `سارہ خان` is accepted. A rule written only with English letters would block many students at a Pakistani university. This was checked against the real database too (Postgres `VARCHAR(50)` counts characters, not bytes).

**What about `<script>` in a bio (XSS)?** The display name rejects `<` and `>` anyway. The bio allows any normal text, because "I can help with <html> & CSS" is a reasonable bio. Protection against XSS happens when the text is **displayed**: React escapes text automatically, so `<script>` shows up as plain characters and never runs. The rule is: validate what comes in, escape what goes out.

**Boundary testing.** Tests check 50 characters (allowed) and 51 (rejected), not just "short" and "very long". Off-by-one mistakes (`<` vs `<=`) live exactly at the boundary.

#### Questions I should be able to answer
1. *What stops a user from making themselves admin through `PATCH /me`?* Three things: the schema rejects unknown fields like `role` (400); the service only writes `displayName` and `bio`; and the row id comes from the verified token, so they can only touch their own row. Each one has a test.
2. *What is mass assignment?* Saving every field the client sent straight into the database, which lets attackers set fields they shouldn't (`role`, `is_admin`, `owner_id`). Prevented with an allow-list (our strict schema).
3. *Why validate on the server if the website already validates?* The website can be bypassed with curl/Postman. Client validation is for convenience; server validation is the actual protection.
4. *PATCH or PUT, and why?* PATCH, because users usually change one field. With PUT, leaving `bio` out would erase it.
5. *How do you prevent XSS in user-written text?* Escape on output (React does this by default). Also keep inputs tight where it makes sense (display names don't need `<` or `>`).

**Try it:**
1. Using the token from M2a's "Try it":
   ```bash
   curl -X PATCH http://localhost:4000/api/v1/me \
     -H "Authorization: Bearer <token>" -H "Content-Type: application/json" \
     -d '{"displayName":"Test Student","bio":"Testing SwapSpace"}'
   ```
   Then refresh the `profiles` table in Supabase's Table Editor.
2. Send `{"role":"admin"}` and read the 400 response.
3. In `profile.schema.ts`, change `z.strictObject(` to `z.object(` and run `npm test`. The "protected fields" tests fail, because unknown fields are now silently dropped instead of rejected. Revert afterwards.

### M2c: Roles and suspended accounts
**Built:**
- `requireAuth` now reads each signed-in user's **role** and **account status** from our `profiles` table on every request. Suspended users are blocked everywhere.
- New `requireRole(...)` middleware for staff-only routes. The real admin routes arrive in M6.
- `npm run account:set` command to create the first admin, or to suspend and reinstate users.
- 17 new tests (82 total).

**Example:**
```
# Sara is suspended
npm run account:set -- --email sara.test@cuiatd.edu.pk --status suspended
GET /api/v1/me (Sara's token)  → 403 { "error": { "code": "ACCOUNT_SUSPENDED", "message": "Your account is suspended. ..." } }

# Reinstated: works again on the next request, same token, no new login needed
npm run account:set -- --email sara.test@cuiatd.edu.pk --status active
GET /api/v1/me (same token)    → 200

# A route protected with requireRole("admin")
member / moderator → 403 { "error": { "code": "FORBIDDEN", ... } }
admin              → 200
```
M2 is now complete on the API side: **authentication** (who are you?), **authorisation** (what may you do?) and **account status** (are you allowed in at all?).

#### New concepts

**Authentication vs authorisation.**
- **Authentication** = proving who you are. The token check gives a 401 when it fails.
- **Authorisation** = deciding what you may do. Role checks and ownership checks give a 403 when they fail.

They are separate steps in separate middleware: `requireAuth` then `requireRole`. (C#/ASP.NET comparison: `[Authorize]` vs `[Authorize(Roles = "Admin")]`.)

**Why the role comes from our database and not from the token.** Supabase *can* put custom claims like `role: admin` into the token. That has two problems:
1. A token lives for about an hour. If you remove someone's admin role, they keep admin powers until it expires. Reading the database on every request makes the change take effect **immediately**. A test proves this: the same token is refused, then accepted again after reinstatement.
2. It would split the source of truth between Supabase and our database. Rule: *one authoritative API, one authoritative table.*

The cost is one fast primary-key lookup per request, which is fine for one campus. A test also checks that a `role: "admin"` claim inside a token is **ignored**.

**Middleware order is a security decision.** The checks in `requireAuth` run cheapest and most basic first: token → campus email → account status. Then `requireRole`, then the controller. If `requireRole` ever runs without `requireAuth` before it (a wiring bug), it **fails closed** with a 401 instead of letting the request through. There's a test for that too.

**Explicit role lists instead of a hierarchy.** `requireRole("moderator", "admin")` lists every allowed role. We could have coded "admin is above moderator, so admin passes automatically", but explicit lists are easier to read and review: you see on the route exactly who may use it.

**The bootstrap problem (who makes the first admin?).** If only admins can create admins, the first one can't come from the app, and letting users promote themselves would be a disaster. The answer is a **developer command** that needs the database credentials in `api/.env`. Having those credentials already *is* the proof you're allowed. Many real systems do this (Django's `createsuperuser`, for example). The command reuses the same service function the admin API will use in M6, so the logic exists only once.

**Suspend, don't delete.** CLAUDE.md says to archive anything that has history. Suspending keeps the user's listings and exchange records intact, and it can be undone (`--status active`). Deleting would break other students' exchange history.

**Dependency injection again.** `createApp({ lookupAccount })` lets tests use a pretend account table (`setAccount(SARA_ID, { accountStatus: "suspended" })`) without a database. The real lookup was checked separately against Supabase with a fictional user, then deleted.

#### Questions I should be able to answer
1. *What's the difference between 401 and 403?* 401: we don't know who you are (no token, or a bad or expired one). 403: we know who you are, but you're not allowed (wrong campus, suspended, or wrong role).
2. *If you remove someone's admin role, when does it take effect?* On their next request, because the role is read from the database every time and not stored in their token.
3. *How was the first admin created, and why not through the API?* With `npm run account:set`, which needs the database credentials. An API route for it would either need an admin already (impossible at first) or let anyone promote themselves.
4. *Why suspend users instead of deleting them?* It keeps the exchange history that other students depend on, and it can be undone.
5. *Can a moderator use an admin-only route?* No. `requireRole("admin")` lists only admin. Tests check member, moderator and admin against each kind of route.

**Try it:**
1. Sign in once with your test user (M2a "Try it"), then run `npm run account:set -- --email <that email> --role admin` and call `GET /me`: `"role": "admin"`.
2. Run it with `--status suspended` and call `GET /me` again *with the same token* → 403. Then `--status active` → 200.
3. Run `npm run account:set -- --email x --role king` and read the error messages.

### M2d: Website sign-up, log-in and email confirmation
**Built:** the first real website screens, with a full visual design:
- **Pages:** a landing page, sign-up, "check your email", log-in, the page the confirmation link lands on, a signed-in dashboard, screens for blocked accounts, system status, and a 404 page.
- **`AuthProvider`:** tracks who is signed in (Supabase) and what our API says about them (`GET /me`).
- **`RequireSignedIn`:** guards private pages.
- **`apiFetch`:** now adds the login token automatically.
- **API:** a small public endpoint, `GET /api/v1/auth/config`, so the sign-up form knows the allowed email domain.
- **Tests:** 45 new website tests (48 total) and 1 new API test.

New website dependencies:
- `@supabase/supabase-js` handles sign-up, log-in and token refresh.
- `react-router` (v7) gives each page its own URL.
- `@fontsource-variable/plus-jakarta-sans` is the font, served by our own site so the demo also works offline.

**Example flow (Sara, fictional):**
```
/signup  sara@gmail.com            → "SwapSpace is only for campus members. Use your university email, ending in @cuiatd.edu.pk."
                                      (stopped in the browser, nothing sent to Supabase)
/signup  sara.test@cuiatd.edu.pk   → /signup/check-email "We sent a confirmation link to sara.test@…"
click link in email                 → /auth/confirmed "Email confirmed" → Get started
/                                   → "Welcome, sara.test"  (GET /api/v1/me with Authorization: Bearer <token>)
if suspended                        → "Your account is suspended" + Log out
/profile while logged out           → /login?next=%2Fprofile → after login, back to /profile
```

#### New concepts

**Who talks to whom.** Passwords only ever go **browser → Supabase**. Our API never sees them. Supabase returns an access token, and the website sends it to **our API** on every call. Two separate questions get answered in two places:
- "Who are you?" Supabase answers.
- "Are you allowed in, and what's your profile?" Our API answers, and the website shows that answer.

**React Context (`AuthProvider` + `useAuth()`).** Many components need to know who's signed in: the header, the guards, the pages. Passing that down through every component would be messy. Context makes it available anywhere below the provider. (C# comparison: a service registered once and injected where needed.)

**Two state machines, not one.** `session` is `loading | signedOut | signedIn` (from Supabase). `account` is `idle | loading | ready | blocked | error` (from our API). Keeping them separate lets the site show exactly the right screen: "checking your session…", the login redirect, "your account is suspended", "couldn't load, try again", or the page itself. That's the HCI principle **visibility of system status** in practice.

**Derive, don't store.** The linter warned that the first version called `setState` inside an effect (an extra render every time). The fix: store only the API's answer *together with which request it answers*, and **calculate** "idle" or "loading" from that during rendering. Less state means fewer ways to get out of sync.

**Route guards are for experience, not security.** `RequireSignedIn` sends signed-out visitors to the login page, but anyone can edit browser code. The real protection is the API checking the token on every request (M2a–c). The guard just makes the website behave sensibly.

**Open redirects.** `/login?next=/profile` returns you to where you were going. If we accepted any `next`, an attacker could send `/login?next=https://evil.example`: a real SwapSpace login page that then forwards students to a fake site. `safeNextPath` only allows paths on our own site, and the tests include `//evil.example` and `javascript:` tricks.

**Automatic token refresh.** Supabase tokens last about an hour. `supabase-js` refreshes them in the background. If the API still says `TOKEN_EXPIRED` (for example a laptop that woke from sleep), `apiFetch` refreshes once and retries, so the student never notices.

**Where is the session stored?** `supabase-js` keeps it in `localStorage`. The trade-off: any script running on our page could read it. That's why preventing XSS matters (React escapes text, and we add no third-party scripts). Cookies marked `httpOnly` would hide the token from scripts, but they need a server-side setup and don't suit a future Flutter app. For a campus pilot, `localStorage` plus no XSS is the usual choice.

**Accessibility, built in:**
| Feature | Where | Why |
|---|---|---|
| Every input has a real `<label>` | `FormFields.tsx` | Screen readers say what the field is; clicking the label focuses it |
| Errors linked with `aria-describedby` and `aria-invalid` | Form fields | The error is read out when the field is focused, not only shown in red |
| Focus moves to the first invalid field | Log in, sign up | Keyboard users don't have to hunt for the problem |
| Error alerts use `role="alert"`, loading uses `role="status"` | `Alert`, `LoadingScreen` | Announced automatically |
| Focus moves to the new page on navigation | `AppLayout` | Screen-reader users know the page changed |
| Unique page titles | `useDocumentTitle` | Tabs and screen readers say which page this is |
| Show/hide password with `aria-pressed` | `PasswordField` | Fewer typing errors, state announced |
| All colour pairs checked against WCAG AA | `tokens.css` | Readable for low-vision users (text 4.5:1, borders 3:1) |
| `prefers-reduced-motion` respected | `index.css` | No spinning animations for people who turn motion off |
| Checked at 390px wide (phone) | screenshots | No sideways scrolling; buttons at least 44px tall |

**HCI principles you can point at:**
- **Error prevention:** campus-email check before sign-up, password confirmation, resend button with a 60-second cooldown.
- **Visibility of status:** a loading state for every wait.
- **User control:** log out anywhere, show/hide password.
- **Trust:** "your email stays private" next to the email field.

#### Questions I should be able to answer
1. *Does our API ever see passwords?* No. They go straight from the browser to Supabase. Our API only checks the token Supabase issues.
2. *If someone edits the website's JavaScript to skip `RequireSignedIn`, what can they see?* Nothing private: the page loads, but every API call without a valid token returns 401.
3. *What is an open redirect and how did you prevent it?* Accepting any URL in `?next=` would let attackers use our login page to forward people to a phishing site. `safeNextPath` only allows paths on our own site.
4. *Why check the email domain in the browser if the API checks it too?* For the user: they learn straight away instead of after confirming an email that won't work (error prevention). The API check is the one that actually protects us.
5. *How does the site know a student is suspended?* `GET /me` returns 403 `ACCOUNT_SUSPENDED`. `AuthProvider` switches `account` to `blocked`, and every private page shows the suspended screen with a log-out button.
6. *Where do your colours come from, and are they accessible?* Design tokens in `tokens.css`. Every text/background pair was measured: body text is 17.6:1, and the lowest pair (placeholder text) is 4.8:1, above the 4.5:1 AA minimum.

**Try it:**
1. Follow "Sign-in setup" in `web/README.md` (`.env.local` plus Supabase URL Configuration).
2. Go to `/signup`, type a `@gmail.com` address and watch the early warning. Then sign up with a campus address.
3. Log in, then run `npm run account:set -- --email <you> --status suspended` in `api/` and reload the website. Then reinstate yourself with `--status active`.
4. Press Tab repeatedly on the login page: every element shows a visible focus ring, and the first Tab reveals "Skip to main content".

### M2e: Profile page (`/profile`)
**Built:**
- **`/profile`:** students edit their display name and bio. A live "how others see you" preview shows the result as they type. Account details (email marked private, role, status, member since) are shown below.
- **Dashboard prompt:** new users see "Finish setting up your profile" until they pick a name.
- **Navigation:** the header avatar links to the profile, and the "Email confirmed" page now leads straight to it.
- **Tests:** 13 new tests (61 total).

**Example:**
```
type "  Sara    K. " → Save changes
  → PATCH /api/v1/me { "displayName": "  Sara    K. " }     (only the changed field)
  → 200 { "displayName": "Sara K.", ... }                    (the API cleaned it up)
  → "Profile saved" message, header now shows "SK  Sara K."

type "S" → Save changes
  → 400 VALIDATION_ERROR issues: [{ field: "displayName", message: "Display name must be at least 2 characters" }]
  → message shown under Display name, field outlined red, focus moved there, "S" still in the box

Wi-Fi drops → Save changes
  → "Couldn't save your profile. Can't reach the SwapSpace server…" and nothing typed is lost
```
M2 is now complete: **register/login, profile, roles**, end to end (website → API → database), with tests at every layer.

#### New concepts

**The server's messages, shown in the right place.** The website doesn't repeat the display-name rules. It sends the data, and if the API says `400 VALIDATION_ERROR`, it places each `{ field, message }` under the matching input. One set of rules (Zod in `api/`) produces both the protection and the wording users see. When the rules change, the website follows automatically. That's architecture rule 1 in action. The counters (`7/50`) are only guidance; the API decides.

**"Dirty" tracking and PATCH.** The form remembers the last saved version and compares it with what's typed. From that comes: Save is disabled until something changes, "You have unsaved changes", Discard changes, a browser warning if you close the tab with unsaved edits, and a request that contains **only** the changed fields. (A test bug showed why the form must keep its *own* "last saved" copy instead of relying on its parent to pass the new profile down.)

**Optimistic vs confirmed updates.** We wait for the API's `200` before showing "Profile saved", then display the values the API returned, not what was typed. So "Sara    K." visibly becomes "Sara K.": what you see is what was actually stored.

**Privacy by design in the UI.** "Only you can see this" next to the email, a preview that leaves out the email, and a hint not to put phone numbers in the bio. Each of these is a small screen element that supports the **trust** and **privacy by default** requirements.

#### Lesson learned: a test gotcha
Two tests kept failing with the very error they were supposed to test, even though the page caught it correctly. After several small experiments, the cause turned out to be **this line**:
```ts
beforeEach(() => updateMeMock.mockReset())      // ❌ returns the mock
beforeEach(() => { updateMeMock.mockReset() })  // ✅ returns nothing
```
Vitest treats a function *returned* from `beforeEach` as a **cleanup function** and calls it after the test. `mockReset()` returns the mock, so Vitest called `updateMe()` once more after each test, and that extra call failed. **Takeaways:** arrow functions without braces return their value, which can matter; and when something makes no sense, cut it down to the smallest experiment that still fails.

#### Questions I should be able to answer
1. *Where do the error messages on the profile form come from?* From the API's Zod schema. The website shows `details.issues` next to the matching fields, so the rules exist in one place only.
2. *Why does the form send only the changed fields?* `PATCH` means "change these". Sending everything could overwrite a change made in another tab, and it makes the request clearer.
3. *How does the UI show "visibility of system status" on this page?* Disabled Save until there are changes, "Saving…" with a spinner, "Profile saved" announced to screen readers, an error alert that keeps your input, and an unsaved-changes notice.
4. *How does the profile page protect privacy?* Email is labelled "Only you can see this", the public preview never includes it, and the bio hint warns against sharing contact details.

**Try it:** open `/profile`, type a one-letter name and save (the API's message appears under the field). Then stop the API (`Ctrl+C`) and save again: the error appears and your text stays.

### Design refresh: themes, fonts and responsive checks
**Why:** after trying the site, the first design felt too plain. The staggered cards on the landing page also looked like a mistake rather than a choice, and emails showed in lowercase even though COMSATS writes registration numbers in capitals.

**Built:**
- **Light and dark themes** with a toggle in the header. The site starts in your operating system's setting, and your choice is remembered.
- **New type:** Bricolage Grotesque for headings, Geist for text, and Instrument Serif italic for a few accent words. All served from our own site.
- **A sleeker look:** gradient buttons, soft background glows, dot-grid textures, a frosted-glass header, and a gradient welcome banner on the dashboard.
- **A new hero illustration:** a cleanly aligned example **exchange** (Ali ⇄ Sara, with the Pending → Accepted → In progress → Completed steps) and an example **suggestion** ("Matches your need for database tutoring", 99). It shows exactly what makes SwapSpace different.
- **Email display:** registration numbers appear as `SP24-BCS-084@cuiatd.edu.pk`.
- **Responsive checks:** every page was checked at 390, 768, 1366 and 1920px in both themes. Two problems found and fixed (below).

#### New concepts

**Theming with CSS variables.** Components never contain a colour, only names like `var(--color-surface)`. `tokens.css` gives every name two values, one under `[data-theme='light']` and one under `[data-theme='dark']`. Switching the theme changes one attribute on `<html>`, and the whole site follows. Every pair was measured in **both** themes against WCAG AA (37 pairs, all pass).

**No "flash of the wrong theme".** If React picked the theme, dark-mode users would see a white page for a split second while JavaScript loads. A 10-line script in `index.html` runs **before** the first paint, reads the saved choice (or the OS setting), and sets `data-theme`. It's wrapped in `try/catch` because storage can be blocked in private browsing.

**Stored vs displayed.** The API keeps emails lowercase on purpose, because email addresses aren't case-sensitive. If both `SP24-BCS-084@…` and `sp24-bcs-084@…` were stored, they'd become two accounts for one student. *Displaying* is a separate concern: `displayEmail()` uppercases only the registration-number pattern (`FA/SP` + year + programme + number), so a name-style address like `ali.khan@…` stays as it is. Same data, presented the way people expect.

**CSS specificity (a real bug).** On phones, the header's "Log in" was supposed to hide but didn't. The hiding rule (`.nav-optional`) and the button rule (`.button { display: inline-flex }`) have equal weight, one class each, so the one **later** in the file wins. Writing `.site-nav .nav-optional` (two classes) fixed it. The rule: when two selectors have equal specificity, source order decides.

**Responsive layout choices:**
- **Phone:** one column, full-width buttons in the hero, and only one header button (Sign up). The profile preview moves right under the form it previews.
- **Tablet:** the login form floats on a card so it doesn't look lost on a wide screen.
- **Laptop and up:** split layouts and side-by-side hero.
- **Large monitors:** content is capped at about 1200px and centred, so lines stay readable.

#### Questions I should be able to answer
1. *How does dark mode work?* Every colour is a CSS variable with a light and a dark value. A script sets `data-theme` on `<html>` before the page draws, and the toggle changes it and saves the choice.
2. *Is the dark theme accessible?* Yes. Every text/background pair was measured in both themes (body text 16.9:1 in dark, the lowest pair is 5.1:1), plus 3:1 for input borders and focus rings.
3. *Why store emails in lowercase but show capitals?* Storage needs one canonical form to prevent duplicate accounts. Display should match how students recognise their own ID.
4. *How did you test responsiveness?* Screenshots of every page at 390, 768, 1366 and 1920px in both themes. Two bugs were found and fixed that way: a header that overflowed on phones, and a CSS specificity issue.

---

### ✅ M2 complete: summary (2026-11-08)
**Goal:** "a protected route rejects anonymous access". **Delivered:** full sign-up, log-in, profiles and roles, from the website through the API to the database. Six PRs (#4–#9), 83 API tests and 72 website tests.

**What a student can do now:** sign up with a `@cuiatd.edu.pk` email, confirm it, log in, set a display name and bio, switch between light and dark themes, and log out. Admins can be created and students suspended with `npm run account:set`.

**How the pieces fit together (one request, end to end):**
```
Browser                         Supabase Auth                 Our API (Express)                 Postgres
  │  email + password ─────────────▶│                               │                                │
  │◀──────────── access token (JWT, signed ES256)                   │                                │
  │  GET /api/v1/me  Authorization: Bearer <JWT> ──────────────────▶│                                │
  │                                  │   requireAuth:                │                                │
  │                                  │   1. token present?   → 401   │                                │
  │                                  │   2. signature/issuer/expiry (public key from JWKS) → 401     │
  │                                  │   3. campus email?    → 403   │                                │
  │                                  │   4. role + status ──────────────────────────────────────────▶│ profiles
  │                                  │      suspended?       → 403   │◀───────────────────────────────│
  │                                  │   controller → service ──────────────────────────────────────▶│
  │◀──────────────────────────────── 200 { id, email, displayName, role, ... } ◀────────────────────│
```

**The ideas M2 taught (one line each):**
| Idea | Where |
|---|---|
| Authentication (who are you, 401) vs authorisation (what may you do, 403) | `requireAuth`, `requireRole` |
| A JWT can be read by anyone but not changed: signatures and public keys | `tokenVerifier.ts` |
| Identity comes only from the verified token, never from the request body | every controller |
| Role and status come from **our** database on every request, so changes apply immediately | `getAccountForAuth` |
| RLS closes Supabase's automatic REST API | migration |
| Validation with Zod: allow-lists stop mass assignment (`role: "admin"`) | `profile.schema.ts` |
| Race conditions and unique constraints (two first requests at once) | `findOrCreateProfileRow` |
| Bootstrapping the first admin with a developer command | `scripts/set-account.ts` |
| Open redirects and how `safeNextPath` prevents them | `redirect.ts` |
| State machines in the UI (session and account states) | `AuthContext.ts` |
| Server-side validation messages shown next to the right field | `ProfilePage.tsx` |
| Theming with CSS variables, WCAG contrast in both themes | `tokens.css` |
| Testing: real signed tokens in tests, mocks, boundary values, breaking code on purpose | `tests/`, `*.test.tsx` |

**Bugs found along the way (good evaluation stories):**
1. A race condition when creating profiles. The mocked tests missed it; a real-database test found it.
2. The `endsWith` email-domain trap (`evilcuiatd.edu.pk`). A test was written to catch it.
3. Two errors for one empty field, fixed with Zod `abort`.
4. `beforeEach(() => mock.mockReset())` returning the mock, so Vitest ran it as cleanup.
5. A placeholder Supabase URL blanking the whole site, now replaced by a helpful notice.
6. CSS specificity keeping a header button visible on phones.

**Top 5 questions to rehearse for M2:**
1. Walk through what happens when a student logs in and opens their profile (use the diagram above).
2. Why can't a student make themselves admin? (Token can't be forged, the role comes from our DB, the strict schema rejects `role`, and the service writes only two fields.)
3. What's the difference between 401 and 403? Give one example of each from SwapSpace.
4. How do you keep SwapSpace campus-only, and why are two layers needed?
5. How did you test this, and what did testing catch?

---

### M3a: Categories (`GET /api/v1/categories`)
**Built:** the `categories` table (with 13 starter categories inserted by the migration itself) and a public endpoint that lists the active ones in display order. 9 new tests (92 API tests in total).

**Example:**
```
GET /api/v1/categories   (no token needed)
→ 200  Cache-Control: public, max-age=300
{ "items": [
    { "id": "…", "slug": "programming", "name": "Programming & Software", "description": "Coding help, …" },
    { "id": "818a…", "slug": "databases", "name": "Databases", "description": "SQL, database design, DBMS courses" },
    …
    { "id": "…", "slug": "general", "name": "General & Other", "description": "Calculators, stationery, …" } ] }
```

#### New concepts

**Why categories come first.** Every listing and every need will have a `category_id` foreign key. A foreign key must point at a row that already exists, so the table it points to has to be built first. (MySQL: same as `FOREIGN KEY ... REFERENCES categories(id)`.)

**Subject-based categories, shared by offers and needs.** "Databases" holds a DB textbook (a resource), SQL tutoring (a skill), *and* "I need help with normalisation" (a need). This is deliberate. The matching rule "category matches a need" (+40 points in M5) becomes a simple `listing.category_id = need.category_id` check. Separate trees ("Books > CS" vs "Tutoring > CS") would have needed a mapping table to say which ones are related.

**`slug` vs `id`.**
- `id` is a UUID, the real primary key that foreign keys use.
- `slug` (`ai-data-science`) is a readable, stable key for URLs and filters, e.g. `/browse?category=databases` instead of `?category=818a9277-…`.
- `name` is just display text and may be renamed. The slug never changes, so old links keep working.

**Reference data in a migration vs a seed script.** The 13 categories are `INSERT`ed in the migration SQL file, because the app *cannot work* without them (no category means no listing can be created). Every database (my Supabase project, a fresh one, a test one) therefore gets exactly the same set. Fictional demo users and listings are different: they're only for development and demos, so they'll go in a separate seed script that never runs automatically.

**A database-level rule Prisma can't write: `CHECK`.** The migration adds `CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$')`, a regular expression the database itself enforces. I tested it against the real database: inserting `'Bad Slug!'` is refused. Why bother when the API validates too? Admins will add categories later (M6), and a rule in the database protects against *any* buggy code path, not just the one I remembered to validate. It's defence in depth.

**`gen_random_uuid()` in the database.** In `profiles` the id comes from Supabase. Here the database generates it (`@default(dbgenerated("gen_random_uuid()"))`), so even plain SQL inserts (like the starter rows) get an id. That wouldn't work if Prisma generated the UUID in JavaScript.

**Hide, don't delete (`is_active`).** Listings will point to categories. Deleting a category would either be refused by the foreign key or orphan old listings. Setting `is_active = false` hides it from pickers but keeps history intact. This is the same "archive instead of delete" rule from CLAUDE.md.

**A public endpoint.** No `requireAuth` on this router: the browse page needs categories before anyone signs in, and nothing in them is private. A signed-in request works too (a test covers it).

**`Cache-Control: public, max-age=300`.** This response is the same for everyone and rarely changes, so browsers may reuse it for 5 minutes instead of asking again on every page. Never do this for private data like `/me`.

**`{ items: [...] }` instead of a bare array.** Paginated lists (listings, M3d) will return `{ items, page, limit, total }`. Using the same wrapper now means every list in the API looks the same, and fields can be added later without breaking clients. It's the "Consistency" principle, applied to the API.

**Prisma 7 detail.** `prisma migrate dev` no longer regenerates the TypeScript client, so the type checker didn't know `prisma.category` existed until I ran `npx prisma generate`. The tests passed anyway (they use a fake Prisma). That's another reminder that tests, type checks and a real run each catch different things.

#### Questions I should be able to answer
1. *Why are categories in their own table instead of a text column on listings?* No typos ("Databse"), one place to rename, foreign keys guarantee every listing has a real category, and matching can compare ids. That's normalisation.
2. *Why is `GET /categories` not paginated when CLAUDE.md says to paginate lists?* It's a small, fixed set (13 rows) that a picker shows all at once. Pagination is for lists that grow with users, like listings.
3. *What happens if an admin wants to remove a category that listings use?* It's set to inactive: hidden from pickers and filters, but existing listings keep a valid foreign key.
4. *Why put a CHECK constraint in the database if the API validates input?* Defence in depth: the database rule protects against every code path, including future ones.

**Try it:**
1. `cd api && npm run dev`, then open `http://localhost:4000/api/v1/categories` in a browser. No login is needed.
2. In Supabase's Table Editor, set `is_active = false` on "Physics", then reload (with DevTools → Network → "Disable cache" ticked, because of the 5-minute cache). Physics disappears. Set it back to `true`.
3. In Supabase's SQL editor, try `INSERT INTO categories (slug, name, updated_at) VALUES ('Bad Slug', 'Test', now());` and read the `categories_slug_format` error.

---

### M3b: Listings table + create a listing (`POST /api/v1/listings`)
**Built:** the `listings` table, `POST /api/v1/listings` (signed in), and a public `GET /api/v1/listing-options` that tells clients the labels and rules. 42 new tests (134 API tests in total).

**Example (Sara offers SQL help):**
```
POST /api/v1/listings   Authorization: Bearer <Sara's token>
{ "type": "skill", "categoryId": "818a…", "title": "SQL help for beginners",
  "description": "I can explain joins, GROUP BY and subqueries with practice queries.",
  "exchangeModes": ["skill_exchange", "free_help"], "availability": ["weekday_evenings"] }

→ 201   Location: /api/v1/listings/3f9a…
{ "id": "3f9a…", "type": "skill", "title": "SQL help for beginners", …,
  "category": { "slug": "databases", "name": "Databases", … },
  "condition": null, "rightsDeclared": false, "status": "active",
  "owner": { "id": "0b6f…", "displayName": "Sara K." }, … }

Same body with "exchangeModes": ["lend"]
→ 400 { "error": { "code": "VALIDATION_ERROR", "details": { "issues": [
        { "field": "exchangeModes", "message": "Skill or help can be offered as: Skill exchange, Free help" } ] } } }

Same body with "ownerId": "<Ali's id>"           → 400  ownerId: "This field can't be set here"
Sara has no display name yet                     → 409  PROFILE_INCOMPLETE
No token                                         → 401  UNAUTHENTICATED
```

#### The table

| Column | Why it's there |
|---|---|
| `owner_id` → `profiles` | Who offers it. **Always from the token**, never the body |
| `category_id` → `categories` | Subject; matching compares this with a need's category |
| `type` | `physical_resource`, `digital_resource` or `skill` |
| `exchange_modes` (array) | A textbook can be "swap **or** lend", so it's a list, not one value |
| `condition` | Physical items only (new … worn), so people know what they'll get |
| `availability` (array) | Weekday mornings/afternoons/evenings, weekends. Coarse on purpose, so M5 can compare it |
| `rights_declared_at` | Digital notes only: *when* the owner confirmed they may share them |
| `status`, `archived_at` | `active` / `archived` (archive, never delete; M3c) |

**Why needs are a separate table (not a 4th type).** An offer and a need hold different information: an offer has a condition, a rights declaration and modes it *offers*; a need says what's *wanted* (which type, which modes are acceptable). Matching (M5) is "needs × offers", which is clearest as two tables. One table with half the columns empty for each kind would need many "only if type = …" rules.

#### New concepts

**Postgres arrays and enums.** `exchange_modes` is an `ExchangeMode[]` column, a list of enum values in one cell. In MySQL you'd use a separate `listing_modes` table (or a `SET` column). An array works here because the list is tiny, fixed and always loaded with the listing. An enum means the database refuses `'sell'`.

**Rules that depend on another field.** Which modes are allowed depends on `type` (you can't *lend* a skill or a digital copy). Zod's `.superRefine` runs after every field is valid on its own, compares fields, and reports each problem **on the field the user must fix** (`exchangeModes`, `condition`, `rightsDeclaration`), so the website can show it in the right place.

**One source of truth for rules: `listingRules.ts`.** The allowed-modes table is used by the validator **and** sent to clients by `GET /listing-options`. The website will build its form from that response (only showing "Lend" for physical items), so React never contains the rule. This is architecture rule 1, and it means a Flutter app would get the same rules for free. The tables are typed `Record<ListingType, …>`, so if someone adds a new type to the Prisma enum, TypeScript won't compile until it has a label and rules.

**Defence in depth, part 2: CHECK constraints across columns.** The migration adds 8 database rules, e.g.:
```sql
CHECK (("type" = 'physical_resource') = ("condition" IS NOT NULL))
```
This reads as "it's a physical item **exactly when** it has a condition". Comparing two booleans with `=` covers both directions in one line. I tried inserting 7 impossible rows straight into the real database (bypassing the API); every one was refused by the right constraint, and deleting a category that listings use was refused by the foreign key (`ON DELETE RESTRICT`). The trade-off: the allowed-modes table now exists in two places (TypeScript and SQL), so changing it means changing both. That's acceptable for a rule this important, and the comment in each place says so.

**Mass assignment, again.** `strictObject` rejects `ownerId`, `status`, `archivedAt`… with 400, and the service writes every column by name. Even if the schema were broken, the owner could only be the token's user. A test sends Ali's id as `ownerId` and expects 400.

**Status code choices.**
- `201 Created` + a `Location` header (where the new listing lives) is the REST convention for "a new resource was made".
- `400` for a missing/inactive category, as a field error on `categoryId`, so the form highlights the category picker. It is *not* 404: the URL `/listings` exists; it's one field in the body that's wrong.
- `409 PROFILE_INCOMPLETE` when the owner has no display name: the request itself is fine, but the **current state** of the account doesn't allow it yet. Why the rule? A listing shows its owner's name, and anonymous offers are harder to trust (HCI: trust).

**Recording *when*, not just *whether*.** `rights_declared_at` is a timestamp, not a boolean. If someone reports a pirated PDF later (M6), moderators can see that the owner explicitly declared their rights, and when. Clients only see `rightsDeclared: true/false`.

**Running lookups in parallel.** The service needs the owner's display name and the category. They don't depend on each other, so `Promise.all` runs both queries at the same time (roughly halving the wait). C# comparison: `await Task.WhenAll(a, b)`.

**Breaking a rule on purpose.** I added `"lend"` to the skill rules: 2 tests failed (the schema test and the HTTP test). I put it back and all passed. A test that has never failed might not be testing anything.

#### Lesson learned
My first manual check after this slice returned `404` for both new routes. The cause: the test server from M3a was **still running** on the same port with the old code. Stopping it had only killed the `npx` wrapper, not the Node process inside it. **Takeaway:** when a result makes no sense, check what's actually running (`lsof -i :4099`) before debugging the code.

#### Questions I should be able to answer
1. *Why can't a student post a listing as someone else?* The owner comes only from the verified token. `ownerId` in the body is rejected (400), and the service sets `ownerId: auth.userId` explicitly.
2. *Where does the rule "skills can't be lent" live? Is it in the website?* In `api/src/services/listingRules.ts`, enforced by the Zod schema and mirrored by a database CHECK constraint. The website only reads the rules from `GET /listing-options`.
3. *Why use an array column for exchange modes instead of a join table?* The list is tiny, fixed, always read with the listing, and constrained by an enum and a CHECK. A join table adds a second table and joins with no benefit here. If modes ever needed their own data (e.g. a lending period per mode), I'd switch to a table.
4. *Why both Zod validation and CHECK constraints?* Zod gives friendly, per-field messages. CHECK constraints guarantee the data is valid no matter which code (or bug, or future script) writes it.
5. *Why 409 for a missing display name, not 400 or 403?* The body is valid (not 400) and the user is allowed to post (not 403). Their profile's current state conflicts with the request until they add a name.

**Try it** (token: see M2a "Try it"):
1. `curl http://localhost:4000/api/v1/listing-options` and see which modes each type allows.
2. Get a category id from `/api/v1/categories`, then:
   ```bash
   curl -i -X POST http://localhost:4000/api/v1/listings \
     -H "Authorization: Bearer <token>" -H "Content-Type: application/json" \
     -d '{"type":"skill","categoryId":"<id>","title":"SQL help for beginners","description":"I can explain joins and GROUP BY with practice queries.","exchangeModes":["free_help"]}'
   ```
   You get `201`; check the new row in Supabase's Table Editor.
3. Change `exchangeModes` to `["lend"]`, then add `"ownerId":"…"`, then remove your display name on `/profile`, and read each error.
4. In Supabase's SQL editor, try to insert a skill with `ARRAY['lend']::"ExchangeMode"[]` and read the `listings_modes_fit_type` error.

---

### M3c: View, edit and archive a listing
**Built:** `GET /api/v1/listings/:id`, `PATCH /api/v1/listings/:id` and `POST /api/v1/listings/:id/archive`, plus a `viewerCan` field on every listing. Also fixed a small M2 validation bug (below). 35 new tests (169 API tests in total).

**Example (Sara owns "SQL help"; Bilal is another student):**
```
GET  /listings/3f9a…           (Bilal)  → 200 { …, "status": "active", "viewerCan": { "edit": false, "archive": false } }
GET  /listings/3f9a…           (Sara)   → 200 { …, "viewerCan": { "edit": true, "archive": true } }
PATCH /listings/3f9a…  {"title":"Hijacked"}         (Bilal) → 403 FORBIDDEN
PATCH /listings/3f9a…  {"exchangeModes":["lend"]}   (Sara)  → 400 "Skill or help can be offered as: Skill exchange, Free help"
PATCH /listings/3f9a…  {"type":"physical_resource"} (Sara)  → 400 "A listing's type can't be changed. Archive it and create a new one."
PATCH /listings/3f9a…  {"title":"SQL and joins help"} (Sara) → 200 (only the title changes)
POST /listings/3f9a…/archive   (Sara)   → 200 { "status": "archived", "archivedAt": "…", "viewerCan": { "edit": false, "archive": false } }
POST /listings/3f9a…/archive   (Sara again) → 409 LISTING_ARCHIVED
GET  /listings/3f9a…           (Bilal)  → 404 NOT_FOUND   (archived: only Sara and moderators can see it)
GET  /listings/abc             (anyone) → 404 NOT_FOUND
```

#### New concepts

**Authorisation order: 404 → 403 → 409.** For an edit, the checks run in this order:
1. Can you *see* it? If not → **404**. Same answer for "doesn't exist", "malformed id" and "archived and not yours", so nobody can probe which archived listings exist.
2. Is it *yours*? If not → **403**. You can see it, so pretending it doesn't exist would be odd.
3. Is it *active*? If not → **409**. It's yours, but its current state doesn't allow edits.

**Hiding existence with 404.** If Bilal got 403 for an archived listing but 404 for a made-up id, he could tell which ids belong to real (archived) listings. Returning 404 for both leaks nothing. GitHub does the same for private repositories.

**Partial updates (PATCH) and the "merged" check.** PATCH sends only what changes. Each field can be valid on its own while the *result* is invalid: a skill whose owner sends only `exchangeModes: ["lend"]`. So the service builds the listing as it *would* be (new values + current values) and runs the same `listingRuleIssues()` function that create uses. One rule function, two callers: create and edit can never disagree.

**Why the type can't change.** A skill turning into a textbook would need a condition, lose its meaning for anyone who proposed an exchange, and break matching history. Archive and re-create is clearer. The schema uses `z.never()` for `type`, which allows the field to be absent but rejects any value with a helpful message (better than the generic "can't be set here").

**Race conditions, part 2: check-then-act.** The service first checks "is it active and yours?", then updates. Between those two steps, another tab could archive it. The fix is to repeat the conditions *inside* the UPDATE:
```ts
db.listing.update({ where: { id, ownerId: viewer.userId, status: "active" }, data: … })
```
In SQL that's `UPDATE listings SET … WHERE id = $1 AND owner_id = $2 AND status = 'active'`. If it matches no row, Prisma throws `P2025` and we answer 409. I tested this on the real database by firing two archive requests **at the same moment**: exactly one succeeded and the other got `409 LISTING_ARCHIVED`. (PHP/MySQL comparison: checking `mysqli_affected_rows()` after a conditional `UPDATE`.)

**`viewerCan`: permissions decided by the API.** The website needs to know whether to show Edit/Archive buttons. If it worked that out itself (`listing.owner.id === me.id && status === "active"`), the rule would live in two places and drift (e.g. when moderators gain edit rights in M6). Instead the API sends `viewerCan: { edit, archive }`, and the client just obeys. The API still enforces the rule on every request: hiding a button is convenience, not security.

**Reading now needs sign-in.** The plan said "policy" for reading listings. I chose signed-in only: a listing shows a student's name and when they're free, and that shouldn't be visible to the whole internet (privacy by default). Categories and listing options stay public, because they contain nothing about people.

**Why moderators can't edit or archive yet.** CLAUDE.md says every moderator action must write an audit entry ("who did what to whose listing, and why"). That table (`moderation_actions`) is designed in M6, so moderator powers arrive together with it. A test pins the current behaviour (moderator → 403), so it's a conscious choice, not an accident.

#### Bug fixed: two messages for one mistake
Sending `PATCH /me` with only `{ "role": "admin" }` returned two issues: "role: This field can't be set here" **and** "Send at least one field to update". The second is confusing, because the user did send a field. Cause: the "at least one field" `refine` saw the cleaned object (with `role` removed) as empty. Fix: Zod 4's `when` option runs that check only when there are no other issues. The new PATCH listing schema had the same problem, and a test caught it. Both are fixed, with a regression test for `/me`.

#### Lesson learned
My first HTTP smoke test printed empty results. The API was fine: my shell loop was wrong. `zsh` doesn't split `$r` into words the way `bash` does, so `curl` received the whole string as the method. **Takeaway:** when a test shows nothing at all, suspect the test before the code, and check one request by hand.

#### Questions I should be able to answer
1. *Why does Bilal get 404, not 403, for Sara's archived listing?* To avoid revealing that it exists. 403 would confirm "there is something here you can't see".
2. *How do you stop two simultaneous requests from both archiving a listing?* The UPDATE itself includes `status = 'active'`, so the database guarantees only one can match. The loser gets 409. I tested it with two parallel requests.
3. *If the website hides the Edit button, why does the API still check ownership?* Anyone can send an HTTP request with curl or Postman. The button is only a convenience; the API is the security boundary.
4. *Why does every listing include `viewerCan`?* So the permission rule lives only in the API. When moderators get edit rights in M6, the website needs no change.
5. *How is a partial update validated?* Field rules by the Zod schema; cross-field rules on the merged listing (current + changes) with the same function create uses.

**Try it** (token: see M2a "Try it"; create a listing first as in M3b):
1. `GET /api/v1/listings/<id>` with your token: note `viewerCan`. Remove the header: 401.
2. `PATCH` with `{"title":"A better title"}`, then `{"type":"skill"}`, then `{"exchangeModes":["lend"]}` on a skill, and read each response.
3. `POST /api/v1/listings/<id>/archive` twice: 200, then 409.
4. Give a second test user's token a try on your archived listing: 404.

---

### M3d: The first listing screens (website) + "My listings" API
**Built:** four new pages (post a listing, listing detail, edit listing, my listings), the shared pieces behind them (listing card, choice cards, confirmation dialog, pager), and one small API endpoint the screens needed: `GET /api/v1/me/listings`. This is the first **vertical slice**: browser → API → database and back. 11 new API tests (180 in total) and 35 new website tests (107 in total).

**What a student can do now:**
1. **Post a listing:** pick *Physical item*, *Digital notes* or *Skill or help*. The form then shows only the exchange modes allowed for that type, asks for a condition only for physical items, and asks for the rights declaration only for digital notes. A live preview shows the card as others will see it.
2. **Open the listing.** The owner sees **Edit** and **Archive**; everyone else sees the terms, the owner's name and safety tips.
3. **Archive** with a confirmation dialog (Cancel is focused by default).
4. **My listings:** *Active* and *Archived* tabs, 20 per page.

```
GET /api/v1/me/listings?status=archived&page=1
→ 200 { "items": [ … ], "page": 1, "limit": 20, "total": 1, "totalPages": 1 }
GET /api/v1/me/listings?limit=51 → 400 { …"issues": [{ "field": "limit", "message": "limit can be at most 50" }] }
```

#### New concepts

**A form built from the API's rules.** The website never contains "skills can't be lent". It calls `GET /listing-options` and draws whatever comes back: the type cards, the allowed modes for the chosen type, whether a condition or a declaration is needed. If the rule changes in `listingRules.ts`, the website follows without a code change, and a Flutter app would too. This is "thin client" in practice.

**Two layers of form checks, one source of truth.**
- *Before sending:* a quick "did you fill everything in?" check (e.g. no type chosen). It uses the API's flags (`requiresCondition`), so it's not a second copy of the rules, just a faster message.
- *After sending:* the API's `VALIDATION_ERROR` issues are placed **next to the field they belong to** (`exchangeModes.0` → the exchange modes group), and keyboard focus moves to the first problem. Lengths and formats are only checked by the API, and its messages are shown as they are.

**Pagination (offset style).** `?page=3&limit=20` becomes `skip 40, take 20` (MySQL: `LIMIT 20 OFFSET 40`). Three details matter:
- *Stable order:* sorting by `createdAt` alone could put two listings from the same millisecond in a different order on each request, so one might appear on two pages or on none. Adding `id` as a tie-breaker fixes the order.
- *Total and rows from the same moment:* `count` and `findMany` run in one transaction, so "26 listings, 2 pages" always matches the rows returned.
- *A cap:* `limit` is at most 50, so nobody can ask for 100 000 rows. The response shape `{ items, page, limit, total, totalPages }` will be reused by browse (M3e).

**State in the URL.** The tab and page live in the address (`/me/listings?status=archived&page=2`), not only in React state. So refresh, the back button and sharing a link all work, and the pager uses real links.

**Stale answers (a data-fetching race).** If a student clicks *Next* quickly, the answer for page 1 might arrive *after* page 2's. `useLoader` stores each result together with the request it answers and treats "no result for the current request" as loading, so an old answer can never overwrite newer data.

**Caching shared data.** Categories and listing options are the same for every screen, so `loadListingMeta()` fetches them once per visit and shares the same promise. If the request fails, the cache is cleared, so "Try again" really fetches again instead of returning the same failure.

**Accessible custom controls.** The type cards and mode chips look custom, but they're **real radio buttons and checkboxes** inside a `<fieldset>` with a `<legend>`, only visually restyled. Keyboards (arrow keys, Space) and screen readers ("How would you like to exchange?, group, Free help, checkbox, checked") work without extra ARIA. Same idea for the dialog: the native `<dialog>` with `showModal()` makes the page behind it inert, keeps Tab inside, closes on Esc, and returns focus to the Archive button.

**The "stretched link" card.** A whole card is clickable, but only the title is a real link, stretched over the card with CSS (`::after { position: absolute; inset: 0 }`). A screen reader hears one short link name ("SQL help for beginners") instead of the card's entire text.

**Permissions come from the API (`viewerCan`).** The detail page shows Edit and Archive only when the API says so. It doesn't compare owner ids itself.

**Contrast, checked with numbers.** New colour pairs were measured in both themes (WCAG: 4.5:1 for text, 3:1 for borders and icons). Two failed and were fixed: white text on the light-red danger colour in dark mode (2.8:1, so a new `--color-danger-solid` token gives 4.8:1), and tag borders on a grey archived card (2.9:1, so archived cards now use a dashed border instead of a grey background).

**Fitting the header by measuring.** With labels on both new buttons, the header would need about 880px but a tablet only has about 720px. I added up the widths (logo, buttons, gaps) for each breakpoint: labels appear only from 1024px, and "My listings" only from 768px (phones reach it from the dashboard).

**Our own dropdown (`SelectMenu`), after feedback.** The browser's built-in `<select>` looked different in every browser and couldn't show a description per option. It also left an open question: *where does a calculator go*, when categories are subjects? The replacement shows each category's description from the API ("General & Other: Calculators, stationery, lab coats…"), and keeps the chosen one's description under the field. Building a custom dropdown is easy to get wrong for accessibility, so it follows the **WAI-ARIA "select-only combobox"** pattern:
- The field is a `role="combobox"` button; the popup is a `role="listbox"` of `role="option"` items with `aria-selected`.
- Keyboard focus **stays on the button**. `aria-activedescendant` tells screen readers which option is highlighted.
- Keys: ↓/↑/Enter/Space open it; ↓/↑ move; Home/End jump; Enter/Space choose; Esc closes without changing; typing "ph" jumps to Physics. Clicking outside closes it, and it opens upwards when there's no room below.
- 9 tests cover mouse, keyboard, type-ahead and the ARIA attributes, and the new colour pairs were contrast-checked in both themes.

*Viva angle:* "Why not just use `<select>`?" Native is the safest default, and I'd keep it if the look didn't matter. Here consistency and showing descriptions mattered, so I followed the published ARIA pattern and tested it rather than inventing my own.

**Availability as a weekly grid, after feedback.** The first version had four options (weekday mornings/afternoons/evenings, weekends). That was too vague: a student's free time follows their *timetable*, and "weekday afternoons" lumps a free Tuesday with a busy Wednesday. It's now a grid of **7 days × 3 parts of the day = 21 slots** (`tue_morning` …). The purpose is unchanged: it shows others when you're usually free, and gives matching (M5) something it can compare (+10 when a need's slots overlap a listing's). It's still a rough guide; the exact time is agreed per exchange in M4.
- *Changing an enum that already has data.* Postgres can't drop values from an enum, so Prisma wanted to recreate it and asked a data-loss question it can't ask in a script. I wrote the migration by hand: a new enum, a temporary column filled by **translating** old values (weekday mornings → Mon–Fri mornings, weekends → all six Sat/Sun slots), then the columns swapped. (`ALTER COLUMN … USING` can't contain a subquery, hence the temporary column.) A real listing created while testing kept its data.
- *No grid knowledge hard-coded in the website.* `/listing-options` sends the rows (days), the columns (parts with their hours) and each slot's `day` and `part`, so the website draws the grid without taking `"tue_morning"` apart itself.
- *One order for everyone.* The API now de-duplicates and **sorts** availability and exchange modes into enum order, so a future app gets the same order as the website, whatever order it sends. A real-database check revealed this (the first save kept the order it was sent in).
- *Accessibility.* It's a real `<table>`: every cell is a checkbox named after its slot ("Tuesday morning"), and day and part headers are buttons (`aria-pressed`) that fill or clear a whole row or column. On the listing page the grid is decoration only (`aria-hidden`); screen readers hear one sentence instead: "Usually free: Tuesday morning, Saturday evening."

#### Lessons learned (testing)
1. **`vi.mock` is hoisted.** Vitest moves `vi.mock(...)` above the imports, so its factory can't use an imported helper. The fix is to load the helper with `await import(...)` inside the factory.
2. **A `Response` body can be read only once.** One test returned the same fake `Response` object twice; the second read was empty. Each call needs a new `Response`.
3. **Flaky tests.** Three form tests failed only when the computer was busy: typing 55 characters key by key re-renders the whole form and preview every time, and went past the 5-second limit. Long text is now *pasted* (one event), and Testing Library waits up to 3 s. CI machines are slower than laptops, so a test that only passes on a fast machine is a broken test.
4. **Linter warnings are hints.** Five new warnings each pointed at something real: a ref written during render, `setState` inside an effect, `new Date()` recalculated on every keystroke, and files mixing components with helpers (which breaks hot reload). All fixed.

#### Not done yet: visual check
CLAUDE.md asks for every screen to be checked at 390, 768, 1366 and 1920px in both themes. My headless-browser screenshots were blocked by the command sandbox in this session, so this check is still to do in a real browser (see "Try it").

#### Questions I should be able to answer
1. *Where is the rule "skills can't be lent" in the website?* Nowhere. The form shows the modes the API lists for the chosen type (`GET /listing-options`). The API also rejects a wrong mode with a field message.
2. *How does pagination work, and why the `id` tie-breaker?* `skip = (page − 1) × limit`, `take = limit`, with the total from `count`. Without a unique tie-breaker, rows with equal `createdAt` can swap places between requests and appear on two pages.
3. *Why put the page number in the URL?* Refresh, back button and shared links keep working, and pager buttons can be plain links.
4. *How do you stop an old response from overwriting new data?* Each result is stored with the request it answers. If it's not the current request, it's ignored.
5. *Your chips don't look like checkboxes. Are they accessible?* They are real checkboxes in a fieldset with a legend, only restyled. Keyboard and screen readers behave normally, and focus is clearly visible.

**Try it** (API and website running, signed in with a test user that has a display name):
1. Open **Post a listing** from the header. Click Publish straight away: see the "missing" messages and where focus goes.
2. Choose *Physical item*, then *Digital notes*: watch the modes, condition and declaration change.
3. Publish, open the listing, archive it (try Cancel first, and Esc), then find it under **My listings → Archived**.
4. **Visual check:** in DevTools' device toolbar, look at each page at 390, 768, 1366 and 1920px, in light and dark themes.

---

### M3e: Browse, search and filter (`GET /api/v1/listings`)
**Built:** the browse endpoint the next screen (M3f) will use: search words, category, type, exchange modes, availability, sort and pages, all combinable. 22 new tests (205 API tests in total).

**Example:**
```
GET /api/v1/listings?q=sql joins&category=databases&mode=free_help,skill_exchange&availability=tue_morning,tue_afternoon
→ 200 { "items": [ { "title": "SQL joins tutoring", …, "viewerCan": { "edit": false, "archive": false } } ],
        "page": 1, "limit": 20, "total": 1, "totalPages": 1 }

GET /api/v1/listings?mode=sell            → 400  mode.0: "Unknown exchange mode"
GET /api/v1/listings?category=astrology   → 400  category: "Unknown category"
```

#### How the filters combine
| Filter | Meaning | Prisma / SQL |
|---|---|---|
| `q=sql joins` | **every** word appears in the title **or** the description | `AND: [ {OR: [title ILIKE '%sql%', description ILIKE '%sql%']}, {…joins…} ]` |
| `category=databases` | that category (by slug) | `category_id = …` |
| `type=skill,physical_resource` | **any** of these types | `type IN (…)` |
| `mode=free_help,skill_exchange` | offers **any** of these modes | `exchange_modes && ARRAY[…]` (`hasSome`) |
| `availability=tue_morning,tue_afternoon` | free at **any** of these times | `availability && ARRAY[…]` |
| always | only active listings of **active** students | `status = 'active' AND owner.account_status = 'active'` |

Rule of thumb: inside one filter = **OR** ("any of"); between filters = **AND**. That's what students expect from shopping-site filters.

#### New concepts

**Query strings are always text.** `?page=2` arrives as `"2"`, and a repeated parameter (`?mode=a&mode=b`) arrives as an array. The schema accepts `mode=a,b` and `mode=a&mode=b`, ignores empty pieces, rejects unknown values with the exact position (`mode.1`), and tidies the result. Unknown parameters are ignored rather than rejected, so things like cache-busters don't break requests.

**A real bug found by testing against the database: LIKE wildcards.** Prisma turns `contains: "100%"` into SQL `LIKE '%100%%'`, and it does **not** escape `%` (any text) or `_` (any one character). On the real database, searching `%` matched every listing and `Calc%ator` matched "Calculator". The fix, `escapeLike()`, puts a backslash before `\`, `%` and `_` so the user's text matches literally. *Viva angle:* this is **not** SQL injection. Prisma still sends the value as a parameter (like PHP prepared statements); it just means the wildcards *inside* the parameter keep their LIKE meaning.

**Hiding suspended students' listings.** Browse joins to the owner and keeps only `account_status = 'active'`. Suspending someone (`npm run account:set`) makes their listings disappear from browse immediately, without touching the listings themselves, so reinstating them brings everything back. Tested with a temporary fictional suspended profile.

**Unknown category = 400, not "no results".** `?category=astrology` is almost certainly a client bug or an old link to a category an admin hid. A clear error on the `category` field helps more than an empty page that looks like "nobody offers anything".

**Why simple ILIKE search (for now)?** At pilot scale (hundreds of listings) a `LIKE` scan takes milliseconds. The upgrade path, if needed, is Postgres **full-text search** (stemming, so "tutoring" finds "tutor", plus ranking) or a **trigram index** (`pg_trgm`) to make `ILIKE` fast. I chose the simplest thing that's correct, and I can explain when I'd change it.

**Same filters for the rows and the total.** `findMany` (one page) and `count` (all matches) use the **same** `where`, in one transaction, so "Page 1 of 3" always matches the results.

#### Questions I should be able to answer
1. *How does `?mode=free_help,skill_exchange&type=skill` combine?* Modes: any of the two (OR); then AND with the type. So: skills that offer free help or a skill exchange.
2. *Is your search vulnerable to SQL injection?* No. Prisma sends the text as a bound parameter. The bug I fixed was about LIKE wildcards inside that parameter (`%` matching everything), not injection.
3. *What happens to a suspended student's listings?* Browse hides them at once by joining on the owner's status. They come back if the account is reinstated.
4. *How would you make search faster or smarter later?* Full-text search with `tsvector` (stemming and ranking) or a `pg_trgm` GIN index for `ILIKE`. Not needed at pilot scale.

**Try it** (token: see M2a):
1. `GET /api/v1/listings` and then add `?q=`, `&type=`, `&mode=a,b`, `&availability=…` one at a time and watch the results narrow.
2. `?q=%`: only listings that literally contain a % sign.
3. `?mode=sell` and `?category=astrology`: read the 400 messages.

---

### M3f: The Browse page (`/listings`)
**Built:** the page where students find things: a search box, filters (category, type, exchange, "free at certain times", sort), results with pages, and good empty and error states. A **Browse** link joined the header and the dashboard. 26 new website tests (151 in total).

**What a student does:** types "calculator" and presses Search, ticks *Physical item* and *Lend*, opens a result, then uses **Back to results** to return to the same filtered list.

#### New concepts

**The URL is the state.** Every filter lives in the address: `/listings?q=calculator&type=physical_resource&mode=lend&page=2`. The page reads its filters *from* the URL and changes them by changing the URL. Benefits: refresh keeps everything, links can be shared ("look at these"), and the browser's back button works. One helper (`browseQuery`) builds the query string for **both** the page URL and the API call, and a test checks that reading it back gives the same filters (a "round trip").

**Push vs replace in history.** Searching and changing page **push** a new history entry (Back undoes them). Ticking a chip **replaces** the current entry; otherwise Back would step through every chip you clicked before leaving the page.

**Search on submit, filters at once.** Searching on every keystroke would send a request per letter and jump the results around while typing. Search runs on Enter or the Search button; chips and dropdowns apply immediately because each click is one deliberate choice. Any change starts again at page 1, because page 3 of the old results means nothing for the new ones.

**Filters that follow the rules.** With *Skill or help* ticked, the Exchange chips show only *Skill exchange* and *Free help*, the modes the API allows for skills (from `/listing-options`). Choosing a type drops modes that no longer fit, so nobody ends up filtering for "lend a skill" and wondering why nothing comes back. The rule still lives in the API; the page only reads it.

**Keeping old results while loading.** Instead of flashing a spinner on every filter click, the previous results stay on screen, dimmed, with `aria-busy="true"`, until the new ones arrive. `useLoader` now exposes `previousData` for this; a test proves a slow, outdated answer can never overwrite newer results.

**Responsive filters.** On desktop the filters are a sticky sidebar. Below 1024px they collapse behind a **Filters (1)** button with `aria-expanded`, so phones show results first. The number counts active filters.

**Errors that suggest the right fix.** A network error offers *Try again*. A 400 (e.g. an old link to a removed category) explains that the link's filters aren't valid any more and offers *Clear search and filters*, because retrying the same bad link would never work.

**A header that can't overflow.** Adding Browse meant re-measuring. On phones the logo shows without the "SwapSpace" text; nav buttons never shrink; the profile name is the **only** thing allowed to shrink (with "…"). A very long display name now truncates instead of pushing the header off the screen, which my earlier width sums had missed for long names.

#### Questions I should be able to answer
1. *Why put filters in the URL instead of React state?* Refresh, sharing and the back button all keep working, and pager buttons can be plain links.
2. *Why doesn't search run on every keystroke?* One request per letter, results jumping while typing, and wasted server work. Submit-to-search is calmer; debouncing would be the alternative.
3. *How does the page know which exchange modes to offer for a type?* From `GET /listing-options` (`allowedExchangeModes`). The rule exists only in the API.
4. *What happens when results are loading?* The previous results stay visible but dimmed (`aria-busy`), and answers to outdated requests are ignored.

**Try it:** open **Browse** from the header, search, tick filters, and watch the address bar change. Copy the URL into a new tab: same results. Open a result and use **Back to results**. Narrow the window below 1024px to see the Filters button.

**Visual check still to do** at 390 / 768 / 1366 / 1920 px in both themes (screenshots are blocked in my sessions).

---

### M3g: Needs, what students are looking for (API)
**Built:** the `needs` table and its API (browse, post, view, edit, close, my needs), mirroring listings. 34 new tests (239 API tests in total).

**Example (Sara needs SQL help):**
```
POST /api/v1/needs
{ "categoryId": "818a…", "title": "Need help with SQL joins",
  "description": "Quiz on Thursday; I keep mixing up LEFT and INNER joins.",
  "desiredTypes": ["skill"], "acceptableModes": ["free_help", "skill_exchange"], "availability": ["tue_morning"] }
→ 201 { …, "status": "open", "viewerCan": { "edit": true, "close": true } }

Same body with "acceptableModes": ["lend"]
→ 400  acceptableModes: "For skill or help, choose from: Skill exchange, Free help"

GET /api/v1/needs?q=sql&mode=free_help      → open needs of active students that match
POST /api/v1/needs/:id/close  (twice)       → 200, then 409 NEED_CLOSED
```

#### Why needs look the way they do
A need uses the **same vocabulary as a listing**, so matching (M5) can compare them directly:

| Need field | Compared with (listing) | Matching points (CLAUDE.md) |
|---|---|---|
| `category_id` | `category_id` | +40 |
| `desired_types` (one or more) | `type` | +20 |
| `acceptable_modes` | `exchange_modes` (overlap) | +15 |
| `availability` | `availability` (overlap) | +10 |

`desired_types` is a **list** because people are often flexible: "a DB textbook **or** someone's notes" is `[physical_resource, digital_resource]`.

#### New concepts

**A rule across two lists.** Every acceptable mode must fit **at least one** desired type. Wanting a textbook *or* notes by swap *or* lend is fine (lend fits the textbook); wanting a *skill* by *lend* is not. The rule exists in TypeScript (`needRuleIssues`, friendly message on the right field) and in SQL (`needs_modes_fit_types`). The SQL version uses array operators: `'lend' = ANY(acceptable_modes)` ("the list contains lend") and `desired_types && ARRAY[…]` ("the lists share an element").

**Reusing code instead of copying it.** Needs reuse the listing validators (title, description, modes, availability), the browse query schema (same filter names, so the website can reuse its filter panel), the pagination helpers, and a new `serviceHelpers.ts` (staff check, race detection, wildcard-escaped search). One fix (like the LIKE-escaping bug) now protects both.

**Close, don't delete.** "Found it" or "no longer needed" sets `status = closed` and `closed_at`. Future suggestions and exchanges may point at a need, so the row stays. The same race-safe conditional update as archiving listings means two Close clicks can't both succeed (tested on the real database).

#### Lesson learned: migration order
Prisma runs migrations **in folder-name order** (a timestamp prefix). For the availability grid I had hand-named a migration `…160000…` (16:00), later than the real time. The new needs migration was created at 14:46, so it would have run *before* the grid change on a fresh database, and the grid's `DROP TYPE "Availability"` would then fail because `needs` already used that type. I caught it by reading `ls prisma/migrations` and renamed the new folder to `…170000_add_needs`. **Takeaway:** hand-written migration names must never be "in the future", and always check the order after creating one.

#### Questions I should be able to answer
1. *What's the difference between a listing and a need?* A listing offers something; a need asks for something. Same vocabulary (category, type, mode, availability), so they can be matched.
2. *Why can a need have several desired types but a listing only one?* An offer *is* one thing. A need can be satisfied by several kinds of offer.
3. *How is "every mode fits at least one desired type" enforced?* In the API (`needRuleIssues`, with a field message) and in Postgres (`needs_modes_fit_types` CHECK with array operators).
4. *Why does migration naming matter?* Migrations run in name order; a wrong order can make a fresh database fail to build, even if your own database looks fine.

---

### M3h: Needs on the website
**Built:** the screens for needs, and one shared structure for offers and needs: **Browse** with Listings | Needs tabs, a **Post** chooser (offer or ask), **My posts** with Listings | Needs, plus post/view/edit/close for needs. 20 new website tests (171 in total).

**What a student does:** clicks **Post** → *Ask for something* → "Need help with SQL joins", ticks *Skill or help*, picks *Free help*, posts. Others find it under **Browse → Needs**; when it's sorted, Sara clicks **Close need** → *Yes, close it*.

#### New concepts

**One place per job, not two of everything.** Offers and needs could have doubled the navigation (Browse listings, Browse needs, Post listing, Post need, My listings, My needs). Instead each job has one place with a switch: Browse (tabs), Post (chooser), My posts (switch). The header stayed at three links, and switching tabs **keeps the search and filters**, because both use the same vocabulary. *HCI angle:* consistency and recognition rather than recall; fewer menu items to scan.

**One component, two configurations.** Browse is a single generic component with a small config per kind (which API to call, which card to draw, the texts). Fixes and improvements to browsing now apply to both tabs at once. In TypeScript this is a **generic** (`Browse<T>`), so each config is type-checked against its own item type (`Listing` vs `Need`).

**Several types, modes from all of them.** A need can want several kinds of offer ("a textbook *or* notes"). The exchange options shown are the **union** of the modes the API allows for the chosen types; unticking a type drops modes that no longer fit. The rule still lives in the API (`needRuleIssues` plus the database CHECK); the form only reads `/listing-options`.

**Telling offers and needs apart at a glance.** Needs get an amber "Need" pill and icon (warning colour tokens, contrast-checked: 8.2:1 light, 10.8:1 dark). The type is never shown by colour alone, because the pill always says "Need".

#### Lessons learned
1. **Unique button names.** The test runner (and screen-reader users) found two buttons called "Close need": the trigger and the dialog's confirm. Renaming the confirm to "Yes, close it" fixed the test *and* made the dialog clearer. The same happened with two "Post a need" links on an empty page.
2. **A flaky old test.** The sign-up test checked the URL immediately after submitting, but navigation only happens once the (mocked) sign-up call finishes. Usually that's instant; on a busy machine it wasn't. `await waitFor(...)` waits for the URL instead. A test that passes "most of the time" has a race in it.

---

### ✅ M3 complete: summary (2026-11-08)
**Goal:** "CRUD works on the chosen client with validation." **Delivered:** offers (listings) and needs, from the browser through the API to the database. Ten PRs (#11–#20), 239 API tests and 171 website tests.

**What a student can do now:** post an offer (physical item, digital notes, skill) or a need; see a live preview while writing; browse and search everyone's posts with filters (category, type, exchange mode, "free at certain times"); open, edit, archive or close their own posts; find everything under My posts.

**The ideas M3 taught (one line each):**
| Idea | Where |
|---|---|
| Reference data in a migration vs fictional seed data | `add_categories` migration |
| CHECK constraints across columns and arrays (defence in depth) | listings, needs migrations |
| Postgres arrays and enums; converting an enum that already has data | `availability_weekly_grid` migration |
| Rules in one place, sent to clients (`/listing-options`), never hard-coded in the UI | `listingRules.ts`, `ListingForm`, `NeedForm` |
| Cross-field validation, also on the *merged* result of a partial update | `listingRuleIssues`, `needRuleIssues` |
| Authorisation order 404 → 403 → 409; hiding existence with 404 | `findOwnActiveListing`, `findOwnOpenNeed` |
| Race-safe conditional updates (check-then-act fixed in the UPDATE) | archive, close |
| Permissions decided by the API (`viewerCan`) | every listing/need response |
| Offset pagination with a stable tie-breaker and a consistent total | `/me/listings`, browse |
| Search: AND of words, OR of fields; escaping LIKE wildcards | `searchWordConditions`, `escapeLike` |
| URL as state; push vs replace; stale-response protection | Browse, `useLoader` |
| Accessible custom controls (combobox, checkbox grid, native dialog) | `SelectMenu`, `AvailabilityGrid`, `ConfirmDialog` |
| Measuring contrast and widths instead of guessing | token fixes, header layout |

**Bugs found along the way (good evaluation stories):**
1. Prisma doesn't escape LIKE wildcards: searching `%` matched everything.
2. The API stored list values in whatever order clients sent them.
3. A hand-named migration timestamp would have broken a fresh database build.
4. Two "check-then-act" races (archive/close), proven safe with simultaneous requests on the real database.
5. The header could overflow with long display names.
6. Several flaky tests (slow typing, an immediate URL check), made robust.
7. A leftover dev server answering my smoke tests with old code.

**Top 5 questions to rehearse for M3:**
1. Where does the rule "you can't lend a skill" live, and how many places enforce it? (API Zod check with a field message, a database CHECK, and the UI only *reads* it.)
2. Why do archived listings return 404 to other students, not 403?
3. How do you stop two simultaneous "Archive" clicks both succeeding?
4. How does browse combine filters, and why did you have to escape `%`?
5. What's the difference between a listing and a need, and how will matching (M5) compare them?

**Still to do:** the visual check of all M3 screens at 390 / 768 / 1366 / 1920 px in both themes.


---

### M4a: Exchange requests (API: propose, list, view)
**Built:** two tables (`exchange_requests`, `exchange_events`), the exchange **state machine as a table** (`exchangeRules.ts`), and three endpoints: propose an exchange on a listing, list my sent/received requests, and view one request with its timeline. 37 new tests (276 API tests in total). Decisions from the user first: uni email becomes a third contact option, no campus spots seeded yet, contacts stay visible 7 days after completion, M4 is listings only.

**What happens:** Ali opens Sara's "Database Systems textbook" and sends `POST /exchange-requests` with `{ mode: "lend", note: "Need it for Thursday's quiz", returnDueOn: "2026-12-01" }`. The API saves the request as `pending` **and** a timeline event `requested` (by Ali) in one go. Sara's `GET /exchange-requests?role=received` now shows it, with `viewerCan.accept: true`. Ali's copy says `viewerCan.withdraw: true`. Bilal opening the same id gets **404**, as if it didn't exist.

#### New concepts

**A state machine written as data.** Instead of `if` chains scattered through the code, each allowed arrow is one row: `accept: { from: "pending", who: ["owner"], to: "accepted" }`. One function (`actionBlock`) reads the table and answers *why not*: wrong person → **403**, wrong moment → **409**. The same table produces `viewerCan`, so the buttons a client shows can never disagree with what the API accepts. Adding a transition later means adding a row, not hunting through handlers.

**An event log (audit trail) next to the current state.** `exchange_requests.status` says where it is *now*; `exchange_events` says *how it got there* (who, from, to, when). Events are only ever inserted, never updated. This is what the timeline on the exchange page will draw (HCI: visibility of status), and what a moderator would read in a dispute.

**Nested create = one transaction.** `create({ data: { ..., events: { create: {...} } } })` makes Prisma insert the request and its first event atomically. If the event insert failed, the request would be rolled back too (architecture rule 6), without writing `$transaction` by hand.

**A partial unique index.** "One open request per student per listing" can't be a normal `UNIQUE(listing_id, requester_id)`, because after a rejection you may ask again. A **partial** index adds `WHERE status IN ('pending','accepted','in_progress')`, so only open rows count. Prisma's schema language can't express it, so it's hand-written in the migration. The service checks first (to return the existing request's id), and the index catches the race when two clicks arrive at once: Postgres refuses the second insert, Prisma reports `P2002`, and we return the same 409.

**Dates vs timestamps.** A return date is a *calendar day* ("return by 1 December"), not a moment, so it's stored as `DATE`, not `TIMESTAMPTZ`. "Tomorrow" is computed in **campus time** (`Asia/Karachi`): at 00:30 in Abbottabad it's still the previous day in UTC, and a server in another country would get "today" wrong. A test pins this exact edge (19:00 UTC = midnight on campus).

**Copying the owner onto the request.** `owner_id` is copied from the listing when the request is made. Listings can't change owner, so it's safe, and "requests I received" becomes a simple indexed filter instead of a join through listings.

#### Lessons learned
1. **Zod skips guarded rules after an explicit abort.** The cross-field rule ("a loan needs a return date") ran even when the date was unparseable (`"1 Dec"`), adding a second, confusing message. I added a `when` guard: skip the rule if one of *its* fields already failed. Then a different test failed: a too-short note also silenced the rule. Reading Zod's source showed why: if any field used `abort: true`, every `when`-guarded check is skipped. Removing `abort` from the note's (cheap) checks fixed it, so both messages now appear together. Two tests caught two different bugs.
2. **Testing the database rules on the real database.** A script inserted fictional rows and tried every impossible case (own listing, loan without a date, "completed" without confirmations, a second open request). All were refused, and the duplicate surfaced as `P2002`, confirming the service's race fallback works with Prisma 7's driver adapter. Then the real service functions ran against the database end to end. Test rows were deleted afterwards.

#### Questions I should be able to answer
1. Why does Ali get 403 for accepting, but Sara gets 409 for confirming too early? (Wrong person vs right person at the wrong moment.)
2. Why is the "one open request" rule both in the service and in a partial unique index?
3. Why do even admins get 404 on someone else's exchange for now? (Privacy by default; moderator access comes in M6 with an audit log.)
4. Why is `returnDueOn` a `DATE` and checked in `Asia/Karachi`?
5. What's in `exchange_events`, and why is it never updated?

---

### M4b: Exchange transitions (API: accept, reject, withdraw, start, confirm, cancel)
**Built:** four endpoints that move an exchange through its life, all handled by **one** service function (`performExchangeAction`) that reads the state-machine table from M4a. Archiving a listing now also cancels its pending requests. 35 new tests (311 API tests in total). From now on the UI is paused while I (the user) design it; the API comes first.

**What happens (the CLAUDE.md worked example, run on the real database):**
1. Ali asks for Sara's SQL help → `pending`.
2. Ali calls `/accept` → **403** "Only the listing's owner can accept this request".
3. Sara calls `/accept` → `accepted`.
4. Sara calls `/status {completed}` too early → **409** "This request is Accepted, so it can't be confirmed as completed."
5. Ali calls `/status {in_progress}` after the session → `in_progress`.
6. Both confirm → `completed`. Timeline: requested (Ali) › accepted (Sara) › started (Ali) › confirmed (Ali) › completed (Sara).

#### New concepts

**One function, many endpoints.** Accept, reject, withdraw and the three `/status` values are all the same steps: load → is it yours? → is this person allowed? → is now the right moment? → write the event and the change together. Only the table row differs. Fewer places for a bug to hide, and every action gets the same checks in the same order (404 → 403 → 409).

**Why `/status` takes a *requested* status, not "set status".** CLAUDE.md says clients never set arbitrary statuses. The body `{ "status": "completed" }` is a *request*: the API maps it to an action (`confirm`) and decides. `{ "status": "accepted" }` is a 400, because accepting has its own endpoint with its own rules (only the owner).

**Optimistic concurrency (compare-and-set).** The service decides based on what it read, then writes with a WHERE that repeats what it read: `UPDATE … WHERE id = … AND status = 'in_progress' AND owner_confirmed_at IS NULL AND requester_confirmed_at IS NULL`. If someone else changed the row in between, the UPDATE matches nothing (Prisma: `P2025`), nothing is written, and the service simply starts again from the fresh row. No locks are held while waiting for anything.

**The double-confirm race, and why it mattered.** Without pinning *both* confirmation columns: Ali and Sara press "Confirm" at the same moment, each sees "the other hasn't confirmed yet", each records only their own confirmation, and the exchange stays `in_progress` **forever** with both confirmed. With the pinned WHERE, the second UPDATE finds the row changed, re-reads it, sees the other confirmation, and completes it. Tested with a fake database *and* with two real simultaneous requests: one got `in_progress`, the other `completed`.

**Re-checking at accept time.** A request can wait days. Before accepting, the API checks the listing is still active, still offered in that mode (the owner might have edited it), and a swap's offered item is still available. Promises are checked when they're made, not when they were asked for.

**A transaction that spans two tables.** Archiving a listing and cancelling its pending requests must happen together. This uses Prisma's *interactive* transaction (`$transaction(async (tx) => …)`), because the second step needs the first step's result. `updateManyAndReturn` returns exactly which requests were cancelled, so each gets its `listing_archived` timeline event, and one that was accepted a moment earlier is correctly left alone.

#### Lessons learned
1. **Checking my own test assumptions.** My tests assert "`$transaction` was not called", but I never reset that mock between tests, and earlier tests do call it. I wrote a two-line throwaway test to find out: this Vitest version clears call history between tests by default. So the assertions are real, but I only know because I checked instead of assuming.
2. **A library warning isn't automatically my bug.** The real-database run printed a `pg` deprecation warning. Tracing it (`--trace-deprecation`) showed it comes from inside Prisma's Postgres adapter, not from my code. It's harmless today; noted as a watch item for `pg` 9.

#### Questions I should be able to answer
1. Walk through the worked example: which calls give 403, which 409, and why?
2. What goes wrong if two people confirm at the same moment, and how does the WHERE clause prevent it?
3. Why does `/status` reject `{ "status": "accepted" }`?
4. Why does accept re-check the listing, when the request was valid when it was sent?
5. Why does archiving use an interactive transaction while the transitions use the array form?

---

### M4d: Campus meeting places and the meeting plan (API)
**Built:** a `campus_spots` table with an admin command (`npm run spots`), `GET /campus-spots`, and the meeting plan on each exchange: one side proposes a place and time, the other confirms. 25 new tests (336 API tests in total). No spots are seeded: I add the real places later (spec answer 2).

**What happens:** Sara accepted Ali's request to borrow her textbook. Ali proposes *in person, Library entrance, Tuesday 14:30*. Sara prefers Wednesday 10:00 and proposes that instead (a counter-proposal replaces Ali's plan). Ali confirms Sara's plan. Timeline: requested › accepted › meeting proposed › meeting proposed › meeting confirmed.

#### New concepts

**PUT vs PATCH vs POST.** Proposing sends the *whole* plan and replaces the old one: that's **PUT** (replace a resource; sending the same plan twice gives the same result). Confirming is an *action* ("I agree"), not a replacement: **POST** to `…/meeting/confirm`. (The plan said `PATCH …/meeting`; I changed it because PATCH means "change some fields", which isn't what proposing does.)

**Confirming what you actually saw.** Confirm must include the plan's `proposedAt`. Without it: Ali opens the page and sees "Tuesday 14:30"; meanwhile Sara changes it to Saturday; Ali clicks Confirm and has agreed to Saturday without ever seeing it. With it, the API compares the two and answers **409 `MEETING_CHANGED`** ("check the new plan"). This is the same compare-and-set idea as M4b, but this time the client provides the version it saw. (HTTP has a standard form of this, `If-Match` with ETags; a body field is simpler for a student project and for the Flutter client.)

**Time zones done properly.** `startsAt` must include an offset (`2026-11-12T14:30:00+05:00` or `…Z`). A bare "14:30" means different moments in different places. The rule "in person between 08:00 and 20:45" is checked in **campus time**, so a client that sends UTC (`16:00Z` = 21:00 in Abbottabad) is still refused. A test pins exactly that.

**Defaults are written down, not hidden.** Some rules weren't decided by the user (quarter-hour steps, 60 days ahead, campus hours, time optional online). I chose them and marked each *(default)* in the spec, so they're visible and easy to change, and the report can explain them.

**A CHECK that mentions other columns.** `meeting_proposed_by_id IN (requester_id, owner_id)` makes the database itself refuse a "proposer" who isn't part of the exchange. Tested on the real database together with "a half-made plan" (an in-person meeting without a spot): both refused.

**Admin data without an admin screen.** Spots are managed with a small command (like `account:set`). The service functions it calls (`addSpot`, `setSpotActive`) will be reused by the admin API in M6, so only the "front door" changes. Names are unique **regardless of letter case**, so "library entrance" can't sit next to "Library entrance".

#### Lessons learned
1. **A fake that ignored the test's setup.** One test failed because the fake database's `update` always started from the default row, not the row the test had set up with a meeting. The code was right; the fake was wrong. Now the fake builds on whatever row the test stored. Fakes are code too, and can have bugs.
2. **No invented places, even for testing.** The real-database check used a spot named "TEST spot (delete me)" and deleted it afterwards; `npm run spots -- list` confirmed the table was empty again.

#### Questions I should be able to answer
1. Why must confirm send `proposedAt`, and what goes wrong without it?
2. Why is proposing a PUT but confirming a POST?
3. How does the API know 16:00Z is outside campus hours?
4. What stops a meeting plan from being saved half-filled, even by buggy code?
5. Why can't the proposer confirm their own plan?

---

### M4f: Contact sharing with mutual reveal (API)
**Built:** students can share **WhatsApp**, **Instagram** and/or their **university email** for one exchange, and see the other person's contact only once both have shared. Saved contacts on the profile only prefill the form. 53 new tests (389 API tests in total). This completes the M4 API: request → accept → plan the meeting → share contacts → hand over → both confirm.

**What happens:**
1. Sara accepted Ali's request and shares her Instagram.
2. Ali's screen says "Sara shared a contact. Share yours to see it", but the API response contains **nothing** of Sara's handle (a test searches the whole response for it).
3. Ali shares his WhatsApp and uni email. Now each sees the other's contact, with ready-made links (`https://wa.me/923001112223`).
4. When the exchange is completed, the contacts stay visible for 7 days, then disappear.
5. If the exchange is cancelled, both shares are **deleted** at once.

#### New concepts

**Mutual reveal as a server rule.** One function (`contactsOf`) decides what leaves the API. The client never receives the other person's contact "just in case" to hide it on screen: anything sent to a browser can be read in its developer tools. Privacy has to be enforced where the data lives.

**Normalising input.** Students type numbers in many ways (`0312-3456789`, `+92 312 3456789`, `0092…`). The API accepts all of them and stores one form, **E.164** (`+923123456789`), the international standard. This makes comparison, display and links reliable. The database CHECK (`^\+923[0-9]{9}$`) guarantees nothing else is ever stored.

**Data minimisation.** Hiding isn't the same as deleting. Cancelling deletes both shares in the same transaction. Completed exchanges' shares are hidden after 7 days, and `npm run contacts:purge` deletes them. The audit log records *that* a contact was shared, never the number.

**PUT means "the whole thing".** Sharing is a PUT: sending `{ whatsapp }` after having shared Instagram means "now only WhatsApp". This is the same idea as the meeting plan in M4d.

#### The bug of the slice: a real deadlock
On the real database I ran "Sara cancels" and "Ali shares" at the same instant. **Both failed.** The traces showed Postgres had detected a **deadlock**:
- *Cancel* first inserted its timeline event, then deleted the contact shares (locking them), then wanted to update the exchange row.
- *Share* first updated the exchange row (locking it), then wanted to write the share row.

Each waited for a lock the other held. The textbook fix is a **consistent lock order**: every change to an exchange now goes through one helper, `changeExchange`, which always does (1) the guarded UPDATE of the exchange row, which locks it, then (2) the event and related rows, then (3) reads the result back. Two changes to the same exchange now **queue up** instead of deadlocking. A unit test pins that order.

The next run showed a second problem: the queued transaction **timed out**. Each query to the dev database takes **~330 ms**: it's in Sydney (`ap-southeast-2`) and I'm in Pakistan. One change takes ~2 s, and Prisma's timer (default 5 s) includes the time spent waiting in the queue. Giving exchange transactions 15 s fixed it. After both fixes, 6 out of 6 simultaneous runs ended correctly: cancelled, with **zero** contact shares left, whichever request won.

**Takeaways:** (1) Unit tests with a fake database can't find deadlocks; only real concurrency on a real database can. (2) Latency matters: before usability tests, run the API in the same region as the database (or move the database closer), or every page will feel slow.

#### Questions I should be able to answer
1. Why can't the website just hide the other person's number until both have shared?
2. What is E.164, and why store numbers that way?
3. What is a deadlock, and how does a consistent lock order prevent it?
4. Why did a 5-second timeout fail even though each transaction took only ~2 s?
5. What's the difference between hiding contacts and deleting them, and where does SwapSpace do each?

---

### Reskin: the website in the new design (DESIGN.md)
**Built:** the whole existing site (landing, sign up and log in, home, browse, listing and need pages, forms, My posts, profile) restyled to my own design prototype ("Web Prototype v2" and DESIGN.md): paper and forest green, flat surfaces, Fraunces headings, Atkinson Hyperlegible Next for everything else. Behaviour didn't change; 176 website tests pass (2 new).

#### New concepts

**Design tokens make a reskin cheap.** Every colour, size and radius was already a variable in `tokens.css`, and components only used those variables. So most of the reskin was changing the values in one file, then removing the old decorations (gradients, glows, glass, dot grids) from the stylesheet. No component logic had to change.

**Keep the class names, change the rules.** I rewrote `index.css` from scratch but kept every class name the components use. A small script listed all 245 class names in the JSX and checked each one existed in the new stylesheet. That way nothing silently lost its styling.

**Accessibility as a font choice.** Atkinson Hyperlegible Next was designed by the Braille Institute so similar characters look different (I l 1, O 0). That's why "10:00" shows a slashed zero. On a site full of registration numbers, dates and times, that's a real usability gain, and it's measurable in a usability test.

**Real photos only, with honest fallbacks.** There's no campus photo yet, so the landing shows a plain panel with an example exchange that is clearly labelled as an example, rather than a stock picture or an illustration. Cards have a slot for the owner's photo and show a calm strip with the type icon until uploads exist.

#### Lessons learned
1. **Run formatters with the project's settings.** I ran Prettier without options and it rewrote five files with double quotes and semicolons, including a test file my edit then didn't match. The fix was to find the options that reproduce the existing style (`--single-quote --no-semi --print-width 120`) by checking them against untouched files.
2. **Screenshots catch what tests can't.** All tests passed after the first pass, but the screenshots showed card footers wrapping (the date was too long) and hints under the inputs instead of under the labels. Both were fixed, and a unit test now pins the short date format.
3. **Checking signed-in screens without logging in.** A temporary preview page rendered the real components with fictional test data in both themes, then was deleted. It's cheap and honest, because it's the same components the app uses.

#### Questions I should be able to answer
1. Why did the reskin need almost no changes to React components?
2. Why Atkinson Hyperlegible Next instead of Inter?
3. Why is there no photo on the landing page yet, and what's shown instead?
4. How did you check dark theme and narrow screens?

---

### M4h: API support for the exchange screens
**Built:** the extra API pieces the design needs before its exchange screens can be built:
- reasons for declining (optional) and cancelling (required);
- "Declined" as the label for `rejected`;
- a `nextStep` on every exchange saying who has to act now;
- a summary endpoint (header badge, "Needs your action", activity counts);
- a public options endpoint with every label, reason and limit;
- A–Z sorting;
- the owner's listing count on the listing page.

29 new tests (409 API tests in total).

**What happens:**
1. Sara has two requests waiting. Her summary says `needsAction: 2` and each item's `nextStep` is "Accept or decline this request".
2. She declines one with the reason "The timing doesn't work for me" and accepts the other.
3. Ali's summary now shows one item, "Agree where and when to meet".
4. He cancels with the reason "We couldn't agree a time". History shows *requested › accepted › cancelled (Reason: We couldn't agree a time)*.

#### New concepts

**Business rules about the UI still belong in the API.** "Whose move is it?" sounds like a screen question, but it depends on the status, who proposed the meeting, who already confirmed, and the mode (a give-away needs only the receiver). If the website worked this out itself, a future Flutter app would have to copy it, and the two could drift apart. So `nextStepFor` lives next to the state machine, and the badge, the "Your move" line and the "What's next" panel all read the same answer. The badge can never say "1 needs your action" while the page says "Waiting for Sara".

**Codes, not free text, for reasons.** A reason is one of a few fixed codes ("not_needed", "no_reply"…) with a label. Free text would need moderation and could leak private details. Codes are also countable later ("most cancels are because nobody could agree a time": real evidence for the HCI report).

**Route order matters.** `GET /exchange-requests/summary` has to be registered *before* `GET /exchange-requests/:id`, or Express would treat "summary" as an exchange id (and answer 404). A test checks this.

**Options endpoints keep clients thin.** `/exchange-options` returns status labels, timeline wording with a `{name}` placeholder, reason lists and every limit (10–500 characters, 120 days, 08:00–20:45, 15-minute steps). Help text like "At least 10 characters" can't go stale when a rule changes.

#### Questions I should be able to answer
1. Why does the API, not the website, decide whose move it is?
2. Why are cancel reasons fixed codes instead of a text box?
3. Why must `/summary` be registered before `/:id`?
4. What does `/exchange-options` contain, and why is it public?

---

### M4c / M4e / M4g — The exchange screens (web)

The whole exchange flow in the browser: send a request, follow it, plan a meeting, swap contacts, and complete it. These screens are a thin layer over the M4 API — they never re-decide a rule.

**What a student can now do:**
- From a listing, **Request this** (EXC-01): pick how to exchange (only the ways the listing allows), add a note, set a return date for a loan with our own date picker.
- **Exchanges** (EXC-02): every request they sent or received, split Open/Past and All/Received/Sent. Rows waiting on them say **"Your move"**.
- **Exchange page** (EXC-03): the status and a progress line (Requested › Accepted › Meeting agreed › Handed over › Completed), one **"What's next"** card with only the buttons the API allows, then the meeting, contacts, the request note and the History.
- **Meeting** (M4e): either side suggests a public campus place + a time, the other confirms; changing the plan clears its confirmation.
- **Contacts** (M4g): share WhatsApp / Instagram / university email, revealed only when both have shared.

17 new web tests (193 web tests in total).

#### New concepts

**The client shows rules; it doesn't own them.** Every button on the exchange page is gated by the API's `viewerCan`, and the "What's next" heading is the API's `nextStep.label`. The page never works out "can this person accept now?" itself. So the same screen is correct for the requester and the owner, at every status, with no `if role === 'owner'` logic scattered around. A test renders the page with different `viewerCan` and checks only those buttons appear.

**One source for "whose move".** The header badge, the Home "Needs your action" list, each Exchanges row's "Your move", and the exchange page's "What's next" all read the same `nextStep` from the API. They can't disagree.

**Our own date picker, not `<input type="date">`.** Native date inputs look and behave differently in every browser, can't show our min/max nicely, and can't be styled for dark mode. `DatePicker` is a month calendar that follows the WAI-ARIA pattern: arrow keys move a day/week, PageUp/Down a month, Enter chooses, Esc closes; days outside the allowed range stay focusable but can't be chosen (so arrow keys never get stuck). It works in plain "YYYY-MM-DD" strings, and `campusTime.ts` turns a chosen day + time into the ISO value with the campus offset the API expects.

**Designing from a prototype without copying it.** The user's prototype gave the look and the content, not the final layout. Each screen was rebuilt around one question ("what do I do now?") and duplicate controls were removed — Home lost its own search bar and extra Post button, the landing's hero stopped linking signed-out visitors to pages they can't open, and the footer stopped repeating the header.

#### Questions I should be able to answer
1. Why does every action button depend on `viewerCan` instead of the status?
2. How do the header badge and the exchange page always agree on whose move it is?
3. Why build our own date picker instead of using the browser's?
4. How does a chosen day become a time the API accepts, in the right time zone?

---

### M5a: Suggestions API (matching) + campus on the profile
**Built:**
- A `campuses` table with two rows, Dhamtour and Main campus. They ship with the migration, like categories.
- `GET /campuses` (public).
- An optional `campus` on your profile (`PATCH /me {campusId}`).
- `matchRules.ts`: the matching rules as pure functions.
- `GET /api/v1/matches?needId=&page=&limit=`: ranked suggestions for your open needs, each with a reason sentence and "why" chips.
- Spec: `docs/matching.md`.
- Also fixed 13 old YAML errors in `docs/openapi.yaml`, so the API contract parses again.

36 new tests (447 API tests in total).

**What happens:**
1. Sara (at Dhamtour) posts the need "Database tutoring": skill, skill exchange, free Tuesday morning.
2. Ali (also at Dhamtour) has "SQL help", updated yesterday.
3. `GET /matches` returns Ali's listing with score 99 and the chips: Same category · Type fits · Exchange mode fits · Free at the same times · Recently updated · Same campus.
4. Each chip has a sentence ("You're both free Tuesday morning").
5. Once Sara sends Ali a request, the listing leaves her suggestions: she has already acted on it.

#### New concepts

**Hard rules vs points.** Some rules decide *whether* a listing is suggested at all: same category, a shared exchange mode, not your own. Others decide *how high* it ranks: type, shared times, recency, campus. Mixing the two leads to nonsense, such as suggesting a skill you can only "lend". So `isCandidate` runs first and `scoreMatch` only scores what passed.

**Pure functions make rules testable.** `scoreMatch(need, listing, now)` takes plain objects and returns plain objects. There's no database and no clock inside: `now` is a parameter. So a test can say "updated exactly 24 hours ago gives 9 points" without waiting a day. The same goes for the worked example from CLAUDE.md. *C# analogy:* a static method with no side effects. *PHP analogy:* a function that only uses its arguments, no `$_SESSION`, no `mysqli_query`.

**Filter in SQL, rank in code.** The database does the cheap, index-friendly part: active, same categories, overlapping modes (`&&` on Postgres arrays), and "no open request from me" (a `NOT EXISTS` subquery, written in Prisma as `none`). TypeScript does the explainable part: points and sentences. That keeps every rule in one readable file. The cost is that paging happens after scoring, in memory, which is fine for hundreds of rows. `docs/matching.md` §7 gives the upgrade path.

**Stable order for paging.** Sorting only by score would let two 99s swap places between requests, so page 2 could repeat an item from page 1. Ending the sort with ids makes the order total.

**Unknown is not a match.** If a student hasn't said which campus they're at, they get 0 campus points, not a guess. Same for availability. That keeps the reasons honest, and the HCI report can say exactly why something was suggested.

#### Questions I should be able to answer
1. **Why no AI for matching?** The rules must be explainable and testable, and give the same answer every time. A student can read *why* (the chips), and a test can prove the worked example is 99. An LLM could give different answers to the same input and couldn't explain itself reliably.
2. **Why is the score returned by the API but not shown?** DESIGN.md bans "match %" numbers: they suggest a precision the rules don't have. The number is only for sorting (and tests). People see the reasons.
3. **Why are category and mode both hard rules and points?** They decide eligibility. Listing them as signals with points keeps the breakdown honest: the points always add up to the score, and the student sees every reason.
4. **What if a category gets 10,000 listings?** Only the 500 most recently updated are scored. Next step: compute the score in SQL and page there, or precompute suggestions when a listing or need changes.
5. **Why does an open request remove the listing from suggestions?** You've already acted on it, and "Request exchange" would fail with 409 `REQUEST_ALREADY_OPEN`.

---

### M5b: "Not useful" + mutual match (API)
**Built:**
- **Dismissing a suggestion:**
  - `PUT /needs/:needId/dismissed-listings/:listingId` hides the listing from that need's suggestions.
  - `DELETE` on the same path is Undo.
  - Both return 204 and are safe to repeat.
  - New table `match_dismissals`.
- **Mutual match:** `kind: "mutual"` plus a `mutual` object that names the proof, but only when it has been checked both ways.
- Spec: `docs/matching.md` §4–5.

13 new tests (460 API tests in total).

**What happens:**
1. Sara sees Ali's "SQL help" for her need "SQL joins help".
2. Sara has a "Casio fx-991" (lend), and Ali has an open need "Calculator for the exam" (lend or swap). So the suggestion says **mutual**: "Your “Casio fx-991” fits Ali K.'s need “Calculator for the exam”".
3. She also sees Bilal's "DB notes" and taps **Not useful**. It disappears from "SQL joins help" (it could still appear for another of her needs).
4. She taps **Undo** and it's back.

#### New concepts

**Idempotent requests.**
- An operation is idempotent if doing it twice leaves the same result as doing it once.
- `PUT` and `DELETE` are meant to be idempotent in HTTP. Phones on weak campus Wi-Fi retry requests, and users double-click, so this matters in practice.
- Dismiss uses `upsert`: insert, or do nothing if the row is already there. Undo uses `deleteMany`: delete zero or one rows, no error.
- *PHP/MySQL analogy:* `INSERT … ON DUPLICATE KEY UPDATE` and a `DELETE … WHERE` that may hit 0 rows.

**A composite primary key.**
- `match_dismissals` has no `id` column. Its primary key is the pair `(need_id, listing_id)`.
- That says "one dismissal per pair" in the schema itself. A second insert is impossible, not just unlikely.
- There's also no `user_id`, because the need already says who owns it. Storing it twice could let the two disagree (normalisation, 3NF).

**Verify before you claim.**
- CLAUDE.md says: never call something mutual unless it's checked.
- So "mutual" isn't a guess or a score boost. It's a second run of the same hard rules in the other direction, and the response carries the proof (which need, which listing).
- The UI can show exactly why, and a tester can check it.

**Only compute what you show.**
- The mutual check runs only for the people on the current page (two small queries), not for every possible suggestion.
- It's a label and doesn't affect the order, so this is safe: computing it for page 3 can't change what was on page 1.

#### Questions I should be able to answer
1. **Why PUT/DELETE on a path instead of POST with a body?** The dismissal is a thing with a natural address (this need, this listing). PUT/DELETE on that address are idempotent by HTTP's meaning, so retries are harmless. DELETE requests also shouldn't rely on a body.
2. **Why is "Not useful" per need and not global?** The same notes might be useless for "SQL joins" but useful for "Normalisation". Dismissing once shouldn't hide them everywhere.
3. **How do you know a mutual match is real?** The API ran the same hard rules both ways and returns the pair it found. If no pair exists, `mutual` is null and the card says "Relevant suggestion".
4. **Why doesn't mutual give extra points?** The agreed score table stays explainable. Mutual is shown as a separate, clearly labelled fact rather than mixed into a number.

---

### M5c: Suggestions on the website
**Built:**
- One `SuggestionCard` and a `SuggestionList` that handles loading, empty, error, **Not useful** and **Undo**.
- The list is used in three places:
  - Home: "Suggested for you · Optional", top 3.
  - `/suggestions`: grouped by open need.
  - Your own open need's page: all suggestions for it, 6 per page.
- A campus choice on the profile.
- The listing page's Back link now returns to suggestions too.

28 new web tests (221 in total).

**What happens:**
1. Sara opens Home. Under her activity she sees "Suggested for you · Optional" with Ali's "SQL help for beginners" and a green **Mutual match** badge.
2. The amber box says "Matches your need for “SQL joins help” · Open your need", followed by ✓ chips.
3. She opens **Why this suggestion?** and reads "Both are in Databases… You're both at Dhamtour… Your “Casio fx-991” fits Ali K.'s need “Calculator for the exam”, so you could help each other."
4. She taps **Not useful** on another card. It disappears, a green line says "Hidden from suggestions for “SQL joins help”" with **Undo**, and keyboard focus is now on Undo.

#### New concepts

**A thin client really is thin.** The page never decides *what* is suggested, *why*, or whether it's mutual. All of that, including the sentences, comes from `GET /matches`. The website only chooses how to show it. A Flutter app would show exactly the same reasons.

**Optimistic vs confirmed UI.**
- Not useful waits for the API to say yes, and only then hides the card. That makes it a "confirmed" update, not an optimistic one.
- If the API refuses (for example the need was just closed), the card stays and a message explains why. Nothing is ever hidden that the server didn't hide.
- Undo works the same way: the card comes back only after the API confirms.

**Focus management (accessibility).** When the button you just pressed disappears, keyboard focus falls back to the top of the page, and a screen-reader user loses their place. So after hiding a card, focus moves to **Undo**, and after Undo it moves to the restored card's title. The status line is `role="status"`, so it's also read out.

**`<details>` for "Why this?".** The browser's built-in disclosure is keyboard- and screen-reader-accessible with zero JavaScript. It's the same pattern as the availability filter on Browse.

**Removing duplicates (your rule).**
- The prototype had "For your need: X" *and* the reason "Matches your need for “X”", which is the same title twice. Now the reason carries it, with just an "Open your need" link where the context isn't already that need.
- There's no "View" button either, because the title is the link.

#### Questions I should be able to answer
1. **Where is the matching logic in the website?** Nowhere. The page shows what `/matches` returns, including the sentences and the mutual proof. The rules live only in `api/src/services/matchRules.ts`.
2. **Why does Not useful wait for the server instead of hiding the card at once?** The server is the source of truth. If it refuses (closed need, network error), the student must still see the card, plus a message saying why.
3. **What happens to keyboard focus when a card disappears?** It moves to Undo, so keyboard and screen-reader users don't lose their place. After Undo it goes to the restored card.
4. **Why isn't the score shown?** DESIGN.md: no "match %" numbers. The reasons are the explanation, and the number only orders the list.

---

### Design refresh (DESIGN.md review, 2026-11-10)
**Built:** every change you adopted in DESIGN.md §11:
- Larger titles; tags and chips that no longer look alike.
- A media panel on listing cards.
- The `/` search shortcut with an off switch.
- The `/help` page, first-time hints and safety lines.
- A profile check on the Request page.
- A status line and stepper cue after exchange actions.
- A phone-first order on the listing page.

13 new web tests (234 in total).

#### New concepts
**WCAG 2.1.4 (character key shortcuts).** A shortcut that is a single key (like `/`) can fire by accident, for example with voice control or with a dictation tool typing text. So WCAG says such a shortcut must be possible to turn off (or only work when a field has focus). That's why the account menu has a "Search with /" switch. It's a `menuitemcheckbox`, so screen readers say "checked / not checked".

**HTML order vs visual order.** You could move the Request button up on phones with CSS `order`. But then a screen reader or the Tab key would still visit it last, so what you see and what you hear would disagree (WCAG 1.3.2 / 2.4.3). Instead the HTML itself is ordered title → owner card → details, and on wide screens a CSS grid (`grid-template-areas`) places the owner card on the right.

**Reduced motion.** The only animation (the stepper step filling over 0.2 s) is switched off for people who set "reduce motion" in their operating system (`prefers-reduced-motion`). Motion can cause dizziness for some users.

#### Questions I should be able to answer
1. **Why does the `/` shortcut need an off switch?** WCAG 2.1.4. A single-key shortcut can be triggered by accident (speech input, dictation, typing in the wrong place), so users must be able to turn it off.
2. **Why change the HTML order instead of using CSS to move the button?** Screen readers and the Tab key follow the HTML. Visual-only reordering makes them disagree with what's on screen.
3. **Where does the status line's wording come from?** From the API: the event text in `/exchange-options` plus `nextStep.label`. The website adds no wording of its own, so a future app would say exactly the same thing.

### Profile details and photo (2026-11-13)

**Who sees what is decided by the API, per viewer.** `canSee(visibility, relation)` in `profileRules.ts` is a small table: the owner sees everything; "everyone" is any signed-in student; "partners" is someone who shares an accepted (or later) exchange, plus staff; "only me" is nobody else. A hidden detail comes back as `null`, the same as an empty one, so nobody can tell "hidden from you" from "not filled in".

**Why photos never go in the database.** Images are big and change rarely; databases are for rows you query. The file goes to a **private** storage bucket; the database row only keeps its path and status. Browsers get a **signed URL**: a link with a token that expires after an hour, made by the API only for people allowed to see that photo. Copying the link around stops working after the hour.

**The upload pipeline, step by step.** `express.raw` reads the body only for image content types, up to 5 MB (413 otherwise). `sharp` reads the real format from the file's first bytes (the "magic number"), so `virus.exe` renamed to `me.jpg` is refused (415). Then it rotates the photo using the EXIF orientation, crops it to 512 × 512 and writes a **new** WebP file. EXIF data (camera, date, **GPS location**) is not copied over. A student could otherwise leak where they live just by uploading a phone photo.

**Approval: built, but off for the pilot.** With `PHOTO_REVIEW=on`, a new photo is `pending` until a moderator approves it, and the previous photo stays until then. The user turned this off (2026-11-13): nobody can check every student in person yet, so photos go live at once and moderators remove ones that break the rules (after-the-fact moderation, like posts). Keeping it as a switch means no code has to be written again if the university later wants pre-approval.

**Order of writes.** Database first, files second. The file is uploaded, then one transaction records it. If the transaction fails, the new file is deleted again. Old files are deleted only **after** the transaction commits. That way no database row ever points at a missing file.

#### Questions I should be able to answer
1. **Why not a public bucket?** Anyone with the URL could see every photo forever, including "partners only" ones. Signed, expiring links let the API decide per viewer.
2. **Why re-encode instead of just storing the upload?** To strip metadata (GPS), make every file the same size and format, and refuse files that only pretend to be images.
3. **Why can't a moderator approve their own photo?** The same fairness rule as reports and appeals: nobody judges their own case.
4. **What if storage is down?** Pages still load; avatars fall back to initials. Photos are decoration, never a reason for an error page.

### Sign-up with a 6-digit code instead of a link (2026-11-13)

**What changed.** The sign-up email used to contain a link. It now contains a 6-digit code, and the new page `/signup/verify` ("Enter your code") checks it with `supabase.auth.verifyOtp({ email, token, type: 'signup' })`. A correct code signs the student in, and the page sends them to `/profile` to finish their profile. Log-in with an unconfirmed account now shows **Enter your code** instead of "send the link again".

**Why.** University mailboxes (Microsoft 365) often have a link scanner that opens every link in an email to check it for phishing. A one-time link that the scanner opens first is used up, so the student sees "link expired". A code can't be "clicked". It also works when the email is read on a phone and the sign-up page is open on a laptop.

**What lives where.** Supabase creates the code and checks it (it is the "OTP", one-time password). The email template decides whether the email shows a link (`{{ .ConfirmationURL }}`) or the code (`{{ .Token }}`). Our website only shows the form. The steps for the dashboard are in `web/README.md`.

**Accessibility details in the field.**
- `autocomplete="one-time-code"`: phones offer the code above the keyboard.
- `inputmode="numeric"`: a number keyboard on phones, but it's still a text field, so a leading `0` isn't lost.
- Pasting `123 456` or `123-456` keeps just the digits (`digitsOnly` in `lib/signupCode.ts`).
- No auto-submit when the 6th digit is typed: changing page without the user pressing a button can disorient screen-reader users (WCAG 3.2.2).

#### Questions I should be able to answer
1. **Why not a link?** Link scanners use up one-time links, and links don't work across devices. Codes fix both.
2. **Can someone guess a 6-digit code?** There are a million possibilities, the code expires after an hour, a new code replaces the old one, and Supabase rate-limits attempts.
3. **Why does the page ask for the email again after a reload?** The email was passed in the page's history state, which a reload or a new tab doesn't have. `verifyOtp` needs both the email and the code.
