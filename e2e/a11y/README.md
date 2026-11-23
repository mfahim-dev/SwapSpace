# Accessibility check

`screens.spec.ts` opens 22 screens students use in a real browser and checks each one with
[axe-core](https://github.com/dequelabs/axe-core) (the engine behind Chrome's and Lighthouse's
accessibility audits) against the **WCAG 2.2 A and AA** rules a program can test. Each screen is
checked in **light and dark**, at **desktop (1366px) and phone (390px)**: 88 checks.

It checks, among other things: every button, link and form field has a name; the visible label is
part of that name; text and UI contrast; ARIA roles, states and required children; headings,
landmarks and lists; duplicate ids; page language and title; zoom not blocked.

## Run it

```bash
cd e2e
npm install                # first time only
npx playwright install chromium   # first time only, if Playwright's browser isn't installed
npm run test:a11y          # ~1-2 minutes; starts its own website on port 5198
npm run report:a11y        # after a failure: what failed, where, a screenshot and a trace
```

If a different Chromium is already on the machine, point at it instead of installing one:
`CHROMIUM_PATH=/path/to/chrome npm run test:a11y`.

## No database, no keys

Unlike the end-to-end test (`../README.md`), this check needs **no `.env` files, no API and no
database**. It runs the real website (Vite) but answers every API call itself with fictional
data (`fakeApi.ts`: Sara Khan and Ali Raza, a listing, a need, a suggestion and an exchange
waiting for a meeting confirmation). A signed-in screen gets a fake Supabase session in the
browser's storage. So it is safe to run any time, also during a usability session.

If a screen calls an API route the fake doesn't know, the check fails ("API calls the fake API
does not answer"): add the route to `ROUTES` in `fakeApi.ts`, shaped like `docs/openapi.yaml`.

## What it covers, and what it doesn't

- **Screens:** landing, log in, sign up, enter your code, help; Home, Post chooser, post a listing,
  post a need, Browse (listings and needs), a listing, the report dialog, a need, your own need
  with suggestions, Request exchange, Exchanges, an exchange, Suggestions, My listings, Profile,
  a person's page. Staff screens (moderation, admin) are not in the list yet.
- **Animations are off** (reduced motion), so contrast is measured on the final colours and not
  halfway through a fade-in. With animations on, the landing's sections fade in when scrolled to:
  that start state is deliberately faint and isn't something to measure.
- **Automatic checks find only part of the problems** (axe's makers estimate about half). They
  can't tell whether a label is *meaningful*, whether the reading order makes sense, or whether
  a task is easy with a screen reader. That needs a person: see "Screen-reader check" in
  `docs/hci-evaluation.md`.

## Results

| Date | Result | Found and fixed |
|---|---|---|
| 2026-11-23 | 88 / 88 pass (after fixes) | (1) The header's account button showed the initials ("SK") but was named only "Your account" (WCAG 2.5.3 Label in Name), on every signed-in screen: the name is now "Your account, SK". (2) Landing, dark theme: the blue Skills tile's eyebrow (4.19:1) and skill chips (4.09:1) were below 4.5:1: now 4.73:1 and 4.75:1. |
