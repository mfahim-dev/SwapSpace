# SwapSpace — HCI design evaluation

**What this is:** a mapping of each core HCI principle to concrete evidence in the SwapSpace
product, plus honest gaps. It is a **heuristic (expert) evaluation and design rationale**, not
usability-test data. The real usability test with 5–8 participants (milestone **M7**) is separate,
and that report uses **real results only** — never invent findings.

**How to use it in the report:** cite the "In SwapSpace" rows as design evidence (with a
screenshot), state the gaps honestly as "known limitations / future work", and let the M7 test
confirm or challenge them.

Date: 2026-11-23 (first version 2026-11-09; automated accessibility check added 2026-11-23). Scope: v1 as built and live at swapspace.page —
auth with a 6-digit sign-up code, profile + photo, listings and needs, browse/search, the exchange
flow, suggestions (matching), reports + moderation + appeals, exchange emails, design v3 and the
phone layout. Refers to `DESIGN.md` v3 (the UI source of truth; its §8 has a shorter coverage
map), `docs/exchange-flow.md`, `docs/matching.md` and `docs/moderation.md`.

**Where the design came from:** the v3 look came from the developer's own design review on
2026-11-15, not from user testing. Say so in the report.

---

## Nielsen's 10 usability heuristics

### 1. Visibility of system status
*Always tell the user what's happening.*

**In SwapSpace:**
- Every exchange shows a **status badge** (Pending / Accepted / In progress / Completed /
  Declined / Cancelled), always **icon + word**, one fixed style per status, the same in lists,
  the exchange page and History. The words come from the API, not the client.
- A **4-step stepper** (Pending → Accepted → In progress → Completed) shows how far an exchange
  has got; a declined or cancelled exchange shows the step it reached and an ✕ end step.
