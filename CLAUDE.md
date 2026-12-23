# SwapSpace

Campus platform where university students offer and request **resources** (books, notes, lab kits) and **skills** (tutoring, programming help, design feedback), then exchange them through a tracked lifecycle. A **Past Papers** section (moderated library of past exam papers) is planned for a **future version (v2)**, not v1.

Tagline: *Share what you know. Exchange what you need.*

Coursework project for **HCI** and **App Development**. **Solo developer** (M.Fahim). Scope is **one university campus**. This is a pilot, not a production service.

---

## Project status (read first)

- **M1 done** (skeleton): API `/health` + Supabase connection (PR #1), website skeleton (PR #3).
- **M2 done (2026-11-08)** (auth, profile, roles), PRs #4–#9:
  - API: `profiles` table (RLS on), Supabase JWT check (ES256 via JWKS, `jose`), campus-only emails, `GET/PATCH /api/v1/me` with Zod (`schemas/`, `utils/validation.ts` `parseInput`), role/status read from DB on every request (suspended -> 403), `requireRole(...)`, `npm run account:set` (first admin, suspend/reinstate), public `GET /api/v1/auth/config`.
  - Web: sign up / log in / email confirmation (`@supabase/supabase-js`, `react-router` v7), `AuthProvider` + `RequireSignedIn`, `/profile` page (API validation messages per field, live preview), light/dark themes, Geist + Bricolage Grotesque + Instrument Serif, showcase hero, registration-number email display.
  - Tests: 83 API, 72 web.
- **M3 done (2026-11-08)** (listings and needs, search/filter), PRs #11–#20. Slices (API and web screens alternate, see "Vertical slices" below): M3a categories API ✅ -> M3b listings table + create API ✅ -> M3c listing detail/edit/archive API ✅ -> M3d **web**: create/edit listing form, listing detail, my listings ✅ -> M3e browse/search/filter + pagination API ✅ -> M3f **web**: browse page with filters ✅ -> M3g needs API ✅ -> M3h **web**: needs screens ✅. **Visual check at 390/768/1366/1920 for the M3 screens still to do by hand** (headless screenshots are blocked by the sandbox).
  - M3a: `categories` table (subject-based, shared by offers and needs; 13 starter rows inserted by the migration; hidden via `is_active`, never deleted), public `GET /api/v1/categories` returns `{ items }`. List responses use `{ items }` (paginated ones will add page info).
  - M3b: `listings` table (types `physical_resource` / `digital_resource` / `skill`; needs get their own table in M3e), `exchange_modes[]`, `condition` (physical only), `availability[]` (**weekly grid since 2026-11-08: 21 slots `mon_morning`…`sun_evening`**, morning 8–12 / afternoon 12–17 / evening 17–21; days/parts/labels in `listingRules.ts`, sent by `/listing-options`; lists stored de-duplicated in enum order), `rights_declared_at` (digital only), `status` active/archived. Rules live in `api/src/services/listingRules.ts` and are mirrored by CHECK constraints in the migration (change both together). `POST /api/v1/listings` (owner from token, display name required -> 409 `PROFILE_INCOMPLETE`), public `GET /api/v1/listing-options` (labels + allowed modes per type, so clients never hard-code them).
  - M3c: `GET/PATCH /api/v1/listings/:id`, `POST /api/v1/listings/:id/archive`. **All listing routes need sign-in** (names + availability aren't for the open internet; categories/listing-options stay public). Archived listings visible only to owner + moderators/admins, others get 404. Edit/archive are **owner-only, active-only** (403 / 409 `LISTING_ARCHIVED`); **moderator edit/archive is added in M6 together with the `moderation_actions` audit log**. `type` can't change. Cross-field rules (`listingRuleIssues` in `listingRules.ts`) run on the merged listing. Updates repeat `ownerId` + `status: active` in the UPDATE's WHERE (race-safe). Every listing response has `viewerCan { edit, archive }` so clients never re-implement permissions.
  - M3d: API `GET /api/v1/me/listings` (status filter, pagination via shared `schemas/pagination.ts`: `{ items, page, limit, total, totalPages }`, max limit 50, ordered `createdAt desc, id desc`). Web: `/listings/new`, `/listings/:id`, `/listings/:id/edit`, `/me/listings` (tab + page in the URL); `ListingForm` builds type cards, allowed modes, condition and rights checkbox from `GET /listing-options` (no rules hard-coded); categories/options cached once per visit (`loadListingMeta`); availability is an accessible `AvailabilityGrid` (days = rows, parts = columns; day/part headers fill a row/column; read-only grid + screen-reader sentence on the detail page); category picker is our own `SelectMenu` (WAI-ARIA select-only combobox, shows each category's description; use it instead of native `<select>` for consistency); archive uses a native `<dialog>` confirm; header shows My listings (>=768px) + Post a listing (labels >=1024px). New token `--color-danger-solid`. **Visual check at 390/768/1366/1920 still to do by hand:** headless Brave screenshots were blocked by the command sandbox in this session.
  - M3e: `GET /api/v1/listings` (signed in): active listings of **active (not suspended) owners**; filters `q` (every word, max 6, title OR description, ILIKE with `%`/`_` escaped by `escapeLike` because **Prisma's `contains` doesn't escape LIKE wildcards**), `category` (slug, unknown -> 400), `type`/`mode`/`availability` (comma list or repeated params, ANY-of via `in`/`hasSome`), `sort=newest|oldest`, pagination; one transaction for rows + total. Simple ILIKE is fine at pilot scale; Postgres full-text search or a pg_trgm index is the upgrade path.
  - M3f: web `/listings` browse page: search (on submit) + filters (category `SelectMenu`, type/mode chips, availability via `AvailabilityGrid` in a disclosure, sort) applied at once with `replace` history; all state in the URL (`lib/browseParams.ts`, `browseQuery`); mode chips limited to the chosen types' allowed modes (from `/listing-options`); previous results stay visible (dimmed, `aria-busy`) while loading (`useLoader().previousData`); 400 from an old link -> "filters aren't valid any more" + Clear; cards pass `state.from` so the detail page shows "Back to results". Header: Browse link; brand name hidden <36rem; profile chip name is the only thing allowed to shrink (header can't overflow).
  - M3g: `needs` table (`desired_types[]` ListingType, `acceptable_modes[]` ExchangeMode, `availability[]`, `status` open/closed + `closed_at`; CHECK `needs_modes_fit_types`: every mode fits at least one desired type, mirrored by `needRuleIssues` in `listingRules.ts`). API mirrors listings: `GET/POST /api/v1/needs` (browse reuses `browseListingsQuerySchema`; `type`/`mode` match `desired_types`/`acceptable_modes` with `hasSome`), `GET/PATCH /needs/:id`, `POST /needs/:id/close` (409 `NEED_CLOSED`), `GET /me/needs`; `viewerCan { edit, close }`. Shared helpers in `services/serviceHelpers.ts` (`isStaff`, `isRecordNotFound`, `escapeLike`, `searchWordConditions`); need schemas reuse listing `title`/`description`/`exchangeModes`/`availability`.
  - M3h: web needs screens. Offers and needs share places: **Browse** has Listings | Needs tabs (`Segmented`, filters carry over; one generic `Browse` with a per-kind config); header **Post** -> `/post` chooser (offer vs ask); **My posts** (`/me/listings`, `/me/needs`, `MyPostsHeader`); `/needs/new`, `/needs/:id` (close with confirm "Yes, close it"), `/needs/:id/edit`; `NeedForm` (several desired types; modes = union of their allowed modes from `/listing-options`), `NeedCard` (amber "Need" pill, warning tokens). Tests: API 239, web 171.
- **M4 done (2026-11-09)** (exchange workflow, spec `docs/exchange-flow.md`; exact rules §8, slices §9). **API:** M4a ✅ propose/list/view -> M4b ✅ transitions -> M4d ✅ campus spots + meeting -> M4f ✅ contact shares -> M4h ✅ screen support. **Web (branch `feat/web-exchanges`):** M4c ✅ request form + Exchanges list + Exchange page (stepper, What's next, History), M4e ✅ own `DatePicker` + meeting card, M4g ✅ contact card. Also a **web redesign** so the site isn't a line-by-line copy of the prototype (the user's instruction): Home is now "Needs your action" + "New on campus" (no duplicate search bar / Post button), landing hero joins instead of linking signed-out visitors to gated pages, footer stops repeating the header, cards drop the empty media strip, listing page has the real Request action. 193 web tests. Details in DESIGN.md §11 and `docs/learning-notes.md`.
  - **Open items answered (2026-11-08):** uni email is a 3rd contact option; campus spots are **not seeded by migrations** (real places added by the user with the admin script; **18 spots live in the DB as of 2026-11-10**: 5 Dhamtour + 13 Main campus, carried over in the Singapore move; check with `npm run spots -- list`); contacts visible **7 days** after completion; **M4 is listings only** (no responding to needs; M5 matching links needs to listings).
  - M4a ✅ (PR #21, merged): `exchange_requests` (+ `exchange_events` timeline/audit, insert-only) tables; state machine as a table in `api/src/services/exchangeRules.ts` (`EXCHANGE_ACTIONS`, `actionBlock` -> 403 wrong person / 409 wrong moment, `viewerCanFor`, `confirmOutcome`: give-away completes on the requester's confirmation alone); CHECKs mirror it + **partial unique index** one open request per requester per listing (race -> `P2002` -> 409 `REQUEST_ALREADY_OPEN`). `POST /exchange-requests` (note 10–500; swap needs own active non-skill listing; lend needs `returnDueOn` campus date tomorrow..+120 d, `Asia/Karachi`; 409 `OWN_LISTING` / `PROFILE_INCOMPLETE` / `TOO_MANY_PENDING` (20)), `GET /exchange-requests?role=sent|received&status=`, `GET /exchange-requests/:id` (participants only, staff too get 404 until M6; includes `events`). Responses carry `viewerRole` + `viewerCan {accept,reject,withdraw,cancel,start,confirm}`. Zod note: `when`-guarded refinements are skipped if any field used `abort: true`. Tests: API 276.
  - M4b ✅ (branch `feat/exchange-transitions-api`): `POST /exchange-requests/:id/accept|reject|withdraw` + `POST /:id/status {status: in_progress|completed|cancelled}` (other statuses 400), all through **one** `performExchangeAction` driven by `EXCHANGE_ACTIONS`: 404 non-participant -> 403 wrong person -> 409 `INVALID_TRANSITION` (`details.status`) / `ALREADY_CONFIRMED` -> accept re-checks listing active + mode still offered + swap's offered item active (409 `LISTING_UNAVAILABLE` / `OFFERED_LISTING_UNAVAILABLE`) -> event + update in **one array `$transaction`**. The UPDATE's WHERE pins the state the decision was based on (status; for confirm both confirmation columns); on `P2025` it re-reads and decides again (max 3 tries), so **two simultaneous confirmations still complete** (proven on the real DB). Archiving a listing cancels its pending requests in the same interactive transaction (`updateManyAndReturn` + `listing_archived` events). Watch item: Prisma's adapter-pg triggers a `pg` 8 deprecation warning (queries pipelined in a transaction); harmless now, revisit when `pg` 9 lands. Vitest here clears mock call history between tests by default. Tests: API 311.
  - M4d ✅ (branch `feat/meeting-plan-api`): `campus_spots` table (not seeded by migrations; real spots added via `npm run spots -- list|add|hide|show`, case-insensitive unique names), `GET /campus-spots` (signed in, `{ items }`). Meeting plan columns on `exchange_requests` (format `in_person`/`online_arranged`, spot, `meeting_at`, proposer, `meeting_proposed_at`, `meeting_confirmed_at`; CHECKs: all-or-nothing proposal, in person needs spot+time, online no spot, proposer is a participant). `PUT /:id/meeting` (either side, while accepted; replaces plan + clears confirmation) and `POST /:id/meeting/confirm {proposedAt}` (only the non-proposer; stale `proposedAt` -> 409 `MEETING_CHANGED`; past time -> 409 `MEETING_IN_PAST`). Time rules in `meetingRuleIssues` (future, <= 60 days, quarter hour, in person 08:00–20:45 campus time; lend: before return date, service-side). Defaults chosen by Claude are marked *(default)* in the spec §8. `viewerCan` + `proposeMeeting`/`confirmMeeting`; response has `meeting`. Tests: API 336.
  - M4f ✅ (PR #26, merged): `contact_shares` (one per exchange+user; WhatsApp E.164 `+923xxxxxxxxx`, Instagram lowercase, `share_uni_email`; CHECKs for formats + at least one method; cascade with the exchange). `PUT /:id/contact` (whole share, PUT semantics; accepted or in progress; optional `saveToProfile`) and `DELETE /:id/contact`. **Mutual reveal** in `contactsOf`: `theirs` only when both shared, `theirsShared` flag otherwise; visible while open and 7 days after completion (`visibleUntil`, `contactRules.ts`); **cancel deletes both shares** in the transition transaction; `npm run contacts:purge` deletes expired ones. Events `contact_shared`/`contact_removed` never contain values. Profile: private `savedContacts` (GET /me) and `whatsapp`/`instagram` on PATCH /me (prefill only). API returns ready-made links (wa.me, instagram.com, mailto). **All exchange writes go through `changeExchange`**: lock the exchange row FIRST (guarded UPDATE), then event/related rows, then read back, with `EXCHANGE_TRANSACTION_OPTIONS` (timeout 15 s): fixes a real deadlock (share vs cancel) and lock-wait timeouts found on the real DB. **DB moved to Supabase Singapore (ap-southeast-1) on 2026-11-10** (was Sydney ap-southeast-2, ~330 ms/query from Pakistan). Mumbai (ap-south-1) was deliberately avoided: student data of a Pakistani campus is not stored in India. Host the API in Singapore too, so API↔DB stays local. Tests: API 389.
  - M4h ✅ (branch `feat/exchange-support-api`, API support for the user's exchange screens):
    - **Reasons:** decline (optional) and cancel (**required**) as fixed codes in `exchangeRules.ts` (`DECLINE_REASONS`, `CANCEL_REASONS`). Stored on `exchange_events.reason`, with CHECKs (only on rejected/cancelled; a cancel must have one). Shown in History with `reasonLabel`.
    - `rejected` is labelled **Declined**.
    - **`nextStep`** on every exchange (`nextStepFor`: who = you/them/nobody + code + label) drives "What's next", "Your move" and "Needs your action".
    - **`GET /exchange-requests/summary`** (routed before `/:id`): needsAction total/received/sent, the 5 latest items, status counts per side.
    - **`GET /exchange-options`** (public): status labels, viewer-aware event wording (`you` / `other` with `{name}`), reason lists, meeting formats, limits.
    - Browse `sort=title` (A to Z) via `browseOrder`, plus `sorts` in `/listing-options`.
    - `owner.activeListings` on `GET /listings/:id` only.
    - Watch item: a `prisma migrate dev` run hung after applying (status said up to date). Check with `prisma migrate status`, then run `prisma generate`.
    - Tests: API 409 (411 after the rate-limit PR #32).
- **M5 done (2026-11-10)** (matching, spec `docs/matching.md`). Slices: M5a API ✅ -> M5b dismissals + mutual match (API) ✅ -> M5c web screens ✅. Health check before M5 (2026-11-10): all API/web tests, builds, lint green; DB in sync.
  - M5a ✅ (branch `feat/matching-api`):
    - **Campus on the profile** (the user chose this, for the +5 "same campus" signal): `campuses` table (reference data shipped in the migration like categories: `dhamtour` "Dhamtour", `main` "Main campus"; hide with `is_active`, never delete), public `GET /campuses` `{ items }`, optional `profiles.campus_id`, `PATCH /me {campusId}` (active campus or 400, null clears), `campus` on GET /me. Campus spots still carry the campus in their name (no FK yet).
    - `services/matchRules.ts` (pure, unit-tested): `isCandidate` hard rules (not own, same category, shared mode) + `scoreMatch` points (category 40, type 20, mode 15, shared availability 10, recency 10 − full days, same campus 5; unknown = 0, never guessed). Each signal has `label` (chip) + `detail` (sentence); reason `Matches your need for “<title>”`. CLAUDE.md worked example = 99 (test).
    - `GET /api/v1/matches?needId=&page=&limit=` (`match.service.ts`): my open needs only (needId: 404 / 403 / 409 `NEED_CLOSED`, same as editing), one candidate query (active, owner active, not mine, my needs' categories, `hasSome` modes, **no open request from me**, newest 500), score pairs in TS, sort score → updatedAt → ids, page in memory. Item: `{ need {id,title}, listing (ListingView), kind: "relevant", score, reason, signals }`. **The UI never shows `score`** (DESIGN.md bans match %).
    - Fixed 13 pre-existing YAML errors in `docs/openapi.yaml` (unquoted commas/colons; public ops now `security: []`); it lints clean with `npx @redocly/cli@1.34.0 lint docs/openapi.yaml` (warnings only).
    - Tests: API 447.
  - M5b ✅ (branch `feat/match-dismissals-api`):
    - **"Not useful"**: `PUT` / `DELETE /api/v1/needs/:id/dismissed-listings/:listingId` (204, idempotent: `upsert` + P2002 = done, `deleteMany`). Need owner + open need only (404 / 403 / 409 `NEED_CLOSED`); listing must be active (404). Per need, not global.
    - Table `match_dismissals`: PK `(need_id, listing_id)`, no user column (the need's owner), cascade, RLS. `/matches` skips dismissed pairs.
    - **Mutual match**: `kind: "mutual"` + `mutual { theirNeed, yourListing, detail }` only when one of MY active listings passes `isCandidate` for one of the owner's OPEN needs. Otherwise `relevant` + `mutual: null`. A label, not points. Computed only for owners on the current page (2 queries).
    - Tests: API 460.
  - M5c ✅ (branch `feat/web-suggestions`, web):
    - `SuggestionCard` + `SuggestionList` (`components/matches/`): kind badge (Mutual match / Relevant suggestion), title = the only link, the reason in a need-amber box (+ "Open your need" on Home), ✓ chips, `<details>` "Why this suggestion?", Request exchange, Not useful. **No score shown.**
    - Not useful: waits for the API, hides the card, status line with Undo, focus moves to Undo and back.
    - Used on Home ("Suggested for you · Optional", top 3), `/suggestions` (grouped by open need, 3 each + "See all N"), and the owner's open need page (6 per page, `?page=`).
    - Profile: campus radio chips from `GET /campuses` + "Not saying" (sends null).
    - `lib/backLink.ts`: the listing page's Back link also returns to suggestions or Home.
    - DESIGN.md §11 has the details; it also has the user's darker dark-theme values and the amber Need accent.
    - Visual check done: light/dark at 1366, 768, and 360 (iframe).
    - Tests: web 221.
- **Design refresh done (2026-11-10, branch `feat/design-refresh`, on top of M5c)** from the user's DESIGN.md review (§11 "2026-11-10, design review"):
  - Page titles 36–52px, tracking per heading level. Tags (light border) never look like chips (44px, strong border).
  - Listing cards start with a 132px media panel (type icon on a soft surface until item photos exist). Needs: no panel.
  - `/` focuses search on Browse ("Press /" hint, `aria-keyshortcuts`). Off switch "Search with /" (a switch) in the account menu (`lib/searchShortcut.ts`, localStorage).
  - HELP-01 `/help` "How an exchange works": real stepper/badges, API limits. Linked from the footer, Request page and What's next card. Footer safety line.
  - First-time hints on Request and Exchange (`FirstTimeHint`, per browser).
  - Meeting card: safe-handover line.
  - Landing "How it works": real NeedCard + ListingCard, labelled as a sample.
  - Request: no display name → focus the notice, no API call.
  - Exchange: visible status line after actions in the API's words (event text + `nextStep.label`), plus a .2s stepper cue (off under reduced motion).
  - Listing page HTML order: title → owner card/Request → details (phone first). Checked at 390 and 1366, light and dark.
  - **Visual checks of signed-in screens:** run the real app on a temporary page with a fake Supabase session in localStorage and `window.fetch` answering API calls with fictional data. Screenshot with `npx -y playwright@1.55.1 screenshot --viewport-size=390,844 --full-page --wait-for-selector=...`; 1.55.1 matches the cached Chromium. Headless Brave screenshots raced the app's loading. Delete the preview files afterwards.
  - **Availability picker (2026-11-11, user feedback):** the 21-box weekly grid in forms and the Browse filter became **chips**: Weekdays (Mon–Fri) and Weekends (Sat–Sun) × Morning/Afternoon/Evening, plus "Flexible, any time". Each chip stands for a set of the API's 21 slots, so the API, the stored data and the read-only view are unchanged. Earlier single times that no chip covers are kept, announced ("Also kept: …") and removable. (Component is still `AvailabilityGrid.tsx`.)
  - **Campus required (2026-11-11, user decision):**
    - `requireCompleteProfile` (profile.service) checks display name + campus for posting a listing or need and for requesting an exchange: 409 `PROFILE_INCOMPLETE` with `details.missing`.
    - `PATCH /me` can change the campus but not clear it.
    - The column stays nullable, because the profile row is created empty at first sign-in.
    - Web: `lib/profileComplete.ts` + `ProfileSetupCard`.
  - **Landing trust band contained** (2026-11-11): same width and corners as the closing box.
  - **Test data:** `npm run testdata -- add --a <id> --b <id>` / `-- remove` (fixed ids `7e570000-…`, fictional posts under the user's own two accounts). Added 2026-11-11 for Muhammad Fahim + Kamal Khan; **removed from the live DB on 2026-11-16** (5 listings, 4 needs, 2 exchanges).
  - Tests: web 234, API 461.
- **M6 done (2026-11-12) (reports + moderation, spec `docs/moderation.md`, slices M6a–M6g)**, next the profile photo slice (it needs M6's moderation queue). Health check before M6 (2026-11-11): API 461 + web 234 tests green, DB migrations up to date.
  - M6a ✅ (branch `feat/reports-api`, 2026-11-12):
    - `reports` table (migration `20261111190050_add_reports`): `target_type` listing/need/user with **real nullable FKs** `listing_id`/`need_id`/`user_id` (CHECK exactly one, matching the type), `exchange_id` (person reports only), `reason` code, `details`, `status` open/dismissed/resolved. CHECKs: reason in list, **reason fits target** (`pirated` content-only, `harassment` person-only), `other` needs details, not self. **Three partial unique indexes**: one OPEN report per reporter per target. RLS on. `closed_at` / `closed_by_action_id` come in M6c with `moderation_actions`. CHECKs tried on the real DB in a rolled-back transaction.
    - `services/reportRules.ts`: `REPORT_REASONS` (label + targets), `reasonFitsTarget`, `reasonsForTarget`, `REPORT_STATUS_LABELS`, `REPORT_LIMITS` (details 10–500, 10 per 24 h).
    - `POST /api/v1/reports` `{ targetType, targetId, reason, details?, exchangeId? }` → 201 `{ id }` only. Visibility reuses `getListing`/`getNeed` (404 for what you can't see); 409 `CANNOT_REPORT_OWN` / `ALREADY_REPORTED` (P2002, incl. the race); 400 when `exchangeId` doesn't link you and the person; 429 `TOO_MANY_REPORTS` (counted in the DB) + `exchangeWriteLimiter` for bursts. **`reporter_id` is never returned by any endpoint.**
    - Public `GET /api/v1/report-options`: reasons already filtered per target type, status labels, limits.
    - `viewerCan.report` on listings and needs (`!isOwn`).
    - Tests: API 495.
  - M6b ✅ (branch `feat/web-report-dialog`, 2026-11-12, web):
    - `components/reports/ReportAction.tsx`: a quiet "Report listing" / "Report need" link in the owner card (only when `viewerCan.report`), and "Report <name>" in the exchange page's person card (sends `exchangeId`). Native `<dialog>` form: reasons from `/report-options` (`api/reports.ts`, cached per visit, prefetched), details + counter, reassurance line before the buttons, Cancel · Send report. Focus starts on the first reason.
    - API addition: each reason has **`detailsRequired`** (only `other`); the schema uses it too, so React never hard-codes "Other needs details".
    - Success replaces the link with "Thanks for reporting. A moderator will review it." (focus moves there). 409 `ALREADY_REPORTED` = info line in the API's words. Other errors keep the dialog and the text; the API's 400 field messages show under the field.
    - `/help` "How to report" section (no separate `/safety` page).
    - Checked at 1366/390, light and dark. DESIGN.md §11 has the details.
    - Tests: web 245, API 495.
  - M6c ✅ (branch `feat/moderation-api`, 2026-11-12, API):
    - `moderation_actions` (migration `20261111193153_add_moderation_actions`): generic audit log (`action` / `target_type` codes with CHECKs, `target_id` without FK, `reason`, internal `note`, `details` jsonb). Reason + non-blank note required except `view_exchange`. **A trigger refuses UPDATE / DELETE / TRUNCATE**, so audit rows are permanent: **test on the real DB only inside rolled-back transactions.** Also `reports.closed_at` + `closed_by_action_id` (CHECK open ⇔ both null), `listings/needs.hidden_by_action_id` (CHECK only when archived / closed), event types `listing_hidden` + `account_suspended`.
    - `services/moderationRules.ts`: `RESOLVE_RULES` table (dismiss_reports / hide_target: moderator+admin; suspend_owner: admin; hide only listing/need), `resolveBlock` (own_case → role → target → reason), `DISMISS_REASONS`, `RESTORE_REASONS`, action labels. Hide/suspend reasons = the rule broken (a report reason; hide's must fit the target).
    - Staff router `/api/v1/admin` (`requireAuth` + `requireStaff`: members get the same 404 as a missing route): `GET /reports` (one row per case, in-memory page, own cases excluded), `GET /reports/:id` (case: target, reports without reporter, linked exchanges without contacts + first view logged as `view_exchange`, history, `viewerCan {dismiss, hide, suspend, restore}`), `POST /reports/:id/resolve`, `POST /listings/:id/restore`, `POST /needs/:id/restore`.
    - Resolve = one transaction: audit row → close ALL open reports of the case (0 → 409 `REPORT_CLOSED`) → guarded change. Hide listing reuses `cancelPendingRequestsForListing(…, "listing_hidden")`; suspend uses `cancelPendingRequestsForSuspendedUser` (pending sent + received). 403 `OWN_CASE` / `FORBIDDEN`, 400 hiding a person / rule doesn't fit, 409 `TARGET_ALREADY_HIDDEN` / `ALREADY_SUSPENDED` / `NOT_HIDDEN`.
    - Owner + staff get `moderation { hiddenReasonLabel, hiddenAt }` on `GET /listings/:id` and `/needs/:id` (`services/hiddenNotice.ts`). `/report-options` gained `moderation` (actions, dismiss/restore reasons, note limits).
    - `npm run testdata -- remove` deletes reports on the fictional posts first.
    - Tests: API 557 (incl. the permission matrix for every `/admin` route).
  - M6d ✅ (branch `feat/web-moderation`, 2026-11-12, web):
    - `GET /me` gained `viewerCan { moderate, administer }`; the account menu shows "Moderation" from it (no role checks in React). `RequireStaff` shows members the normal "Page not found".
    - `/moderation` (MOD-01, `pages/moderation/ModerationPage.tsx`): status tabs, type filter (`Segmented`), pagination, all in the URL; one card per case.
    - `/moderation/reports/:id` (MOD-02, `ReportCasePage.tsx`): action-first layout, "Decide" card from `viewerCan`, reports without reporters, linked exchange (third person), staff history with notes. One action dialog (reason + internal note + plain-words consequences); dismiss/restore reasons and labels from `/report-options` `moderation`, hide = the target's report reasons, suspend = all of them. While the case reloads after an action, the previous version stays on screen (`previousData`), so the "Action recorded" / 409 message isn't lost.
    - Owner's listing/need page: "Hidden by a moderator: <rule>" warning. Exchange page: `listing_hidden` / `account_suspended` count as ending events.
    - Checked at 1366/390, light and dark, with the real app on a temporary page. DESIGN.md §11 has the details.
    - Tests: web 261, API 557.
  - M6e ✅ (branch `feat/admin-api`, 2026-11-12, API, admins only: `requireRole("admin")` → moderators 403, members 404):
    - **Super admin (user decision 2026-11-12, label "Super admin"):** one admin above the others: `profiles.is_super_admin` (a flag on an admin, not a role; unique index = at most one; CHECK = always an active admin; migration `20261111202128_super_admin`). Admins manage members and moderators; only the super admin makes / changes / suspends admins (403 `SUPER_ADMIN_ONLY`). Nobody can demote or suspend the super admin (409 `SUPER_ADMIN_PROTECTED`); they hand the role over: `POST /admin/super-admin/transfer { userId, reason, note }` (active admins only, 409 `NOT_AN_ADMIN`; audited `transfer_super_admin`). Setup / recovery: `npm run account:set -- --email … --super-admin`. **No super admin exists yet (2026-11-12): the user runs that command for their own account.** `/me` has `viewerCan.manageAdmins` + `isSuperAdmin`.
    - `GET /admin/users?q=&role=&status=` (email incl. registration number or name, `escapeLike`, super admin then staff first, `viewerCan {changeRole, makeAdmin, suspend, reinstate, makeSuperAdmin}`, all false on your own row and the super admin's) and `PATCH /admin/users/:id` (ONE change: role or status, reason from `ROLE_REASONS` / `REINSTATE_REASONS` / report reasons for suspend, + note). 403 `OWN_ACCOUNT`.
    - `services/account.service.ts` `changeAccountById` (shared with `npm run account:set`): one transaction; super admin rules (actor read `FOR SHARE`); suspension cancels pending requests; audit rows (`change_role` / `suspend_account` / `reinstate_account`) when an actor is given (the script writes none). `transferSuperAdmin` locks both rows `FOR UPDATE`, clears the old flag first.
    - `GET/POST /admin/categories`, `PATCH /admin/categories/:id` and the same for `/admin/campus-spots`: hidden, never deleted, slug never changes, names unique ignoring case, post / meeting counts. Audited as `category_*` / `spot_*` (no reason, optional note; edit + hide in one PATCH = two rows with before/after).
    - `GET /admin/audit?action=&page=`: the whole log, newest first, with target labels.
    - Migration `20261111200000_admin_audit_actions` (CHECKs only: action list, reason/note rule per kind of action, action fits target type). `/report-options` `moderation` gained `reinstateReasons`, `roleReasons`, `roles`.
    - Tests: API 624 (incl. the admin-only permission matrix and the super admin rules). Super admin CHECK / index / locking queries tried on the real DB in a rolled-back transaction.
    - **The user is the super admin** (2026-11-12, `sp24-bcs-084`, set with `account:set --super-admin`).
  - M6f ✅ (branch `feat/web-admin`, 2026-11-12, web):
    - "Admin" in the account menu (`viewerCan.administer`); `RequireAdmin` (`components/admin/AdminShell.tsx`): members "Page not found", moderators "Admins only"; `AdminHeader` tabs Accounts · Categories · Campus spots · Audit log; `/admin` → `/admin/users`.
    - `/admin/users` (`AdminUsersPage`): search + role/status filters in the URL; cards with role / Super admin / Suspended badges; buttons only from each row's `viewerCan`, otherwise a line saying why. One dialog for change role / suspend / reinstate / make super admin (reason from the API's lists + note); a handover reloads your own account and the list.
    - `/admin/categories`, `/admin/spots`: one generic `ReferenceAdmin` with a config per page (add, edit, hide / show again; usage counts; categories' link key set once).
    - `/admin/audit`: action filter (`SelectMenu`), before → after in words, links to posts.
    - New shared pieces: `components/ui/FormDialog.tsx` (native-dialog form), `lib/fieldErrors.ts` (`fieldErrorsOf`: the API's 400 messages per field).
    - Checked at 1366/390, light and dark, with the real app on a temporary page. DESIGN.md §11 has the details.
    - Tests: web 275.
  - M6g ✅ (API branch `feat/appeals-api`, web branch `feat/web-appeals`, 2026-11-12; spec `docs/moderation.md` §4a "Built in M6g"):
    - `appeals` table (one per hide, unique on the hiding action; decided ⇔ decided_at + decided_by_action_id; RLS; new audit action `uphold_appeal`). `POST /appeals { actionId, message }` (owner of the hidden post; 404 / 409 `ALREADY_APPEALED` / `NOT_HIDDEN` / `APPEAL_WINDOW_CLOSED`, 14 days).
    - Owner's listing/need view: `moderation { actionId, appealableUntil, appeal }` + `viewerCan.appeal`.
    - Staff: `GET /admin/appeals?status=pending|decided`, `POST /admin/appeals/:id/decide { outcome: upheld|overturned, reason, note }`. Overturned restores the post (`restore_*` audit row); upheld writes `uphold_appeal`. Fairness: 403 `OWN_DECISION` (you hid it) / `OWN_CASE`, except the only staff member, an admin. A restore from the case page closes a pending appeal too.
    - **`SUPPORT_EMAIL`** (api/.env, optional): `GET /auth/config` returns `supportEmail`; the suspended 403 message names it. **Set to `support@swapspace.page` in `api/.env` (user decision 2026-11-15, replaces the placeholder); set the same value in the deployed API's env.**
    - Tests: API 668.
    - **Web:** owner's hidden notice (`components/moderation/HiddenPostNotice.tsx`): Ask for a review form, waiting / decided lines, refresh in place. `/moderation` now has Reports · Appeals tabs (`ModerationHeader`); report status is a segmented control. `/moderation/appeals` (`AppealsPage`): Waiting / Decided, Restore / Keep it hidden dialogs (reasons from `/report-options` `moderation.appeals`), the reason you can't decide. Suspended screen: Email <supportEmail> button. Checked at 1366/390, light and dark. Web tests: 292.
- **Profile details + photo (2026-11-13, user request; spec `docs/profile-photo.md` §5)**, three stacked branches: `feat/profile-details-api` → `feat/web-profile-details` → `feat/profile-photo`.
  - Details: `headline`, `programme` (typed text since 2026-11-19; was an admin-managed list), `semester`, `languages[]`, `gender`, a visibility per detail (`everyone`/`partners`/`only_me`; partners = shared accepted/in-progress/completed exchange; staff see partner level, never only_me). `GET /profile-options`, `GET /profiles/:id`. Registration-number suggestions (semester; programme from classmates). Web: profile form, `/people/:id`.
  - Photo: `profile_photos` (pending → approved / rejected / removed), `profiles.photo_visibility` (everyone/partners). `POST /me/photo` (raw image body, `sharp`: magic bytes, rotate, 512 WebP, metadata dropped), `DELETE /me/photo`, `/admin/photos` + approve/reject/remove (audited, never your own photo). Private Supabase bucket through its REST API; `photoUrl` (1 h signed link) on every person object when the viewer may see it. Web: `Avatar` everywhere, photo card + crop dialog with face guide, Moderation → Photos.
  - **No approval step for the pilot (user decision 2026-11-13):** `PHOTO_REVIEW` (default `off`) = photos live at once, moderators can remove; `on` = the waiting queue.
  - **Setup still needed (user):** `SUPABASE_SECRET_KEY` in `api/.env`, then `npm run storage:setup`.
  - **Programme is typed by the student (user decision 2026-11-19, branch `feat/programme-free-text`):** keeping a department list was too much admin work. `profiles.programme` text (2–80) replaces `programme_id`; `programmes` table, `GET /programmes`, `/admin/programmes` and Admin → Programmes removed. `suggested.programme` = most common name typed by active same-code classmates (shown to everyone, at least 2 people). Spec `docs/profile-photo.md` §5a.
  - Tests: API 746, web 322 (on `feat/profile-photo`).
- **Sign-up by 6-digit code (2026-11-13, branch `feat/email-code-signup`, web):** the sign-up email carries a code (`{{ .Token }}`), not a link. `/signup/verify` (AUTH-02 "Enter your code", `verifySignupCode` → `supabase.auth.verifyOtp`, `lib/signupCode.ts`) → signed in → `/profile`; log-in with an unconfirmed account links there; `/signup/check-email` redirects; `/auth/confirmed` kept only for old links. **Dashboard steps (user):** OTP length 6, expiry 3600 s, new "Confirm signup" template (text in `web/README.md`). Custom SMTP still to do before M7. Web tests: 301.
- **Account recovery (2026-11-15, branch `fix/relink-account`):** a profile's id is the Supabase Auth user's id. Deleting the Auth user in the dashboard and signing up again gives a NEW id, so the API answers 409 `EMAIL_IN_USE` (the old profile keeps the email, posts, role). **Never delete an Auth user that has a profile.** Fix: `npm run account:relink -- --email …` (deletes the new empty sign-in, re-creates it with the profile's id through the Auth admin API, asks for a new password; needs `SUPABASE_SECRET_KEY`).
- **Design v3 build (2026-11-15, branch `feat/design-v3`)** (DESIGN.md §13 steps 1–5; build notes in its §14):
  - **Tokens + fonts:** `tokens.css` holds the v3 values under the v2 names, plus the new ones (`--color-bg-alt`, need-solid, band/stage, glows, nav/overlay, radius, shadow and motion tokens). Fonts are `@fontsource-variable/geist` + `geist-mono`, and Fraunces/Atkinson are uninstalled. The theme switch cross-fades and updates `<meta name="theme-color">`.
  - **Components:** pill buttons with press and arrow nudge; chips; segmented control as a muted pill track; 44×26 switch; custom 24px checkbox; 20px cards that lift on hover; status badges with icons (Declined = crimson); dialogs at 28px with a blurred backdrop, a sheet under 480px and entrance motion; menus and popovers fade and rise; the date picker rings today.
  - **Stepper:** 4 steps derived from status (`STEP_STATUSES`, `reachedBeforeEnd` in `exchangeText.ts`), with a ✕ end step for declined / cancelled.
  - **Shell:** sticky blurred header whose border appears on scroll and whose current page is a pill; signed-out header shows section links + Log in + Join. `AppLayout` sets `body.app-surface` (bg-alt) for signed-in screens except `/help`. Auth is one centred card. The brand mark is a blue rounded tile (favicon too).
  - **Landing:** `pages/landing/Landing.tsx` (classes `lp-*`). The stage reuses the real badge, stepper, tag and card styles. Motion uses no library: CSS keyframes, one IntersectionObserver plus one rAF scroll listener, and intervals that stop off screen and never start under reduced motion.
  - **Step 6 done (2026-11-16, branch `feat/design-v3-screens`):** profile, people, My posts, moderation and admin now use the exchange path's patterns: one list toolbar, one staff row shape, one card heading style. Details in DESIGN.md §14.
  - **Visual checks:** a temporary preview entry (fake `AuthContext`, `window.fetch` answering with `test/*Fixtures`, Vite run with a temporary config that aliases `vitest` and `auth/session` to stubs, `?go=/path&theme=dark`). For 390px, a temporary page with side-by-side iframes. Both were deleted afterwards.
  - Web tests: 344.
- **DECIDED (2026-11-15): DESIGN.md v3 is the single source of truth for UI** (replaces v2, which is kept as history in `docs/design-v2.md`). The user reviewed the built site, found it too basic, and chose a new direction from a live prototype (removed 2026-11-16 once built; it is in git history; known differences are in DESIGN.md §14). Claude may improve DESIGN.md (log changes in its §14).
  - **Look:** neutral white / near-black canvas, very large tight type, the app's own cards as the pictures. **Blue `#1F35FF` = offers + every action; coral = needs only.** They meet only on the landing stage and closing panel. Danger is **crimson** (never reads as the coral Need). Amber only means Pending / warning.
  - **Fonts:** **Geist** (everything, 620 for display) + **Geist Mono** (micro labels, step numbers, sign-up code, `<kbd>`), self-hosted with `@fontsource-variable/geist` and `@fontsource-variable/geist-mono`. Fraunces and Atkinson Hyperlegible are gone, so the HCI report must not cite Atkinson (DESIGN.md §9).
  - **Shape:** all buttons are pills; cards are 20px radius, flat at rest, and lift with `--shadow-lift` on hover; dialogs are 28px; shadows only on things that float.
  - **Backgrounds:** landing, auth and Help on `--color-bg` (white); signed-in screens on `--color-bg-alt` (`#F4F5F8`).
  - **Gradients and glows:** only the two glows (stage and closing panel) and the coral → blue rail.
  - **Motion:** the landing may perform (headline rise, stage entrance + status loop, statement words, reveals, rail, marquee); the app stays calm (hover lift, press .97, menus and dialogs, the stepper cue). Everything is off under reduced motion, and pages are complete without JS.
  - **Kept from v2:** real photos only (neutral fallbacks, never illustrations, stock or AI images); profile photos; own date/time picker (never native inputs); light + dark on every screen; no ratings or scores; `rejected` labelled **Declined**; labels, limits and buttons from the API (`viewerCan`); all routes, screens and behaviour. Screen list / IDs stay in `docs/prototype-spec.md`.
  - **Phones:** the landing and the exchange path (Browse, Listing, Request, Exchanges, Exchange) are designed at 390px; everything else must work from 360px.
  - **v3 build (2026-11-15, branch `feat/design-v3`):** see the status entry below.
  - **Visual checks** (still valid): headless Brave screenshots (`--headless=new --screenshot --window-size=W,H`; `--force-dark-mode` for dark); below 500px use a temporary iframe page served by Vite. For signed-in screens, use the fake-session preview page described under "Design refresh"; delete preview files afterwards.
  - Prettier: run with `--single-quote --no-semi --print-width 120` (no config file; plain `prettier` rewrites the style).
- **Wording (user decision 2026-11-16):** never call SwapSpace a "pilot" in the UI (footer: "For COMSATS Abbottabad students", landing chip: "Campus only · COMSATS Abbottabad"; reason label `appointed` = "Appointed as staff"). The footer has no System status link (`/status` still exists).
- **Alignment audit (2026-11-23, branch `fix/field-alignment`):** side-by-side fields use `.field-grid` (CSS subgrid rows, so boxes line up whatever hints they have); `.input:read-only` only for real inputs (it greyed every dropdown); dropdown text shortens with "…" (`contain: inline-size`); `.editor-layout` phone column `minmax(0, 1fr)`; global fieldset/legend reset. Method: temporary preview (real `AppRoutes`, fake AuthContext + `window.fetch` with fixtures and the live public option lists, Vite config stubbing `vitest` / `@testing-library/react` / `auth/session`) + an in-page `__audit()` comparing side-by-side controls, labels and buttons and checking sideways scroll, run with Playwright at 360/390/768/1366/1920 plus opened dialogs. Details in DESIGN.md §14.
- **Account deletion web (2026-11-23, branch `feat/web-account-deletion`):** Profile → Account → "Delete account…" → `/profile/delete` (`pages/DeleteAccountPage.tsx`): "What happens", blockers from `GET /me/deletion`, Step 1 emailed code, Step 2 password (signs in again with `logIn` + Turnstile, THEN `POST /me/deletion`, so the token carries the fresh password proof), then `reloadAccount()`. While `profile.deletion` is set, `RequireSignedIn` shows `AccountLeavingScreen` (Keep my account / Log out) and the welcome tour stays shut. `/privacy` now describes self-service deletion. Exchange history shows `account_closing` as an ending event.
- **Account deletion API (2026-11-23, branch `feat/account-deletion-api`, spec `docs/account-deletion.md`; user decisions: email code + password, 7-day grace, open exchanges BLOCK):** `GET /me/deletion` (status + blockers), `POST /me/deletion/code` (6-digit code by email, hash only, 15 min, 5 tries, 1/min, 5/day), `POST /me/deletion/code/verify`, `POST /me/deletion` (needs the verified code + the token's `amr` password time ≤ 10 min: the web signs in again; cancels pending requests with event `account_closing`), `POST /me/deletion/cancel`. While scheduled, `requireAuth` lets only those + `GET /me` through (403 `ACCOUNT_DELETION_SCHEDULED`); posts hidden like a suspended owner's. The hourly clean-up (`finishDueDeletions`) deletes the Supabase Auth user, then erases the profile (email `deleted-<id>@deleted.invalid`, name "Deleted student", details/photo/contacts gone, unreferenced posts deleted, the rest archived/closed). Old tokens: 401 `ACCOUNT_DELETED`. Staff can't (409 `STAFF_ACCOUNT`). Needs Brevo + `SUPABASE_SECRET_KEY` (else 503). Migration `20261123120000_account_deletion` (CHECKs tried on the real DB in a rolled-back transaction). **Apply it to the live DB before deploying this API.**
- **Privacy page + hourly clean-up (2026-11-23, branch `feat/privacy-page`):** `/privacy` (PRIV-01, `pages/PrivacyPage.tsx`) says in plain words what we keep, who sees it, the services used and how long data stays; **keep it true** (update it and `PRIVACY_UPDATED` whenever data handling changes). Linked from the footer and the sign-up form. The API now runs `purgeExpiredContactShares` by itself (`src/jobs/cleanupJobs.ts`: a minute after start, then hourly; idempotent; failures logged + Sentry), so contacts really are deleted 7 days after completion. Account deletion (self-service, 7-day grace) is the next slice; until then the page says to email support.
- **Version tag (2026-11-23, user request):** footer shows "Beta · v0.9.0". Bump `web/package.json` `version` (the only place the number lives; Vite `define` → `APP_VERSION`); `RELEASE_STAGE` in `web/src/config.ts`. At the v1 release (M8): 1.0.0 and `RELEASE_STAGE = ''`.
- **Header + welcome tour (2026-11-16, user request):** signed-in header right side = Post · light/dark toggle · avatar (the theme switch left the account menu). First sign-in shows a 6-step welcome tour (`components/tour/WelcomeTour.tsx`, seen-flag per account in localStorage, `lib/welcomeTour.ts`); "Take the tour" in the account menu replays it. DESIGN.md §14.
- **Exchange emails (2026-11-19, branch `feat/email-notifications`, spec `docs/notifications.md`; user decisions):** only "your move" moments (new request; accepted / declined / withdrawn / cancelled; meeting proposed; other side confirmed done; bulk cancels from archive / hide / suspend). Rules in `notificationRules.ts` (pure); `notifyExchange` runs after the save, fire and forget, skips `emailNotifications = false` and non-active accounts. Brevo HTTP API via `lib/mailer.ts` (no new package), off until `BREVO_API_KEY` + `EMAIL_FROM_ADDRESS`. Profile → Emails switch (`#notifications`). No outbox/retries yet. Next roadmap item: one E2E test.
- **Error tracking (2026-11-19, branch `feat/error-tracking`, spec `docs/error-tracking.md`; user chose Sentry):** `@sentry/node` + `@sentry/react` pinned 11.11.0. API reports only 500s (`errorHandler` → `reportError`), init in `src/instrument.ts` (first import of `server.ts`). Web: own `CrashBoundary` (crash screen instead of a blank page) + SDK lazy-loaded only in production with `VITE_SENTRY_DSN` (`lib/sentryClient.ts`, main bundle +<1 KB). Privacy: `dataCollection` all off + `scrubEvent` (no user/request data, `:id` routes, no query strings, emails/tokens/numbers masked). CSP allows `*.ingest.sentry.io` / `*.ingest.de.sentry.io`. Off until `SENTRY_DSN` / `VITE_SENTRY_DSN`. **Bundle-size comparisons need `.env.local`** (without Supabase env, supabase-js is tree-shaken out, so main looks ~55 KB gzip smaller).
- **Data API (2026-11-22, migration `20261122120000_data_api_empty_schema`):** SwapSpace never uses Supabase's Data API (`/rest/v1`). Switched OFF, Supabase points PostgREST at a missing placeholder schema (`pg_pgrst_no_exposed_schemas`) and it logs ERROR 3F000 every ~32 s. So the Data API is ON but exposes only the empty schema `data_api_empty` (no grants, never put objects in it). `_prisma_migrations` has RLS on too.
- **End-to-end test (2026-11-22, branch `test/e2e-exchange`, `e2e/README.md`):** one Playwright test (`@playwright/test` 1.55.1, own `e2e/` package) clicks the M8 demo through the real web + API + live DB with two browsers: post a free-help skill → Browse search → request → accept → handed over → both confirm → Completed. `npm test` in `e2e/` (~2 min) starts its own API (:4100, `ALLOWED_EMAIL_DOMAINS` + `example.com`, no Brevo/Sentry) and Vite (:5199). Accounts `e2e-giver@` / `e2e-taker@example.com` come from `npm run e2e:accounts -- setup|clean` (api): created before, **deleted with everything they made after (pass or fail)**. Sign-in skips the CAPTCHA'd form: admin magic link verified server-side → session in localStorage. Don't run it during a usability session (the listing is visible in live Browse for ~1 min).
- **Live (2026-11-16):** web https://swapspace.page (Vercel, `web/vercel.json`), API https://api.swapspace.page (Render free, Singapore, `render.yaml`), DB Supabase Singapore. DNS at Name.com (A @ + CNAME www → Vercel, CNAME api → Render, Brevo DKIM/DMARC).
- **Security hardening (2026-11-17)**, branches `fix/api-dependency-audit` (API) + `feat/web-security` (web):
  - API: `express-rate-limit` 8.7.4 + `sharp` 0.35.5 (high-severity advisories; `npm audit --omit=dev` clean). sharp 0.35 exports types by name (`import sharp, { type Metadata }`).
  - Web: Content-Security-Policy + Permissions-Policy in `vercel.json` (no `unsafe-inline` scripts; the `index.html` theme script is allowed by hash, guarded by `src/securityHeaders.test.ts`). Checked in Chromium with a production build: no violations.
  - "Keep me signed in" on log-in (`lib/authStorage.ts`: unticked = session in sessionStorage, for lab PCs).
  - Cloudflare Turnstile on sign-up / log-in / resend (`components/auth/Captcha.tsx`, `lib/turnstile.ts`; off without `VITE_TURNSTILE_SITE_KEY`) and cookieless Cloudflare Web Analytics (`lib/analytics.ts`, `VITE_CF_ANALYTICS_TOKEN`, production only). **Setup order in `web/README.md`: deploy the site key first, then turn on Supabase CAPTCHA.**
  - Facts: Render already serves the API through Cloudflare (`server: cloudflare`), so the API has network-level DDoS protection; a spoofed `X-Forwarded-For` doesn't escape the per-IP limit (checked on the live API). All raw SQL is Prisma tagged templates (parameterised).
- **Keep-alive (2026-11-17, branch `chore/keepalive`):** Cloudflare Worker `ops/keepalive/` (cron every 10 min → `GET /health`, one try, no public URL) keeps the free Render API awake; deployed by the user with `npx wrangler@4 deploy`. `/health` shares one DB check per 10 s (`health.service.ts`), so floods can't hammer the DB and it stays without a 429 (Render restarts the service when its health check fails). Not GitHub Actions: private repo, ~4,300 billed min/month.
- **Phone layout, part 1 (2026-11-18, branch `feat/mobile-compact`, user request "only changes for mobile screens"):** under 768px, signed in: bottom tab bar (`layout/TabBar.tsx`, header keeps brand · theme · avatar), compact cards (64px art tile, no description), Home tiles in one row, short footer, contact form folded on the exchange page. All CSS inside `max-width: 47.99rem`; components switch with `useMediaQuery(PHONE_QUERY)`. Tests fake a phone with `test/phoneScreen.ts`. Details in DESIGN.md §14. **Part 2 done (branch `feat/mobile-landing`):** landing on phones 9.2 → 6.0 screens (stage = one card, swipe row for What you can exchange, compact steps/trust, footer columns side by side).
- **Phone polish (2026-11-18, branch `fix/mobile-polish`):** compact `SelectMenu` opens towards the roomier side (was off-screen on phones), Home tiles = three separate equal cards on phones (were one 3-column card until 2026-11-20, user feedback), consistent section links, need page safety box = listing page's. Audit method: preview harness + a script that flags elements past the screen edge, data and empty modes, 360/390.
- **DECIDED (2026-11-17): Multi-campus / multi-university later, not now.** The user wants SwapSpace to spread to other campuses and universities, each customised (name, email domains, campuses, programmes, categories, branding within DESIGN.md). Do it **after M8**, not before M7/M8. Don't write the spec yet. Sketch when it starts: a `universities` table (domains, name, time zone, branding), university from the sign-up email, every post/search scoped to it, campuses → university FK, spots → campus FK, university admins vs a platform admin, one domain (no subdomains). Avoid new code that makes this harder (e.g. more hard-coded "COMSATS" or `Asia/Karachi`).
- *History:* v2 (2026-11-09, `feat/web-reskin`) was paper + forest green, Fraunces + Atkinson Hyperlegible Next, flat with no shadows; it is in `docs/design-v2.md`.
- **DECIDED (2026-11-08): Vertical slices from M3d on.** *(Paused, see above.)* M1–M3b built API first; from now on each area's web screen is built right after its API (and before the next area), so every milestone ends usable in the browser, matching the Definition of done (UI -> API -> DB).
- **DECIDED (2026-11-08): Past Papers deferred to a future version (v2), after the v1 release (M8).** Do **not** build it in v1 unless the user says so. Reason: v1 time goes to the graded core (exchange flow, matching, moderation); past papers add a separate upload/storage/moderation system with copyright and privacy risks. The full spec stays in `docs/past-papers.md` (decisions D1–D13, data model, lifecycle, API, upload pipeline, screens, tests, slices PPa–PPh) and is cited as designed future work in the report. During HCI interviews, ask 1–2 questions about how students find past papers, to validate demand. Key points of the design: separate section (not a listing type); signed-in campus users only; uploads `pending_review` until a moderator approves; question papers + labelled unofficial student solutions only (no assignments, no official keys, no named answer sheets); uploader hidden from other students; files via the API into a private Supabase Storage bucket, downloads via 60 s signed URLs; PDF or photos combined to PDF, metadata stripped. Open items for the user (official course list CSV, exam names, earliest year, pilot moderators) are listed in the spec; **don't invent course codes**.
- **DECIDED (2026-11-08): How students connect (M4).** Full spec in `docs/exchange-flow.md`. Exchange request first (nothing visible before acceptance); meeting planned in-app (admin-managed campus spot + date/time); contacts shared **after acceptance, by choice, mutual reveal**: WhatsApp (PK mobile -> E.164, `wa.me` button) or Instagram handle; consent per exchange; contacts hidden when the exchange ends. Skill sessions: in person or "online, arranged between you" (**no Zoom/Teams links**). **Never use native date/time inputs**: build our own accessible `DateTimePicker` in M4 (like `SelectMenu`). Open items (uni email as 3rd option, campus spots list, visibility window) are in the spec.
- **DECIDED (2026-11-08): Profile photo + extra profile details, built right after M4** *(2026-11-10: the user chose to do M5 first; profile photo comes after M5)* (with listing photos, same upload pipeline). Spec: `docs/profile-photo.md`. Optional photo; student chooses **everyone on campus** or **only exchange partners** (after an accepted exchange); must be a **real photo with the face clearly visible** (rules + confirmation + crop with face guide + **moderator approval before others see it** + reportable; no AI face detection); replaces initials in every avatar incl. the home welcome banner. Optional details: current semester, programme (can be suggested from the registration-number email), gender (private by default), each with its own visibility. Done already: home welcome shows just the email (no "Signed in as").
- **DECIDED (2026-11-07): Campus-only sign-up.** Only `@cuiatd.edu.pk` emails (COMSATS Abbottabad) may use the API; enforced in `requireAuth` via `ALLOWED_EMAIL_DOMAINS` (exact domain match, default `cuiatd.edu.pk`), others get 403. Supabase "Confirm email" must stay ON.
- **DECIDED (2026-11-08, superseded 2026-11-09): Polished website first, Figma later.** The code prototype came first (M1–M3); the user's design prototype (v2) now leads. Describe this order honestly in the HCI report.
- **UI rules:** follow `DESIGN.md` v3 (tokens, type, components, motion budgets, real photos, HCI rules); **both light and dark themes** on every screen, WCAG AA measured in both; reduced motion respected; check 360 (works) / 390 (landing + exchange path) / 768 / 1366 / 1920px. Emails are stored lowercase (API) but shown with COMSATS registration numbers uppercased (`web/src/lib/displayEmail.ts`).
- Every new table gets `ENABLE ROW LEVEL SECURITY` (no policies) in its migration, so Supabase's auto Data API can't expose it.
- **Migration folder names must sort after every existing one** (they run in name order). `20261108160000_availability_weekly_grid` was hand-named with a time later than real time, so any migration created on 2026-11-08 before 16:00 must be renamed to sort after it (as done for `20261108170000_add_needs`). Check `ls prisma/migrations` after every `migrate dev --create-only`.
- **DECIDED (2026-12-16, adapted 2026-12-20 for MAD manual): Website (`web/`) + Flutter mobile app (`mobile/`, Android & iOS, `page.swapspace.app`).**
  - **MAD Strategy A (2026-12-20, user decision):** The MAD project manual (`MAD_project_instruction.docx`, due 18 Jan 2027) mandates Firebase Firestore as the mobile database with live CRUD updates + at least one meaningful Web Service/API integration. So `mobile/` uses **Firebase Auth + Cloud Firestore** (Spark free plan, no Firebase Storage needed; `mobile/firestore.rules`) for live real-time CRUD (`users`, `listings`, `needs`, `exchanges`, `saved`, `reports`), and integrates SwapSpace's live **Express REST API** (`https://api.swapspace.page`) as its Web Service (`/health`, `/categories`, `/campuses`, `/listing-options`, `/exchange-options`, `/report-options`). `api/` and `web/` remain untouched.
  - Architecture: feature-first folders, plain handwritten Dart models and standard `flutter_riverpod` providers (no `build_runner` codegen), `dio`, `go_router` named routes + Navigation Drawer + Hero animations + `SelectableText`. Config via `--dart-define-from-file=env.local.json` (`API_ORIGIN`, `ALLOWED_EMAIL_DOMAINS`).
  - Slice F1 ✅ (`feat/flutter-skeleton`, PR #92): Android + iOS scaffold (`page.swapspace.app`), DESIGN.md v3 light/dark `SwapColors` + self-hosted Geist / Geist Mono fonts + brand SVGs, `AppConfig`, `ApiClient`, `displayEmail` / `campusTime` / `availabilityChips`, 5-tab shell, live `GET /health` screen, `.github/workflows/mobile-ci.yml`.
  - Slice F2 ✅ (`feat/flutter-firebase-auth-profile`, PR #93): Firebase bootstrap + `mobile/firestore.rules`, Welcome/Login/SignUp/ForgotPassword screens, non-blocking verification banner, auth-guarded named routes, Navigation Drawer, live Firestore Profile (`users/{uid}`) + compressed photo picker + live `/api/v1/campuses` & `/api/v1/profile-options`, Public profile (`/people/:uid`), Help & Privacy screens.
  - Slice F3 ✅ (`feat/flutter-browse-posts`, PR #95): Live Express API metadata (`/api/v1/categories`, `/api/v1/listing-options`), full real-time Cloud Firestore CRUD for Listings (`listings/{id}`), Needs (`needs/{id}`), and Saved bookmarks with private notes (`users/{uid}/saved/{postId}`), `CategoryArtTile` with Hero animations, `SelectableText`, `AvailabilityPicker`, responsive Home dashboard, Browse search + Filters bottom sheet + sort, Post chooser, and My posts.
  - Slice F4 ✅ (`feat/flutter-exchanges`): Live `/api/v1/exchange-options`, real-time Cloud Firestore Exchanges (`exchanges/{id}`), Request exchange sheet, Received/Sent Exchanges tab with status filters, Exchange detail stepper, campus meeting planner (`08:00`–`20:45` PKT or online), mutual-reveal contact sharing (PK WhatsApp E.164, Instagram, uni email; 7-day completion window), top-bar-only theme toggle, and OTP verification cold-start/redirect fixes.
  - Slice F5 ✅ (`feat/flutter-matching-reports`): Explainable matching engine (`docs/matching.md` deterministic scoring, plain-English chips/sentences, verified mutual matches), real-time Firestore dismissals (`users/{uid}/dismissedSuggestions/{key}` with Not useful + Undo), `/suggestions` + Need Detail + Home preview, live `/api/v1/report-options` + private Firestore reports (`reports/{id}`) on listings/needs/profiles/exchanges, and live Exchanges action badge.
  - Slice F6 ✅ (`feat/flutter-polish-release`): v1.0.0 release cleanup (removed `Beta` label & unused `SkeletonTabScreen`), saved-contact prefill from profile into Exchange contact sheet, pull-to-refresh across Home/Browse/Exchanges/Suggestions, System Status connected web services card, and 360px light/dark theme responsive smoke tests.
- **Keep it app-ready:** both `web/` and `mobile/` talk to the same authoritative API. So:
  - Bearer-token auth (`Authorization: Bearer <jwt>`), not cookie-only sessions.
  - All rules in `api/`; clients stay thin display layers.
  - Keep the API contract documented (OpenAPI in `docs/`) so every client stays in sync.
  - Uploads via the API / signed URLs, not browser-only tricks.
  - Enum values (statuses, modes, types) come from the API, never hard-coded business meaning in a client.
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

(v2: moderators/admins will also review past-paper uploads and admins will manage courses.)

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

### Past papers (future version v2, not built in v1; spec: `docs/past-papers.md`)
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

**First schema:** `profiles` ✅, `categories` ✅, `listings` ✅, `needs` ✅, `exchange_requests` ✅, `exchange_events` ✅, `campus_spots` ✅, `contact_shares` ✅, `campuses` ✅ (M5a), `match_dismissals` ✅ (M5b), `reports` ✅ (M6a), `moderation_actions` ✅ (audit log, M6c), profile details ✅, `profile_photos` ✅ (2026-11-13).
**Add after the core flow works:** `saved_listings`, `notifications`, `listing_images` (real item photos, same pipeline as profile photos), profile photo + details (`docs/profile-photo.md`, right after M4).
**Future version (v2):** `courses`, `past_papers` (files in a private Supabase Storage bucket, never in the DB). Keep `moderation_actions` generic (`target_type`) so v2 can reuse it.

Constraints to enforce:
- Owner cannot propose an exchange on their own listing.
- Archive instead of deleting anything that has exchange history.
- Unique `(user_id, listing_id)` on saved listings.
- Allowed statuses constrained (no ratings in v1, decided 2026-11-09).
- Never store plaintext passwords (auth provider handles credentials).
- Seed data is **fictional only**. No real student data.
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
| `GET /api/v1/campuses` | active campuses (profile picker) | public |
| `GET /api/v1/listing-options` | labels + rules for listing forms | public |
| `GET /api/v1/profile-options` | profile detail values/labels, limits, photo rules | public |
| `GET /api/v1/profiles/:id` | a student's profile, filtered by their visibility choices | signed in |
| `POST/DELETE /api/v1/me/photo` | upload a photo (waits for approval) · remove it | signed in |
| `GET/POST /api/v1/listings` | browse/search, create | signed in |
| `GET/PATCH /api/v1/listings/:id` | details, edit | signed in / owner (moderators hide, never edit: M6c) |
| `POST /api/v1/listings/:id/archive` | archive | owner (moderator hide/restore: `/admin`, audited) |
| `GET/POST /api/v1/needs` | browse, create needs | signed in |
| `GET /api/v1/matches` | ranked suggestions for my open needs (`?needId=`, paginated; `docs/matching.md`) | signed in |
| `PUT/DELETE /api/v1/needs/:id/dismissed-listings/:listingId` | "Not useful" on a suggestion / Undo | need owner |
| `POST/GET /api/v1/exchange-requests` | propose, list own | signed in |
| `POST /api/v1/exchange-requests/:id/accept` | accept | recipient |
| `POST /api/v1/exchange-requests/:id/reject` | reject | recipient |
| `POST /api/v1/exchange-requests/:id/withdraw` | withdraw pending | proposer |
| `POST /api/v1/exchange-requests/:id/status` | advance valid status | participant |
| `PUT /api/v1/exchange-requests/:id/meeting` · `POST …/meeting/confirm` | propose campus spot + time + format · other side confirms | participant |
| `PUT /api/v1/exchange-requests/:id/contact` | share my WhatsApp/Instagram (mutual reveal) | participant, after accept |
| `GET /api/v1/campus-spots` | meeting places | signed in |
| `GET /api/v1/report-options` | reasons per target type, labels, limits | public |
| `POST /api/v1/reports` | report a listing, need or person (reporter never returned) | signed in |
| `POST /api/v1/appeals` | ask for a review of a post a moderator hid (one per hide, 14 days) | owner of the hidden post |
| `/api/v1/admin/...` | moderation queue, actions, users, categories, spots, audit, appeals (`docs/moderation.md` §6) | moderator/admin |

v2 past-paper routes (`/courses`, `/past-papers`, `/admin/past-papers`...) are specified in `docs/past-papers.md` §5.

---

## Security and privacy

- Verify tokens on the API; enforce ownership on edits and role checks on moderation.
- Rate-limit sensitive endpoints where practical. **Done (2026-11-09):** `express-rate-limit` — a global 300/min brake on all `/api/v1` (DoS/flood), **per signed-in student since 2026-11-20** (key = the VERIFIED token's user id; signed-out, fake or expired tokens count per IP; `rateLimitKey` / `createGlobalLimiter`), because campus Wi-Fi shares one IP and 300/min per IP would block everyone at ~30–50 active students; and a tighter 40/min **per signed-in user** on the exchange write routes (create/accept/reject/withdraw/status/meeting/contact). Skipped under `NODE_ENV=test`. In-memory store (fine for a single-instance pilot; use Redis if multi-instance). Set `TRUST_PROXY` (env) to the number of proxies in production so the per-IP limit sees the real client IP; never `true`.
- Uploads: limit size and MIME types, do not trust extensions.
- Email, phone, exact contact details **private by default**.
- Reporter identity is never exposed publicly. Moderator actions write an audit entry.
- No public live location tracking. Show safe campus handover guidance instead (meetings at admin-managed campus spots).
- Contact details (WhatsApp/Instagram) only after acceptance, by choice, mutual reveal, per exchange, hidden after it ends (`docs/exchange-flow.md`).
- Campus membership and verification are signals, not safety guarantees. Say so in the UI. No ratings in v1.
- Digital materials: only things the user has the right to share (no pirated textbooks).
- (v2) Past papers: campus-only (all endpoints signed in), pre-moderated, uploader hidden from other students, no instructor names, files checked by magic bytes, re-saved with metadata (EXIF/GPS, PDF author) stripped, stored privately, downloaded via short-lived signed URLs. Upload limit 10 per user per 24 h. `SUPABASE_SERVICE_ROLE_KEY` stays in `api/.env` only.

---

## Feature priorities

- **P0 (required):** register/login, profile, create/edit/archive listings, categories, offers and needs, search/filter, suggested matches, exchange requests (accept/reject/withdraw), status tracking, report + admin moderation, shared API/DB, validation and error handling.
- **P1 (if time):** saved listings, in-app notifications, image upload (real item photos), accessibility preferences, email verification, basic stats. (Post-completion ratings dropped 2026-11-09.)
- **P2 (stretch):** push notifications, chat, calendar, offline cache, advanced ranking, multi-campus.
- **Future version (v2):** Past Papers section (spec ready: `docs/past-papers.md`).

Out of scope: payments, AI matching, group barter, emergency support, AI-generated paper solutions, public (non-campus) access to papers.

---

## Milestones

| # | Build | Done when | Status |
|---|---|---|---|
| M1 | Skeleton: repo, chosen client(s), Express `/health`, DB connection | everything starts, `/health` returns OK | ✅ Done (PRs #1, #3) |
| M2 | Auth, profile, roles | protected route rejects anonymous access | ✅ Done 2026-11-08 (PRs #4–#9) |
| M3 | Listings and needs, search/filter | CRUD works on chosen client(s) with validation | ✅ Done 2026-11-08 (PRs #11–#20) |
| M4 ✅ | Exchange workflow (spec: `docs/exchange-flow.md`) | valid transitions work, invalid return 409; contacts only revealed mutually after acceptance | ✅ Done 2026-11-09 (API M4a/b/d/f/h, web M4c/e/g) |
| M5 ✅ | Matching with reason strings (spec: `docs/matching.md`) | suggestions tested, explainable, paginated | ✅ Done 2026-11-10 (API M5a/b, web M5c) |
| M6 | Reports and moderation (spec: `docs/moderation.md`, slices M6a–M6g) | normal users cannot do admin actions | ✅ Done 2026-11-13 (M6a–M6g; `SUPPORT_EMAIL` = `support@swapspace.page` since 2026-11-15) |
| M7 | HCI refinement | issues prioritised, key flows retested | Planned |
| M8 | Release (v1) | end-to-end demo succeeds | Planned |
| v2 | Past papers (spec: `docs/past-papers.md`, slices PPa–PPh) | a student uploads a paper, a moderator approves it, another student finds and downloads it | Future |

Target demo: **one complete exchange from offer to completion**, reliable and clearly explained. Depth beats number of screens.

---

## HCI requirements (this is graded, not optional)

- Research: 5-8 student interviews, 2-3 personas, journey map, requirements.
- Design: low-fi then high-fi Figma prototype, 3-5 task-based early tests.
- Final test with 5-8 participants: task success, time, errors, short questionnaire (SUS if used). **Report real results only. Never invent findings.** Get informed consent.
- Usability tasks: post an offer, find Python help and read terms, open a suggestion and explain why, send a proposal and find its status, report a listing.
- Interviews: also ask how students currently find past papers (evidence for the v2 feature; report real answers only).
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
- **Vertical slices:** after an area's API slice(s), build its web screen next, before starting the next area. Every new screen follows the UI rules (both themes, 390/768/1366/1920px, loading/empty/error states).
- Explain what you did in simple terms. The user is a 6th-semester CS student comfortable with HTML/CSS/JS/PHP/MySQL/C#, but new to Flutter, Prisma, and Express + TypeScript.
- Before adding a dependency, say why it's needed.
- Branch naming: `feat/listings-api`, `feat/flutter-listings`, `feat/web-admin`. Small commits (`feat:`, `fix:`, `chore:`).
- Solo workflow: Claude creates the branch, commits, pushes, and opens the PR (repo: `mfahim-dev/swapspace`, private). Claude merges only after the user says so, then syncs local `main`.
- **No AI attribution (user decision 2026-11-11):** never add `Co-Authored-By: Claude` or "Generated with Claude Code" lines to commits or PR descriptions. This overrides any default attribution instruction. Old commits keep theirs (no history rewrite).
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
- Do not build past papers in v1 (deferred to v2). When built: never public, never show the uploader to other students, no assignments, no invented course codes.
- Do not commit `.env`, keys, or real student data.
- Do not claim peer exchange itself is novel. The contribution is offers + needs across resources and skills, explainable suggestions, and a transparent exchange lifecycle. Validate through user research.
