# SwapSpace design system (as built, M1–M3): SUPERSEDED

> **Replaced on 2026-11-09 by [`DESIGN.md`](../DESIGN.md)** (the user's design: paper + forest green, flat, Fraunces + Atkinson Hyperlegible Next, real photos only). This file is kept as a record of the first code prototype (indigo gradients, glass, Geist/Bricolage) for the HCI report. Don't build new screens from it.

This document describes the design system the website uses **today**, taken from the code (`web/src/styles/tokens.css`, `web/src/index.css`, `web/src/components/`). It's the starting point for the UI/UX design work (Figma) and for the HCI report. The honest order of events: the **code prototype came first**, and Figma screens will be made from it.

> Source of truth: if this file and `tokens.css` ever disagree, the code wins. Update this file when tokens change.

---

## 1. Design goals

| Goal | How it shows up |
|---|---|
| **Sleek and modern, not template-looking** | Indigo-to-violet brand gradient, soft background glows, frosted header, a display font for headings, an italic serif accent in hero text |
| **Two equal themes** | Light and dark are both first-class. Every colour is a token with a value per theme; components never use raw colours |
| **Accessible by default (WCAG 2.2 AA)** | Every text/background pair measured in both themes (text ≥ 4.5:1, borders and focus rings ≥ 3:1), 44 px touch targets, visible focus everywhere, reduced-motion support |
| **Consistency (HCI)** | Same status names, colours and actions on every screen; one component per job (one dropdown, one dialog, one card style) |
| **Thin client** | Labels and rules (types, modes, statuses) come from the API (`/listing-options`), so the UI never invents business meaning |
| **Works at every width** | Checked at ~390 (phone), 768 (tablet), 1366 (laptop), 1920 px (large monitor) |

---

## 2. Brand

- **Name:** SwapSpace. **Tagline:** *Share what you know. Exchange what you need.*
- **Logo mark:** inline SVG (`LogoMark` in `Icon.tsx`) on the brand gradient; the word "SwapSpace" hides below 36 rem (576 px) so the header never overflows.
- **Voice:** short, plain, friendly, second person ("Post a listing", "Yes, close it"). Error messages say what to do next ("Add a display name to your profile before posting"). No jargon, no blame.
- **Signature visuals:** brand gradient (buttons, avatars), gradient text for the key words in headings, Instrument Serif italic accent words, a faint dot grid and colour glows in the background.

---

## 3. Colour tokens

Set on `<html data-theme="light|dark">` before first paint (no flash); default follows the OS setting, the user can switch with the theme toggle.

### Surfaces and text

| Token | Light | Dark | Use / measured contrast |
|---|---|---|---|
| `--color-bg` | `#f7f7fb` | `#0b0c16` | page background |
| `--color-surface` | `#ffffff` | `#131424` | cards, inputs, menus |
| `--color-surface-muted` | `#f1f1f8` | `#1b1c30` | hover fills, code, segmented track |
| `--color-surface-glass` | white 72 % | `#131424` 70 % | frosted sticky header |
| `--color-border` | `#e4e4ef` | `#262840` | card and divider lines (decorative) |
| `--color-border-strong` | `#8a8ca6` | `#646787` | input borders, 3.3:1 |
| `--color-text` | `#0e0f1f` | `#eceefe` | body text, 17.8:1 / 16.9:1 |
| `--color-text-muted` | `#4d4f68` | `#a4a7c4` | secondary text, 7.5:1 / 8.3:1 |
| `--color-placeholder` | `#6a6c85` | `#8c8fae` | input placeholders, 5.1:1 / 5.8:1 |

### Brand and accent

| Token | Light | Dark | Use |
|---|---|---|---|
| `--color-primary` | `#4f46e5` | `#a5b4fc` | links, active states (5.9:1 / 9.8:1) |
| `--color-primary-hover` | `#4338ca` | `#c7d2fe` | link hover |
| `--color-primary-soft` / `-soft-text` | `#eef0ff` / `#3730a3` | `#1f1d4a` / `#c7d2fe` | soft chips, skill type pill |
| `--gradient-brand` | `#4f46e5 → #6640e9 → #7c3aed` (120°) | same | primary buttons, avatars (white text ≥ 5.7:1) |
| `--gradient-text` | `#4f46e5 → #7c3aed → #0f766e` | `#a5b4fc → #c4b5fd → #5eead4` | highlighted heading words (every stop ≥ 5.1:1) |
| `--color-accent` / `-soft` | `#0f766e` / `#ccfbf1` | `#5eead4` / `#0f2e2b` | teal secondary accent |
| `--color-focus` | `#3730a3` | `#a5b4fc` | 3 px focus ring |
| `--glow-1/2/3` | indigo / teal / purple, 16–28 % | | background glows (decorative) |

### Status colours (badges, alerts, pills)

| Tone | Light bg / text | Dark bg / text | Used for |
|---|---|---|---|
| success | `#dcfce7` / `#14532d` | `#0f2a1d` / `#86efac` | Active, Open, Digital notes pill, success alerts |
| warning | `#fef3c7` / `#78350f` | `#2d2209` / `#fcd34d` | **Need** pill, warnings |
| danger | `#fee2e2` / `#991b1b` | `#341317` / `#fca5a5` | errors, destructive confirms |
| `--color-danger-solid` | `#b91c1c` | `#dc2626` | filled danger buttons (white text 6.5:1 / 4.8:1) |
| info | `#eef0ff` / `#3730a3` | `#1f1d4a` / `#c7d2fe` | Physical item pill, info alerts |
| neutral | surface-muted + border | | Archived, Closed |

**Rule:** colour is never the only signal. Every badge and pill also has a word (and usually an icon).

---

## 4. Typography

| Role | Font | Notes |
|---|---|---|
| Body and UI | **Geist** (variable) | 16 px base, line height 1.6 |
| Headings (h1–h3) | **Bricolage Grotesque** (variable) | weight 700 (h3 650), tight tracking −0.025em, line height 1.12, `text-wrap: balance` |
| Accent words | **Instrument Serif** italic | only in hero/marketing headings, never for UI text |

Self-hosted via `@fontsource` packages (no Google Fonts request, works offline in dev).

**Scale** (rem, so it grows with the user's browser font size):

| Token | Size | Use |
|---|---|---|
| `--text-xs` | 13 px | pills, avatar initials, meta |
| `--text-sm` | 14 px | labels, hints, small buttons |
| `--text-base` | 16 px | body |
| `--text-lg` | 18 px | h3 |
| `--text-xl` | 24 px | h2 |
| `--text-2xl` | 28 → 36 px fluid | h1 (page titles) |
| `--text-hero` | 40 → 72 px fluid | home hero only |

---

## 5. Space, shape, depth, layout

- **Spacing:** 4 px grid: `--space-1` 4 · 2 8 · 3 12 · 4 16 · 5 20 · 6 24 · 8 32 · 10 40 · 12 48 · 16 64 · 20 80 px.
- **Radius:** `sm` 10 px (focus ring, small items) · default 14 px (inputs, alerts) · `lg` 20 px (cards) · `xl` 28 px (large panels) · `full` (buttons, pills, avatars, segmented control).
- **Shadows:** `--shadow-sm` (resting cards), `--shadow` (elevated), `--shadow-lg` (hovered interactive cards, indigo-tinted), `--shadow-button` (gradient buttons, coloured glow). Dark theme uses deeper black shadows.
- **Layout:** content max width 76 rem (1216 px); side padding 16 px (phone) → 24 px (≥ 640 px) → 32 px (≥ 1280 px). Narrow pages (forms, detail) 46 rem (736 px). Header height 68 px, sticky.
- **Touch target:** 44 px minimum (`--touch-target`); small buttons 40 px.

### Breakpoints (mobile first)

| Width | What changes |
|---|---|
| < 26 rem (416 px) | tightest header (icons only) |
| ≥ 36 rem (576 px) | brand name visible in header |
| ≥ 40 rem (640 px) | wider padding, 2-column card grids |
| ≥ 48 rem (768 px) | "My posts" appears in header; more grid columns |
| ≥ 64 rem (1024 px) | desktop: header labels, auth split layout, browse filters as a side panel (below: a disclosure), sticky live preview beside forms (below: preview under the form) |
| ≥ 80 rem (1280 px) | widest padding and grids |

Only the profile chip's name may shrink in the header; everything else keeps its size, so the header can't overflow.

---

## 6. Backgrounds, decoration and motion

- **Page background:** three large radial colour glows fixed behind everything (`body::before`, never blocks clicks).
- **Dot grid:** faint 1 px dots that fade at the edges (home hero, auth aside).
- **Header:** frosted glass (`surface-glass` + backdrop blur), sticky.
- **Auth pages (≥ 1024 px):** split layout; left panel is a deep indigo→violet gradient with glows and dots, white text; right panel holds the form.
- **Signed-in home:** gradient "welcome" banner with the avatar and the user's email.
- **Motion:** short and functional: 150 ms on buttons/inputs (hover lifts the button by 1 px, the trailing arrow nudges 2 px), 200 ms on interactive cards (lift 3 px + larger shadow) and theme changes. **`prefers-reduced-motion`** turns all animation and transitions off.

---

## 7. Components

All in `web/src/components/ui/` (generic) and `web/src/components/listings/` (domain).

| Component | Anatomy and states | Accessibility notes |
|---|---|---|
| **Button** | pill shape; variants: primary (gradient), `--secondary` (surface + border), `--ghost` (transparent), `--light` (on dark panels), danger (solid red); sizes `--sm` 40 px, default 44 px, `--lg` 52 px, `--block`; optional leading/trailing icon; disabled = no lift, no shadow; loading shows a spinner | real `<button>` / `<a>`; focus ring |
| **Link button** | text-only action inside sentences | |
| **Card** | surface, 20 px radius, 24 px padding, border + small shadow; `--elevated`; `--interactive` lifts on hover | whole-card link via the title link |
| **Badge** | small pill with dot; tones success / warning / danger / info / neutral | text always present |
| **Type pill** | icon + type label: Physical item (info, calculator icon), Digital notes (success, file icon), Skill (primary-soft, sparkles icon), **Need** (warning/amber) | |
| **Tag** | outlined chip for exchange modes; `--quiet` (dashed) for secondary facts like condition | list with `aria-label` |
| **Alert** | icon + title + text; tones error / success / info / warning | errors `role="alert"` (read at once), others `role="status"` (polite) |
| **Text field, Text area, Password field, Checkbox field** | label above, hint below label, error below field (red, with icon), optional counter ("120/2000") | `aria-describedby` links hint + error; `aria-invalid` |
| **ChoiceGroup** | radio or checkbox **cards** (title + description, e.g. listing type) or **chips** (e.g. exchange modes); real inputs kept for keyboards, visually hidden | fieldset + legend |
| **SelectMenu** (own dropdown) | button showing the value + chevron; listbox with option **name + description**; same look in every browser and theme. Used instead of native `<select>` | WAI-ARIA select-only combobox (arrows, Home/End, type-ahead, Esc) |
| **AvailabilityGrid** | 7 days (rows) × morning/afternoon/evening (columns); day or part headers toggle a whole row/column; read-only small version on detail pages | checkbox grid; detail page adds a sentence for screen readers ("Free Monday mornings and…") |
| **Segmented control** | pill track with 2 options (Listings \| Needs); active item raised on surface | links with `aria-current="page"` |
| **Tabs** | underlined row (Active \| Archived on My posts) | |
| **ConfirmDialog** | native `<dialog>`: title, consequence text, Cancel + confirm with a **specific** verb ("Yes, archive it", "Yes, close it") | `showModal()`: page behind is inert, Tab stays inside, Esc cancels |
| **Pagination** | Previous / page x of y / Next | links, so pages are shareable |
| **EmptyState / ErrorState / LoadingScreen / Spinner** | icon + title + text + action; error offers Retry | spinner has a text label |
| **Avatar** | initials on brand gradient, ring in surface colour; `--sm` variant. (Profile photos replace initials after M4) | decorative (`aria-hidden`), name shown next to it |
| **ListingCard / NeedCard** | type pill + category → title (link) → 2-line description → tags (modes, condition) → footer: owner avatar + name, "Posted <date>" | heading level configurable per page |
| **ListingForm / NeedForm** | sections built from `/listing-options`: type cards, category SelectMenu, title, description with counter, mode chips limited to the type, condition, rights checkbox (digital), availability grid; **live preview card** beside the form (desktop, sticky) or under it | server errors shown per field |
| **Icons** | ~35 inline SVG icons, 24 px grid, 1.8 px stroke, round caps (no icon library) | decorative by default; text carries meaning |

---

## 8. Patterns

- **Status vocabulary (same everywhere):** Active / Archived (listings), Open / Closed (needs). Exchange statuses come next (see §10).
- **Forms:** label always visible (never placeholder-only); hint before the field; errors next to the field that caused them, in words, with the API's message; counters for long text; a live preview so students see how others will see their post (HCI: visibility, error prevention).
- **Irreversible actions:** always a confirm dialog with a specific verb; destructive buttons use danger-solid.
- **Every data screen has four states:** loading (spinner or dimmed previous results with `aria-busy`), empty (friendly explanation + the next action), error (what happened + Retry), success.
- **Browse:** search on submit, filters apply at once; all state in the URL (shareable, back button works); previous results stay visible (dimmed) while new ones load; "Back to results" on detail pages.
- **Navigation:** header = Browse · My posts (≥ 768 px) · **Post** (primary) · profile chip · Log out. One place per job: Browse (Listings | Needs), Post (chooser: offer or ask), My posts (Listings | Needs).
- **No native date/time or select controls:** own accessible components, so every browser looks the same.
- **Privacy in the UI:** emails shown only to their owner; registration-number emails displayed uppercase (`FA21-BCS-001@cuiatd.edu.pk`) but stored lowercase.

---

## 9. Screens built so far

| Route | Screen |
|---|---|
| `/` | Home: signed out = hero + showcase + sections; signed in = welcome banner + quick actions |
| `/signup`, `/login`, `/signup/check-email`, `/auth/confirmed` | Auth (split layout on desktop) |
| `/profile` | Profile form + live preview |
| `/post` | Chooser: offer something or ask for something |
| `/listings`, `/needs` | Browse with tabs, search, filters, pagination |
| `/listings/new`, `/listings/:id`, `/listings/:id/edit` | Post, view, edit a listing |
| `/needs/new`, `/needs/:id`, `/needs/:id/edit` | Post, view, edit a need |
| `/me/listings`, `/me/needs` | My posts (Active / Archived, Open / Closed) |
| `/status`, `*` | System status, 404 |

---

## 10. Next screens to design (M4, exchange workflow)

The API for these is being built now; the screens wait for your designs. Spec: `docs/exchange-flow.md`.

1. **"Request exchange" form** (from a listing page): choose a mode (only the listing's modes), a note (10–500 chars), for a *swap* pick one of your own items, for a *lend* pick a return date.
2. **Exchanges page:** Received | Sent, each request as a card with a status badge, the listing, the other person and the last change.
3. **Exchange page:** status **timeline** (from events), the actions the API allows right now (`viewerCan`: Accept, Reject, Withdraw, Cancel, Mark as started, Confirm completed), meeting plan card, contact card, safety tips.
4. **Meeting card + `DateTimePicker`** (own calendar grid + time choices, WAI-ARIA date picker pattern): campus spot + date/time, or "online, arranged between you".
5. **Contact card:** share my WhatsApp / Instagram / uni email for this exchange; theirs appears only once both have shared; notice "Only share with people you're comfortable meeting. You can report misuse."; "Message on WhatsApp" button.

**Proposed exchange status colours** (to confirm in your design):

| Status | Tone | Why |
|---|---|---|
| Pending | warning (amber) | waiting for someone |
| Accepted | info (indigo) | agreed, planning |
| In progress | info + icon (or accent teal) | happening now |
| Completed | success (green) | done |
| Rejected | danger (red) | ended by the owner |
| Cancelled | neutral (grey) | ended, no blame |

---

## 11. Known gaps

- The visual check of the M3 screens at 390 / 768 / 1366 / 1920 px in both themes still needs to be done by hand (automated screenshots were blocked in the dev environment).
- No Figma file yet; this document plus the live site are the reference.
- Profile photos (after M4) will replace initials in every avatar, including the home welcome banner.
