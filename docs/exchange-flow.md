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
Constraints: requester ≠ owner (can't request your own listing); listing must be active; one open request per requester per listing; `return_due_at` only for lend and after `meeting_at`; CHECKs mirror the status rules.

**`campus_spots`**: `name` ("Library entrance"), `description`, `is_active`, `sort_order`. Seeded with a few real public places on campus that the user confirms (not invented).

**`contact_shares`**: one row per (exchange, user); `whatsapp_e164`, `instagram_handle`, `shared_at`. Private profile fields `whatsapp_e164` / `instagram_handle` on `profiles` only prefill.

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
| `PATCH …/:id/meeting` | propose/confirm spot, time, format | participants, while accepted |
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

## 7. Open items for the user (before M4)
1. **University email as a third contact option** next to WhatsApp and Instagram? (Verified and campus-only, so it's safe.)
2. **Campus spots list:** 5–8 real public places at COMSATS Abbottabad (e.g. library entrance, cafeteria) to seed. Not invented.
3. **Contact visibility after completion:** 7 days is the proposal; shorter or longer?
