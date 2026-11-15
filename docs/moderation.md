# Reports and moderation, M6

Reporting lets any student say *"this listing, need or person breaks the rules"* in two taps, without the other person ever learning who reported them. Moderators review reports in a queue and act. Every staff action is written to an **audit log** that nobody can edit. Admins also manage accounts, categories and campus spots from the website instead of the command line.

Milestone "done when": **a normal student cannot perform any staff action** (each staff route has a test where a member gets 403/404), and the usability task "report a listing" works end to end.

Code (planned): `api/src/services/reportRules.ts` (pure rules: reasons, statuses, who may do what), `report.service.ts`, `moderation.service.ts`, `admin.service.ts`. Screens: SAFE-01, MOD-01, MOD-02, ADM-01–03 in `docs/prototype-spec.md` §6.9–6.10 (DESIGN.md wins on look and wording).

Defaults chosen by Claude are marked *(default)*. Items the user must confirm are in §10.

## 1. Who can do what

| Action | Member | Moderator | Admin | Super admin |
|---|---|---|---|---|
| Report a listing, need or person | ✓ | ✓ | ✓ | ✓ |
| See the moderation queue and report details | 404 | ✓ | ✓ | ✓ |
| Dismiss reports | 404 | ✓ | ✓ | ✓ |
| Hide a listing or need (and undo a hide) | 404 | ✓ | ✓ | ✓ |
| See an exchange that a report points to | 404 | ✓ (logged) | ✓ (logged) | ✓ (logged) |
| Suspend / reinstate a member or moderator | 404 | 403 | ✓ | ✓ |
| Change a member's or moderator's role (not to admin) | 404 | 403 | ✓ | ✓ |
| Make someone an admin; demote, suspend or reinstate an admin | 404 | 403 | 403 | ✓ |
| Hand the super admin role to another active admin | 404 | 403 | 403 | ✓ |
| Demote or suspend the super admin | 404 | 403 | 403 | 409 (nobody can) |
| Manage categories and campus spots | 404 | 403 | ✓ | ✓ |
| Read the full audit log | 404 | 403 | ✓ | ✓ |

**Super admin (user decision 2026-11-12):** one admin sits above the others. It's a flag on an admin account (`profiles.is_super_admin`), not a fourth role, so every "is an admin" check stays the same. **Exactly one, never zero:** the super admin can't be demoted or suspended (409 `SUPER_ADMIN_PROTECTED`), only hand the role to another active admin (`POST /admin/super-admin/transfer`, audited; they stay an admin). The database enforces it too: at most one (unique index), always an active admin (CHECK). Why: with equal admins, one misused admin account could remove all the others (least privilege, separation of duties). Setup and recovery (e.g. the account is lost): whoever has the database credentials runs `npm run account:set -- --email … --super-admin`.

- Members get **404** on staff routes, not 403: the staff area should look like it doesn't exist (same idea as private exchanges). Moderators get **403** on admin-only routes, because they know the area exists.
- Role and account status are already read from the database on every request (M2), so a demoted or suspended moderator loses access on their next click.
- **No self-judging:** staff can't act on a report about themselves or their own content (403 `OWN_CASE`). Nobody changes their own role or status (403 `OWN_ACCOUNT`). The super admin (above) means there is always someone who can manage the admins, so nobody can lock the campus out.
- **Moderators hide, they don't edit** *(default)*. Rewriting a student's words in their name is worse than hiding the post with a reason. This replaces the earlier note "moderator edit/archive in M6": archive (hide) yes, edit no.

## 2. Reporting (SAFE-01)

**What can be reported:** a listing, a need, or a person. "Report Sara" on an exchange page is a person report that also carries the exchange id, so the moderator can see what happened there.

**Reasons** (fixed codes in `reportRules.ts`, labels from the API; list from prototype-spec SAFE-01, confirmed). Each reason also says whether details are required (`detailsRequired`, only `other`), so clients mark the field without hard-coding the rule:

| Code | Label | Listing | Need | Person |
|---|---|---|---|---|
| `spam_scam` | Spam or scam | ✓ | ✓ | ✓ |
| `inappropriate` | Inappropriate or offensive | ✓ | ✓ | ✓ |
| `pirated` | Pirated or copyrighted material | ✓ | ✓ | |
| `fake_misleading` | Fake or misleading | ✓ | ✓ | ✓ |
| `harassment` | Harassment or misuse of contact details | | | ✓ |
| `money` | Asking for money | ✓ | ✓ | ✓ |
| `other` | Other | ✓ | ✓ | ✓ |

