# SwapSpace — DESIGN.md
Single source of truth for UI. Read before touching any `web/` screen. If a rule here conflicts with a guess, the rule wins. If something is missing, extend the nearest pattern and add it here.
Reference: the Design canvas "SwapSpace — Web Prototype v2" (Landing, Home, Browse, Listing, Request, Exchanges, Exchange). The prototype shows the look; this file states the rules. Prototype data and illustrations are **placeholders**; never ship them.

Scope: web only (`web/`). No `mobile/`. Past Papers is v2: do not design it. Milestones follow CLAUDE.md (M4 exchange workflow is the current priority). The full screen list (IDs, states, flows) is in `docs/prototype-spec.md`; this file wins wherever the two differ on look and wording.

**Replaces** `docs/design-system.md` (the M1–M3 look: indigo gradients, glows, glass). That file is kept only as history.

---
## 1. Character (the "not AI-made" rules)
Calm, warm, campus-real. Paper-and-forest-green, serif headings, flat surfaces, real content, real photos.
**Never use:** gradients (any), glows, blur/glass, dot grids, gradient text, italic serif accents, sparkle/magic icons, emoji as UI, purple/blue-violet accents, drop-shadow-heavy cards, stock hero blobs, illustrations or clip-art, stock photos, AI-generated images, fake stats, fake testimonials, ratings/star scores, "match %" scores, "AI-powered" language.
**Always:** solid colours, 1px borders instead of shadows, generous whitespace, real sample content from the spec, real photos (§6), text + icon for every state.

## 2. Tokens
Use the token file (`web/src/styles/tokens.css`). Never hardcode hex in components. Prototype name → repo token (the reskin renames the old gradient tokens):

| Role | Light | Dark | Repo token |
|---|---|---|---|
| Page background | `#F7F5EF` | `#0A0E0C` | `--color-bg` |
| Surface (cards, inputs) | `#FFFFFF` | `#171F1B` | `--color-surface` |
| Muted surface (pills, strips) | `#EFECE3` | `#212B26` | `--color-surface-muted` |
| Border | `#D9D3C3` | `#313D36` | `--color-border` |
| Border strong (inputs, chips, outline buttons) | `#7D857B` | `#727E76` | `--color-border-strong` |
| Text | `#1D2420` | `#E9EEE9` | `--color-text` |
| Text muted | `#566058` | `#A5B0A8` | `--color-text-muted` |
| Primary (links, active text, focus ring) | `#1E3D31` | `#8FD0B0` | `--color-primary` / `--color-focus` |
| Brand fill (primary buttons, count badge, selected chip) | `#1E3D31` | `#2E6B52` | `--color-brand` (replaces `--gradient-brand`) |
| Brand hover fill | `#142A21` | `#377A5F` | `--color-brand-hover` |
| Primary soft (selected card, owner strip) | `#EEF2EA` | `#1A2E25` | `--color-primary-soft` |
| Text on brand | `#FFFFFF` | `#FFFFFF` | `--color-on-brand` |
| Need accent (amber) / bg | `#875111` / `#FAECD0` | `#E6B25C` / `#2C2410` | `--color-need`, `--color-need-soft` |
| Success text / bg | `#14532D` / `#DCFCE7` | `#86EFAC` / `#0F2A1D` | `--color-success-*` |
| Warning text / bg | `#78350F` / `#FEF3C7` | `#FCD34D` / `#2D2209` | `--color-warning-*` |
| Danger text / bg | `#991B1B` / `#FEE2E2` | `#FCA5A5` / `#341317` | `--color-danger-*` |
| Danger solid (destructive button) | `#B91C1C` | `#DC2626` | `--color-danger-solid` |
| Info text / bg | `#1F4A66` / `#E6EEF3` | `#A9CFE6` / `#14242D` | `--color-info-*` |
| Band (landing trust band) bg / text / body | `#1E3D31` / `#FFFFFF` / `#C9D6CE` | `#16291F` / `#E9EEE9` / `#B7C7BD` | `--color-band`, `--color-band-text`, `--color-band-muted` |
| Band edge (dark theme only, so the band separates from the page) | – | `#2E6B52` 1px top/bottom | `--color-band-edge` |
| Band icons (gold, landing band only) | `#E8B45A` | `#E8B45A` | `--color-band-icon` |

