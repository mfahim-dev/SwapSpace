# SwapSpace — DESIGN.md
Single source of truth for UI. Read before touching any `web/` screen. If a rule here conflicts with a guess, the rule wins. If something is missing, extend the nearest pattern and add it here.
Reference: the Design canvas "SwapSpace — Web Prototype v2" (Landing, Home, Browse, Listing, Request, Exchanges, Exchange). The prototype shows the look; this file states the rules. Prototype data and illustrations are **placeholders**; never ship them.
Second reference (2026-11-10): the canvas "SwapSpace — Browse page mockup" (light and dark). It shows the listing-card media panel, the larger page title and the search hint. Only the changes logged under 2026-11-10 in §11 are adopted; its header and its colours are approximations, so §2 and §5 win.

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
**Need accent** (amber; offers use the brand green, see §11) is only for: the "Need" label on need cards, and the Your need ⇄ Offer pair in suggestions/exchange context. Never use them for status, buttons or decoration. Listing **types** are neutral (muted pill), not coloured. The card media fallback (§6) follows this: two existing soft surfaces and the type icon, not a colour per type.

## 3. Typography
Two families, self-hosted with `@fontsource` (no requests to Google at runtime):
- **Headings: Fraunces** (variable, `@fontsource-variable/fraunces`), weight 600, `font-optical-sizing: auto`, letter-spacing by level: -0.03em on h1 (landing hero and page titles), -0.015em on h2, -0.01em on card titles, `text-wrap: balance`. A warm, bookish serif that fits "paper and forest green" and reads well at large sizes. Headings only, never body text, never italic.
- **Body and UI: Atkinson Hyperlegible Next** (variable, `@fontsource-variable/atkinson-hyperlegible-next`), weights 400 / 500 / 600 / 700. It was designed by the Braille Institute for readers with low vision: letters that are easy to confuse (I l 1, O 0, rn m) look clearly different. That matters on this site because names, registration numbers (FA23-BCS-084), dates and times are read and typed constantly. It also avoids the "every AI site uses Inter" look. It's a good accessibility story for the HCI report.
- Numbers in times, dates, counts and tables: `font-variant-numeric: tabular-nums` so columns line up.
- No other families. Fallbacks: `Georgia, serif` (headings) and `system-ui, sans-serif` (body).

