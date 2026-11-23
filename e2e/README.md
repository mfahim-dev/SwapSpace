# End-to-end test

(The **accessibility check** lives here too, but needs no database or keys: `npm run test:a11y`,
see [`a11y/README.md`](a11y/README.md).)

One test, `tests/exchange.spec.ts`, plays the M8 demo in a real browser (Chromium, through
[Playwright](https://playwright.dev)) against the real website, the real API and the real database:

1. **E2E Giver** posts a skill listing ("Free help").
2. **E2E Taker**, in a second browser, finds it with Browse search and sends a request.
3. The giver accepts, marks it as handed over and confirms it's done.
4. The taker confirms too, and both screens show **Completed** (and the exchange is under Past).

Unit tests (`api/`, `web/`) check each piece with fake data; this test checks that the pieces
work together: React → API → Postgres and back, permissions, the state machine, two different people.

## Run it

Needs `api/.env` (with `SUPABASE_SECRET_KEY`) and `web/.env.local`, like normal development.

```bash
cd e2e
npm install            # first time only
npm test               # ~2 minutes; starts its own API (port 4100) and website (port 5199)
npm run test:headed    # the same, with the browser windows visible
npm run report         # after a failure: screenshots + a step-by-step trace
```

Good moments to run it: before merging a change to the exchange flow, and the day before a
usability session or the demo.

## What it does to the database

The test uses the **live** Supabase project (there is only one), so it is careful:

- **Two fictional accounts**, `e2e-giver@example.com` and `e2e-taker@example.com` (`example.com` is
  reserved and never receives mail). They are created before the test and **deleted afterwards
  with everything they made**, pass or fail (`api/scripts/e2e-accounts.ts`). A run that crashed
  half-way is cleaned up at the start of the next one, or by hand: `npm run clean`.
- **The live API refuses them:** `example.com` is only allowed by the API this test starts
  (`ALLOWED_EMAIL_DOMAINS` in `playwright.config.ts`).
- **No emails:** the accounts have exchange emails off, and the test's API runs without Brevo.
- For about a minute the listing ("E2E … SQL practice help") is visible in the live Browse.
  Don't run it while someone is doing a usability task.
- `E2E_KEEP=1 npm test` keeps the accounts and posts for a look around (then `npm run clean`).

## Signing in

The log-in form has a CAPTCHA (Cloudflare Turnstile), which a script can't and shouldn't pass. So
the setup asks Supabase's Auth admin API for a magic link, verifies it on the server and puts the
session where supabase-js keeps it (localStorage). Each page then opens already signed in. The
welcome tour and first-time hints are marked as seen so they don't cover the buttons.
