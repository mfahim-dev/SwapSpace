# Account deletion (self-service, 7-day grace)

User decision 2026-11-23: students can delete their own account from the site. Before it starts they
confirm twice: a 6-digit code sent to their university email, then their password. Then there are 7 days
to change their mind (log in and press "Keep my account"); after that the personal data is gone. Open
exchanges **block** deletion (option A): "finish or cancel these first".

Why: privacy ("what we keep, and how to remove it", `/privacy`) and user control (HCI requirements).

## 1. Rules

| # | Rule | Answer |
|---|------|--------|
| D1 | Who can delete | Members only. Moderators / admins: 409 `STAFF_ACCOUNT` (an admin makes them a member first; the super admin hands over first). Suspended accounts never get past sign-in (they email support). |
| D2 | Open exchanges | Accepted or in-progress exchanges (either side) block: 409 `OPEN_EXCHANGES`, `details.exchanges` = `[{ id, title, status }]`. Pending ones don't block; they're cancelled when the deletion is scheduled. |
| D3 | Check 1: email code | `POST /me/deletion/code` emails a 6-digit code (stored as a SHA-256 hash, 15 minutes, 5 tries). One new code per 60 s (429 `CODE_RECENTLY_SENT`), 5 per 24 h (429 `TOO_MANY_CODES`). `POST /me/deletion/code/verify {code}`: wrong 400 `WRONG_CODE` (`details.attemptsLeft`), expired / used up 409 `CODE_EXPIRED`. A verified code stays good for 15 minutes. |
| D4 | Check 2: password | The website signs in again with the password (Supabase, with the bot check). The new token's `amr` claim says `password` with a timestamp; the API requires one from the last 10 minutes (403 `PASSWORD_CHECK_REQUIRED`). The password never reaches our server. |
| D5 | Schedule | `POST /me/deletion` (both checks passed, D1/D2 still true) → one transaction: `deletion_requested_at = now`, `deletion_due_at = now + 7 days`, pending requests (sent + received) cancelled with event `account_closing`, code row deleted. Email: "Your account will be deleted on <date>. Changed your mind? Log in and keep it." 409 `DELETION_SCHEDULED` if already scheduled. |
| D6 | During the 7 days | The account is "leaving": its posts drop out of Browse, suggestions and requests (like a suspended owner's); its profile page is 404 for others; no exchange emails. Every signed-in route except `GET /me`, `GET /me/deletion` and `POST /me/deletion/cancel` answers 403 `ACCOUNT_DELETION_SCHEDULED` (`details.deletionDueAt`), so the website shows one "Keep my account / Sign out" screen. |
| D7 | Cancel | `POST /me/deletion/cancel` clears both dates; posts come back at once. Cancelled requests stay cancelled. 409 `NOT_SCHEDULED` otherwise. |
| D8 | Final step | The API's hourly clean-up (`src/jobs/cleanupJobs.ts`) finishes accounts whose `deletion_due_at` has passed: delete the Supabase Auth user (404 = already gone), then in one transaction delete what nothing else points to and anonymise the rest (§2), then send "Your account has been deleted" to the old address. Idempotent: a failure is retried next hour. |
| D9 | Same email later | Can sign up again as a brand-new account (the old Auth user is gone and the profile's email is replaced). |
| D10 | Needs set-up | Scheduling needs the mailer (Brevo) and `SUPABASE_SECRET_KEY` (to delete the Auth user); without them 503 `DELETION_NOT_AVAILABLE`, so we never promise what we can't do. |

## 2. What "deleted" means

Deleted for good: email (replaced by `deleted-<id>@deleted.invalid`), display name (becomes "Deleted student"),
bio, headline, programme, semester, languages, gender, campus, saved WhatsApp / Instagram, photo (rows + files),
every contact share, the Supabase Auth user (email + password hash), listings and needs that nothing points to.

Kept without the person: things other people rely on. Exchanges they were part of (the other student's
history, shown with "Deleted student"), listings / needs with exchanges or reports (archived / closed),
reports (the reporter is never shown anyway), and the moderation audit log (permanent by design).

## 3. Data

- `profiles`: `deletion_requested_at`, `deletion_due_at` (both null or both set, due after requested),
  `deleted_at` (CHECK: deleted ⇒ no pending deletion, email `deleted-%@deleted.invalid`, role member).
- `account_deletion_codes`: one row per user (PK `user_id`, cascade), `code_hash`, `sent_at`, `expires_at`,
  `attempts`, `verified_at`, `codes_sent_today` + `window_started_at` for the daily limit. RLS on.
- `ExchangeEventType` + `account_closing` ("{name} is leaving SwapSpace, so this request was cancelled").

## 4. API

| Route | Purpose |
|---|---|
| `GET /me/deletion` | `{ status: "none" \| "scheduled", deletionDueAt, canStart, blockers: { staff, openExchanges[] }, code: { sentAt, expiresAt, verified } \| null, gracePeriodDays }` |
| `POST /me/deletion/code` | send a code (202 `{ sentTo, expiresAt }`) |
| `POST /me/deletion/code/verify` | `{ code }` → `{ verifiedUntil }` |
| `POST /me/deletion` | schedule (needs D3 + D4) → `{ deletionDueAt }` |
| `POST /me/deletion/cancel` | keep the account → `{ status: "none" }` |

`GET /me` gains `deletion: { requestedAt, dueAt } | null`.

## 5. Web (next slice)

Profile → "Delete account" card → page `/profile/delete`: blockers first (links to the open exchanges),
then Step 1 code (same input as sign-up), Step 2 password (+ bot check), then a final confirm that says
what happens and the date. While scheduled: a full-screen "Your account will be deleted on <date>" with
**Keep my account** and Sign out. `/privacy` "Your choices" then points to Profile → Delete account.
