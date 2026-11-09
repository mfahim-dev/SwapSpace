# SwapSpace — HCI design evaluation

**What this is:** a mapping of each core HCI principle to concrete evidence in the SwapSpace
product, plus honest gaps. It is a **heuristic (expert) evaluation and design rationale**, not
usability-test data. The real usability test with 5–8 participants (milestone **M7**) is separate,
and that report uses **real results only** — never invent findings.

**How to use it in the report:** cite the "In SwapSpace" rows as design evidence, state the gaps
honestly as "known limitations / future work", and let the M7 test confirm or challenge them.

Date: 2026-11-09. Scope: v1 (auth, listings/needs, the exchange flow). Refers to `DESIGN.md`
(the UI source of truth) and `docs/exchange-flow.md`.

---

## Nielsen's 10 usability heuristics

### 1. Visibility of system status
*Always tell the user what's happening.*

**In SwapSpace:**
- Every exchange shows a **status** (Pending / Accepted / In progress / Completed / Declined /
  Cancelled) as a coloured-and-worded badge, the same words everywhere because the labels come
  from the API, not the client.
- A **progress stepper** (Requested → Accepted → Meeting agreed → Handed over → Completed) shows
  how far an exchange has got.
- **"Your move"** tells each person whose turn it is and what to do next (e.g. "Agree where and
  when to meet"). This is computed once on the server (`nextStep`), so the header count, the Home
  overview, the Exchanges list and the exchange page can never disagree.
- The **header shows a count** of exchanges waiting for you; the **Home overview** shows "Your
  move / Waiting on others / Your posts".
- **Loading states** everywhere: spinners with text ("Loading exchanges…"), buttons disable and
  show "Sending…", and lists dim (`aria-busy`) while refreshing instead of flashing empty.
- **Confirmations** after an action ("Request sent", "Meeting confirmed"), announced to screen
  readers via `aria-live`.

**Gap:** no push/in-app **notifications** yet (P1). If someone accepts your request, you see it the
next time you open SwapSpace, not instantly. M7 may show students expect a nudge.

### 2. Match between the system and the real world
*Use the user's language and metaphors, not developer terms.*

**In SwapSpace:**
- Plain, student words: **Lend, Swap, Give away, Skill exchange, Free help**; "Return it by";
  "Post a listing"; "Ask for something".
- Friendlier wording over system terms: a rejected request is labelled **"Declined"**; "Your move:
  Accept or decline this request".
- Familiar icons next to text (never icon-only for meaning): box = item, lightbulb = skill,
  calendar = meeting.
- Meeting places are **real campus spots** ("Library — Dhamtour"), not coordinates.

**Gap:** a few domain terms ("exchange", "listing" vs "need") are our vocabulary; M7 should check
students read them the way we intend.

### 3. User control and freedom
*People make mistakes — give them an exit.*

**In SwapSpace:**
- **Withdraw** a request you sent; **Cancel** an accepted exchange; **Decline** a received one;
  **Edit / Archive** your own listings; **Close** your own needs; **Stop sharing** a contact.
- Every dialog has a **Cancel**; every detail page has a **Back** link that remembers where you
  came from ("Back to results" keeps your search and filters).
- The account menu and dialogs close on **Esc** and on a click outside, returning focus sensibly.
- **Archive, not delete:** anything with exchange history is archived so records survive.

**Gap:** destructive actions are **confirm-then-permanent**, not truly *undoable* — there is no
"Undo" toast. The confirmation dialogs mitigate this, but an Undo would be stronger. (Reasonable
for v1; note as future work.)

### 4. Consistency and standards
*Similar things look and behave the same, in-app and with platform conventions.*

**In SwapSpace:**
- One set of **design tokens** (colour, type, spacing, shape) and **shared components**
  (buttons, `ChoiceGroup`, `SelectMenu`, `Segmented`, cards, dialogs), so a primary action looks
  and sits the same on every screen.
- **Status words and limits come from the API** (one source), so "Declined" and "at least 10
  characters" are identical everywhere.
- Standard patterns: `aria-current` on the active nav item, native `<dialog>` for modals, a
  WAI-ARIA combobox for our dropdown, a WAI-ARIA menu for the account menu.
- **Both light and dark themes** are first-class and measured in both.

### 5. Error prevention
*Prevent errors before they happen.*

**In SwapSpace:**
- **Inline validation** as you type, with a character **counter** on notes/descriptions.
- Submit buttons **disable** while saving (no double-send); a duplicate request is also blocked
  server-side (one open request per listing).
- **Irreversible actions ask first** (Archive, Cancel, Decline, Stop sharing), and the *safe*
  button gets focus so Enter never destroys anything.
- Our **date picker** only offers valid days (min/max, before a loan's return date); the time list
  only offers campus hours on the quarter hour — you *can't pick* an invalid time.
- The **state machine is enforced on the server**: an invalid transition returns 409, so the UI
  can't drive an exchange into an impossible state, even with two people acting at once.
- Cancelling **requires a reason** (chosen from a list), so the other person always gets an
  explanation.

### 6. Recognition over recall
*Don't make people remember — show the options.*

**In SwapSpace:**
- **Dropdowns with descriptions** (category picker, meeting place) and **chips** for filters
  instead of blank boxes; the allowed exchange modes are shown per listing type, so you never
  recall which mode fits what.
- The request form shows **"You're asking for"** (the listing) beside the form, so you don't hold
  it in your head.
- Filters and the current tab live in the **URL** and are visible on screen.
- Visible labels on every field and control; icons always have text.

### 7. Flexibility and efficiency of use
*Serve beginners and experts.*

**In SwapSpace:**
- Beginners use menus and buttons; **keyboard users** get full arrow-key navigation in the date
  picker, the dropdown and the account menu (↑↓, Home/End, Esc, Enter).
- **Shareable/bookmarkable state:** browse filters, the exchange view and tab are all in the URL,
  so an expert can deep-link or bookmark a filtered view.
- Previous results stay visible while new ones load.

**Gap:** no **global shortcuts** (e.g. a quick "new post" key) or **bulk actions**. Fine at pilot
scale; note as possible future work.

### 8. Aesthetic and minimalist design
*Every extra element competes with the important ones.*

**In SwapSpace:**
- Flat design: paper + forest green, 1px borders, **no gradients, glows, emoji or decorative
  illustration**; one accent colour.
- Deliberate de-cluttering from review: Home no longer repeats the header's search/Post; the
  header's right side is just **Post + an avatar menu** (theme, profile, logout folded in); the
  empty "caught up" card was removed so the page never shows a big void.
- Cards clamp long text; one clear **primary action** per screen.

### 9. Help users recognise, diagnose and recover from errors
*Say what happened and what to do, in plain language.*

**In SwapSpace:**
- Field-specific messages ("Add a short note (at least 10 characters)", "Enter a Pakistani mobile
  number like 0312 3456789") — never "Invalid input".
- API errors are written **for users** and shown as-is; a 409 re-reads the exchange and shows its
  **current** state (so "someone already accepted" doesn't leave a stale screen).
- Recovery is offered in context: a duplicate request shows **"Open it →"**; a 404 listing shows an
  empty state with **"Browse listings"**; a failed load shows **"Try again"**; a lost connection
  says so plainly.

### 10. Help and documentation
*Ideally unneeded; when needed, task-focused.*

**In SwapSpace:**
- **Empty-state hints** ("No open exchanges — When someone requests one of your listings, it shows
  up here").
- **Inline hints** sit above each field (read before typing), e.g. how contact sharing works.
- Task guidance in context: **"What happens next"** on the request form, a **"Meeting safely"**
  note on listings and exchanges, and a setup card prompting a display name before posting.

**Gap:** no formal help centre or onboarding tour. Appropriate for a campus pilot that leans on
inline help; note if M7 shows confusion.

---

## Supporting laws and principles

| Principle | In SwapSpace | Gap / note |
|---|---|---|
| **Fitts's Law** (bigger, closer targets) | Minimum **44px** touch targets and **48px** controls set as tokens; the primary action is large and prominent on each screen. | Phone-specific layouts deferred (works from 360px, not yet thumb-optimised). |
| **Hick's Law** (fewer choices = faster) | Main nav is **4 items** (Home / Browse / Exchanges / My posts); the rest live in the account menu; posting splits into a simple **two-way** chooser. | — |
| **Miller's Law** (~7±2 in memory) | Phone numbers shown **chunked** ("+92 312 3456789"); forms grouped into sections; availability chunked as days × parts of day. | — |
| **Visual hierarchy** | Fraunces display headings set the top of the hierarchy; the **CTA is the highest-contrast** element (brand fill); "Your move" is brand-highlighted; a fluid type scale. | — |
| **Accessibility** | **WCAG AA measured in both themes** (every text/border pair); meaning never by colour alone (status badges have a **dot + word**); visible 3px focus rings; full keyboard support; semantic HTML (`fieldset`/`legend`, `<dialog>`, real radios/checkboxes); `aria-live` announcements; screen-reader sentences for the availability grid. | No automated a11y test in CI yet; `prefers-reduced-motion` respected. |
| **Feedback & affordance** | Hover and `:focus-visible` states on every control; disabled and busy (spinner) states; links look like links, buttons like buttons. | — |

---

## Honest limitations (state these as "future work" in the report)

These are **not** failures to hide — naming them is good HCI practice and scores better than
overclaiming:

1. **No real usability test yet** — this document is an expert/heuristic evaluation. M7 runs the
   5–8-participant test (task success, time, errors, SUS). Report those results, not these claims.
2. **No in-app notifications** (P1) — status changes aren't pushed to the user.
3. **No true Undo** for archive/cancel/decline — mitigated by confirmation dialogs.
4. **Reporting & moderation** (M6) and **email verification/OTP** (M7) not built yet; "Report a
   problem" links are placeholders.
5. **Phone layouts deferred** — the site works from 360px but isn't yet optimised for one-thumb use.
6. **Matching (M5)** — "Suggested for you" with explanations isn't on the home yet.
7. **Dev-database latency (~330 ms/query)** makes pages feel slow in testing from Pakistan; host the
   API in the database's region before the usability test, or results will be skewed by lag, not
   design.

## How M7 will validate this
Run the standard tasks (post an offer; find help and read the terms; open a suggestion and explain
why; send a request and find its status; report a listing) with 5–8 students, measure task success,
time and errors, and a short questionnaire (SUS if used). Where this evaluation and the real results
disagree, **the real results win** and the design changes.
