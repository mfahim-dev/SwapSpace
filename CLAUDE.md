# SwapSpace

Campus platform where university students offer and request **resources** (books, calculators, notes) and **skills** (tutoring, programming help, design feedback), then exchange them through a tracked lifecycle.

Tagline: *Share what you know. Exchange what you need.*

Coursework project for **HCI** and **App Development**. **Solo developer** (M.Fahim). Scope is **one university campus**. This is a pilot, not a production service.

---

## Project status (read first)

- **M1 done** (skeleton): API `/health` + Supabase connection (PR #1), website skeleton (PR #3).
- **M2 done (2026-11-08)** (auth, profile, roles), PRs #4–#9:
  - API: `profiles` table (RLS on), Supabase JWT check (ES256 via JWKS, `jose`), campus-only emails, `GET/PATCH /api/v1/me` with Zod (`schemas/`, `utils/validation.ts` `parseInput`), role/status read from DB on every request (suspended -> 403), `requireRole(...)`, `npm run account:set` (first admin, suspend/reinstate), public `GET /api/v1/auth/config`.
  - Web: sign up / log in / email confirmation (`@supabase/supabase-js`, `react-router` v7), `AuthProvider` + `RequireSignedIn`, `/profile` page (API validation messages per field, live preview), light/dark themes, Geist + Bricolage Grotesque + Instrument Serif, showcase hero, registration-number email display.
  - Tests: 83 API, 72 web.
- **M3 in progress** (listings and needs, search/filter). Slice plan: M3a categories ✅ -> M3b listings table + create ✅ -> M3c listing detail/edit/archive -> M3d browse/search/filter + pagination -> M3e needs -> M3f+ web screens (browse, detail, create/edit, my listings, needs).
  - M3a: `categories` table (subject-based, shared by offers and needs; 13 starter rows inserted by the migration; hidden via `is_active`, never deleted), public `GET /api/v1/categories` returns `{ items }`. List responses use `{ items }` (paginated ones will add page info).
  - M3b: `listings` table (types `physical_resource` / `digital_resource` / `skill`; needs get their own table in M3e), `exchange_modes[]`, `condition` (physical only), `availability[]`, `rights_declared_at` (digital only), `status` active/archived. Rules live in `api/src/services/listingRules.ts` and are mirrored by CHECK constraints in the migration (change both together). `POST /api/v1/listings` (owner from token, display name required -> 409 `PROFILE_INCOMPLETE`), public `GET /api/v1/listing-options` (labels + allowed modes per type, so clients never hard-code them).
- **DECIDED (2026-11-07): Campus-only sign-up.** Only `@cuiatd.edu.pk` emails (COMSATS Abbottabad) may use the API; enforced in `requireAuth` via `ALLOWED_EMAIL_DOMAINS` (exact domain match, default `cuiatd.edu.pk`), others get 403. Supabase "Confirm email" must stay ON.
- **DECIDED (2026-11-08): Polished website first, Figma later.** No Figma designs yet; the website is built with a full design system (`web/src/styles/tokens.css`, WCAG AA-checked). Figma screens will be made from the built site when the HCI course needs them; describe this honestly in the HCI report (code prototype first). Usability tests can run on the live site.
- **UI rules:** sleek modern look in **both light and dark themes** (tokens in `web/src/styles/tokens.css`, WCAG AA checked in both); verify every screen at ~390 / 768 / 1366 / 1920px. Emails are stored lowercase (API) but shown with COMSATS registration numbers uppercased (`web/src/lib/displayEmail.ts`).
- Every new table gets `ENABLE ROW LEVEL SECURITY` (no policies) in its migration, so Supabase's auto Data API can't expose it.
- **DECIDED (2026-11-07): Website only** (React + Vite + TS in `web/`). Do **not** create `mobile/` for now.
- **Keep it app-ready:** a Flutter app may be added later against the same API. So:
  - Bearer-token auth (`Authorization: Bearer <jwt>`), not cookie-only sessions.
  - All rules in `api/`; the web client stays a thin display layer.
  - Keep the API contract documented (OpenAPI in `docs/`) so a second client can be built from it.
  - Uploads via the API / signed URLs, not browser-only tricks.
  - Enum values (statuses, modes, types) come from the API, never hard-coded business meaning in the client.
- Update this section whenever the decision changes.

---

## Tech stack

| Layer | Technology |
|---|---|
| Mobile | Flutter + Dart (packages: `dio`, `flutter_riverpod`, `go_router`, `image_picker`) |
| Web | React + Vite + TypeScript (+ `react-router-dom`) |
| API | Node.js + Express + TypeScript (`zod`, `helmet`, `cors`, `dotenv`) |
| Database | PostgreSQL + Prisma ORM |
| Auth / Storage | Supabase Auth + Supabase Storage (or equivalent) |
| Testing | Vitest or Jest + Supertest (API), Flutter widget/integration tests |
| Design | Figma |
| VCS | Git + GitHub, feature branches, PRs |

## Repo layout

```
swapspace/
  mobile/   # Flutter app
  web/      # React site
  api/      # Express REST API
  docs/     # requirements, ERD, test plan, HCI evidence
  CLAUDE.md
  README.md
```

Only create the folders for clients that were actually chosen.

---

## Architecture rules (non-negotiable)

1. **One authoritative API.** All business rules (matching, status transitions, permissions) live in `api/`. Clients only display data and call endpoints. Never duplicate matching or state logic in Flutter or React.
2. Clients never talk to PostgreSQL directly.
3. Derive the current user from the **verified token**, never from the request body. Never trust client-supplied `user_id`, `owner_id`, `role`, or `status`.
4. Secrets (DB URL, service-role keys) stay server-side. `.env` is gitignored. Never put privileged keys in Flutter or browser code.
5. Validate every input on the server with Zod, even if the client already validated.
6. Use DB transactions when several related rows must change together (e.g. status change + event row + notification).

---

## Domain model

### Roles
- **Student member**: creates offers/needs, browses, proposes exchanges.
- **Student moderator**: reviews reports with limited permissions.
- **Admin**: manages categories, reports, account status.

### Listing types
Physical resource, digital resource (original notes only, with copyright declaration), skill/service, need/request.

### Exchange modes
`swap`, `lend` (with return date), `give_away`, `skill_exchange`, `free_help`.

**No money.** No payments, wallet, bidding, or escrow in the first release.

### Exchange lifecycle (state machine, enforced in the API)

```
pending ──accept──> accepted ──> in_progress ──both confirm──> completed
   │                    │              │
   ├─reject──> rejected (terminal)     └─> disputed (optional)
   ├─withdraw/cancel──> cancelled (terminal)
```

Rules:
- Only the **recipient** can accept/reject. Only the **proposer** can withdraw a pending request.
- `completed` requires confirmation from both sides.
- Invalid transition returns **409**. Clients never set arbitrary statuses.
- Every transition writes an `exchange_events` row (who, from, to, when).

Worked example: Ali proposes to swap his DB textbook for Sara's Python help. Request starts `pending`. Ali calls `POST /exchange-requests/:id/accept` -> **403** (he isn't the recipient). Sara calls it -> `accepted`. Sara calls `/status` with `completed` before it was `in_progress` -> **409**.

