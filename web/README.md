# SwapSpace Website

React + Vite + TypeScript. A thin client: it displays data and calls the API. All business rules live in `../api`.

## Setup

```bash
cd web
npm install
npm run dev      # http://localhost:5173
```

The API must be running too (`cd api && npm run dev`). The website calls `http://localhost:4000` by default; override it with `VITE_API_ORIGIN` in `.env.local` (see `.env.example`).

### Sign-in setup (Supabase Auth)

1. `cp .env.example .env.local` and fill in `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` (Supabase → Project Settings → API Keys). Both are public by design.
2. Supabase → Authentication → **URL Configuration**:
   - **Site URL:** `http://localhost:5173`
   - **Redirect URLs:** add `http://localhost:5173/**`
3. Supabase → Authentication → Sign In / Providers → **Email**: keep **Confirm email** on, set **Email OTP Length** to **6** (must match `SIGNUP_CODE_LENGTH` in `src/lib/signupCode.ts`) and **Email OTP Expiration** to `3600` seconds (the page says the code works for an hour).
4. Supabase → Authentication → **Emails** → Templates → **Confirm signup**: sign-up uses a **6-digit code, not a link** (university mail scanners can open one-time links before the student, and a code works when the email is read on a phone). Replace the template with:
   - Subject: `Your SwapSpace code: {{ .Token }}`
   - Body:
     ```html
     <h2>Confirm your SwapSpace account</h2>
     <p>Your code is:</p>
     <p style="font-size:28px;font-weight:700;letter-spacing:6px">{{ .Token }}</p>
     <p>Enter it on the SwapSpace page that asked for it. It works for one hour.</p>
     <p>If you didn't sign up for SwapSpace, you can ignore this email.</p>
     ```
   The template must not contain `{{ .ConfirmationURL }}` any more.
5. **Emails to students:** Supabase's built-in email sender is only for testing (it is heavily rate-limited and may only deliver to your own project team's addresses). For real users, set up custom SMTP under Authentication → Emails → SMTP settings. For development you can add users under Authentication → Users → Add user (tick auto-confirm).

Until step 1 is done, every page shows a "Sign-in isn't configured yet" notice.

`VITE_` variables are bundled into the website and visible to anyone. Never put secrets in them.

### Security and analytics (production)

**Bot check (Cloudflare Turnstile).** Sign-up, log-in and "Send a new code" pass a one-time Turnstile token to Supabase. **The order matters**: if Supabase starts demanding tokens before the site sends them, nobody can log in.

1. Cloudflare dashboard → **Turnstile** → Add widget: hostnames `swapspace.page` and `www.swapspace.page`, mode **Managed**. Copy the **site key** (public) and **secret key** (private).
2. Vercel → Project → Settings → Environment Variables: `VITE_TURNSTILE_SITE_KEY` = the site key (Production). Redeploy, then open `/login` and check that log-in still works.
3. Only then: Supabase → Authentication → **Attack Protection** → Enable CAPTCHA protection → provider **Turnstile** → paste the **secret key**.

Locally, leave `VITE_TURNSTILE_SITE_KEY` empty (no check), or use Cloudflare's test key `1x00000000000000000000AA` (always passes; it only works while Supabase's CAPTCHA setting is off).

**Analytics (Cloudflare Web Analytics).** Cookieless page views and page speed, no banner needed. Cloudflare dashboard → **Web Analytics** → Add a site → `swapspace.page` → copy the `token` from the snippet → Vercel variable `VITE_CF_ANALYTICS_TOKEN` → redeploy. Only production builds load it.

