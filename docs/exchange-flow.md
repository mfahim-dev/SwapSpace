# Exchange flow: how students connect and meet (M4 spec)

**Status:** agreed with the user on 2026-11-08, built in **M4** (exchange workflow).
Two existing rules shape everything here: contact details stay **private by default**, and there is **no live location tracking**, only safe campus handover guidance.

---

## 1. Decisions

| # | Decision | Why |
|---|---|---|
| E1 | Students connect through an **exchange request**; nothing about the other person is visible before it's accepted | Privacy by default; stops cold contact and harvesting of numbers |
| E2 | After acceptance, the meeting is planned **in the app**: a **campus spot** from an admin-managed list + date and time | Makes the safe choice the easy one; both see the same plan and status |
| E3 | Contact is shared **after acceptance, by choice**: **WhatsApp number** (most likely) or **Instagram handle** | That's what students already use. Building chat or video into SwapSpace adds little (real-time chat stays P2) |
| E4 | **Mutual reveal:** you see the other person's contact only once you've shared yours too | Fair to both sides; nobody can accept requests just to collect numbers |
| E5 | **Consent per exchange.** Saved WhatsApp/Instagram in the (private) profile only *prefills* the choice | Sharing with one person never means sharing with the next |
| E6 | Shared contacts **disappear when the exchange ends**: at once for rejected/cancelled, 7 days after completion | Contact details don't linger longer than needed |
| E7 | Skill sessions are **in person** (campus spot + time) **or "online, arranged between you"**. No Zoom/Teams links in the app | Students arrange calls on WhatsApp anyway; the app still tracks the status |
| E8 | **Our own date-time picker** (calendar grid + time choices), never the browser's native date/time inputs | Consistent design in every browser, like `SelectMenu`; accessible (WAI-ARIA date picker pattern) |
| E9 | Every step writes an `exchange_events` row; invalid steps return **409** | Visibility of status (HCI) and an audit trail; already in CLAUDE.md |
| E10 | **University email** is a third contact option (answer 2026-11-08) | Verified and campus-only; for students who won't share a number |

---

## 2. The flow

```
1. Propose        2. Accept/reject     3. Plan + share contacts      4. Meet / session     5. Confirm
Ali sends a  ──►  Sara (owner)   ──►   campus spot + date/time  ──►  in_progress     ──►  both confirm
request + note    accepts              each MAY share WhatsApp/                            → completed
                                       Instagram (mutual reveal)
   no contact details visible          ▲ only now, only to each other, only for this exchange
```

Status names (same everywhere, HCI consistency): `pending` → `accepted` → `in_progress` → `completed`; side exits `rejected`, `cancelled`; optional `disputed`.