`money` is new (SwapSpace is no-money by design, so asking for payment is a clear rule break). "Not a real photo" arrives with the profile photo slice.

**Rules:**
- **Details:** optional, 10–500 characters. **Required for `other`** (otherwise the moderator has nothing to go on).
- You can only report what you can see (same visibility as `GET /listings/:id` etc.), otherwise 404.
- Not your own listing, need or profile → 409 `CANNOT_REPORT_OWN`.
- **One open report per reporter per target** (partial unique index, like exchange requests) → 409 `ALREADY_REPORTED` ("You already reported this. A moderator will look at it."). After the case is closed you can report again.
- A person report with `exchangeId`: you must be a participant of that exchange and the target the other participant, otherwise 400.
- **Limit:** 10 reports per user per 24 hours → 429 *(default)*. Stops one angry student flooding the queue.
- Listings/needs/profiles get `viewerCan.report` so the website doesn't re-implement these rules.

**Privacy:**
- The reported person is **never told** a report exists. Only a moderator's action (a hide) is visible to them.
- `reporter_id` is **never returned by any endpoint, not even to staff** *(default)*. Moderators see "Report 1, 2, 3" with reason, details and date. Abuse of reporting is visible as a pattern in the database to the admin, not to every moderator.
- The reporter sees only "Thanks for reporting. A moderator will review it." No status page in v1 *(default; no notifications yet)*.

## 3. Report statuses

```
open ──dismiss──> dismissed      (no rule broken)
  └──action────> resolved        (hidden / suspended)
```

- Two end states, no "reviewing" step *(default)*: with one or two pilot moderators, "who's looking at it" isn't a real problem, and every extra state is another thing to test. Prototype labels: Open · Resolved · Dismissed.
- Reports are reviewed **per target ("case")**, not one by one: an action closes **all open reports on that target** together, in one transaction. The queue shows one row per target with the report count.
- Every closed report points to the `moderation_actions` row that closed it (CHECK: dismissed/resolved ⇔ action id set).

## 4. Moderator and admin actions

All actions need a **reason code** and an internal **note** (10–500 characters), then a confirm in the UI. Each writes one `moderation_actions` row in the **same transaction** as the change.

| Action | Who | Effect |
|---|---|---|
| `dismiss_reports` | mod | Open reports on the target → dismissed. Nothing else changes. |
| `hide_listing` | mod | Listing → archived through the existing archive path (its pending requests are cancelled, as today). `listings.hidden_by_action_id` is set. Reports → resolved. |
| `hide_need` | mod | Need → closed, `needs.hidden_by_action_id` set. Reports → resolved. |
| `restore_listing` / `restore_need` | mod | Undo a hide (listing active / need open again), clears `hidden_by_action_id`. Only for posts hidden by staff, not ones the owner archived. |
| `suspend_account` | admin | Profile → suspended (existing behaviour: 403 on every request, posts vanish from Browse and suggestions). Reports → resolved. |
| `reinstate_account` | admin | Profile → active. |
| `change_role` | admin | member / moderator / admin. Last-admin rule (§1). |
| `view_exchange` | mod | Logged the first time a staff member opens an exchange linked to a report. |
| `category_*`, `spot_*` | admin | add / edit / hide / show. Never delete (existing rule). |

**What the owner sees after a hide:** on their own listing/need page, "Hidden by a moderator: *Spam or scam*", the reason **label only**, never the internal note (the note might hint at who reported). Others get 404, as for any archived listing.

**Suspension and open exchanges** (confirmed by the user): the suspended person's **pending** requests (sent and received) are cancelled, so nobody waits for an answer that can't come. **Accepted / in-progress** exchanges are left alone, and the other side can cancel them as usual (they see the cancel reason list).
- *Built in M6c as a timeline event, not a cancel reason (default):* the cancelled requests get the new event type `account_suspended` ("{name}'s account was suspended, so this request was cancelled"), and a moderator's hide gets `listing_hidden` ("A moderator hid this listing, …"), like the owner's `listing_archived`. A cancel *reason* would have let students choose "account suspended" themselves on the cancel endpoint, and the timeline would have said "Ali cancelled the exchange". The event's actor is the post's owner / the suspended person, never the staff member (staff identity stays in the audit log).