---

## Database (start small)

Use UUID primary keys, timestamps, foreign keys, indexes. Migrations via Prisma.

**First schema:** `profiles`, `categories`, `listings`, `needs`, `exchange_requests`, `exchange_events`, `reports`.
**Add after the core flow works:** `saved_listings`, `feedback`, `notifications`, `listing_images`.

Constraints to enforce:
- Owner cannot propose an exchange on their own listing.
- Archive instead of deleting anything that has exchange history.
- Unique `(user_id, listing_id)` on saved listings.
- Rating bounds and allowed statuses constrained.
- Never store plaintext passwords (auth provider handles credentials).
- Seed data is **fictional only**. No real student data.

---

## Matching (MVP: deterministic and explainable)

No AI/LLM. Suggestions are candidates and **never auto-create an exchange**.

Candidate filters: exclude own listings, exclude archived/inactive, prefer same campus, require related category, respect exchange mode.

Starting score (heuristic, tune after user testing):

| Signal | Points |
|---|---|
| Category matches a need | +40 |
| Listing type matches desired type | +20 |
| Exchange mode compatible | +15 |
| Availability compatible | +10 |
| Recently updated | 0 to +10 |
| Same campus | +5 |

Every suggestion returns a **reason string**, e.g. "Matches your need for database tutoring".