- **"What's next"** tells each person whose move it is and what to do ("Your move" / "Their
  move"). It is computed once on the server (`nextStep`), so the header count, Home's "Needs your
  action", the Exchanges list and the exchange page can never disagree.
- The header's **Exchanges link carries a count** of exchanges waiting for you; Home opens with
  **"Needs your action"** and overview tiles (Your move / Waiting on others / Your posts).
- After every action on an exchange a **status line** says what happened and what comes next, in
  the API's words (`role="status"`), with a short stepper cue (off under reduced motion).
- **Emails for "your move" moments** (new request, accepted / declined / withdrawn / cancelled,
  meeting proposed, other side confirmed the handover), with an on/off switch on the profile, so
  students learn about a request without opening the site.
- **Loading states** everywhere: text with spinners, busy buttons (`aria-busy`), and lists that
  stay visible and dim while refreshing instead of flashing empty. Browse has a live result count.

**Gap:** no in-app notification centre or push notifications (P1/P2). Emails cover the moments
that need action; M7 should check whether students notice them (university mail filters, spam).

### 2. Match between the system and the real world
*Use the user's language and metaphors, not developer terms.*

**In SwapSpace:**
- Plain, student words: **Swap, Lend, Give away, Skill exchange, Free help**; types **Physical
  item · Digital notes · Skill or help**; "Return it by"; "Post"; "Request exchange"; "My posts".
- Friendlier wording over system terms: a rejected request is labelled **"Declined"**.
- Campus vocabulary: meeting places are **named campus spots** at the student's own campus
  (Dhamtour / Main campus), never coordinates; emails are shown with the **registration number**
  uppercased, the way students write it.
- Dates read the way people say them ("Wed 18 Nov", 24h "10:00"), in **campus time**.
- Icons always sit next to text (never icon-only for meaning).

**Gap:** a few domain terms ("exchange", "listing" vs "need", "suggestion") are our vocabulary;
M7 should check students read them the way we intend.

### 3. User control and freedom
*People make mistakes — give them an exit.*

**In SwapSpace:**
- **Withdraw** a request you sent; **Decline** a received one; **Cancel** an accepted exchange;
  **Edit / Archive** your own listings; **Close** your own needs; **Stop sharing** a contact.
- **"Not useful" on a suggestion has a real Undo:** the card disappears, a status line offers Undo
  and focus moves to it.
- Owners of a post a moderator hid can **ask for a review** (appeal) within 14 days.
- Every dialog has a **Cancel**; detail pages have a **Back** link that remembers where you came
  from ("Back to results" keeps your search and filters; also back to suggestions or Home).
- Menus, dialogs and the date picker close on **Esc** and return focus; the welcome tour can be
  skipped at any step and replayed from the account menu.
- **Archive, not delete:** anything with exchange history is archived so records survive.

**Gap:** archive, cancel and decline are **confirm-then-permanent**, not undoable (Undo exists only
for "Not useful"). The confirmation dialogs mitigate this; a timed Undo would be stronger. Future
work.

### 4. Consistency and standards
*Similar things look and behave the same, in-app and with platform conventions.*

**In SwapSpace:**
- One set of **design tokens** (colour, type, spacing, radius, shadow, motion) and **shared
  components** (pill buttons, chips, `Segmented`, `SelectMenu`, cards, `FormDialog`, the date
  picker), so a primary action looks and sits the same on every screen.
- **Colour has one meaning each:** blue = offers and every action, coral = needs only, amber =
  pending / warning, crimson = danger (so "Declined" never reads as the coral Need label).
- **Tags never look like chips:** tags are small and never clickable; chips are 44px with a
  strong border and always clickable.
- **Labels, limits, reasons and buttons come from the API** (one source, plus `viewerCan` for
  what each person may do), so "Declined" and "at least 10 characters" are identical everywhere.
- Moderation and admin screens reuse the same list toolbar, row and card heading as the exchange
  path.
- Standard patterns: `aria-current` on the current page, native `<dialog>` for dialogs, a
  WAI-ARIA combobox for our dropdown, a WAI-ARIA menu button for the account menu.
- **Light and dark themes** are first-class on every screen and measured in both.

### 5. Error prevention
*Prevent errors before they happen.*

**In SwapSpace:**
- **Profile check before forms:** if the display name or campus is missing, posting and requesting
  show "Add … first" (`ProfileSetupCard`) instead of failing after the user typed everything.
- **Inline validation** with a character **counter** on notes, descriptions and report details;
  limits come from the API.
- Submit buttons go busy while saving (no double-send); a duplicate request or report is also
  blocked server-side and explained.
- **Irreversible actions ask first** (Archive, Cancel, Decline, Close, Stop sharing, every
  moderation action), and the confirm dialogs say the consequences in plain words.
- Our **date picker** only offers valid days (min/max, before a loan's return date); the time list
  only offers campus hours on the quarter hour — you *can't pick* an invalid time.
- The **state machine is enforced on the server**: an invalid transition returns 409, so the UI
  can't drive an exchange into an impossible state, even with two people acting at once.
- Cancelling **requires a reason** (from a list), so the other person always gets an explanation.

### 6. Recognition over recall
*Don't make people remember — show the options.*

**In SwapSpace:**
- **Pickers and chips instead of blank boxes:** the category menu shows each category's
  description; availability is chosen with chips (Weekdays / Weekends × Morning / Afternoon /
  Evening, or "Flexible, any time"); the allowed exchange modes are shown per listing type.
- The request form shows the listing you're asking for beside the form.
- Saved contact details **prefill** the share form; the registration number suggests a semester.
- Filters, tabs and pages live in the **URL** and are visible on screen.
- Every suggestion says **why** it appears ("Matches your need for …", plus "Why this
  suggestion?").

### 7. Flexibility and efficiency of use
*Serve beginners and experts.*

**In SwapSpace:**
- Beginners use buttons and menus; **keyboard users** get full arrow-key navigation in the date
  picker, the dropdown, the account menu and the tour (↑↓ / ←→, Home/End, Esc, Enter).
- **`/` jumps to search** on Browse, with an off switch in the account menu (WCAG 2.1.4).
- **Shareable state:** browse filters, tabs and pages are in the URL, so a filtered view can be
  bookmarked or sent to a friend.
- **Phones:** under 768px the main links move to a bottom tab bar, within thumb reach.

**Gap:** no bulk actions, saved listings or recent searches yet. Fine at one-campus scale; future
work.

### 8. Aesthetic and minimalist design
*Every extra element competes with the important ones.*

**In SwapSpace:**
- A neutral white / near-black canvas; **colour appears only where it means something** (blue
  action or offer, coral need, amber pending). No gradient text, stock photos, illustrations,
  emoji, ratings or "match %" scores.
- Cards are flat at rest and only lift on hover; shadows only on things that float (menus,
  dialogs).
- **One primary button per region.** Home leads with "Needs your action"; suggestions are
  visually quieter and labelled **Optional**.
- Motion budget: the landing page may animate; the app stays calm (hover lift, press, menus,
  dialogs), and everything is off under reduced motion.
- Phones get compact cards (no description, small art tile) so a list fits more than two items.

### 9. Help users recognise, diagnose and recover from errors
*Say what happened and what to do, in plain language.*

**In SwapSpace:**
- Field-specific messages from the API shown under the field ("Add a short note (at least 10
  characters)", "Enter a Pakistani mobile number like 0312 3456789") — never "Invalid input".
- A 409 on an exchange **re-reads it and shows its current state**, so "someone already
  accepted" never leaves a stale screen; failed dialogs keep what the user typed ("Nothing was
  changed").
- Recovery is offered in context: an old browse link with invalid filters offers **Clear search and filters**; a
  missing listing shows **Browse listings**; a failed load shows **Try again**; a suspended
  account shows the **support email** to write to.
- A crash shows a **crash screen** with a way back instead of a blank page (and is reported to
  error tracking without personal data).

### 10. Help and documentation
*Ideally unneeded; when needed, task-focused.*

**In SwapSpace:**
- **`/help` "How an exchange works"**: the steps (with the real stepper and badges), when contact
  details are shared, meeting safely, changing your mind, and how to report. Linked from the
  footer, the Request page and the What's next card.
- **First-time hints** on the Request and Exchange pages (once per browser).
- A **6-step welcome tour** after the first sign-in (skippable, replayable from the account menu).
- **Empty states** that say what will appear and how ("When someone requests one of your
  listings, it shows up here"); inline hints above fields; a safe-handover line on the meeting
  card.

**Gap:** tours are often skipped. M7 should note whether participants who skip it still complete
the tasks (they should: the tour repeats what's on the screens).

---

## Supporting laws and principles

| Principle | In SwapSpace | Gap / note |
|---|---|---|
| **Fitts's Law** (bigger, closer targets) | Minimum **44px** targets (chips, small buttons, icon buttons), default buttons 48px; on phones the main links sit in a **bottom tab bar** within thumb reach; the primary action is the largest, highest-contrast control in its region. | — |
| **Hick's Law** (fewer choices = faster) | Main nav is **4 items** (Home / Browse / Exchanges / My posts) plus **Post**; everything else is in the account menu; posting starts with a **two-way** chooser (offer or ask). | — |
| **Miller's Law** (~7±2 in memory) | Phone numbers shown **chunked** ("+92 312 3456789"); forms grouped into sections; availability reduced from 21 time slots to **7 chips**. | — |
| **Visual hierarchy** | Large, tight **Geist** page titles (36–52px) set the top; the **primary pill button is the highest-contrast** element; "Your move" uses the selected style; status badges carry icon + word. | — |
| **Accessibility** (WCAG 2.2 AA) | Contrast **measured in both themes** (DESIGN.md §2.2); colour never the only cue; 3px focus ring with 3px offset; full keyboard support; semantic HTML (`fieldset`/`legend`, `<dialog>`, real radios/checkboxes); `aria-live` result counts, `role="alert"` errors, `role="status"` lines; screen-reader sentence for availability; text resizes to 200%; **reduced motion** respected; the `/` shortcut can be turned off. | **Automated check (2026-11-23):** axe-core, WCAG 2.2 A + AA rules, 22 screens × light/dark × desktop/phone = 88 checks, all pass after 2 fixes (`e2e/a11y/README.md`). Not yet: a manual screen-reader pass, a test with a screen-reader user, and staff screens in the automated check. |
| **Feedback & affordance** | Hover, press (.97) and `:focus-visible` states on every control; busy states; links in running text are underlined; a clickable card's title is the link; tags vs chips never share a look. | — |

---

## Honest limitations (state these as "future work" in the report)

These are **not** failures to hide — naming them is good HCI practice and scores better than
overclaiming:

1. **No real usability test yet** — this document is an expert/heuristic evaluation. M7 runs the
   5–8-participant test (task success, time, errors, SUS). Report those results, not these claims.
2. **The design came from the developer's own review**, not from user research (v3, 2026-11-15).
3. **No in-app notification centre or push** — only emails for "your move" moments.
4. **No true Undo** for archive / cancel / decline (only for "Not useful") — mitigated by
   confirmation dialogs.
5. **No chat, by design** — students share WhatsApp / Instagram / university email after
   acceptance. Some may expect in-app messaging; M7 should check.
6. **Accessibility not tested with assistive-technology users.** An automated axe-core check
   (WCAG 2.2 A + AA, 88 screen/theme/size combinations) passes since 2026-11-23, after it found
   and we fixed two problems (the account button's name didn't include the initials it shows;
   low contrast in one dark-theme landing tile). Automated checks catch only part of the problems
   (roughly half, by axe's makers' estimate), so they don't prove the site is easy with a
   screen reader: do the manual check below and report what it finds. Staff screens
   (moderation, admin) aren't in the automated check yet.
7. **Suggestion scores are untuned heuristics** (category 40, type 20, mode 15, …); tune them
   after real use.
8. **Live API can be slow on the first request** (free hosting sleeps when idle; ~27 s seen on
   2026-11-20). Fix the keep-alive before M7, or timings will measure server wake-up, not design.

## Screen-reader check (manual, still to do)
An automated check can't tell whether a task *makes sense* when heard instead of seen. Before
claiming "works with screen readers" in the report, do this once (about an hour) and write down
what really happened:

- **Tools:** NVDA (free) with Chrome or Firefox on Windows; or VoiceOver on a Mac (Cmd+F5) or an
  iPhone (Settings → Accessibility); TalkBack on Android. Name the tool and version in the report.
- **Do the five usability tasks without looking at the screen**, using only the keyboard (desktop)
  or swipe gestures (phone): post an offer; find Python help and read the terms; open a suggestion
  and explain why it appears; send a request and find its status; report a listing.
- **Note for each task:** done or not; where you got lost; anything announced wrongly, twice or
  not at all (e.g. the status after Accept, the result count after a filter, errors in a form,
  dialogs opening and closing, the date picker).
- **Report it as an expert check by the developer**, not as a test with a screen-reader user.
  Testing with a real screen-reader user stays future work unless one takes part in M7.

## How M7 will validate this
Run the standard tasks (post an offer; find Python help and read the terms; open a suggestion and
explain why it appears; send a request and find its status; report a listing) with 5–8 students,
measure task success, time and errors, and a short questionnaire (SUS if used). Where this
evaluation and the real results disagree, **the real results win** and the design changes.
