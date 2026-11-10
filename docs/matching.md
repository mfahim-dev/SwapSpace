# Matching (suggestions), M5

Suggestions answer one question for a student who posted a **need**: *which offers on campus could help, and why?* They are deterministic (the same data always gives the same result), explainable (every point has a sentence), and only ever **candidates**: nothing is sent or created for anyone.

Code: `api/src/services/matchRules.ts` (the rules, pure functions) and `api/src/services/match.service.ts` (loading and paging). Endpoint: `GET /api/v1/matches` (OpenAPI in `docs/openapi.yaml`).

## 1. Who gets suggestions for what

- Direction (v1): **my open need → other students' active listings.**
- Only the owner of a need sees its suggestions.
- "Needs you could help with" (my listing → others' needs) is **not in v1**. It's a possible later addition.

## 2. Hard rules (a listing that fails one is never suggested)

| Rule | Why |
|---|---|
| Not my own listing | You can't request your own listing (409 `OWN_LISTING`). |
| Listing is active, owner not suspended | Same as Browse. |
| Need is open | Closed needs are finished. |
| **Same category** as the need | "Require related category" (CLAUDE.md). Category is the subject, so this is the strongest relevance signal we have without text analysis. |
| At least **one exchange mode** the need accepts | "Respect exchange mode". A suggestion you couldn't accept is noise. |
| No **open request** from me on it (pending, accepted, in progress) | You've already acted on it, and Request exchange would fail with 409. |
| Not dismissed by me for this need | **M5b** ("Not useful", with Undo). |

## 3. Points (only for sorting, never shown as a number)

DESIGN.md forbids "match %" scores in the UI. The website shows the **signals** as chips and sentences. The API still returns `score` and per-signal `points`, for sorting, tests and the viva.

| Signal (`code`) | Points | Chip (`label`) | Sentence (`detail`), example |
|---|---|---|---|
| `category` | 40 | Same category | Both are in Databases |
| `type` | 20 | Type fits | You asked for skill or help, and this is skill or help |
| `mode` | 15 | Exchange mode fits | It's offered as free help, which you accept |
| `availability` | 10 | Free at the same times | You're both free Tuesday morning and Thursday evening |
| `recency` | 10 − full days since the listing was updated (min 0) | Recently updated | Updated yesterday |
| `campus` | 5 | Same campus | You're both at Dhamtour |

- `category` and `mode` are always present, because they are hard rules. They are still listed so the breakdown adds up and is honest.
- A signal that gives 0 points is left out, so there's no chip.
- `availability` is a fixed bonus: one shared slot is enough, and more slots don't add more. If either side left availability empty, there are no points; we never guess.
- `campus` uses the optional campus on each profile (`GET /campuses`, `PATCH /me {campusId}`). If either side's campus is unknown, there are no points.
- `type` can be 0 for a real candidate. Example: a need for a physical book by swap, and digital notes offered by swap. That's still useful, so it's suggested but ranked lower.
- Range: 55 (only the two hard rules) to 100.
- **Reason sentence:** `Matches your need for “<need title>”`.

**Worked example (a test in `matchRules.test.ts`):**
- Sara needs "Database tutoring": skill, skill exchange, free Tuesday morning, at Dhamtour.
- Ali offers "SQL help": skill, skill exchange or free help, free Tuesday morning, updated yesterday, at Dhamtour.
- Score: 40 + 20 + 15 + 10 + 9 + 5 = **99**.

## 4. Order and paging

Order: score (high first), then the listing's last update (newest first), then listing id, then need id. Ids make the order identical on every request, so pages never repeat or skip an item.

`?needId=` limits results to one of my needs. The errors are the same as editing that need:
- 404 if it doesn't exist (or you can't see it).
- 403 if it's someone else's.
- 409 `NEED_CLOSED` if it's closed.

Without `needId`, results cover all my open needs, and a listing appears once per need it fits.

## 5. How it runs, and the upgrade path

1. Load my open needs, and my campus.
2. **One query** for candidates. It applies every hard rule in SQL (active, owner active, not mine, categories of my needs, `exchange_modes && my modes`, no open request from me). It takes the 500 most recently updated (`MATCH_CANDIDATE_LIMIT`).
3. Score each (need, listing) pair in TypeScript with `scoreMatch`. That re-checks the hard rules per pair: a listing can be in the right category for one of my needs but not another. Then sort, and slice out the page.

At pilot size (one campus, hundreds of listings) this is milliseconds of work after the query.
- **Limit:** in a category with more than 500 active listings, older ones beyond the cap are never considered.
- **Upgrade path:** compute the score in SQL (a `CASE` per signal, `ORDER BY score LIMIT/OFFSET`), or precompute suggestions when a listing or need changes.

## 6. Slices

| Slice | Content | Status |
|---|---|---|
| M5a | Campus on profile (`campuses` table, `GET /campuses`, `PATCH /me {campusId}`), `matchRules.ts`, `GET /matches` | ✅ |
| M5b | Dismissals ("Not useful" + Undo), **mutual match** (their listing fits my need AND one of my listings fits one of their open needs; never claimed unless verified) | planned |
| M5c | Web: suggestions on my need page, `/suggestions` grouped by need, "Suggested for you" on Home (optional, quiet), "Why this?", Request exchange, Not useful + Undo; campus picker on the profile | planned |

## 7. HCI notes

- Usability task: "open a suggestion and explain why". The sentences in `detail` are written so a student can read the answer straight off the screen.
- prototype-spec SUG-01 asked whether to show a score or words only. DESIGN.md decided words only. The API keeps `score`, so a test variant is possible without API changes.
