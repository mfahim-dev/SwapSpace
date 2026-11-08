# Screen design brief (for designing v1 in Figma)

**Purpose:** everything needed to design the remaining SwapSpace screens **before** they are coded. Pair it with `docs/design-system.md` (colours, type, components as built) and the specs it cites. Written 2026-11-08, when the API was at M4d.

---

## 1. Why you can design now (even though the code is at M4)

The order of work doesn't have to be "code first, then design". Every remaining v1 feature already has an **agreed spec**, so the *content* of every screen is known: what data exists, what actions are allowed, which errors can happen. Design and API now run **in parallel**:

| Area | Spec | API | Screens |
|---|---|---|---|
| Sign up, profile, listings, needs, browse | CLAUDE.md, M2–M3 | ✅ built | ✅ built (you may redesign them) |
| Exchange: request, accept/reject, status, timeline | `exchange-flow.md` §2, §8 | ✅ built (M4a–b) | **to design** |
| Meeting plan + campus spots | `exchange-flow.md` §8 | ✅ built (M4d) | **to design** |
| Contact sharing (WhatsApp / Instagram / uni email) | `exchange-flow.md` §3 | next (M4f) | **to design** |
| Profile photo + details | `profile-photo.md` | after M4 | **to design** |
| Suggestions (matching) | CLAUDE.md "Matching" | M5 | **to design** |
| Reports + moderation | CLAUDE.md, M6 | M6 | **to design** |
| Saved listings, notifications, feedback | CLAUDE.md P1 | if time | optional |

**Rule of thumb:** design from the spec; if a design needs something the spec doesn't have (a new field, a different rule), note it and tell me. I change the API before I build that screen. Better to find it in Figma than in code.

---

## 2. A process that also gives you HCI marks

| Step | What to do | HCI evidence it produces |
|---|---|---|
| 1. Research | 5–8 short student interviews (how they borrow books / find help today; how they find past papers, for v2). Get consent. | interview notes, real quotes |
| 2. Synthesis | 2–3 personas, one journey map ("I need a calculator for tomorrow's exam") | personas, journey map |
| 3. Flows | Draw the 5 graded task flows (§3) as boxes and arrows before any screen | user flow diagrams |
| 4. Low-fi | Grey wireframes at **390 px** (phone) first, then **1366 px** (laptop) | low-fi prototype |
| 5. Early test | 3–5 students try the tasks on the low-fi prototype; note where they hesitate | early test findings (real only) |
| 6. High-fi | Apply the design system; design every **state** (§6); add 768 and 1920 px for key screens | high-fi prototype |
| 7. Final test | 5–8 participants on the **live site**: task success, time, errors, SUS | final results (real only) |

Steps 1–5 don't need any code; step 7 uses the built site. **Never invent findings**: if only 3 people tested, report 3.

---

## 3. Start with the five graded tasks

These are the usability-test tasks from CLAUDE.md. Design their full paths first; everything else supports them.

| # | Task | Screens on the path | Status |
|---|---|---|---|
| T1 | Post an offer | Post chooser → Listing form → Listing page | built (redesign optional) |
| T2 | Find Python help and read the terms | Browse (search "python", type = Skill) → Listing page (modes, availability, owner) | built |
| T3 | Open a suggestion and explain why it was suggested | Home or My needs → **Suggestions** → Listing page | **new (M5)** |
| T4 | Send a proposal and find its status | Listing page → **Request form** → **Exchanges list** → **Exchange page** | **new (M4)** |
| T5 | Report a listing | Listing page → **Report dialog** → confirmation | **new (M6)** |

Suggested design order: **T4** (the core demo: offer to completion), then **T5**, **T3**, the profile photo, the moderation queue.

---

## 4. Figma setup (once)

1. **Variables** from `design-system.md` §3: a *Light* and a *Dark* mode with the same names as the code (`color/bg`, `color/surface`, `color/primary`, …). Keeping the names means I can implement your screens without guessing.
2. **Text styles:** Geist (body/UI), Bricolage Grotesque (headings), Instrument Serif italic (accent words only), with the scale from §4.
3. **Spacing** on a 4 px grid; radius 10 / 14 / 20 / 28 px / full.
4. **Components** for what already exists (§7 of the design system): button variants, card, badge, type pill, tag, alert, text field, select menu, choice cards/chips, segmented control, tabs, dialog, avatar, empty/error states.
5. **Frames:** 390 × 844 (phone), 768 (tablet), 1366 (laptop), 1920 (large). Design 390 and 1366 first.
6. If you change a colour or font, tell me: I update `tokens.css` and re-check contrast (WCAG AA in both themes).