**Content-Security-Policy** (`vercel.json`) lists every place the site may load code or data from: our API, Supabase (auth + photo links), Turnstile and the analytics beacon. Adding a new outside service means adding it there, or the browser blocks it. The theme script in `index.html` is allowed by its SHA-256 hash: after editing that script, update the hash (`src/securityHeaders.test.ts` fails and prints what's wrong). Local `npm run dev` doesn't use these headers, so test a change with a production build.

**"Keep me signed in"** on the log-in page: unticked, the session is kept in `sessionStorage` (gone when the tab closes, for shared lab computers). `src/lib/authStorage.ts`.

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Dev server with instant reload |
| `npm test` | Component tests (Vitest + Testing Library) |
| `npm run lint` | Lint with oxlint |
| `npm run typecheck` | Type-check |
| `npm run build` | Production build into `dist/` |

## Pages

| URL | Page | Who |
|---|---|---|
| `/` | Landing (signed out) or your dashboard (signed in) | everyone |
| `/signup` | Create an account (campus email check, password confirm) | signed out |
| `/signup/verify` | Enter the 6-digit code from the sign-up email (paste-friendly, `one-time-code`), send a new code with a cooldown, asks for the email again after a reload; signs you in and goes to `/profile` (`/signup/check-email` redirects here) | signed out |
| `/login` | Log in, `?next=` return path; an unconfirmed account gets "Enter your code" | signed out |
| `/auth/confirmed` | Where an old confirmation link (from before the code switch) lands | everyone |
| `/profile` | Profile photo card (add / replace with crop + face guide, rules, confirmation, who sees it, waiting / approved / not approved, remove); edit name, headline, bio, campus, and study details (programme, semester, languages, gender) each with "who can see it"; registration-number suggestions; live preview of what everyone sees | signed in |
| `/people/:id` | A student's public profile, filtered by their choices (own page shows who sees each detail) | signed in |
| `/moderation/photos` | MOD-04 Photo review: Waiting / Approved, Approve in one click, Don't approve / Remove with a reason (from `/profile-options`); `?user=` from a person's report case; nobody decides about their own photo | moderator/admin |
| `/listings`, `/needs` | Browse with **Listings / Needs** tabs (search and filters carry over): search box, filters (category, type, exchange, "free at certain times" grid, sort), all in the URL; previous results stay visible while loading; Filters toggle on small screens | signed in |
| `/listings/new` | Post a listing: type cards, fields that follow the API's rules for the type, live preview | signed in (display name needed) |
| `/listings/:id` | Listing detail: terms, owner, Edit/Archive (only if the API's `viewerCan` allows), archive confirmation, safety tips | signed in |
| `/listings/:id/edit` | Edit a listing (type locked; sends only changed fields) | owner |
| `/me/listings`, `/me/needs` | My posts: **Listings / Needs** switch, then Active/Archived or Open/Closed tabs and pages, all in the URL | signed in |
| `/post` | Chooser: offer something (listing) or ask for something (need) | signed in |
| `/needs/new` | Post a need: several "kinds of offer that would help"; exchange options follow them (API rules); live preview | signed in (display name needed) |
| `/needs/:id` | Need detail: what would help, usually free, owner; Edit/Close (confirmation) when `viewerCan` allows | signed in |
| `/needs/:id/edit` | Edit a need (sends only changed fields) | owner |
| `/status` | System status (API + database) | everyone |

## Structure

```
src/
  main.tsx                mounts React and the self-hosted fonts (Geist, Bricolage Grotesque, Instrument Serif)
  App.tsx                 router: all URLs in one place
  config.ts               API + Supabase settings (public values only)
  lib/supabase.ts         the one Supabase client (session storage + token refresh)
  auth/
    AuthProvider.tsx      session (Supabase) + account (our GET /me) for the whole app
    AuthContext.ts        useAuth() and the session/account state types
    authActions.ts        sign up / log in / resend, with friendly error messages
    RequireSignedIn.tsx   guard for private pages: loading, login redirect, blocked, error
    AccountBlockedScreen  403 screens: suspended / not a campus email
    redirect.ts           safe ?next= handling (no open redirects)
    session.ts            current/refreshed access token for API calls
  api/client.ts           apiFetch(): adds the Bearer token, refreshes once on TOKEN_EXPIRED
  api/*.ts                typed calls (health, me + updateMe, authConfig, listings + cached categories/options)
  lib/format.ts           readable labels for API values (role, status, dates)
  layout/                 header, footer, page shell, split auth layout
  pages/                  one file per page (+ tests next to them)
  components/ui/          Icon, form fields (text, checkbox), SelectMenu (our own accessible dropdown), ChoiceGroup, ConfirmDialog, Pagination, empty/error states
  components/listings/    ListingCard, NeedCard, ListingForm, NeedForm, AvailabilityGrid (+ read-only view), BrowseFilters, MyPostsHeader, ListingMetaGate, display helpers
  lib/useLoader.ts        loading/ready/error for a screen, ignores stale answers, keeps previous data while reloading
  lib/browseParams.ts     browse filters <-> URL (?q=&category=&type=&mode=&availability=&sort=&page=)
  styles/tokens.css       design tokens: light + dark themes (WCAG AA-checked), fonts, spacing
  lib/theme.ts            theme switch (+ components/ThemeToggle); index.html sets it before first paint
  lib/displayEmail.ts     shows SP24-BCS-084@… in uppercase (stored lowercase by the API)
  index.css               global styles and components
  test/                   test setup, renderWithAuth(), listing fixtures and API mock
```