Worked example: Sara needs "database tutoring" (type: skill, mode: skill_exchange). Listing "SQL help" by Ali: category match +40, type match +20, mode compatible +15, availability overlaps +10, updated yesterday +9, same campus +5 = **99**. Reason: "Matches your need for database tutoring".

Label **relevant suggestion** (fits one user's need) differently from **mutual match** (both sides' needs checked). Never claim mutual unless verified.

---

## REST API

Prefix `/api/v1`. JSON only. Paginate lists (`?page=1&limit=20`, cap max limit).

Error format: `{ "error": { "code": "...", "message": "...", "details": ... } }`

Status codes: 200 read/update, 201 created, 204 no body, 400 malformed, 401 unauthenticated, 403 forbidden, 404 missing, 409 state conflict, 500 unexpected.

| Route | Purpose | Access |
|---|---|---|
| `GET /health` | health check | public |
| `GET/PATCH /api/v1/me` | own profile | signed in |
| `GET /api/v1/categories` | active categories | public/signed in |
| `GET/POST /api/v1/listings` | browse/search, create | policy / signed in |
| `GET/PATCH /api/v1/listings/:id` | details, edit | policy / owner or moderator |
| `POST /api/v1/listings/:id/archive` | archive | owner/moderator |
| `GET/POST /api/v1/needs` | browse, create needs | signed in |
| `GET /api/v1/matches` | ranked suggestions | signed in |
| `POST/GET /api/v1/exchange-requests` | propose, list own | signed in |
| `POST /api/v1/exchange-requests/:id/accept` | accept | recipient |
| `POST /api/v1/exchange-requests/:id/reject` | reject | recipient |
| `POST /api/v1/exchange-requests/:id/withdraw` | withdraw pending | proposer |
| `POST /api/v1/exchange-requests/:id/status` | advance valid status | participant |
| `POST /api/v1/reports` | report listing/user | signed in |
| `GET/PATCH /api/v1/admin/reports[/:id]` | moderation queue | moderator/admin |

---

## Security and privacy

- Verify tokens on the API; enforce ownership on edits and role checks on moderation.
- Rate-limit sensitive endpoints where practical.
- Uploads: limit size and MIME types, do not trust extensions.
- Email, phone, exact contact details **private by default**.
- Reporter identity is never exposed publicly. Moderator actions write an audit entry.
- No public live location tracking. Show safe campus handover guidance instead.
- Ratings and verification are signals, not safety guarantees. Say so in the UI.
- Digital materials: only things the user has the right to share (no pirated textbooks).

---

## Feature priorities

- **P0 (required):** register/login, profile, create/edit/archive listings, categories, offers and needs, search/filter, suggested matches, exchange requests (accept/reject/withdraw), status tracking, report + admin moderation, shared API/DB, validation and error handling.
- **P1 (if time):** saved listings, in-app notifications, image upload, post-completion feedback, accessibility preferences, email verification, basic stats.
- **P2 (stretch):** push notifications, chat, calendar, offline cache, advanced ranking, multi-campus.

Out of scope: payments, AI matching, group barter, emergency support.

---

## Milestones