**Built in M6c (defaults):**
- **Reasons:** hide and suspend name the *rule broken* (a report reason; for a hide it must fit the target type, because the owner sees its label). Dismiss has its own list: No rule was broken · Not enough information to act · Already removed by its owner · Another reason. Restore: Hidden by mistake · New information came to light · Another reason. All in `moderationRules.ts`, sent by `/report-options` (`moderation`).
- **Hiding a post its owner already archived** → 409 `TARGET_ALREADY_HIDDEN` ("dismiss as *Already removed by its owner*, or suspend"). Otherwise a later Restore would publish something the owner chose to take down.
- **Order in the transaction:** audit row → close every open report on the case (none left → 409 `REPORT_CLOSED`, everything rolls back; this is also what stops two moderators acting at once) → the guarded change (`WHERE status = 'active'` etc.).
- **Insert-only for real:** a trigger refuses UPDATE, DELETE and TRUNCATE on `moderation_actions`. Corrections are new rows (e.g. `restore_listing`). Consequence: never test against the real database outside a rolled-back transaction.
- **Own cases** are left out of a staff member's queue, and opening one gives 403 `OWN_CASE` (the report details might point at the reporter).
- **Owner's notice:** `GET /listings/:id` and `GET /needs/:id` carry `moderation { hiddenReasonLabel, hiddenAt }` for the owner and staff (null when not hidden). The label only, never the note.