Rules: text must meet WCAG AA (4.5:1; 3:1 for large text and UI borders) in **both** themes. Re-measure any new pair. Dark theme is a first-class theme on **every** screen, including the landing page (`[data-theme="dark"]`).
**Measured 2026-11-09 (all pass):** text on bg 14.5 / 15.7; muted on bg 6.0 / 7.7 (on surface); white on brand 11.9 / 6.3; border-strong on surface 3.8 / 3.9; need, info and warning pairs 5.2–9.7; band text 11.9 / 13.0; band body 7.9 / 8.7; gold band icons 6.3 / 8.1; white on brand hover 15.2 / 5.1.
**Need accent** (amber; offers use the brand green, see §11) is only for: the "Need" label on need cards, and the Your need ⇄ Offer pair in suggestions/exchange context. Never use them for status, buttons or decoration. Listing **types** are neutral (muted pill), not coloured.

## 3. Typography
Two families, self-hosted with `@fontsource` (no requests to Google at runtime):
- **Headings: Fraunces** (variable, `@fontsource-variable/fraunces`), weight 600, `font-optical-sizing: auto`, letter-spacing -0.015em at 28px and above (0 below), `text-wrap: balance`. A warm, bookish serif that fits "paper and forest green" and reads well at large sizes. Headings only, never body text, never italic.
- **Body and UI: Atkinson Hyperlegible Next** (variable, `@fontsource-variable/atkinson-hyperlegible-next`), weights 400 / 500 / 600 / 700. It was designed by the Braille Institute for readers with low vision: letters that are easy to confuse (I l 1, O 0, rn m) look clearly different. That matters on this site because names, registration numbers (FA23-BCS-084), dates and times are read and typed constantly. It also avoids the "every AI site uses Inter" look. It's a good accessibility story for the HCI report.
- Numbers in times, dates, counts and tables: `font-variant-numeric: tabular-nums` so columns line up.
- No other families. Fallbacks: `Georgia, serif` (headings) and `system-ui, sans-serif` (body).