| # | Build | Done when | Status |
|---|---|---|---|
| M1 | Skeleton: repo, chosen client(s), Express `/health`, DB connection | everything starts, `/health` returns OK | ✅ Done (PRs #1, #3) |
| M2 | Auth, profile, roles | protected route rejects anonymous access | ✅ Done 2026-11-08 (PRs #4–#9) |
| M3 | Listings and needs, search/filter | CRUD works on chosen client(s) with validation | 🚧 In progress |
| M4 | Exchange workflow | valid transitions work, invalid return 409 | Planned |
| M5 | Matching with reason strings | suggestions tested, explainable, paginated | Planned |
| M6 | Reports and moderation | normal users cannot do admin actions | Planned |
| M7 | HCI refinement | issues prioritised, key flows retested | Planned |
| M8 | Release | end-to-end demo succeeds | Planned |

Target demo: **one complete exchange from offer to completion**, reliable and clearly explained. Depth beats number of screens.

---

## HCI requirements (this is graded, not optional)

- Research: 5-8 student interviews, 2-3 personas, journey map, requirements.
- Design: low-fi then high-fi Figma prototype, 3-5 task-based early tests.
- Final test with 5-8 participants: task success, time, errors, short questionnaire (SUS if used). **Report real results only. Never invent findings.** Get informed consent.
- Usability tasks: post an offer, find Python help and read terms, open a suggestion and explain why, send a proposal and find its status, report a listing.
- Principles to show in the UI:
  - **Visibility of status:** pending/accepted/completed labels.
  - **Consistency:** same status names and actions everywhere.
  - **Error prevention:** validation and confirmation for irreversible actions.
  - **User control:** edit/archive own listings, withdraw proposals, dismiss suggestions.
  - **Accessibility:** labels, contrast, scalable text, focus states, meaningful errors, screen-reader friendly.
  - **Trust:** clear terms, reporting, privacy by default.

---

## Working conventions for Claude Code

- Build **one small slice at a time** (one endpoint or one screen), then stop and explain it with a concrete example before moving on.
- Explain what you did in simple terms. The user is a 6th-semester CS student comfortable with HTML/CSS/JS/PHP/MySQL/C#, but new to Flutter, Prisma, and Express + TypeScript.
- Before adding a dependency, say why it's needed.
- Branch naming: `feat/listings-api`, `feat/flutter-listings`, `feat/web-admin`. Small commits (`feat:`, `fix:`, `chore:`).
- Solo workflow: Claude creates the branch, commits, pushes, and opens the PR (repo: `MFahim13/swapspace`, private). Claude merges only after the user says so, then syncs local `main`.
- TypeScript strict mode. Meaningful names. No business logic in route handlers beyond calling a service function.
- Suggested API structure: `routes/` -> `controllers/` -> `services/` (business rules) -> Prisma. Zod schemas in `schemas/`. Central error middleware.
- Android emulator reaches the host API at `http://10.0.2.2:4000/api/v1`. Use `--dart-define=API_BASE_URL=...` for other environments.

### Definition of done (per feature)
- Works UI -> API -> DB and back.
- Happy path, invalid input, permission failure, and network error all handled.
- Loading, empty, success, and failure states exist in the UI.
- Important business rules have automated tests.
- No private data exposed, no authorization bypass.
- Docs updated (API contract, setup steps).

### Common commands
```bash
# API
cd api && npm run dev                 # tsx watch src/server.ts
npx prisma migrate dev --name <name>  # new migration
npx prisma generate

# Flutter
cd mobile && flutter pub get && flutter run
flutter doctor -v

# Web
cd web && npm run dev
```

---

## Do not

- Do not start building a client before the platform decision is settled.
- Do not implement matching or status logic in a client.
- Do not add payments, AI/LLM matching, or live tracking.
- Do not commit `.env`, keys, or real student data.
- Do not claim peer exchange itself is novel. The contribution is offers + needs across resources and skills, explainable suggestions, and a transparent exchange lifecycle. Validate through user research.
