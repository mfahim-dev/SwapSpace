# Error tracking (Sentry)

**Built 2026-11-19** (branch `feat/error-tracking`), roadmap step 4. Before this, a crash on
the live site was only visible in Render's logs (API) or not at all (website: a blank page).

## 1. What is reported

- **API:** every unexpected error, the ones the central error handler answers with 500
  (`middleware/errorHandler.ts` → `reportError`), plus crashes Sentry's Node SDK catches by itself
  (unhandled rejections, uncaught exceptions), and exchange emails that fail to send
  (`notification.service.ts`, tag `where: exchange-email`). **Not** 400/401/403/404/409/413/415/429:
  those are the API working as designed.
- **Website:** a page that crashes while drawing (`layout/CrashBoundary.tsx`). Students then see
  "Something went wrong on this page" with **Reload the page** and **Go to Home**, instead of a
  blank page. (The crash screen works even when Sentry is off.)

## 2. Privacy (two layers)

1. Sentry 11's `dataCollection`: user info, cookies, headers, bodies and query strings **off**.
2. Our `scrubEvent` (`api/src/lib/errorTracking.ts`, `web/src/lib/errorTracking.ts`, tested):
   removes `user` and everything from the request except method + route; route ids become `:id`
   and query strings are dropped (search words stay private); emails, JWTs and phone numbers in
   messages and breadcrumbs become `[email]`, `[token]`, `[number]`.

No session replay, no performance tracing (`tracesSampleRate: 0`), so the free plan's 5,000
errors a month go to real problems. **Create the Sentry organisation in the EU (Frankfurt)
region**: student data then stays in the EU, like Brevo's.

## 3. Cost to students

`@sentry/node` and `@sentry/react` **11.11.0**, pinned (11.10.0 had a moderate advisory in a
dependency; 11.11.0 is the first fixed release, two weeks old). The website loads the SDK
**only when `VITE_SENTRY_DSN` is set, in production, after start-up** (`lib/sentryClient.ts`,
31 KB gzipped, two named exports so the rest of the SDK is left out). The main bundle grew by
under 1 KB. The CSP allows only `https://*.ingest.sentry.io` and `https://*.ingest.de.sentry.io`.

## 4. Setup (user)

1. sentry.io → sign up (free "Developer" plan) → **data region: EU**.
2. Create two projects: **Node.js** (`swapspace-api`) and **React** (`swapspace-web`). Copy each DSN.
3. Render → `swapspace-api` → Environment: `SENTRY_DSN` = the Node DSN. (`RENDER_GIT_COMMIT` is
   set by Render and becomes the release.)
4. Vercel → project → Settings → Environment Variables (Production): `VITE_SENTRY_DSN` = the
   React DSN. Redeploy.
5. Sentry → each project → Alerts: keep "email me on a new issue".

## 5. Later

- Source maps upload (readable stack traces for the website) needs a Sentry auth token in the
  Vercel build; not done yet.
- One end-to-end test of a full exchange in a real browser (the other half of step 4).