**Type scale** (rem, so it grows with the browser's text size; px at the default 16):

| Use | Size | Line height | Font |
|---|---|---|---|
| Landing hero (h1) | `clamp(2.5rem, 1.6rem + 3.6vw, 4rem)` = 40–64 | 1.05 | Fraunces 600 |
| Page title (h1) | `clamp(2.25rem, 1.6rem + 2.2vw, 3.25rem)` = 36–52 | 1.05 | Fraunces 600 |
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
- **Phone layouts: the exchange path is designed, the rest is deferred** (changed 2026-11-10, §11). Browse, Listing, Request, Exchanges and Exchange are laid out and checked at 390px, because students and usability-test participants will mostly open the site on a phone. Do this before the M7 tests. On those screens: one column, the filters rail collapses into a "Filters" disclosure above the results, the main action (Request exchange, the What's next buttons) comes before long secondary content, and targets stay ≥ 44px. Every other screen must still **work** from 360px up (one column, nothing cut off, no horizontal page scroll, header links wrap into a simple menu below 768px) without phone-specific polish. A separate phone app may still come later.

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

**Cards:** surface, 1px border, 14 radius; hover on clickable = border becomes primary (+2px lift on listing cards, .15s). Text inside cards is clamped with an ellipsis (title 3 lines, description 2–3 lines), never cut mid-word. Listing cards start with the media panel (§6). A clickable card's title is the link and the whole card takes the hover and focus style, so it reads as clickable without hovering (§7.14). **Rows:** same card, icon tile 44–48 radius 12, text block, trailing action.

**Avatar:** circle, 1px border; sizes 32 / 44 / 52–72.
- Shows the person's **approved profile photo** when the API sends one (`photoUrl`): a real photo with the face clearly visible, moderator-approved, and only for viewers the person allowed (rules in `docs/profile-photo.md`). `alt` = the person's name, or empty when the name is printed next to it.
- Otherwise: **initials** on primary-soft bg. A photo waiting for approval is shown only to its owner, with a "Waiting for approval" tag.
- Never a placeholder face, illustration or generic silhouette.

**Count badge:** 22px pill brand fill; its `aria-label` says what it counts ("2 need your action"). Next to a tab, say it in text too where space allows ("Received · 2 need you"), so it isn't read as the total.

**Inputs:** 48–60 high, 12–14 radius, 1px strong border, 16px text (never <16 on inputs). Always a visible `<label>` (search may use a visually-hidden label). Help text under the label. Invalid = 2px danger border + `role="alert"` message with icon; the text says how to fix it ("Write at least 10 characters so Sara knows what you need."). Counter "n / 500" `aria-describedby`. Limits in help text (10 characters, 120 days, 08:00–20:45) come from the API's options, never hard-coded.

**Search shortcut:** on Browse, pressing `/` moves focus to the search field. It is ignored while focus is in any text field and when a modifier key is held. The search box shows a quiet "Press /" hint (13px, muted, `<kbd>` with a strong border), hidden on touch-only devices (`@media (hover: none)`) and when the shortcut is off. Because it is a single-character shortcut, WCAG 2.1.4 requires an off switch: "Search with /" in the account menu (a switch; accessible name "Search with / shortcut"), on by default, saved in localStorage like the theme. No other single-key shortcuts.

**Textarea/Input values:** bind with `value` + `onChange` (React controlled). Never put the value in children: it produced `[object Object]` in the prototype.

**Date and time picker (our own; never the browser's native date/time inputs):**
- **Chips first** for the common choices (return date: "In 1 week · Mon 16 Nov", "In 2 weeks · Mon 23 Nov", "End of term"; meeting: next available days). One more chip: **"Pick another date"** opens the calendar.
- **Calendar:** a popover (dialog) with a month heading ("November 2026"), previous/next month buttons, a weekday row (Mon first) and a 7-column grid of day buttons (44px). Today has a ring; the selected day is brand-filled; days outside the allowed range are muted and announce why ("Not available: after the latest return date").
- **Time:** chips every 15 minutes, grouped Morning (8–12) · Afternoon (12–17) · Evening (17–21), limited to the allowed hours. Always labelled "Campus time (PKT)".
- **Keyboard:** arrows move by day/week, Home/End jump to week start/end, Page Up/Down change month, Enter selects, Esc closes and returns focus to the trigger. Follows the WAI-ARIA date picker dialog pattern.
- The chosen value reads back in words ("Wednesday 11 November, 10:00"). Allowed ranges come from the API.

**Confirmations:** inline panel inside the "What's next" card (muted bg, title, one-line consequence, confirm + "Go back"). Destructive confirms are danger-styled and state "cannot be undone". Cancel requires a reason chip; decline reason is optional (both are stored and shown in History). No modal pop-ups for these.

**Toast/status line:** inline `role="status"`, success tint, 14px; undo where the action is reversible (dismiss suggestion). After an exchange action it says what happened and repeats the API's `nextStep` label; it never invents its own wording.

**Empty states:** dashed-border card, serif title (24), one calming sentence, one action. Never blank.

**Stepper:** Pending → Accepted → In progress → Completed. Derived **only** from `status`; done = filled brand dot + check, current = thick ring, todo = outline, `aria-current="step"` + sr-only state text. Declined/cancelled: steps reached, then a red ✕ end step. Never hand-set.

**Timeline/History:** dot + title + date (+ "Reason: …"). Wording is viewer-aware ("You accepted" / "Sara accepted"). Each entry is its own row with enough height for title and date (the prototype's rows overlapped).

## 6. Imagery: real photos only
**Only real photographs.** No illustrations, clip-art, icons-as-pictures, stock photos or AI-generated images anywhere. The prototype's flat illustrations are placeholders and must be replaced.

**Where photos appear**
| Place | Photo | Until a real photo exists |
|---|---|---|
| Landing hero | A real photo of the campus (e.g. a recognisable building or the library), taken by the team or used with the university's permission | Plain surface-muted panel with the tagline; no illustration |
| Listing cards (physical items, digital notes) | The **owner's own photo** of the item, uploaded with the listing (same upload pipeline as profile photos), in the card's media panel | The media panel shows the **fallback**: `--color-surface-muted` with the type icon (box for physical items, file for digital notes), 44px, 1.5px stroke, `--color-primary`, `aria-hidden` |
| Listing page | The same photo, large | No image block at all |
| Skill cards | **No photo by design** | Always the fallback: `--color-primary-soft` with the lightbulb icon, same size and colour |
| Needs | **No photo and no media panel**: the amber "Need" pill sits inline above the title | – |
| Avatars | Approved profile photo (§5) | Initials |
| Campus meeting places (later, optional) | A photo of the spot, so students recognise it ("Library entrance") | Name + description only |

**Card media panel (2026-11-10):** every listing card starts with one panel, 132px high and full card width, so a grid with and without photos keeps one rhythm. It holds the photo (`object-fit: cover`) or the fallback above. The fallback is an icon from our own set on an existing soft surface: not an illustration, not a colour code (the type pill still names the type), and no new tokens. Icon contrast measured 2026-11-10: 10.1–10.5 light, 8.1–8.2 dark.

**Rules for every photo**
- **Rights:** taken by the uploader, or used with permission. No photos copied from the internet.
- **People:** no identifiable people in campus or listing photos without their consent. The only faces are profile photos, which show their owner.
- **Privacy:** the API re-saves every upload and strips EXIF/GPS metadata.
- **Size and format:** served as WebP. Hero up to 1600px wide (~300 KB, with `srcset`). Cards 800px. Lazy-load everything except the hero.
- **Fixed shapes** (no layout jump while loading): card media panel 132px high with `object-fit: cover`; listing page image 3:2, max 400px tall, radius 20, 1px border; type pill overlays the top-left on a surface bg.
- **Alt text:** meaningful ("Database Systems textbook, 7th edition"); empty alt for purely decorative photos.

**Icons:** one outline set, 2px stroke, round caps/joins, 14–24px (Lucide style). `aria-hidden` when next to text. No filled/duotone icons.

## 7. Interaction & HCI rules
1. **Next action first.** Every exchange state shows one dominant "What's next" panel (role-aware). Home leads with "Needs your action" (amber frame + count). Suggestions are visually quieter and labelled "Optional".
2. **Visibility of status:** status badge + stepper + History always agree.
3. **Buttons come from `viewerCan`**, never from client-side guesses of role/status.
4. **Prevent errors:** confirm every irreversible step, validate inline (note ≥ 10 chars, return date within the API's limits), explain conflicts ("This request just changed…") with a "show latest" action, never lose typed input. Check what a form needs before showing it: if the profile has no display name, show a notice with a link to the profile above the form instead of failing on submit (the API still enforces it).
5. **Recognition over recall:** chips and pickers instead of free text where possible (return-date chips + our calendar; day/time/place chips for meetings). Search and filters live in the URL; saved contact details prefill the share form. When built: recent searches and saved listings (item 12).
6. **Privacy default:** contact details are hidden until both sides share; show lock text before acceptance. No chat/Message button in v1.
7. **Honesty:** "Campus membership and verification are signals, not guarantees." Suggestions are candidates: "Nothing is ever sent for you." Always show **why** a suggestion appears (reason string + ✓ chips). No ratings or scores anywhere.
8. **Accessibility (WCAG 2.2 AA):** targets ≥ 44px; 3px focus ring (`--color-focus`, 3px offset) on every interactive element; `:focus-visible`; logical heading order (one h1); landmarks (header/nav/main/aside), `aria-label` on repeated navs; `aria-live="polite"` on result counts; `role="alert"` on errors; colour never the only cue; tables have `th scope` and a caption; read-only availability grid ships a screen-reader sentence; respect `prefers-reduced-motion` (drop lifts/transitions); text resizes to 200% without loss.
9. **Motion:** hover/press border + 2px lift at .15s, plus one status cue: when an exchange's status changes on screen, the newly reached stepper step fills over .2s and the status line appears (§5). Both are off under `prefers-reduced-motion`. No page-load animations, parallax or auto-playing anything.
10. **Filters & sort combine:** search + type + mode + category + sort apply together; result count updates; "Clear all" always present; zero results shows the empty state.
11. **Test controls are not product.** Role/status/simulation switches live in Tweaks/dev tooling only; never in student UI.
12. **Efficiency for regular users:** the `/` search shortcut (§5) and full keyboard support everywhere. Patterns for features that are not built yet (schedule them in CLAUDE.md first):
    - **Saved listings** (P1): a Save toggle on the listing page and cards: outline bookmark icon + text "Save" / "Saved", `aria-pressed`. Never a heart or star.
    - **Recent searches:** the last 5 submitted searches, kept in this browser only (localStorage), listed under the search field when it has focus and is empty, with "Clear recent searches".
    - **Post a similar listing:** on your own listing page, opens the form prefilled from that listing; nothing is posted until the student submits.
13. **Help and documentation:** a plain help page, "How an exchange works" (HELP-01, §9), linked from the footer, the Request page and the What's next card. First-time hints: one dismissible inline note the first time a student opens the Request page and an Exchange page, remembered per browser. Never a tour, modal or coach marks. The Meeting card carries one quiet line of safe-handover guidance (meet at the listed campus spot, within campus hours).
14. **Clickable looks clickable at rest,** without hovering: links in running text are underlined; a clickable card's title is the link; tags (13px, no strong border) are never clickable and chips (44px, strong border) always are, so the two never share a look.

**HCI coverage map** (Nielsen's 10 heuristics, for the report; cite one only with a screenshot or a real test finding):

| Heuristic | Where it shows |
|---|---|
| 1. Visibility of system status | Status badge, stepper and History (§5); Exchanges count in the header; `aria-live` result counts; status line after every action |
| 2. Match with the real world | Vocabulary in §8; campus spots; registration numbers; "Wed 11 Nov" dates in campus time |
| 3. User control and freedom | Withdraw, cancel, archive, close; "Back to results"; undo on reversible actions; Esc closes popovers |
| 4. Consistency and standards | Tokens (§2); one badge style per status; labels and limits from the API |
| 5. Error prevention | Confirm panels; inline validation; limits from the API; profile check before forms (item 4) |
| 6. Recognition rather than recall | Chips and pickers; filters kept in the URL; saved contact prefill; recent searches and saved listings when built |
| 7. Flexibility and efficiency of use | `/` search shortcut; full keyboard support; Post a similar listing when built |
| 8. Aesthetic and minimalist design | §1; one primary button per view region; quiet optional suggestions |
| 9. Help users recognise and recover from errors | Error text says how to fix it; `role="alert"`; "show latest" on conflicts; invalid filters offer "Clear all" |
| 10. Help and documentation | HELP-01; first-time hints; safety notes on the listing page and Meeting card (item 13) |

## 8. Content & vocabulary
- Tagline: "Share what you know. Exchange what you need."
- Trust promises (landing): Campus members only · Private by default · No money, ever. Body copy says **"contact details"** (we share WhatsApp, Instagram or the university email), not "email and phone".
- Footer line: "SwapSpace is a campus pilot. Being a campus member is a signal, not a safety guarantee, so meet at a listed campus spot." Help link label: **How an exchange works**.
- Terms (use exactly): **Listing**, **Need**, **Exchange**, **Request exchange**, **Post** / "Post something", **Browse**, **My posts**, **Exchanges** (Received | Sent).
- Types: Physical item · Digital notes · Skill or help. Modes: Swap · Lend · Give away · Skill exchange · Free help. Statuses as in §5. Category names exactly as the API sends them (e.g. "Networks & Computer Systems", not "Networks").
- Never use: Message, chat, rating, stars, score, "criteria met", "verified student" as a guarantee, price/money words, "AI".
- Voice: plain, short, second person, no exclamation marks, no marketing superlatives. Say what happens next. Errors say how to fix.
- Dates: "Wed 11 Nov", times 24h "10:00", in campus time (PKT). Prototype dates assume today = Mon 9 Nov 2026; use real dates in the app.
- Sample names (Ali R., Sara K., Bilal A., Maryam S., Usman T., Hina M.) are placeholders in prototype/mocks only, and mock data is always labelled as sample data.

## 9. Screens and their roles
| ID | Screen | Key rules |
|---|---|---|
| PUB-01 | Landing | Real campus photo hero with two actions: **Browse resources** (primary) + **Offer something** (outline); recent listings (real listing photos or the neutral fallback); how it works (built from the real components: a NeedCard, a ListingCard, a StatusBadge and the Stepper, with sample data labelled as sample); trust band (`--color-band`); contained closing CTA; 3-column footer. **Light and dark.** |
| HOME-01 | Home | Welcome + big search + Post something (large primary) + Resources/Skills tiles + activity summary; then amber "Needs your action"; then quiet "Suggested for you" (reason, ✓ chips, Request exchange / View / Not useful + undo). |
| BRW-01 | Browse | Prominent search (with the "Press /" hint, §5) → Listings\|Needs → filters rail (Type, Exchange, Category, Clear all) + results (count, sort: Newest · Oldest · A to Z). Categories: the 6 most used as chips + "Show all categories (13)". Cards per §5–6; listing cards start with the media panel. Pagination below the grid. Designed at 390px (§4). |
| BRW-02 | Listing | Large photo (or fallback), title, highlighted exchange modes, about, read-only availability, quiet safety note; sticky owner card ("n active listings", **View profile** opens the person card) + 56px Request exchange; Report listing inline. No ratings/message. |
| EXC-01 | Request | Mode radio-cards, return date (chips + our calendar, lend only), swap: pick one of your own items to offer, note with counter, privacy notice, Send; success page with link to the exchange. No meeting time in the proposal. |
| EXC-02 | Exchanges | Received \| Sent tabs with "need you" counts, status filter chips, rows with badge + "your move" line. |
| EXC-03–06 | Exchange detail | Header + status, stepper, What's next panel (role × status), request details, History, Meeting card (none → suggested → confirmed; place/day/time chips + our picker), Contact card (locked → none → one-sided → revealed). |
| HELP-01 | How an exchange works (new 2026-11-10; add it to `docs/prototype-spec.md`) | One h1 and short sections: the four steps shown with the real Stepper and StatusBadge, what each side does at each step, when contact details are revealed, meeting safely at campus spots, how to cancel and how to report. Plain text, no illustrations, sample data labelled as sample. Open to signed-in and signed-out visitors. |

Not yet designed: profile (incl. photo upload and crop), post-a-listing form (incl. item photo), suggestions page, safety/report, moderation/admin, onboarding, notifications, saved listings, recent searches and Post a similar listing (patterns in §7.12), phone layouts for screens outside the exchange path (§4). Design them from §1–§8; do not invent new colours or components.

## 10. Implementation notes for Claude Code
- React + Vite + TS in `web/`. Style through the token CSS variables; component styles read tokens only. Light/dark via `[data-theme]`.
- Build the shared pieces once and reuse: `Button`, `Chip`, `SegmentedControl`, `Tag`, `StatusBadge`, `Avatar` (photo or initials), `Photo` (real image with fixed ratio + fallback), `Card`, `Row`, `Field` (label/help/error/counter), `EmptyState`, `Stepper`, `Timeline`, `ConfirmPanel`, `Toast`, `Header`, `DatePicker` / `TimeChips`.
- Data/rules come from the API (CLAUDE.md): `viewerCan`, status labels and limits, reason strings for suggestions, exchange state machine, contact reveal after mutual share. The UI never computes permissions.
- Before finishing any screen: keyboard-only pass, 360px (works, not polished; 390px designed for the exchange-path screens, §4) and 1366/1440px checks, both themes, contrast of any new colour pair, empty/error/loading states present, copy matches §8.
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
- **Prototype rendering fixes to carry over** (not design changes):
  - White text on brand buttons.
  - The overlaps on the Landing heading, the Request heading, the Exchange title and the History rows.
  - The broken pagination stub on Browse.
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
- **2026-11-10, design review with the user (Claude); reference canvas "SwapSpace — Browse page mockup". The user chose to adopt all of these:**
  - **Listing cards get a media panel again** (132px: the owner's photo, or a soft surface with the type icon). This reverses the 2026-11-09 change that dropped the strip: text-only grids looked plain. Needs keep no panel. Card images are no longer 16:10 (§6).
  - **Page titles are larger with tighter tracking** (36–52px, -0.03em); h2 and card titles get their own tracking (§3).
  - **`/` focuses search on Browse**, with a visible hint and an off switch in the account menu (needed for WCAG 2.1.4) (§5).
  - **Help:** new page HELP-01 "How an exchange works", first-time hints, one safe-handover line on the Meeting card, and a footer safety line (§7.13, §8, §9).
  - **Profile check before forms** instead of a failed submit (§7.4).
  - **One status-change motion cue** on the stepper, off under reduced motion (§7.9).
  - **Phone layouts:** the exchange path (Browse, Listing, Request, Exchanges, Exchange) is designed at 390px before the M7 tests. This replaces the blanket deferral of 2026-11-09 (§4).
  - **Clickable looks clickable at rest** (§7.14) and an **HCI coverage map** for the report (§7).
  - **Patterns only, not built:** saved listings, recent searches, Post a similar listing (§7.12). Schedule them in CLAUDE.md before building.
  - **Already in place, so unchanged:** the Exchanges count in the header, undo on dismissing a suggestion.
  - **Not taken from the mockup:** a tint colour per listing type (types stay neutral, §2: physical and digital share `--color-surface-muted`, skills use `--color-primary-soft`), its header layout, and its approximated border colours.
  - **Built the same day (Claude, branch `feat/design-refresh`):** everything above except the "patterns only" items.
    - The profile check already existed on Post a listing / Post a need. The Request page now also stops at the notice instead of submitting.
    - The status line joins the API's event text and `nextStep.label` ("You accepted. Agree where and when to meet").
    - The "Press /" hint is also hidden below 480px, so the placeholder stays readable.
    - On the listing page, the HTML itself is ordered title → owner card → details (not a CSS reorder), so reading and Tab order match what you see on a phone.
    - The landing's "How it works" shows a real NeedCard and ListingCard as a labelled sample. It isn't another stepper, because the hero example already shows one.
  - **2026-11-11, from the user's review of the built site:**
    - Availability in forms and the Browse filter is a few chips: Weekdays / Weekends × Morning / Afternoon / Evening, plus "Flexible". This replaced the 21-box grid. The read-only view is unchanged.
    - The account menu switch reads "Search with /" and is a real switch, not On/Off text.
    - **Campus is required**, like the display name. The profile has no "Not saying". Post a listing, Post a need, Request and Home show one shared "Add … first" card or notice naming what's missing (`ProfileSetupCard`).
    - **Suggestion cards match listing cards**:
      - They use the listing grid (same column width), the same 132px media panel and title style, and a whole-card link.
      - Cards in a row share one height, with the actions at the bottom.
      - At most 3 "why" chips plus "+N more".
      - "Why this suggestion?" opens a dialog (SUG-02), so a card never changes size.
      - The owner's exchange modes are no longer repeated (the listing page shows them).
    - **The trust band is contained**: same width and 20px corners as the closing box, with the three promises in one row. It used to run edge to edge, wider than everything else on the page.
  - **Known drift, not fixed here:** the PUB-01 and HOME-01 rows in §9 still describe the pre-redesign Landing hero actions and Home; the 2026-11-09 log entries above are the current truth.
- **2026-11-12, SAFE-01 Report dialog (Claude, M6b, branch `feat/web-report-dialog`):**
  - **Where:** a quiet "Report listing" / "Report need" link (§5 ghost/link, muted, flag icon, 44px target) at the bottom of the owner card, only when the API's `viewerCan.report` is true. On the exchange page, "Report <name>" sits in the person card and sends the exchange id with it. The person card (PROF-03) doesn't exist yet, so it isn't there.
  - **Dialog:** native `<dialog>` with a form. Radio reasons from `GET /report-options` (already filtered for listing / need / person), Details with a counter, and the reassurance line in a muted box **before** the buttons. Buttons: Cancel · **Send report** (primary, not danger: reporting isn't destructive). Focus starts on the first reason. Esc closes unless sending.
  - **"Details (required)"** appears when the chosen reason's `detailsRequired` is true (only Other). The rule comes from the API, so it's never hard-coded in React.
  - **After sending:** the link is replaced by a status line, "Thanks for reporting. A moderator will review it.", and focus moves to it. "Already reported" (409) shows the API's message in an info line, because it isn't a failure for the student. Other errors keep the dialog open with what was typed. The API's 400 messages appear under the matching field.
  - **`/help`:** the "Reporting a problem" placeholder became "How to report" (where the links are, what happens, who sees what). No separate `/safety` page.
  - Checked at 1366 and 390, light and dark (temporary preview page, deleted afterwards).
- **2026-11-12, MOD-01 / MOD-02 moderation screens (Claude, M6d, branch `feat/web-moderation`):**
  - **Door:** "Moderation" (shield icon) in the account menu, only when `GET /me` says `viewerCan.moderate`. Members who type `/moderation` see the ordinary "Page not found", matching the API's 404.
  - **Queue `/moderation`:** tabs Open · Dismissed · Resolved (labels from the API), a segmented filter All · Listings · Needs · People, and pagination, all in the URL. One card per case: type tag, the title (or person's name) as the card's only link, the owner, reason tags with counts ("Asking for money ×2"), then "2 reports · Waiting since 9 November" (open) or "Last report …" (closed). A badge shows when a post is already hidden, archived or the account is suspended. Empty: "No open reports". Previous results stay visible (dimmed) while a new tab loads.
  - **Case `/moderation/reports/:id`:** the same action-first layout as the listing page. The title and status badge come first; the "Decide" card is on the right (first on a phone) with only the actions `viewerCan` allows: Hide (primary, reversible), Dismiss, Suspend (admins), Restore. The main column has the reported post or person, "Report 1, 2, 3" with their details ("Who reported is never shown"), any linked exchange (third-person timeline, request note, "your first look was recorded"), and the staff history with internal notes.
  - **Action dialog:** what will happen in plain words (who sees what, what's cancelled, that it can be undone), then a reason radio list and an internal note with a counter. Suspend's confirm button is the danger style; the others aren't, because hiding can be undone. After success: "Action recorded: Hid the listing · Asking for money." A 409 (someone else acted first) closes the dialog, shows the API's message and reloads the case.
  - **Owner's page:** a warning alert "Hidden by a moderator: <rule>" replaces "This listing is archived", with the reason's label only.
  - Checked at 1366 and 390, light and dark, with the real app on a temporary page (deleted afterwards). Fixed during the check: the side card's alignment, the spacing under "Decide", and the dropped space before "×2" (a normal space vanishes at the edge of a flex item; it's a non-breaking space now).
- **2026-11-12, ADM-01–03 admin screens + audit log (Claude, M6f, branch `feat/web-admin`):**
  - **Door:** "Admin" (lock icon) in the account menu when `GET /me` says `viewerCan.administer`. Members see "Page not found"; moderators who type the address see "Admins only" (the API's 404 / 403). `/admin` opens Accounts. One "Admin" title with tabs: Accounts · Categories · Campus spots · Audit log.
  - **Accounts `/admin/users`:** a search box (registration number, email or name) and two segmented filters (role, status), all in the URL. One card per account: name ("(you)" on your own), email with the registration number uppercase, a role badge or the brand-filled **Super admin** badge, Suspended, campus and join date. Buttons come only from the row's `viewerCan` (Change role, Reinstate, Suspend in danger text, Make super admin). Where there are none, one line says why: your own account, the super admin's, or "only the super admin manages admins".
  - **Account dialogs** (one `FormDialog`): what will happen in plain words, the new role (admin offered only when allowed), a reason from the API's list, and an internal note. Suspend and handover use the danger button. After a handover, the page reloads your own rights and the list.
  - **Categories / Campus spots:** "Add …" (primary, top right), then one card per item with how many posts / meetings use it (the reason it can only be hidden), its link key (categories), Edit and Hide / Show again. Hidden items sit on the muted surface with a "Hidden" badge. Each dialog says what hiding does; the note is optional.
  - **Audit log:** filter by action (`SelectMenu`), newest first. Each entry: **what** · on what (a link for posts), the reason, before → after in words ("Role: member → moderator"), the note, and who and when.
  - Checked at 1366 and 390, light and dark, with the real app on a temporary page (deleted). Fixed during the check: the role filter ran off a phone screen (the segmented control now wraps), the wording on your own row, and "Other" listed before the person-only reason in the suspend list.
- **2026-11-12, appeals of hidden posts + support email (Claude, M6g web, branch `feat/web-appeals`):**
  - **Owner's page:** under "Hidden by a moderator: <rule>", a plain line "Think this was a mistake? You can ask for a review until <date>. A different moderator will look at it." and a secondary **Ask for a review** button, only when the API says `viewerCan.appeal`. The form (`FormDialog`): what happens and that you can ask once, then "Your message" with a counter (limits from `/report-options`). Sent: the button is replaced by a focused status line, and the page refreshes in place (no loading screen). Waiting: an info line with the date. Decided: "**Hide upheld** on <date>: <reason>." and "A decision on a review is final." Too late: a muted line with the end date. 409 (already asked / restored / too late) = the API's words. Staff looking at the post see the appeal's status, never the button.
  - **`/moderation` has two sections** as tabs, **Reports · Appeals** (`ModerationHeader`, like the admin header). The report status became a segmented control next to the type filter (same URLs).
  - **Appeals `/moderation/appeals`** (MOD-03): Waiting / Decided (segmented, in the URL). One card per appeal: type tag + status badge, the post's title (link), owner and date, **Hidden for** (rule · who · when), **Internal note**, the owner's message as a quote, "Open the reports and history" (the case), then **Restore the listing / need** (primary) and **Keep it hidden** (secondary). When you can't decide, a sentence says why ("You hid this post, so another staff member has to review it."). One dialog per outcome: what happens in plain words, a reason from the API's list for that outcome, the internal note. After deciding: a focused status line in the API's labels, and the list reloads with the old one dimmed.
  - **Suspended screen:** when the API has `supportEmail` (public `/auth/config`), an **Email <address>** button (mailto with a subject) next to Log out; the API's message already names the address.
  - Checked at 1366 and 390, light and dark, with the real app on a temporary page (deleted). Fixed during the check: the clock icon of the "waiting" line sat on its own row (long one-sentence lines now use the report message's layout), and "Their note" became "Internal note".

- **2026-11-13, profile details (PRF-01 / PRF-02, user request "details like a professional app; the student chooses who sees the photo"):**
  - **Profile form `/profile`:** one form, two cards. **About you** (everyone sees it): display name, **Headline** (one line under the name, "like on a CV", 80 chars), bio, campus. **Study and languages** (all optional): programme (`SelectMenu`, list managed by admins), current semester, languages (chips, up to 6), gender (Female / Male / Prefer not to say). One save bar under both cards.
  - **"Who can see your …"** under every detail: Everyone on campus · Exchange partners · Only me, as chips on a muted panel, with the chosen option's meaning as the hint (all from `/profile-options`). Gender starts at Only me. Staff see partner-level details, never "Only me".
  - **Suggestions from the registration number** (SP24-BCS-084): "From your registration number: **Semester 6** · Use it". Never saved without the student pressing Use it and Save.
  - "Prefer not to say" appears in a picker only once something is chosen, so an empty picker shows its placeholder.
  - The preview card shows exactly what everyone sees (partners-only and private details are left out, and it says so).
  - **Public profile `/people/:id`:** heading card (avatar, name 36–52px, headline, campus · member since, "You've exchanged before" badge), About, Study and languages (only what the API sent), an "On SwapSpace" card (active listings, open needs, the trust line, Report <name>). Your own page says who sees each detail and links to Edit. Owner names on listing, need and exchange pages link here.
  - **Admin → Programmes** tab (ADM-05): the shared reference list with a **Code** (as in registration numbers, set once) instead of a link key, and no description.
  - Checked at 1366 and 390, light and dark, with the real app on a temporary page.

- **2026-11-13, profile photo (PRF-01 photo card, MOD-04):**
  - **`Avatar`** (`components/ui/Avatar.tsx`) everywhere a person appears: the approved photo when the API sends `photoUrl`, else initials; always `aria-hidden` (the name is next to it); an expired link falls back to initials.
  - **Photo card** at the top of `/profile`, outside the form (its actions save at once): big avatar + "Approved · Seen by: …", a dashed "Waiting for approval" row with the new photo ("Only you can see it… Your current photo stays until then"), the last "no" as a warning box in the API's words, Add / Replace photo, Remove photo (confirm), "Who can see your photo" chips.
  - **Upload dialog**: why + the rules (from the API) first, then a dashed "Choose a photo" area, then the cropper: square frame, dimmed corners outside the round avatar, a dashed face oval, drag / arrow keys / zoom slider; who sees it; the confirmation checkbox every time; "Send for approval". Wrong type, too small or too big are caught before uploading; the API's message is shown otherwise.
  - **Moderation → Photos**: Waiting / Approved; one card per photo (10rem square image, name → profile, registration email, sent date, "Seen by"); Approve (one click; reversible with Remove), Don't approve / Remove photo with the rule broken (+ note for Remove); your own photo shows why you can't decide. The rules students agreed to are in a disclosure above the list.
  - Checked at 1366 and 390, light and dark, with the real app on a temporary page (abstract placeholder images, no faces).
  - **Same day, user decision: no approval step for the pilot** (nobody can verify students in person yet). With `PHOTO_REVIEW` off (default) the dialog says "It shows right away; moderators remove photos that break these rules" and the button reads **Use this photo**; the card badge says **On your profile**; Moderation → Photos lists live photos (newest first) with Remove only, no Waiting tab. With review on, everything above comes back.

- **2026-11-13, landing and footer polish (user feedback: the closing button sat awkwardly; landing and footer should look more professional):**
  - **Closing box:** the button keeps its own size at the far right (a rule meant for the text column had given it half the box); more padding; the heading wraps at ~22 characters. No second "Log in" here: the header and hero already have one.
  - **Resources / Skills panels:** an icon tile, the eyebrow, the heading, one sentence on how it works, and example **tags** (not chips: not clickable) aligned at the bottom of both panels, so the two boxes are equally full.
  - **Footer:** surface background; brand + tagline (Fraunces) + the safety line; two columns, **Help** (How it works for visitors, How an exchange works, Changing your mind, System status) and **Trust and safety** (Our promises for visitors, Meeting safely, When contacts are shared, How to report), each linking to sections of `/help`; a bottom bar "© year SwapSpace · A student pilot for one campus" and "No money, no ads. Campus email only." Stacks on phones, brand on its own row on tablets, 3 columns from 1024px.
  - Links to a section (`/help#report-heading`, `/#trust`) now scroll to it after navigating, stopping below the sticky header.
  - Checked at 1366 (light, dark) and 390 (dark).

- **2026-11-13, compact Study and languages (user feedback: "too expanded", should look like professional sites):**
  - "Who can see your …" is now a **small pill menu in the field's label row** (`SelectMenu compact`: icon + current choice + chevron; the menu shows each option's meaning from the API), not a muted panel of three chips under every field. Same pill for the photo, next to its status badge (saves at once).
  - Programme and Current semester **side by side** from 640px; Languages and Gender full width below. No separators between fields; the card reads as one compact form.
  - Chip groups with a control on their label row draw a plain label row and keep the real `<legend>` for screen readers (a legend can't reliably share a row). Label rows wrap on phones (pill under the label).
  - Checked at 1366 (light, menu open) and 390.
  - **Same day, second pass (user: "still clutter, three visibility settings; the language badges"):** **one** "Who can see these details" pill in the section header covers programme, semester, languages and gender (the photo keeps its own). The API still stores one setting per detail; the website writes the same value to all four, and filling in a detail puts it under the shared setting. If old data differs, the pill says "Mixed: choose one". Empty details are ignored when showing the setting. **Languages:** an "Add a language" menu plus the chosen ones as small tags with a remove (×) button, instead of 11 chips. **Gender:** a dropdown. The four fields sit in a 2×2 grid. Suggestions read as one sentence: "Suggested from your registration number: **Use Semester 6**".
  - **Same day, user request: edit the photo from the avatar.** No more Add / Replace / Remove buttons. Your own avatar carries a small round **pencil** on its frame (bottom right, brand colour, 2px surface ring). On `/profile` it opens the upload dialog when there is no photo, or a small menu (**Upload a new photo** · **Remove photo**, WAI-ARIA menu button: arrows, Esc back to the pencil) when there is one. On Home's welcome and on your own public profile the pencil links to `/profile#photo` (the photo card). Other people's avatars never show it.
- **2026-11-15, user feedback: card tags on one line.** In a row of listing / need cards the tags (Lend, Swap, Condition…) sat at different heights, because they followed descriptions of different lengths. Now the tag list is pushed to the bottom of the card, right above the footer, so tags line up across a row. The footer is always one line: a long name is cut with "…", the date never wraps under it. Checked at 1366 and 390.
- **2026-11-15, responsive pass (user: "extra space left and right"; check phones, tablets, 13/15-inch, large monitors).** Every screen loaded at 360, 390, 768, 1024, 1280, 1440, 1728, 1920 and 2560px and measured for sideways overflow.
  - **Content width grows on large monitors:** `--content-width: clamp(78rem, 82vw, 96rem)`. Up to ~1500px windows nothing changes (1248px); at 1920px the content is 1536px (Browse shows 4 cards per row, margins 10% instead of 17%). Reading pages keep their own narrower limits.
  - **Header:** at 768–1023px the links sit closer, so Post and the avatar no longer drop to a second row. Under 400px: brand + Post + avatar on one row, the four links on one row (was three rows).
  - **360px overflows fixed:** the need page side card (grid columns are now `minmax(0, 1fr)`; full-width buttons may wrap) and the Moderation tabs (segmented control wraps).
  - **Home uses the standard width too** (same day, user: "Home still sits in the middle"): the old 1120px limit on Home is gone, so Home, Browse and the header share one left and right edge. Only the Post chooser and System status stay narrow on purpose (two choices / a short list).