### Physical items
1. **Request:** a short note. *Swap*: choose which of my own active listings I offer in return. *Lend*: propose a return date. *Give away*: just the note.
2. **Owner accepts** (only the owner can; only the requester can withdraw while pending).
3. **Meeting plan:** campus spot + date and time (our date-time picker). Either side can propose a change; the other confirms.
4. **Handover:** either side marks "handed over" → `in_progress`.
5. **Lend:** the return date is shown to both; later, notifications (P1) remind the borrower. The owner confirms the item came back.
6. **Completed** when both confirm (for a give-away, the receiver's confirmation is enough).

### Skills
1. **Request:** what help is needed ("joins before Thursday's quiz"). *Skill exchange*: what I'll teach in return.
2. **Accept**, then **plan the session**: *in person* (campus spot + time) or *online, arranged between you* (no link stored).
3. Session happens → `in_progress`. For a two-way skill exchange, both sessions count.
4. **Completed** when both confirm.

---

## 3. Contact sharing in detail

| Method | Validation (API) | Shown as |
|---|---|---|
| WhatsApp | Pakistani mobile number, normalised to E.164: `0312 3456789` / `+92 312 3456789` → `+923123456789` | "Message on WhatsApp" button → `https://wa.me/923123456789` |
| Instagram | Handle rules: letters, digits, `.` and `_`, 1–30 chars, leading `@` removed | Link → `https://instagram.com/<handle>` |

- Before sharing, a short notice: *"Only share with people you're comfortable meeting. You can report misuse."*
- The API returns the other person's contact **only** to the other participant of that exchange, **only** after both have shared, and **only** while the exchange is open (or within 7 days after completion). Everyone else, including the listing's viewers, gets nothing.
- Misuse (spam, harassment) can be reported against the user (M6).

---

## 4. Data model (M4)

```
profiles ──< exchange_requests >── listings
                 │  └─ offered_listing_id (swap) ──> listings
                 ├──< exchange_events      (who, from, to, when)
                 ├──< contact_shares       (exchange, user, whatsapp?, instagram?, shared_at)
                 └──> campus_spots          (meeting place; admin-managed)
```

**`exchange_requests`** (main columns): `listing_id`, `requester_id`, `owner_id` (copied from the listing at request time), `mode` (one of the listing's modes), `note`, `offered_listing_id` (swap), `return_due_at` (lend), `meeting_spot_id`, `meeting_at`, `session_format` (`in_person` / `online_arranged`), `status`, `requester_confirmed_at`, `owner_confirmed_at`, timestamps.
Constraints: requester ≠ owner (can't request your own listing); listing must be active; one open request per requester per listing; `return_due_on` (a date) only for lend and after `meeting_at`; CHECKs mirror the status rules. Timestamps `accepted_at` and `ended_at` (rejected/cancelled/completed; the 7-day contact window counts from it). Meeting columns arrive with M4d, `contact_shares` with M4f.

**`campus_spots`**: `name` ("Library entrance"), `description`, `is_active`, `sort_order`. Seeded with a few real public places on campus that the user confirms (not invented).

**`contact_shares`**: one row per (exchange, user); `whatsapp_e164`, `instagram_handle`, `share_uni_email` (the address itself comes from the profile), `shared_at`, `updated_at`. Routes: `PUT` / `DELETE …/:id/contact`. Private profile fields `whatsapp_e164` / `instagram_handle` on `profiles` only prefill.

Every status change + its `exchange_events` row (+ notification later) happens in **one transaction** (architecture rule 6).

---

## 5. API (M4)

| Route | Purpose | Access |
|---|---|---|
| `POST /api/v1/exchange-requests` | propose (note, mode, offered listing / return date) | signed in, not the owner |
| `GET /api/v1/exchange-requests?role=sent\|received&status=` | my requests (paginated) | signed in |
| `GET /api/v1/exchange-requests/:id` | one request + events + meeting plan + contacts (if revealed) | participants |
| `POST …/:id/accept` · `…/reject` | owner decides | owner |
| `POST …/:id/withdraw` | withdraw while pending | requester |
| `PUT …/:id/meeting` · `POST …/:id/meeting/confirm` | propose (or counter-propose) spot, time, format · the other side confirms | participants, while accepted |
| `PUT …/:id/contact` | share (or update) my contact for this exchange | participants, after accept |
| `POST …/:id/status` | `in_progress` (handed over / session done), confirm completion, cancel | participants (valid transitions only, else 409) |
| `GET /api/v1/campus-spots` | meeting places | signed in |

Worked example (from CLAUDE.md): Ali requests Sara's SQL help → `pending`. Ali calls `/accept` → **403**. Sara accepts → `accepted`. Sara tries to mark `completed` before `in_progress` → **409**. Ali sees Sara's WhatsApp only after he shares his own.

---

## 6. Screens (M4)
- **Listing page:** "Request exchange" button (opens a short form: mode, note, offered listing / return date).
- **Exchanges page:** *Received* / *Sent* tabs with status chips.
- **Exchange page:** status timeline (from events), meeting plan card (spot + our date-time picker), contact card (share mine, see theirs once both shared, WhatsApp button), actions allowed by the API (`viewerCan`-style), safety tips.
- Every screen: both themes, 390/768/1366/1920 px, loading/empty/error states, confirmation for irreversible actions.

---

## 7. Answers to the open items (user, 2026-11-08)
1. **University email is a third contact option** (E10), next to WhatsApp and Instagram. It's verified and campus-only. Shared per exchange like the others (mutual reveal).
2. **Campus spots: seed none for now.** M4 builds the table, `GET /campus-spots` and an admin script to add spots; the user adds the real places later. Until a spot exists, only "online, arranged between you" can be planned (the meeting card says so).
3. **Contacts stay visible 7 days after completion**, then disappear (rejected/cancelled: at once).
4. **M4 is listings only.** You request an exchange on an *offer*. Responding to a *need* ("I can help") is not in M4; M5 matching links needs to fitting listings, and a need-response flow can come after the core demo works.

---

## 8. Exact rules (M4, enforced in the API; code: `api/src/services/exchangeRules.ts`)

**Proposing** (`POST /exchange-requests`):
- The listing must be **active**, owned by an **active** (not suspended) student, and **not yours** (yours -> 409 `OWN_LISTING`; can't see it -> 404).
- `mode` must be one of the listing's modes (400).
- A **note** (10–500 chars) is always required: what you need, or what you offer.
- `swap`: `offeredListingId` **required**, one of **your own active** listings (not the requested one). `skill_exchange`: `offeredListingId` optional (a skill you'll teach), otherwise say it in the note. Other modes: not allowed.
- `lend`: `returnDueOn` **required**, a date (campus time, Asia/Karachi) from **tomorrow** to **120 days** ahead. Other modes: not allowed.
- Display name required (409 `PROFILE_INCOMPLETE`), like posting.
- **One open request per student per listing** (pending/accepted/in progress): 409 `REQUEST_ALREADY_OPEN` (a partial unique index guarantees it even under a race).
- At most **20 pending requests sent** at a time: 409 `TOO_MANY_PENDING` (cheap spam brake).

**Transitions** (anything else -> 409 `INVALID_TRANSITION`; wrong person -> 403; not a participant -> 404):

| From | Action | Who | To |
|---|---|---|---|
| pending | accept | owner | accepted |
| pending | reject | owner | rejected (terminal) |
| pending | withdraw | requester | cancelled (terminal) |
| accepted | cancel | either | cancelled (terminal) |
| accepted | mark started ("handed over" / "session happened") | either | in_progress |
| in_progress | confirm completion | each side once | stays in_progress until both confirmed -> completed (terminal) |

- **Give-away:** the receiver's (requester's) confirmation alone completes it (spec §2).
- **No cancel once in progress** (the item has changed hands). A stuck exchange is reported (M6). `disputed` is not built in M4.
- **Accept re-checks** the listing is still active and still offers the mode, and a swap's offered listing is still active (409 otherwise).
- **Archiving a listing cancels its pending requests** (with an event); accepted/in-progress exchanges carry on.
- Several students may have pending requests on one listing; the owner decides each one.
- Every change writes an `exchange_events` row in the **same transaction**, and updates repeat the expected status in the UPDATE's WHERE (two clicks: one wins, the other gets 409).
- Only the two participants can see an exchange (others, including staff, get 404 until M6 adds audited moderator access).

**Meeting plan (M4d)** (details marked *(default)* were chosen by Claude on 2026-11-08; change them freely):
- Planned only while the exchange is **accepted**. Either participant **proposes** (`PUT …/:id/meeting`); a new proposal from either side replaces the old one (a counter-proposal) and needs confirming again. The **other** participant **confirms** (`POST …/:id/meeting/confirm`); the proposer can't confirm their own plan (403).
- Confirm sends the `proposedAt` of the plan the person saw. If the plan changed since (the other side re-proposed), it's **409 `MEETING_CHANGED`**, so nobody confirms a plan they never saw.
- **In person:** an active campus spot + a start time. **Online, arranged between you:** no spot, no link; the time is optional *(default)* because students often settle it on WhatsApp.
- Times: in the future, at most **60 days** ahead *(default)*, on a **quarter hour** *(default, matches the picker)*; in-person meetings start between **08:00 and 20:45 campus time** *(default, safety: campus spots in daylight/open hours, matching the availability grid's 8–21)*. Lend: the meeting must be **before the return date**.
- Confirming a plan whose time has already passed: 409 `MEETING_IN_PAST` (propose a new time).
- A confirmed meeting is **not required** to mark the exchange started (online sessions are arranged outside the app).
- Timeline events `meeting_proposed` / `meeting_confirmed` (status unchanged).
- **Campus spots:** `GET /campus-spots` (signed in) lists active spots in display order. Managed with `npm run spots` (add / list / hide / show) until the admin screens (M6). None are seeded (answer 2).

**Contact sharing (M4f)** (details marked *(default)* chosen by Claude on 2026-11-08):
- Each participant may share **WhatsApp**, **Instagram** and/or their **university email** for this exchange (`PUT …/:id/contact`, at least one), while the exchange is **accepted or in progress** *(default: also in progress, e.g. to arrange a loan's return)*. Sending again replaces my share; `DELETE …/:id/contact` stops sharing *(default; user control)*.
- **Mutual reveal:** I see the other person's contact only when **both** have shared. Before that I only learn *that* they shared (`theirsShared`), so the screen can say "Sara shared a contact. Share yours to see it."
- **Visible** while accepted/in progress, and for **7 days after completion** (`visibleUntil`). **Cancelling deletes both shares at once** (real deletion, not just hidden). Completed exchanges' shares are deleted after the 7 days by `npm run contacts:purge` *(default; until a scheduled job exists the API already hides them)*.
- Formats: WhatsApp = Pakistani mobile (`0312 3456789`, `+92 312 3456789`, `0092…`) stored as E.164 `+923123456789`; Instagram = 1–30 letters/digits/`.`/`_`, leading `@` removed, stored lowercase, no leading/trailing or double `.`. The API returns ready-made links (`https://wa.me/923123456789`, `https://instagram.com/<handle>`, `mailto:`), so clients build no URLs.
- Saved WhatsApp/Instagram on the profile are private and **only prefill** the form (`GET/PATCH /me`); `saveToProfile: true` on a share also saves them.
- Timeline events `contact_shared` / `contact_removed` record **that** it happened, never the number or handle.
- Not visible to anyone else, including staff (a misuse report in M6 describes the problem; moderators don't browse contacts).

**Support for the exchange screens (M4h, 2026-11-09; details marked *(default)* chosen by Claude):**
- **Reasons:** cancelling an accepted exchange **requires** a reason; declining (`reject`) **may** have one (DESIGN.md §5). Reasons are fixed codes with labels, not free text *(default: nothing to moderate, nothing private)*. Decline: `not_available` "It's no longer available", `timing` "The timing doesn't work for me", `chose_another` "I've agreed with someone else", `other` "Another reason". Cancel: `cant_agree_time` "We couldn't agree a time", `not_needed` "I no longer need it", `not_available` "It's no longer available", `no_reply` "The other person stopped replying", `other` "Another reason". Stored on the timeline event, shown in History ("Reason: …").
- **Status label:** `rejected` is shown as **Declined** everywhere.
- **Next step, decided by the API** (`nextStep` on every exchange: who acts — you / them / nobody — plus a code and a label). This drives the "What's next" panel, the "Your move" line and **"Needs your action"**: pending → owner answers; accepted → plan the meeting / confirm the other side's plan / meet and mark handed over; in progress → confirm it's done (only when your confirmation is still needed); completed or ended → nobody.
- **Summary** (`GET /exchange-requests/summary`): how many exchanges need my action (total, received, sent), the 5 most recently changed ones, and counts per status for received and sent (home "Your activity", the header badge, tab counts).
- **Options** (`GET /exchange-options`, public): status labels, timeline wording, reason lists, and the limits clients show in help text (note length, loan length, meeting hours/steps, contact rules).

---

## 9. Slices

**Order changed (2026-11-08):** the user is designing the UI, so the API slices come first (M4a ✅ → M4b → M4d → M4f) and the web slices (M4c, M4e, M4g) are built once the designs are ready.

| Slice | Build |
|---|---|
| M4a | API: `exchange_requests` + `exchange_events` tables; propose, list mine (sent/received), view one |
| M4b | API: accept / reject / withdraw / cancel / started / confirm completion; archive cancels pending |
| M4c | Web: "Request exchange" form on the listing page, **Exchanges** page (Received / Sent), exchange page (timeline, actions) |
| M4d | API: `campus_spots` + admin script + `GET /campus-spots`; meeting plan (`PUT …/meeting` propose, `POST …/meeting/confirm`) |
| M4e | Web: our accessible `DateTimePicker` + meeting card |
| M4f | API: contact shares (WhatsApp / Instagram / uni email), mutual reveal, 7-day window, profile prefill |
| M4g | Web: contact card, safety notice, WhatsApp button |