**Type scale** (rem, so it grows with the browser's text size; px at the default 16):

| Use | Size | Line height | Font |
|---|---|---|---|
| Landing hero (h1) | `clamp(2.5rem, 1.6rem + 3.6vw, 4rem)` = 40–64 | 1.05 | Fraunces 600 |
| Page title (h1) | `clamp(2rem, 1.6rem + 1.6vw, 2.75rem)` = 32–44 | 1.1 | Fraunces 600 |
| Section (h2) | `clamp(1.375rem, 1.2rem + 0.6vw, 1.75rem)` = 22–28 | 1.2 | Fraunces 600 |
| Card title (h3) | 1.1875rem = 19 (large cards 1.3125rem = 21) | 1.25 | Fraunces 600 |
| Reading text (descriptions, notes) | 1.0625rem = 17 | 1.65 | Atkinson 400 |
| Body / UI | 1rem = 16 | 1.55 | Atkinson 400 / 600 for emphasis |
| Buttons | 1rem = 16 (large 1.0625rem = 17) | 1.2 | Atkinson 600 |
| Secondary | 0.9375rem = 15 | 1.5 | Atkinson 400 |
| Meta / caption | 0.875rem = 14 | 1.45 | Atkinson 400 |
| Eyebrow | 0.8125rem = 13, uppercase, tracking .06em | 1.3 | Atkinson 700, muted |
| Tags / badges | 0.8125rem = 13 | 1.2 | Atkinson 600 |

- **Nothing smaller than 13px.** Inputs are always 16px (smaller makes phones zoom in).
- Line length: reading text max ~68ch (≈ 680px). Sentence case everywhere ("Request exchange", not "Request Exchange"). No ALL CAPS except eyebrows.
- Never italic for emphasis; use weight 600.

## 4. Spacing, shape, layout
- Spacing scale: 4 · 8 · 12 · 16 · 20 · 24 · 28 · 32 · 36 · 48 · 64 · 80. Card padding 20–24 (32 for the main "What's next" panel). Section gaps 28–48. Page side padding 40 (24 below 1024px, 16 below 640px), vertical 24–40 top, 96 bottom.
- Radii: buttons/inputs 12 (search 14) · cards 14 · landing panels and photos 16–24 · chips/tags/status badges 999 · avatars 50%.
- Borders: 1px `--color-border`; selected/active card 2px `--color-primary`; the single "needs action" frame 2px `--color-warning-text` on warning bg.
- Shadows: none, except the two overlay chips on the landing hero photo (`0 2px 10px rgba(29,36,32,.08)`) and the open date picker / menu popover (same value).
- Max widths: Browse/Listing/Exchange 1180–1280 · Home 1100 · Exchanges 1000 · Request 760 · Landing 1200.
- Layout is fluid: `flex-wrap` / `grid auto-fit minmax(...)`, content column `flex: 999 1 560px; min-width: 0`, side column `flex: 1 1 300–320px; max-width: 380–400px`. Wide tables scroll in an `overflow-x:auto` box.
- **Phone layouts are deferred** (not designed yet; a phone app may come later). Until then the site must still **work** from 360px up: one column, nothing cut off, no horizontal page scroll, header links wrap into a simple menu below 768px. Don't spend effort polishing phone-specific layouts.

## 5. Components
**Buttons** (min height): default 48, small 44, large 56 (hero/primary page action). Atkinson 600, 16–17px, **never wrap**: `white-space: nowrap` with enough min-width (the prototype's "Send request" and "Browse resources" wrapped).
- Primary = brand fill + on-brand text (white, in both themes). One per view region.
- Secondary = surface bg + 1px strong border. Outline (landing) = 1.5px `--color-text` border.
- Danger = danger-solid fill, used only inside confirm panels.
- Ghost/link = underlined text for low-priority actions (Report listing).
- Never disable a button to say "not allowed". Hide actions the viewer can't do (`viewerCan` from the API); explain with text if needed. (A button may show a busy state while its request runs.)

**Chips** (filters, sort, dates, times, reasons): 44 high (36 compact), pill, 1px strong border; pressed = brand fill + on-brand. `aria-pressed`. Segmented control (Listings | Needs): same pressed style inside a bordered 12px container.

**Tags:** 13px/600 pill, padding 6×10. Type = muted bg, icon + text. Mode = outline (500). Condition = dashed outline, muted. Need = need-soft bg + need text + search icon.

**Status badge** — always icon + text, one fixed style per status (same everywhere: list, detail, history). The **label text comes from the API** (exchange options endpoint), so it can't drift between screens:
| Status | Label | Style | Icon |
|---|---|---|---|
| pending | Pending | warning bg/text | clock |
| accepted | Accepted | info bg/text | check |
| in_progress | In progress | brand fill, on-brand | arrow-right |
| completed | Completed | success bg/text | check-circle |
| rejected | Declined | danger bg/text | x |
| cancelled | Cancelled | muted bg/text | slashed circle |

**Cards:** surface, 1px border, 14 radius; hover on clickable = border becomes primary (+2px lift on listing cards, .15s). Text inside cards is clamped with an ellipsis (title 3 lines, description 2–3 lines), never cut mid-word. **Rows:** same card, icon tile 44–48 radius 12, text block, trailing action.

**Avatar:** circle, 1px border; sizes 32 / 44 / 52–72.
- Shows the person's **approved profile photo** when the API sends one (`photoUrl`): a real photo with the face clearly visible, moderator-approved, and only for viewers the person allowed (rules in `docs/profile-photo.md`). `alt` = the person's name, or empty when the name is printed next to it.
- Otherwise: **initials** on primary-soft bg. A photo waiting for approval is shown only to its owner, with a "Waiting for approval" tag.
- Never a placeholder face, illustration or generic silhouette.

**Count badge:** 22px pill brand fill; its `aria-label` says what it counts ("2 need your action"). Next to a tab, say it in text too where space allows ("Received · 2 need you"), so it isn't read as the total.

**Inputs:** 48–60 high, 12–14 radius, 1px strong border, 16px text (never <16 on inputs). Always a visible `<label>` (search may use a visually-hidden label). Help text under the label. Invalid = 2px danger border + `role="alert"` message with icon; the text says how to fix it ("Write at least 10 characters so Sara knows what you need."). Counter "n / 500" `aria-describedby`. Limits in help text (10 characters, 120 days, 08:00–20:45) come from the API's options, never hard-coded.

**Textarea/Input values:** bind with `value` + `onChange` (React controlled). Never put the value in children: it produced `[object Object]` in the prototype.

**Date and time picker (our own; never the browser's native date/time inputs):**
- **Chips first** for the common choices (return date: "In 1 week · Mon 16 Nov", "In 2 weeks · Mon 23 Nov", "End of term"; meeting: next available days). One more chip: **"Pick another date"** opens the calendar.
- **Calendar:** a popover (dialog) with a month heading ("November 2026"), previous/next month buttons, a weekday row (Mon first) and a 7-column grid of day buttons (44px). Today has a ring; the selected day is brand-filled; days outside the allowed range are muted and announce why ("Not available: after the latest return date").
- **Time:** chips every 15 minutes, grouped Morning (8–12) · Afternoon (12–17) · Evening (17–21), limited to the allowed hours. Always labelled "Campus time (PKT)".
- **Keyboard:** arrows move by day/week, Home/End jump to week start/end, Page Up/Down change month, Enter selects, Esc closes and returns focus to the trigger. Follows the WAI-ARIA date picker dialog pattern.
- The chosen value reads back in words ("Wednesday 11 November, 10:00"). Allowed ranges come from the API.

**Confirmations:** inline panel inside the "What's next" card (muted bg, title, one-line consequence, confirm + "Go back"). Destructive confirms are danger-styled and state "cannot be undone". Cancel requires a reason chip; decline reason is optional (both are stored and shown in History). No modal pop-ups for these.

**Toast/status line:** inline `role="status"`, success tint, 14px; undo where the action is reversible (dismiss suggestion).

**Empty states:** dashed-border card, serif title (24), one calming sentence, one action. Never blank.

**Stepper:** Pending → Accepted → In progress → Completed. Derived **only** from `status`; done = filled brand dot + check, current = thick ring, todo = outline, `aria-current="step"` + sr-only state text. Declined/cancelled: steps reached, then a red ✕ end step. Never hand-set.

**Timeline/History:** dot + title + date (+ "Reason: …"). Wording is viewer-aware ("You accepted" / "Sara accepted"). Each entry is its own row with enough height for title and date (the prototype's rows overlapped).

## 6. Imagery: real photos only
**Only real photographs.** No illustrations, clip-art, icons-as-pictures, stock photos or AI-generated images anywhere. The prototype's flat illustrations are placeholders and must be replaced.

**Where photos appear**
| Place | Photo | Until a real photo exists |
|---|---|---|
| Landing hero | A real photo of the campus (e.g. a recognisable building or the library), taken by the team or used with the university's permission | Plain surface-muted panel with the tagline; no illustration |
| Listing cards and listing page (physical items, digital notes) | The **owner's own photo** of the item, uploaded with the listing (same upload pipeline as profile photos) | Cards: an 84px surface-muted strip with the type icon + type pill (same height as the skill strip, so a grid without photos still looks calm). Listing page: no image block at all |
| Skills and needs | **No photo by design**: skill = primary-soft strip (84px) with owner avatar + "Skill or help" pill; need = need-soft strip (56px) with "Need" | – |
| Avatars | Approved profile photo (§5) | Initials |
| Campus meeting places (later, optional) | A photo of the spot, so students recognise it ("Library entrance") | Name + description only |

**Rules for every photo**
- **Rights:** taken by the uploader, or used with permission. No photos copied from the internet.
- **People:** no identifiable people in campus or listing photos without their consent. The only faces are profile photos, which show their owner.
- **Privacy:** the API re-saves every upload and strips EXIF/GPS metadata.
- **Size and format:** served as WebP. Hero up to 1600px wide (~300 KB, with `srcset`). Cards 800px. Lazy-load everything except the hero.
- **Fixed shapes** (no layout jump while loading): card image 16:10 with `object-fit: cover`; listing page image 3:2, max 400px tall, radius 20, 1px border; type pill overlays the top-left on a surface bg.
- **Alt text:** meaningful ("Database Systems textbook, 7th edition"); empty alt for purely decorative photos.

**Icons:** one outline set, 2px stroke, round caps/joins, 14–24px (Lucide style). `aria-hidden` when next to text. No filled/duotone icons.

## 7. Interaction & HCI rules
1. **Next action first.** Every exchange state shows one dominant "What's next" panel (role-aware). Home leads with "Needs your action" (amber frame + count). Suggestions are visually quieter and labelled "Optional".
2. **Visibility of status:** status badge + stepper + History always agree.
3. **Buttons come from `viewerCan`**, never from client-side guesses of role/status.
4. **Prevent errors:** confirm every irreversible step, validate inline (note ≥ 10 chars, return date within the API's limits), explain conflicts ("This request just changed…") with a "show latest" action, never lose typed input.
5. **Recognition over recall:** chips and pickers instead of free text where possible (return-date chips + our calendar; day/time/place chips for meetings).
6. **Privacy default:** contact details are hidden until both sides share; show lock text before acceptance. No chat/Message button in v1.
7. **Honesty:** "Campus membership and verification are signals, not guarantees." Suggestions are candidates: "Nothing is ever sent for you." Always show **why** a suggestion appears (reason string + ✓ chips). No ratings or scores anywhere.
8. **Accessibility (WCAG 2.2 AA):** targets ≥ 44px; 3px focus ring (`--color-focus`, 3px offset) on every interactive element; `:focus-visible`; logical heading order (one h1); landmarks (header/nav/main/aside), `aria-label` on repeated navs; `aria-live="polite"` on result counts; `role="alert"` on errors; colour never the only cue; tables have `th scope` and a caption; read-only availability grid ships a screen-reader sentence; respect `prefers-reduced-motion` (drop lifts/transitions); text resizes to 200% without loss.
9. **Motion:** only hover/press border + 2px lift at .15s. No page-load animations, parallax or auto-playing anything.
10. **Filters & sort combine:** search + type + mode + category + sort apply together; result count updates; "Clear all" always present; zero results shows the empty state.
11. **Test controls are not product.** Role/status/simulation switches live in Tweaks/dev tooling only; never in student UI.

## 8. Content & vocabulary
- Tagline: "Share what you know. Exchange what you need."
- Trust promises (landing): Campus members only · Private by default · No money, ever. Body copy says **"contact details"** (we share WhatsApp, Instagram or the university email), not "email and phone".
- Terms (use exactly): **Listing**, **Need**, **Exchange**, **Request exchange**, **Post** / "Post something", **Browse**, **My posts**, **Exchanges** (Received | Sent).
- Types: Physical item · Digital notes · Skill or help. Modes: Swap · Lend · Give away · Skill exchange · Free help. Statuses as in §5. Category names exactly as the API sends them (e.g. "Networks & Computer Systems", not "Networks").
- Never use: Message, chat, rating, stars, score, "criteria met", "verified student" as a guarantee, price/money words, "AI".
- Voice: plain, short, second person, no exclamation marks, no marketing superlatives. Say what happens next. Errors say how to fix.
- Dates: "Wed 11 Nov", times 24h "10:00", in campus time (PKT). Prototype dates assume today = Mon 9 Nov 2026; use real dates in the app.
- Sample names (Ali R., Sara K., Bilal A., Maryam S., Usman T., Hina M.) are placeholders in prototype/mocks only, and mock data is always labelled as sample data.

## 9. Screens and their roles
| ID | Screen | Key rules |
|---|---|---|
| PUB-01 | Landing | Real campus photo hero with two actions: **Browse resources** (primary) + **Offer something** (outline); recent listings (real listing photos or the neutral fallback); how it works; trust band (`--color-band`); contained closing CTA; 3-column footer. **Light and dark.** |
| HOME-01 | Home | Welcome + big search + Post something (large primary) + Resources/Skills tiles + activity summary; then amber "Needs your action"; then quiet "Suggested for you" (reason, ✓ chips, Request exchange / View / Not useful + undo). |
| BRW-01 | Browse | Prominent search → Listings\|Needs → filters rail (Type, Exchange, Category, Clear all) + results (count, sort: Newest · Oldest · A to Z). Categories: the 6 most used as chips + "Show all categories (13)". Cards per §5–6. Pagination below the grid. |
| BRW-02 | Listing | Large photo (or fallback), title, highlighted exchange modes, about, read-only availability, quiet safety note; sticky owner card ("n active listings", **View profile** opens the person card) + 56px Request exchange; Report listing inline. No ratings/message. |
| EXC-01 | Request | Mode radio-cards, return date (chips + our calendar, lend only), swap: pick one of your own items to offer, note with counter, privacy notice, Send; success page with link to the exchange. No meeting time in the proposal. |
| EXC-02 | Exchanges | Received \| Sent tabs with "need you" counts, status filter chips, rows with badge + "your move" line. |
| EXC-03–06 | Exchange detail | Header + status, stepper, What's next panel (role × status), request details, History, Meeting card (none → suggested → confirmed; place/day/time chips + our picker), Contact card (locked → none → one-sided → revealed). |

Not yet designed: profile (incl. photo upload and crop), post-a-listing form (incl. item photo), suggestions page, safety/report, moderation/admin, onboarding, notifications, saved listings, phone layouts (deferred, §4). Design them from §1–§8; do not invent new colours or components.

## 10. Implementation notes for Claude Code
- React + Vite + TS in `web/`. Style through the token CSS variables; component styles read tokens only. Light/dark via `[data-theme]`.
- Build the shared pieces once and reuse: `Button`, `Chip`, `SegmentedControl`, `Tag`, `StatusBadge`, `Avatar` (photo or initials), `Photo` (real image with fixed ratio + fallback), `Card`, `Row`, `Field` (label/help/error/counter), `EmptyState`, `Stepper`, `Timeline`, `ConfirmPanel`, `Toast`, `Header`, `DatePicker` / `TimeChips`.
- Data/rules come from the API (CLAUDE.md): `viewerCan`, status labels and limits, reason strings for suggestions, exchange state machine, contact reveal after mutual share. The UI never computes permissions.
- Before finishing any screen: keyboard-only pass, 360px (works, not polished) and 1366/1440px checks, both themes, contrast of any new colour pair, empty/error/loading states present, copy matches §8.
- HCI report honesty: only report results from real tests; label mock data as mock.

## 11. Decisions and changes (log)
**2026-11-09 (review of Prototype v2 with the user):**
- **Profile photos stay** (real face, approved, visibility chosen by the student): the earlier "no photos of people" rule is replaced by §5 Avatar.
- **Our own date/time picker**, never the browser's native inputs (§5).
- **Landing in light and dark**, like every other screen (band tokens added and measured, §2).
- **No ratings** anywhere in v1.
- **Phone layouts deferred**; the site must still work from 360px (§4).
- **Fonts chosen by Claude:** Fraunces (headings) + Atkinson Hyperlegible Next (body/UI) instead of Inter, with a rem-based fluid type scale (§3).
- **Real photos only**: no illustrations or stock; per-place fallbacks (§6).
- Other improvements by Claude:
  - Buttons never wrap.
  - Card text is clamped with an ellipsis.
  - Count badges say what they count.
  - History rows get their own height.
  - Category names come from the API, plus a "Show all categories" pattern.
  - A to Z sort.
  - The owner card links to the person card.
  - Labels and limits come from the API.
  - "Contact details" wording.
  - Tokens renamed from gradient to flat (`--color-brand`).
- **2026-11-09, during the reskin (Claude):**
  - Cards without a photo get an 84px strip, not a full-size empty block (§6).
  - Card dates are short ("Posted 8 Nov").
  - Field hints sit between the label and the input (§5).
  - The browser-tab icon is the flat SwapSpace mark.
  - Until a campus photo exists, the landing shows a plain panel with a clearly labelled example exchange.
  - Header and footer only link to pages that exist.
  - Atkinson's slashed zero ("10:00") is kept on purpose: it can't be confused with the letter O.
- **2026-11-09, dashboard + polish (Claude), from the user's review of the real signed-in site:**
  - **Signed-in Home** reworked from a big empty "caught up" card into a dashboard: compact welcome (full display name), an overview row (Your move / Waiting on others / Your posts — the first two partition your open exchanges so they never overlap; "Your move" is brand-highlighted when > 0), the action rows only when there are any, and "New on campus" always present so the page never feels empty.
  - **Header** decluttered: the signed-in right side was Post + theme + avatar + logout (four controls); now it is just Post + an avatar that opens an accessible account menu (name/email, Your profile, light/dark switch, Log out). Signed-out keeps a standalone theme toggle.
  - **Profile preview** note reworded from "Your email is never shown" to a generic line about contact details staying private until shared after an accepted exchange.
  - **Dark theme contrast**: the page background was too close to the card surface; page darkened to #0a0e0c and card borders firmed, so surfaces lift off the page (all pairs still AA).
  - **Offer vs need colour**: dropped the red/rust "need" scheme for a single calm **amber** accent (tokens `--color-need`/`--color-need-soft`), so the app stays one forest-green system and needs are still distinguishable. Offers use the brand green; the unused `--color-offer*` tokens were removed. The user chose this (green + one amber accent) over unifying fully or keeping green/red.
- **2026-11-09, exchange screens + web redesign (Claude), after the user asked not to copy the prototype line by line:**
  - The prototype was treated as mood and content only; every screen was rethought for its job, and duplicate controls were removed:
    - Home no longer has its own search bar (Browse owns search) or a second "Post" button (the header owns Post). The signed-in Home is now "Needs your action" (from the summary endpoint) + "New on campus", so it answers "what should I do now?".
    - My posts and Browse lost their page-level "Post" buttons (the header's Post is always there).
    - The landing's hero actions are "Join with campus email" + "How it works" (not Browse/Post links that bounce a signed-out visitor to a login); the two topic panels lost their browse links for the same reason.
    - The footer no longer repeats the header's navigation; it only links to things the header lacks, and "How it works"/"Trust and safety" show only to signed-out visitors (they're landing-page sections).
  - **Exchanges** are a top-level header item with a count of exchanges waiting for you; **Exchange page** is status + a progress stepper, then one "What's next" card with exactly the buttons `viewerCan` allows, then Meeting, Contacts, the request and History.
  - **Own date picker** built (`DatePicker`): a month calendar with full keyboard support, min/max, campus-time aware; a quarter-hour time list for meetings. Never a native date/time input.
  - Listing/need cards dropped the empty grey "media strip"; the type pill moved inline above the title. The strip only comes back as a real item photo later.
  - The listing page shows a quieter "Meeting safely" note (not a tinted block competing with the main action) and the real **Request this** action (was "coming soon").
  - Read-only availability is now a short per-day list ("Tuesday · Morning, Evening"), not a 21-cell grid of mostly-empty boxes.
- **2026-11-10, suggestions (M5c, Claude):** SUG-01 built from §1–§8 with existing tokens and components only.
  - **One suggestion card** everywhere:
    - Kind badge: **Mutual match** (success badge, swap icon) or **Relevant suggestion** (neutral badge, lightbulb icon). Words, icon and colour all differ.
    - Type and category, then the title, which is **the** link. No separate "View" button, because it would duplicate the title link.
    - Owner and modes.
    - The API's reason in a need-amber box (the "your need ⇄ offer" pair).
    - ✓ chips (primary-soft), then a **"Why this suggestion?"** disclosure with the API's sentences, the mutual proof and "Nothing is ever sent for you".
    - Actions: **Request exchange** and **Not useful**. No score anywhere.
  - The prototype's separate "For your need: …" line was dropped. The reason sentence already names the need, so mixed lists (Home) only add an "Open your need" link to it.
  - **Not useful** hides the card at once and shows the §5 status line (success tint, `role="status"`) with **Undo**. Focus moves to Undo, and after Undo back to the card's title. The card returns in place, with no reload.
  - Cards keep their own height (`align-items: start`), so opening "Why" on one card doesn't stretch its neighbours.
  - **Where suggestions appear:**
    - Home "Suggested for you · Optional" (top 3), after the activity and action rows.
    - `/suggestions`: one section per open need, top 3 each, plus "See all N for this need".
    - The owner's open need page: all suggestions for it, 6 per page, `?page=` in the URL.
  - No new header item: Home and the need pages lead there, and the header stays at four links.
  - **Profile:** "Campus (optional)" radio chips (campuses from the API, plus "Not saying"), with an honest hint about what other students can see.
  - The listing page's Back link now also returns to suggestions or Home (`lib/backLink.ts`; only known in-app paths).
  - Visual check: light and dark at 1366, light at 768, dark at 360 (iframe).

- **Prototype rendering fixes to carry over** (not design changes):
  - White text on brand buttons.
  - The overlaps on the Landing heading, the Request heading, the Exchange title and the History rows.
  - The broken pagination stub on Browse.
