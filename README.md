# SwapSpace

*Share what you know. Exchange what you need.*

A campus platform where students offer and request **resources** (books, notes, lab kits) and **skills** (tutoring, programming help), then exchange them through a tracked lifecycle. No money involved. A **Past Papers** section is designed for a future version ([spec](docs/past-papers.md)). How students connect and meet is specified in [docs/exchange-flow.md](docs/exchange-flow.md); reports and moderation in [docs/moderation.md](docs/moderation.md); profile photos and details (after M6) in [docs/profile-photo.md](docs/profile-photo.md). Coursework project (HCI + App Development), piloted on one campus (`@cuiatd.edu.pk` emails only).

| Folder | What |
|---|---|
| [`api/`](api/) | Express + TypeScript REST API, Prisma, PostgreSQL (Supabase) |
| [`web/`](web/) | React + Vite + TypeScript website |
| [`mobile/`](mobile/) | Flutter Android & iOS app (`page.swapspace.app`) |
| [`docs/`](docs/) | API contract ([`openapi.yaml`](docs/openapi.yaml)), [learning notes](docs/learning-notes.md), [past papers spec](docs/past-papers.md), HCI evidence |

**Live at [swapspace.page](https://swapspace.page):** sign up with a campus email (`@cuiatd.edu.pk`) + 6-digit verification code, log in/out, student profile with photo & study details, self-service account deletion, **listings (offers) and needs (requests)** with search and filters, **tracked exchanges** (accept/decline, campus meeting spot and PKT time, mutual contact sharing, both sides confirm, email updates), **explainable suggestions** for open needs (mutual matches marked, "Not useful" + Undo), **reports, appeals, moderation, and admin tools**, Help and Privacy pages, light/dark themes, and responsive mobile/desktop layouts. The Flutter Android & iOS client lives in [`mobile/`](mobile/).

## Run locally

**One-time setup**
1. `api/.env`: copy `api/.env.example` and fill in the Supabase database URLs and `SUPABASE_URL` (see [`api/README.md`](api/README.md)). Then `cd api && npx prisma migrate dev`.
2. `web/.env.local`: copy `web/.env.example` and fill in `VITE_SUPABASE_URL` (same as `SUPABASE_URL`) and the **publishable** key (see [`web/README.md`](web/README.md)).
3. Supabase → Authentication → URL Configuration: Site URL `http://localhost:5173`, Redirect URLs `http://localhost:5173/**`.
4. For development, add a user in Supabase → Authentication → Users (campus email, tick *Auto Confirm User*).

**Start**
```bash
# Terminal 1: API
cd api && npm install && npm run dev     # http://localhost:4000

# Terminal 2: website
cd web && npm install && npm run dev     # http://localhost:5173
```

Open http://localhost:5173 and log in. To make yourself admin (after logging in once):
```bash
cd api && npm run account:set -- --email <you>@cuiatd.edu.pk --role admin
```

## Checks

```bash
cd api && npm test && npm run typecheck                    # API tests (Vitest + Supertest)
cd web && npm test && npm run lint && npm run typecheck    # website tests (Vitest + Testing Library)
cd mobile && flutter analyze --fatal-infos && flutter test # Flutter analyzer + unit/widget tests
```
GitHub Actions runs the same checks on every pull request.
