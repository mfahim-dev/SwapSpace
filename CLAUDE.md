# SwapSpace

Campus platform where university students offer and request **resources** (books, calculators, notes) and **skills** (tutoring, programming help, design feedback), then exchange them through a tracked lifecycle. A separate **Past Papers** section lets students share and find past exam papers by course, exam and term (moderated library, no exchange).

Tagline: *Share what you know. Exchange what you need.*

Coursework project for **HCI** and **App Development**. **Solo developer** (M.Fahim). Scope is **one university campus**. This is a pilot, not a production service.

---

## Project status (read first)

- **M1 done** (skeleton): API `/health` + Supabase connection (PR #1), website skeleton (PR #3).
- **M2 done (2026-11-08)** (auth, profile, roles), PRs #4–#9:
  - API: `profiles` table (RLS on), Supabase JWT check (ES256 via JWKS, `jose`), campus-only emails, `GET/PATCH /api/v1/me` with Zod (`schemas/`, `utils/validation.ts` `parseInput`), role/status read from DB on every request (suspended -> 403), `requireRole(...)`, `npm run account:set` (first admin, suspend/reinstate), public `GET /api/v1/auth/config`.
  - Web: sign up / log in / email confirmation (`@supabase/supabase-js`, `react-router` v7), `AuthProvider` + `RequireSignedIn`, `/profile` page (API validation messages per field, live preview), light/dark themes, Geist + Bricolage Grotesque + Instrument Serif, showcase hero, registration-number email display.
  - Tests: 83 API, 72 web.
- **M3 in progress** (listings and needs, search/filter). Slice plan (API and web screens alternate, see "Vertical slices" below): M3a categories API ✅ -> M3b listings table + create API ✅ -> M3c listing detail/edit/archive API -> M3d **web**: create/edit listing form, listing detail, my listings -> M3e browse/search/filter + pagination API -> M3f **web**: browse page with filters -> M3g needs API -> M3h **web**: needs screens.
  - M3a: `categories` table (subject-based, shared by offers and needs; 13 starter rows inserted by the migration; hidden via `is_active`, never deleted), public `GET /api/v1/categories` returns `{ items }`. List responses use `{ items }` (paginated ones will add page info).
  - M3b: `listings` table (types `physical_resource` / `digital_resource` / `skill`; needs get their own table in M3e), `exchange_modes[]`, `condition` (physical only), `availability[]`, `rights_declared_at` (digital only), `status` active/archived. Rules live in `api/src/services/listingRules.ts` and are mirrored by CHECK constraints in the migration (change both together). `POST /api/v1/listings` (owner from token, display name required -> 409 `PROFILE_INCOMPLETE`), public `GET /api/v1/listing-options` (labels + allowed modes per type, so clients never hard-code them).
- **DECIDED (2026-11-08): Vertical slices from M3d on.** M1–M3b built API first; from now on each area's web screen is built right after its API (and before the next area), so every milestone ends usable in the browser, matching the Definition of done (UI -> API -> DB).
- **DECIDED (2026-11-08): Past Papers section added (milestone M7).** Full spec in `docs/past-papers.md` (decisions D1–D13, data model, lifecycle, API, upload pipeline, screens, tests, slices M7a–M7h). Key points: separate section (not a listing type); signed-in campus users only; uploads `pending_review` until a moderator approves; question papers + labelled unofficial student solutions only (no assignments, no official keys, no named answer sheets); uploader hidden from other students; files via the API into a private Supabase Storage bucket, downloads via 60 s signed URLs; PDF or photos combined to PDF, metadata stripped. Open items for the user (official course list CSV, exam names, earliest year, pilot moderators) are listed in the spec; **don't invent course codes**.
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
- **Admin**: manages categories, courses, reports, account status.

Moderators and admins also review past-paper uploads (approve/reject/remove, never their own).

### Listing types
Offers (`listings` table): `physical_resource`, `digital_resource` (original notes only, with rights declaration), `skill`. Needs/requests live in their own `needs` table (M3g). Past papers are not listings (own section, see below).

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

### Past papers (separate section, spec: `docs/past-papers.md`)
A moderated library of past exam papers, browsed by **course** (managed list, e.g. `CSC270 Database Systems`), **exam type** (`quiz`, `sessional_1`, `sessional_2`, `midterm`, `final`, `other`) and **term** (`fall`/`spring`/`summer` + year). Lifecycle (enforced in the API, invalid -> 409):

```
pending_review ──approve──> published ──remove (moderator, reason)──> removed
      ├──reject (moderator, reason)──> rejected
      └──withdraw (uploader)──> withdrawn   (also from published)
```

Worked example: Sara uploads photos of the CSC270 Fall 2024 final. The API combines them into one PDF, strips GPS data, and stores it privately -> `pending_review` (other students get 404 for it). Moderator Ali approves -> `published`, with an audit row. Bilal opens it and `GET /past-papers/:id/download` returns a signed URL valid for 60 s. Sara uploading the same PDF again -> **409 `DUPLICATE_FILE`**. Ali trying to approve his own upload -> **403**.

---

## Database (start small)

Use UUID primary keys, timestamps, foreign keys, indexes. Migrations via Prisma.

**First schema:** `profiles` ✅, `categories` ✅, `listings` ✅, `needs`, `exchange_requests`, `exchange_events`, `reports`, `moderation_actions` (audit log, M6).
**Past papers (M7):** `courses`, `past_papers` (files in the private Supabase Storage bucket `past-papers`, never in the DB).
**Add after the core flow works:** `saved_listings`, `feedback`, `notifications`, `listing_images` (reuses the M7 upload pipeline).

Constraints to enforce:
- Owner cannot propose an exchange on their own listing.
- Archive instead of deleting anything that has exchange history.
- Unique `(user_id, listing_id)` on saved listings.
- Rating bounds and allowed statuses constrained.
- Never store plaintext passwords (auth provider handles credentials).
- Seed data is **fictional only**. No real student data. (The official course list is public catalogue data, imported from a CSV the user provides; never invented.)
- Business rules are mirrored by `CHECK` constraints where practical (e.g. listing modes fit the type; rejected/removed papers have a reason).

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

Status codes: 200 read/update, 201 created, 204 no body, 400 malformed, 401 unauthenticated, 403 forbidden, 404 missing (or not visible to the caller), 409 state conflict, 413 file too large, 415 unsupported file type, 429 rate limited, 500 unexpected.

| Route | Purpose | Access |
|---|---|---|
| `GET /health` | health check | public |
| `GET/PATCH /api/v1/me` | own profile | signed in |
| `GET /api/v1/categories` | active categories | public/signed in |
| `GET /api/v1/listing-options` | labels + rules for listing forms | public |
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
| `GET /api/v1/past-paper-options` | exam types, seasons, years, file limits | signed in |
| `GET /api/v1/courses[/:code]` | search courses / one course with its papers | signed in |
| `GET/POST /api/v1/past-papers` | browse published (paginated) / upload (multipart) | signed in |
| `GET /api/v1/past-papers/:id` | details (published, own, or moderator) | signed in |
| `GET /api/v1/past-papers/:id/download` | 60 s signed URL | as details |
| `POST /api/v1/past-papers/:id/withdraw` | withdraw own paper | uploader |
| `GET /api/v1/me/past-papers` | my uploads + status | signed in |
| `GET /api/v1/admin/past-papers` + `POST .../:id/approve\|reject\|remove` | review queue | moderator/admin (not own) |
| `POST/PATCH /api/v1/admin/courses[/:id]` | manage courses | admin |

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
- Past papers: campus-only (all endpoints signed in), pre-moderated, uploader hidden from other students, no instructor names, files checked by magic bytes, re-saved with metadata (EXIF/GPS, PDF author) stripped, stored privately, downloaded via short-lived signed URLs. Upload limit 10 per user per 24 h. `SUPABASE_SERVICE_ROLE_KEY` stays in `api/.env` only.

---

## Feature priorities

- **P0 (required):** register/login, profile, create/edit/archive listings, categories, offers and needs, search/filter, suggested matches, exchange requests (accept/reject/withdraw), status tracking, report + admin moderation, **past papers (browse, upload, moderate, download; added 2026-11-08 at the user's request)**, shared API/DB, validation and error handling.
- **P1 (if time):** saved listings, in-app notifications, image upload, post-completion feedback, accessibility preferences, email verification, basic stats.
- **P2 (stretch):** push notifications, chat, calendar, offline cache, advanced ranking, multi-campus.

Out of scope: payments, AI matching, group barter, emergency support, AI-generated paper solutions, public (non-campus) access to papers.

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
| M7 | Past papers (spec: `docs/past-papers.md`, slices M7a–M7h) | a student uploads a paper, a moderator approves it, another student finds and downloads it; members can't moderate | Planned |
| M8 | HCI refinement | issues prioritised, key flows retested | Planned |
| M9 | Release | end-to-end demo succeeds | Planned |

Past papers come after M6 because they reuse the moderator role checks, the review-queue patterns and the `moderation_actions` audit log.

Target demo: **one complete exchange from offer to completion**, reliable and clearly explained, plus a short past-paper flow (upload -> approve -> download). Depth beats number of screens.

---

## HCI requirements (this is graded, not optional)

- Research: 5-8 student interviews, 2-3 personas, journey map, requirements.
- Design: low-fi then high-fi Figma prototype, 3-5 task-based early tests.
- Final test with 5-8 participants: task success, time, errors, short questionnaire (SUS if used). **Report real results only. Never invent findings.** Get informed consent.
- Usability tasks: post an offer, find Python help and read terms, open a suggestion and explain why, send a proposal and find its status, report a listing, find and download a specific past paper (course + term + exam), upload a past paper from phone photos, find out why an upload was rejected.
- Principles to show in the UI:
  - **Visibility of status:** pending/accepted/completed labels; past papers show pending review/published/rejected/withdrawn.
  - **Consistency:** same status names and actions everywhere.
  - **Error prevention:** validation and confirmation for irreversible actions.
  - **User control:** edit/archive own listings, withdraw proposals, dismiss suggestions.
  - **Accessibility:** labels, contrast, scalable text, focus states, meaningful errors, screen-reader friendly.
  - **Trust:** clear terms, reporting, privacy by default.

---

## Working conventions for Claude Code

- Build **one small slice at a time** (one endpoint or one screen), then stop and explain it with a concrete example before moving on.
- **Vertical slices:** after an area's API slice(s), build its web screen next, before starting the next area. Every new screen follows the UI rules (both themes, 390/768/1366/1920px, loading/empty/error states).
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
- Do not make past papers public, show uploader identity to other students, accept assignments, or invent course codes.
- Do not commit `.env`, keys, or real student data.
- Do not claim peer exchange itself is novel. The contribution is offers + needs across resources and skills, explainable suggestions, a transparent exchange lifecycle, and a moderated, campus-only past-paper library. Validate through user research.