**Built in M6e (defaults):**
- **Accounts:** `PATCH /admin/users/:id` takes ONE change (role or status), each with its own reason list: suspend → the rule broken (a report reason), reinstate → Suspended by mistake · Appeal accepted · Suspension served · Another reason, role → Appointed for the pilot · Stepped down · Access removed · Another reason. Reason + note required.
- **Self and super admin:** your own account → 403 `OWN_ACCOUNT`. Touching an admin (or making one) without being the super admin → 403 `SUPER_ADMIN_ONLY`; the actor's row is read `FOR SHARE`, so a handover can't slip in between check and change. The super admin → 409 `SUPER_ADMIN_PROTECTED`. (This replaced an earlier "last admin" count: only the super admin can remove admins and nobody can remove the super admin, so there's always one.) The `account:set` command shares the function (`changeAccountById`), so the protection applies there too; it writes no audit row (whoever runs it has full database access).
- **Handover:** `POST /admin/super-admin/transfer { userId, reason, note }`, reasons Leaving the university · Planned handover · Another reason. Both rows locked `FOR UPDATE`; the old flag is cleared before the new one is set (the unique index allows one at a time).
- **Suspending from the accounts page** has the same effect as from a case: pending requests (sent and received) are cancelled with `account_suspended` events.
- **Categories and spots:** config changes have no rule to cite, so their audit rows have no reason and an optional note (CHECK). One PATCH that edits and hides writes two rows (`category_edit` with before/after values, `category_hide`). Slugs never change; names are unique ignoring case (409 `CATEGORY_EXISTS` / `SPOT_EXISTS`). The admin lists show how many posts / meetings use each, which is why they can only be hidden.
- **Audit log:** `GET /admin/audit?action=&page=`, newest first, with a readable name for each target.

**Staff and exchanges:** staff still get 404 on `/exchange-requests/:id` in general. A report's detail includes the linked exchange (status, listing, timeline, request note) **but never contact details**. The first view is logged as `view_exchange`.

## 4a. Appeals ("I think this is a mistake")

Two cases, because they need different doors:

**A hidden post → in-app appeal** (tracked, fair, no email needed):
- On the owner's page, under "Hidden by a moderator: <reason>", an **Ask for a review** button opens a short form (message 10–500 characters).
- **One appeal per hide** (unique on the action id) → 409 `ALREADY_APPEALED`. Only within **14 days** of the hide *(default)*.
- It appears in a new **Appeals** tab of `/moderation`. **A different staff member** than the one who hid it must decide (403 `OWN_DECISION`), unless only one staff member exists, then an **admin** decides *(default)*. Fairness rule: nobody reviews their own decision.
- Outcomes: **Overturned** (the post is restored through `restore_listing` / `restore_need`) or **Upheld** (with a reason the owner sees). Both write a `moderation_actions` row. The owner sees the result on the same page.
- Statuses: `pending → upheld | overturned`. An appeal can't be appealed.

**A suspended account → email.** A suspended student gets 403 on every request, so they can't use an in-app form. The message they see becomes: "Your account is suspended. If you think this is a mistake, email <support email>." The address is **config, not code**: env `SUPPORT_EMAIL` in `api/.env`, served by the public `GET /auth/config` so the website can show it before sign-in works. Email is answered by hand by the admin, who reinstates with `reinstate_account` (audited). The app does not send emails (custom SMTP comes before M7).

**Data:** table `appeals`: `id`, `action_id` → moderation_actions (**unique**), `appellant_id` → profiles, `message` varchar(500), `status` (`pending` | `upheld` | `overturned`), `decided_by_action_id` → moderation_actions, `created_at`, `decided_at`. CHECKs: decided ⇔ `decided_at` + `decided_by_action_id` set. RLS on.

**API:** `POST /appeals { actionId, message }` (the hidden post's owner only, otherwise 404); the owner's listing/need view gets `moderation { hiddenReasonLabel, hiddenAt, appeal: { status, decidedReasonLabel } | null }` and `viewerCan.appeal`; `GET /admin/appeals?status=` and `POST /admin/appeals/:id/decide { outcome: upheld|overturned, reason, note }` (staff).

**Built in M6g, API (defaults):**
- **Table `appeals`** (migration `20261112181334_add_appeals`): as above plus `decided_by_action_id` unique; CHECKs: pending ⇔ `decided_at` and `decided_by_action_id` both null, message at least 10 non-blank characters; RLS on. The new audit action `uphold_appeal` joins the action CHECK. Everything tried on the real database in a rolled-back transaction.
- **`POST /appeals { actionId, message }`** → 201 `{ id }`. `actionId` is the hide's audit id, sent to the owner as `moderation.actionId`. 404 unless the action is a `hide_listing` / `hide_need` of one of YOUR posts; 409 `ALREADY_APPEALED` (also the race, via the unique index), 409 `NOT_HIDDEN` (restored meanwhile), 409 `APPEAL_WINDOW_CLOSED` (14 days, `appealRules.ts`).
- **Owner's view:** `moderation { actionId, hiddenReasonLabel, hiddenAt, appealableUntil, appeal: { status, statusLabel, message, createdAt, decidedAt, decidedReasonLabel } | null }` and `viewerCan.appeal` (owner only, no appeal yet, inside the window; only on `GET /listings/:id` and `/needs/:id`). Reason label only, never the staff note.
- **`GET /admin/appeals?status=pending|decided&page=`** (staff): your own appeals are left out; pending waiting longest first, decided newest first. Each row has the hide's reason label, **internal note** and who hid it, a `reportId` to open the case, `viewerCan.decide` and `decideBlockedReason` (`own_post` / `own_decision`) for the screen's sentence.
- **`POST /admin/appeals/:id/decide { outcome, reason, note }`**: one transaction: audit row → appeal (guarded `WHERE status = 'pending'`, two staff at once: one gets 409 `APPEAL_DECIDED`) → for *overturned*, the post comes back (guarded on `hidden_by_action_id`, else 409 `NOT_HIDDEN`). **Overturned** writes `restore_listing` / `restore_need` (reasons: the restore list); **upheld** writes `uphold_appeal` (reasons: The rule was broken · Nothing new in your message · Another reason, `UPHOLD_REASONS`). 403 `OWN_DECISION` for the staff member who hid it, 403 `OWN_CASE` for the post's owner; **exception:** the only active staff member, if an admin, may decide their own hide.
- **A restore from the case page** also closes a pending appeal of that hide (overturned, the restore row is its decision), so no appeal is left hanging.
- **`/report-options` `moderation.appeals`:** limits, status labels, `overturnReasons`, `upholdReasons`.
- **Suspended accounts:** env `SUPPORT_EMAIL` (optional, empty = unset). `GET /auth/config` returns `supportEmail` (null when unset) and the 403 `ACCOUNT_SUSPENDED` message says "…email <address>." when it is set.
- Tests: API 668 (service, rules, routes, permission matrix).

## 5. Data model

**`reports`**
- `id` uuid, `reporter_id` → profiles, `target_type` (`listing` | `need` | `user`)
- `listing_id` / `need_id` / `user_id`: nullable FKs; **CHECK exactly one is set and it matches `target_type`** (real foreign keys instead of a loose `target_id`, so a report can never point at nothing)
- `exchange_id` nullable FK (only with `target_type = 'user'`, CHECK)
- `reason` (CHECK in the code list), `details` varchar(500) (CHECK: required when `reason = 'other'`)
- `status` (`open` | `dismissed` | `resolved`), `closed_by_action_id` → moderation_actions, `created_at`, `closed_at`
- CHECKs: closed ⇔ `closed_at` and `closed_by_action_id` set; reporter ≠ reported user
- **Partial unique index:** one `open` report per reporter per target
- Index `(status, created_at)` for the queue
- *Built in M6a (migration `20261111190050_add_reports`):* everything above **except** `closed_at`, `closed_by_action_id` and the "closed ⇔ both set" CHECK. Those need `moderation_actions`, so they arrive with it in M6c (nothing can close a report before then). Also added: a CHECK that each reason fits its target type (mirrors `REPORT_REASONS[...].targets`). All CHECKs and the partial indexes were tried once against the real database in a rolled-back transaction.
- *Person reports without `exchangeId`:* the person must exist (404 otherwise). The website only offers "Report <name>" on the exchange page, which always sends the exchange id.

**`moderation_actions`** (insert-only audit log, generic so profile photos and v2 past papers reuse it)
- `id`, `actor_id` → profiles, `action` (CHECK in the list), `target_type` (`listing` | `need` | `user` | `exchange` | `category` | `campus_spot`; later `photo`, `past_paper`), `target_id` uuid (no FK, so one table serves every type; nothing it points to is ever deleted)
- `reason` (code, nullable for admin config actions), `note` varchar(500), `details` jsonb (before/after values, e.g. `{ "role": ["member", "moderator"] }`), `created_at`
- Index `(target_type, target_id, created_at)` for "History on this target"

**Changed:** `listings.hidden_by_action_id`, `needs.hidden_by_action_id` (nullable FK; CHECK only on archived / closed posts); `reports.closed_at` + `closed_by_action_id` (CHECK: open ⇔ both null); `ExchangeEventType` gets `listing_hidden` and `account_suspended` (instead of a cancel reason, see §4). Migration `20261111193153_add_moderation_actions` (M6c), CHECKs and trigger tried once against the real database in a rolled-back transaction.

Both new tables: `ENABLE ROW LEVEL SECURITY` (no policies). Migration names must sort after `20261110170859_add_match_dismissals`.

## 6. API

| Route | Who | Notes |
|---|---|---|
| `GET /report-options` | public | reasons per target type, labels, statuses, action labels, limits |
| `POST /reports` | signed in | `{ targetType, targetId, reason, details?, exchangeId? }` → 201 `{ id }` |
| `GET /admin/reports` | staff | one row per target: target summary, open report count, reasons with counts, first/last reported; `?status=open|dismissed|resolved&targetType=&page=` |
| `GET /admin/reports/:id` | staff | the case of that report: target preview, all its reports (no reporter), linked exchange (§4), history from `moderation_actions` |
| `POST /admin/reports/:id/resolve` | staff | `{ action: dismiss_reports \| hide_target \| suspend_owner, reason, note }`; one function driven by a table in `reportRules.ts`, like exchange actions; already-closed case → 409 `REPORT_CLOSED` |
| `POST /admin/listings/:id/restore` · `/admin/needs/:id/restore` | staff | undo a hide |
| `GET /admin/users?q=&page=` · `PATCH /admin/users/:id` | admin | search by email or name; `{ role?, accountStatus?, reason, note }`; reuses `setAccountByEmail`'s logic (moved to an id-based function the script also uses) |
| `GET/POST /admin/categories` · `PATCH /admin/categories/:id` | admin | add / edit / `isActive`; reuses `category.service` |
| `GET/POST /admin/campus-spots` · `PATCH /admin/campus-spots/:id` | admin | reuses `campusSpot.service` (`addSpot`, `setSpotActive`) |
| `GET /admin/audit?page=` | admin | the whole log, newest first |

- All `/admin/*` routes sit behind one router-level guard: not staff → 404; admin-only routes add `requireRole("admin")` → 403 for moderators.
- Report and resolve routes join the existing **per-user write rate limit**.
- These replace the CLAUDE.md placeholder `GET/PATCH /admin/reports[/:id]`; CLAUDE.md and `openapi.yaml` get updated with the code.
- Hiding a listing whose pending request is accepted *at the same moment* is the same race as owner-archive vs accept, already handled by locking the listing row in one transaction (M4b).

## 7. Website

- **SAFE-01 Report dialog** (native `<dialog>`, like archive): on the listing page, need page and exchange page ("Report Sara"). Radio reasons from `/report-options`, details box (required note appears for Other), the line "Moderators review every report. The person won't know who reported them.", **Send report** · Cancel. Success: status line "Thanks for reporting. A moderator will review it." 409 → "You already reported this."
- **Safety:** add a "How to report" section to the existing `/help` page (instead of a new `/safety` page) *(default)*.
- **MOD-03 `/moderation/appeals`** (M6g): Reports · Appeals tabs; appeal cards with the hide, the owner's message, Restore / Keep it hidden (DESIGN.md §11).
- **MOD-01 `/moderation`:** staff-only link in the account menu. Reports list (Open / Dismissed / Resolved tabs, type filter, pagination in the URL). Empty: "No open reports." (Photos tab comes with the photo slice.)
- **MOD-02 `/moderation/reports/:id`:** target preview card, "Report 1, 2, 3", linked exchange, history, actions with reason + note + confirm, then "Action recorded" with the audit line.
- **ADM-01–03 `/admin/users`, `/admin/categories`, `/admin/spots`:** tables with search, add/edit forms, hide/show and suspend with confirm.
- Owner's listing/need page: "Hidden by a moderator: <reason>" notice.
- Both themes, 360/768/1366/1920, loading/empty/error states, as always.

## 8. Tests that prove "done"

- **Permission matrix:** every `/admin/*` route × member (404), moderator (✓ or 403), admin (✓), suspended staff (403).
- Report rules: own content, duplicates (incl. the race → P2002 → 409), visibility, `other` needs details, exchange context, rate limit.
- Resolve: closes all open reports of the case in one transaction; audit row written; hide cancels pending requests; owner sees reason label but no note; reporter never in any response (a test scans the JSON).
- Self-judging, self-demotion, last admin.
- CHECK constraints tried against the real database once (as in earlier milestones).

## 9. Slices (vertical: API, then its screen)

| Slice | Content | Status |
|---|---|---|
| M6a | API: `reports` table, `reportRules.ts`, `POST /reports`, `GET /report-options`, `viewerCan.report` | ✅ 2026-11-12 |
| M6b | Web: Report dialog on listing / need / exchange pages, "How to report" on `/help` | ✅ 2026-11-12 |
| M6c | API: `moderation_actions`, `hidden_by_action_id`, queue + case detail + resolve + restore, linked exchange view, `account_suspended` / `listing_hidden` events | ✅ 2026-11-12 |
| M6d | Web: `/moderation` queue + case page, "Hidden by a moderator" notice | ✅ 2026-11-12 |
| M6e | API: admin users / categories / spots / audit; scripts reuse the same functions | ✅ 2026-11-12 |
| M6f | Web: `/admin/users`, `/admin/categories`, `/admin/spots` (+ `/admin/audit`) | ✅ 2026-11-12 |
| M6g | API + web: appeals (§4a): `appeals` table, Ask for a review form, Appeals tab, `SUPPORT_EMAIL` on the suspended message | API ✅ 2026-11-12 (branch `feat/appeals-api`), web ✅ 2026-11-12 (branch `feat/web-appeals`) |

Then: profile photo slice (its approval queue becomes the Photos tab of `/moderation`).

## 10. Decisions

Confirmed by the user (2026-11-11):
1. **Report reasons** as in §2, including `money`.
2. **Moderators hide, they don't edit** (§1).
3. **Suspension** cancels the person's pending requests only; accepted / in-progress ones stay (§4).
4. **Reporter identity hidden from everyone in the app**, moderators included (§2).

Still open:
5. **Appeals** (2026-11-11, user asked for a proper process): in-app appeal for hidden posts, decided by a different staff member; email for suspended accounts (§4a). The user picks the support address (`SUPPORT_EMAIL`). **Set to `support@swapspace.page` on 2026-11-15** (the placeholder `support@example.com` was used from 2026-11-13 until then).
6. **Pilot moderators:** chosen by the user later and set with `npm run account:set` (no real names in the repo).

## 11. HCI notes

- Usability task "report a listing": two taps (Report → reason → Send), with the reassurance line visible *before* sending.
- **Trust** and **privacy by default**: reporter hidden, internal notes private, owner told why something was hidden.
- **Error prevention:** every staff action needs a reason and a confirm; nothing is deleted, every hide can be undone, and the audit log shows who did what.
