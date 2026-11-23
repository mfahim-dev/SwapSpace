# Exchange emails

**Built 2026-11-19** (branch `feat/email-notifications`). Students only learned about a request by
opening the site; these emails close that gap.

## 1. Decisions (user, 2026-11-19)

- **Only "your move" moments**, so the emails stay worth opening.
- An **on/off switch** on the profile (on by default), saved at once.
- Sent **from the API** through **Brevo's HTTP API** (the domain already has Brevo DKIM/DMARC).
  Plain `fetch`, no new package. Off until `BREVO_API_KEY` + `EMAIL_FROM_ADDRESS` are set.

## 2. Which events send an email

| Event | To | Subject (example) | Button |
|---|---|---|---|
| `requested` | owner | New request for “Database Systems textbook” | Answer the request |
| `accepted` | requester | Sara K. accepted your request | Plan the meeting |
| `rejected` (Declined) | requester | Your request for “…” was declined (+ reason label) | See the request |
| `withdrawn` | owner | Ali R. withdrew their request | See the request |
| `cancelled` | the other side | Ali R. cancelled the exchange (+ reason label) | See the exchange |
| `confirmed` (one side done) | the other side | Confirm that “…” is done | Confirm it's done |
| `meeting_proposed` | the other side | Ali R. suggested a meeting | See the meeting |
| `listing_archived` | requester | Your request for “…” was cancelled | See the request |
| `listing_hidden` | requester | same; never names the moderator | See the request |
| `account_suspended` | the other side | Your exchange for “…” was cancelled ("no longer active", never "suspended") | See the request |
| `account_closing` | the other side | Your exchange for “…” was cancelled ("<name> is leaving SwapSpace") | See the request |

**No email:** `started`, `completed`, `meeting_confirmed`, `contact_shared`, `contact_removed`
(the site shows them). The person who acted never gets an email about their own action.

Rules: `api/src/services/notificationRules.ts` (pure, unit-tested).

## 3. How it is sent

- `notifyExchange(notices)` is called **after** the change is saved (after the transaction for
  archive / hide / suspend, whose bulk cancellations return one notice per request). It is not
  awaited: the click never waits for Brevo, and a failed email never fails or undoes the action.
- One query loads the exchange, the listing title and both people. Skipped when the recipient
  switched emails off or isn't active.
- Contents: the other student's display name, the listing title, the mode, a decline/cancel
  reason label, and a link to `/exchanges/:id`. **Never** notes, contact details or meeting
  places. Text + simple HTML (titles and names escaped), no images, no tracking pixels.
  Footer link to `/profile#notifications`.
- Failures are logged with the exchange id, never the address.
- **Not built (pilot):** an outbox table with retries; an email lost to an outage isn't resent.
  Daily digest; reminders; emails about needs or suggestions.

Privacy: Brevo (EU) processes the recipient's university email and display name to deliver the
email, as it already does for sign-up codes.

## 4. API

- `profiles.email_notifications` (boolean, default true; migration `20261119130000_email_notifications`).
- `GET /me` → `emailNotifications`; `PATCH /me { emailNotifications: true|false }`.
- Env: `BREVO_API_KEY` (secret), `EMAIL_FROM_ADDRESS` (e.g. `notifications@swapspace.page`),
  `EMAIL_FROM_NAME` (default `SwapSpace`). Links use `WEB_ORIGIN`.

## 5. Web

Profile → **Emails** card (`components/profile/EmailSettingsCard.tsx`, anchor `#notifications`):
a switch "Email me when an exchange needs me" that saves at once, with a status line.

## 6. Setup (user)

1. Brevo → **Senders, domains** → check `swapspace.page` is authenticated; add the sender
   `notifications@swapspace.page`.
2. Brevo → **SMTP & API** → **API keys** → create a key.
3. Render → `swapspace-api` → Environment: `BREVO_API_KEY` = the key,
   `EMAIL_FROM_ADDRESS` = `notifications@swapspace.page`. Save (Render redeploys).
4. Test: send a request from a second account; the first gets the email within a minute.

## Account emails (docs/account-deletion.md)

Not exchange emails, so the profile switch doesn't stop them (they're about the account itself):
the 6-digit "delete my account" code (sent and awaited by `POST /me/deletion/code`), "Your account
will be deleted on <date>" (after scheduling) and "Your account has been deleted" (after the final
step, to the old address). Rendered by `accountDeletionRules.ts`, same look as the exchange emails.