---

## 5. Screen-by-screen briefs (new screens)

Each brief lists **data** (what the API returns), **actions** (shown only when the API's `viewerCan` says so), and **states**. Field names are from `docs/openapi.yaml`.

### 5.1 Request exchange (M4c), opened from a listing page
- **Entry:** "Request exchange" button on someone else's active listing. (Hidden on your own listing.)
- **Fields:**
  - *How*: one choice per mode the listing offers (labels from `/listing-options`: Swap, Lend, Give away, Skill exchange, Free help).
  - *Note* (required, 10–500 characters, counter): "What do you need, or what do you offer?"
  - *Swap only:* pick **one of your own active items or notes** to offer (small listing cards). If you have none: an empty state with "Post an item first".
  - *Skill exchange:* optionally pick one of your listings to offer.
  - *Lend only:* **return date** (date picker; tomorrow to 120 days ahead).
- **Errors to design:** field errors under each field; "You already have an open request for this listing" (with a link to it); "Add a display name to your profile first"; "You have 20 requests waiting for answers".
- **Success:** go to the new exchange page with a confirmation ("Request sent to Sara").
- **Format idea:** a dialog/sheet on desktop, a full screen on phone.

### 5.2 Exchanges list (M4c)
- **Tabs:** *Received* | *Sent* (segmented control, like Browse). Optional status filter chips: Pending, Accepted, In progress, Completed, Rejected, Cancelled.
- **Each row/card:** listing title + type pill, the other person (avatar + name), mode, **status badge**, last change ("Updated 2 h ago"), and what's needed from me ("Needs your answer", "Confirm the meeting").
- **Order:** most recently changed first. Pagination.
- **States:** loading, empty per tab ("No requests yet. Browse listings to send one" / "When someone asks for your listing, it shows here"), error with Retry.
- **Header idea:** "Exchanges" link in the header, with a small count of items needing my action (later).

### 5.3 Exchange page (M4c, M4e, M4g): the most important screen
**Layout idea:** a status header, then (desktop) two columns: left = timeline + details; right = meeting card, contact card, safety tips. On phone, a single column with the action buttons in a sticky bottom bar.

**Header:** listing (title, type pill, link), the other person, mode, **big status badge**, and a one-line "what's next".

**Details by mode:** Lend: return date ("Return by Mon 1 Dec"). Swap: the offered item (small card). Give away: "Free". The note.

**What each person sees and can do** (buttons appear only when `viewerCan` allows them):

| Status | Requester (Ali) | Owner (Sara) |
|---|---|---|
| Pending | "Waiting for Sara to reply" · **Withdraw** | "Ali wants to borrow your book" · **Accept** · **Reject** |
| Accepted | "Plan the meeting" · meeting card · contact card · **Mark as handed over** · **Cancel** | same |
| In progress | "Confirm when it's done" · **Confirm completed** (after confirming: "Waiting for Sara to confirm") | same (give-away: only Ali confirms) |
| Completed | "Done 🎉" · contacts still visible for 7 days · (P1: leave feedback) | same |
| Rejected | "Sara declined this request" · Browse similar | "You declined this request" |
| Cancelled | "You withdrew this request" / "Cancelled by Sara" / "The listing was archived" | matching text |

**Irreversible actions need a confirm dialog with a specific verb:** "Yes, reject", "Yes, withdraw", "Yes, cancel exchange". Accept and Confirm completed also deserve a short confirmation.

**Timeline** (from `events`, oldest first): "Ali sent a request", "Sara accepted", "Ali proposed a meeting", "Sara confirmed the meeting", "Ali marked it as handed over", "Ali confirmed", "Completed". Each entry: icon, who, when.

**Errors to design:** "This request just changed. Reload" (someone acted at the same moment), "This listing is no longer available" (on accept).

### 5.4 Meeting card + date-time picker (M4e)
- **Choice:** *In person* (campus spot + date + time) or *Online, arranged between you* (no link is ever stored; the time is optional).
- **Campus spot:** our `SelectMenu` with name + description. **If there are no spots yet:** "No campus meeting places yet. Choose online for now."
- **DateTimePicker (our own, never the browser's):** a month calendar grid (past days and days more than 60 days ahead disabled; for a loan, days on or after the return date disabled) + time choices every 15 minutes; in person, only 08:00–20:45.
- **Card states:**
  1. No plan: "No meeting planned yet" + **Propose a meeting**
  2. I proposed: the plan + "Waiting for Sara to confirm" + **Change**
  3. They proposed: the plan + **Confirm** + **Suggest another time**
  4. Confirmed: the plan with a ✓ "Confirmed" badge + **Change** (a change needs confirming again)
  5. "The plan was changed. Check the new plan" (the plan changed while I was looking)
  6. The time has passed: "This time has passed. Propose a new one"
- Show safety guidance next to it: meet at the listed public spots, in daytime, tell a friend.

### 5.5 Contact card (M4g)
- Shown only after acceptance. Three options, each optional: **WhatsApp** (Pakistani mobile), **Instagram** handle, **university email**.
- **Before sharing,** a notice: "Only share with people you're comfortable meeting. You can report misuse." Prefilled from my profile if I saved them, but sharing is **per exchange**.
- **States:** (1) nobody shared; (2) I shared, waiting for them ("You'll see Sara's contact once she shares hers"); (3) they shared, I haven't ("Sara shared a contact. Share yours to see it"); (4) **both shared**: their contacts with a **Message on WhatsApp** button / Instagram link / email; (5) after it ends: hidden (completed: still visible for 7 days, then "Contact details are no longer shown").

### 5.6 Profile photo + details (after M4; `profile-photo.md`)
- Photo card on the profile page: rules with good/bad examples, upload, **crop with a circle face guide**, required checkbox "This is a real, recent photo of me…", visibility choice (*Everyone on campus* / *Only people I exchange with*), status (*Waiting for approval* / *Approved* / *Rejected: reason*), Remove.
- The avatar everywhere shows the photo when allowed, otherwise initials.
- Optional details: semester, programme (suggested from the registration number), gender (only me by default), each with its own visibility.

### 5.7 Suggestions (M5)
- **Where:** a "Suggested for you" section on the home page and on each of *my needs*.
- **Each suggestion:** the listing card + a **reason in words** ("Matches your need for database tutoring") + small "why" chips (same category, type fits, mode fits, free at the same times). **Never** auto-creates an exchange.
- **Two labels, visually distinct:** *Relevant suggestion* (fits my need) vs **Mutual match** (I fit theirs too, only when verified).
- **Actions:** open, request exchange, **Dismiss** ("Not useful"), maybe "Why am I seeing this?".
- **Empty state:** "Post a need to get suggestions."
- Whether a numeric score is shown is a design decision: test it (people may trust words more than numbers).

### 5.8 Report dialog (M6)
- From a listing page or a person: **Report**. Reasons (proposed, to confirm): Spam or scam · Inappropriate content · Pirated / copyrighted material · Harassment or misuse of contact details · Not a real photo · Other. Plus optional details (500 characters).
- Confirmation: "Thanks. A moderator will review it. The person won't know who reported it."
- Duplicate: "You already reported this."

### 5.9 Moderation queue (M6, moderators/admins only)
- List of open reports (target, reason, date, number of reports), filters (open / resolved).
- Report detail: the reported content, reports (reporter identity hidden from other students), actions: Dismiss · Hide listing · Suspend user (admin), each with a **required reason**; every action is logged.
- Also: pending profile photos (Approve / Reject with reason).

### 5.10 Optional (P1, if time)
Saved listings (heart on cards + a "Saved" page), in-app notifications (bell + list), feedback after completion (rating + short comment, with "ratings are signals, not guarantees").

---

## 6. States to design for every screen
Loading · Empty · Error (with Retry) · Success · **No permission** (e.g. a non-participant opens an exchange link: "not found") · **Offline/slow** · Long text (80-character titles, long names) · Both themes.

---

## 7. Exchange status vocabulary (proposed; confirm in your design)

| Status | Label | Tone | Icon idea |
|---|---|---|---|
| pending | Pending | warning (amber) | clock |
| accepted | Accepted | info (indigo) | check |
| in_progress | In progress | accent (teal) | swap |
| completed | Completed | success (green) | check-circle |
| rejected | Rejected | danger (red) | x |
| cancelled | Cancelled | neutral (grey) | ban |

Use exactly these words everywhere (cards, badges, filters, timeline): HCI consistency.

---

## 8. Handing designs to me
- Share the **Figma link** (I can read Figma files through the Figma connector) or exported frames.
- Mark which screen and breakpoint each frame is, and anything that needs a **new API field or rule**.
- I then build each screen as a "web slice" (M4c, M4e, M4g, …) with your design, both themes, the four widths, and all states.
