# SwapSpace DESIGN.md (v3)

Single source of truth for UI. Read before touching any `web/` screen. If a rule here conflicts with a guess, the rule wins. If something is missing, extend the nearest pattern and add it here.

**v3, 2026-11-15 (user decision).** This file replaces the v2 look (paper + forest green + amber, Fraunces + Atkinson Hyperlegible Next, flat with no shadows). The user reviewed the built site, found it too basic, and chose a new direction from a live prototype: neutral white/black canvas, very large tight type, the product itself as imagery, two signal colours (electric blue and coral), real motion, light and dark.

- **Reference prototype:** was `docs/prototypes/landing-v3.html` (removed 2026-11-16 after the build; in git history) (the "SwapSpace Landing Prototype" page: one HTML file with all CSS and JS). It shows the look and the motion. This file states the rules. Where the two differ, this file wins; known differences are listed in §14.
- **History:** move the old `DESIGN.md` to `docs/design-v2.md` and keep it as history.
- **Scope:** website (`web/`) and Flutter mobile app (`mobile/`, Android & iOS, using the same v3 tokens, Geist typography, and mobile UX patterns). Past Papers is v2 of the product: do not design it.
- **What v3 does not change:** routes, screen IDs, API contracts, labels and limits from the API, `viewerCan`, vocabulary, the HCI rules, and class names where they can be kept. v3 changes how things look and move, not what they do. Screen list and flows stay in `docs/prototype-spec.md`; this file wins on look and wording.

---

## 1. Character

Confident, clean, product-first. A white (or near-black) canvas, one typeface set very large and tight, generous space, and the app's own cards as the pictures. Two colours carry the product's idea:

- **Blue = what students offer**, and every action.
- **Coral = what students need.**

They meet in only two places (the landing hero stage and the closing panel). Everything else stays neutral, so the colour means something when it appears.

**Never use:** gradient text; gradient buttons or card backgrounds; purple or violet as an accent; glows outside the two places in §2.4; glass/blur outside the sticky header and dialog backdrop; drop shadows on resting cards; dot grids; sparkle/magic icons; emoji as UI; illustrations or clip-art; stock photos; AI-generated images; fake stats; fake testimonials; ratings or star scores; "match %" scores; "AI-powered" language; italic for emphasis.

**Always:** tokens instead of hex; one primary action per view region; real content from the spec; sample data labelled as sample; text + icon for every state; both themes on every screen.

---

## 2. Colour

Use the token file (`web/src/styles/tokens.css`). Never hardcode hex in components. Token names are kept from v2 wherever possible so the reskin is mostly a change of values. Tokens marked **(new)** must be added.

### 2.1 Tokens

| Role | Light | Dark | Repo token |
|---|---|---|---|
| Page background (landing, auth, help) | `#FFFFFF` | `#050608` | `--color-bg` |
| Page background (signed-in app), alternate sections | `#F4F5F8` | `#0B0C10` | `--color-bg-alt` **(new)** |
| Surface (cards, inputs, menus, dialogs) | `#FFFFFF` | `#12141A` | `--color-surface` |
| Muted surface (pills, inner panels, icon tiles) | `#F1F2F6` | `#1B1E26` | `--color-surface-muted` |
| Border (cards, dividers, non-clickable tags) | `#E4E6EC` | `#262A33` | `--color-border` |
| Border strong (inputs, chips, outline buttons) | `#7E8494` | `#6B7284` | `--color-border-strong` |
| Text | `#0B0C10` | `#F4F5F8` | `--color-text` |
| Text muted | `#5C6070` | `#A0A5B4` | `--color-text-muted` |
| Text faint (large display text only, §2.3) | `#848999` | `#666B7C` | `--color-text-faint` **(new)** |
| Primary (links, active text, focus ring) | `#1F35FF` | `#8C9AFF` | `--color-primary` / `--color-focus` |
| Brand fill (primary buttons, count badge, pressed chip) | `#1F35FF` | `#3D52FF` | `--color-brand` |
| Brand hover fill | `#1428D9` | `#4A5EFF` | `--color-brand-hover` |
| Primary soft (selected card, offer media, info panel) | `#E9ECFF` | `#161A3D` | `--color-primary-soft` |
| Text on brand | `#FFFFFF` | `#FFFFFF` | `--color-on-brand` |
| Need accent text / bg (coral) | `#C2330F` / `#FFE8E0` | `#FF9477` / `#2E1610` | `--color-need`, `--color-need-soft` |
| Need solid (landing tile, hero word) / text on it | `#FF5B3A` / `#160703` | `#FF6A4A` / `#160703` | `--color-need-solid`, `--color-on-need` **(new)** |
| Success text / bg | `#14532D` / `#DCFCE7` | `#86EFAC` / `#0F2A1D` | `--color-success-*` |
| Warning text / bg | `#8A3B0A` / `#FEF3C7` | `#FCD34D` / `#2D2209` | `--color-warning-*` |
| Danger text / bg (crimson, not orange-red) | `#9F1239` / `#FFE4E6` | `#FDA4AF` / `#3A0F1C` | `--color-danger-*` |
| Danger solid (destructive button) | `#BE123C` | `#E11D48` | `--color-danger-solid` |
| Info text / bg | `#2233B8` / `#E9ECFF` | `#A9B4FF` / `#161A3D` | `--color-info-*` |
| Band (always-dark section) bg | `#07080C` | `#0B0C10` | `--color-band` |
| Band text / body | `#F4F5F8` / `#A0A5B4` | same | `--color-band-text`, `--color-band-muted` |
| Band card / edge | `#12141A` / `#262A33` | `#14171E` / `#262A33` | `--color-band-card` **(new)**, `--color-band-edge` |
| Band accent (eyebrow, links, focus inside band and stage) | `#8C9AFF` | `#8C9AFF` | `--color-band-accent` (replaces `--color-band-icon`) |
| Stage (landing product stage, closing panel) bg / border | `#07080C` / none | `#0B0D12` / `#262A33` | `--color-stage`, `--color-stage-border` **(new)** |
| Glow lights (stage and closing only) | `#FF5B3A`, `#2F45FF` | same | `--color-glow-need`, `--color-glow-offer` **(new)** |
| Sticky header background (with blur) | `rgba(255,255,255,.76)` | `rgba(5,6,8,.72)` | `--color-nav-bg` **(new)** |
| Dialog backdrop | `rgba(11,12,16,.45)` | `rgba(0,0,0,.6)` | `--color-overlay` **(new)** |

Removed: `--color-band-icon` (gold), and any leftover `--color-offer*`.

### 2.2 Measured contrast (2026-11-15, WCAG formula, light / dark)

All pairs below pass AA for their use (4.5:1 text, 3:1 large text and UI borders). Re-measure any new pair before using it.

| Pair | Light | Dark |
|---|---|---|
| Text on bg / bg-alt / surface / surface-muted | 19.6 / 17.9 / 19.6 / 17.5 | 18.6 / 17.9 / 16.9 / 15.3 |
| Muted on bg / bg-alt / surface / surface-muted | 6.3 / 5.7 / 6.3 / 5.6 | 8.2 / 8.0 / 7.5 / 6.8 |
| Faint on bg / bg-alt (large text only) | 3.5 / 3.2 | 3.8 / 3.7 |
| Primary on bg / bg-alt / surface-muted / primary-soft | 7.0 / 6.4 / 6.2 / 6.0 | 7.9 / 7.6 / 6.5 / 6.6 |
| White on brand / brand hover | 7.0 / 9.0 | 5.5 / 4.8 |
| Border strong on surface / bg-alt / surface-muted | 3.7 / 3.4 / 3.3 | 3.8 / 4.1 / 3.5 |
| Need text on need-soft / surface | 4.7 / 5.6 | 7.9 / 8.6 |
| On-need text on need-solid | 6.4 | 7.0 |
| Need-solid as large text on bg (hero word) | 3.1 | 7.2 |
| Success / warning / info text on own bg | 8.3 / 7.0 / 8.0 | 10.9 / 10.8 / 8.5 |
| Danger text on danger bg; white on danger solid | 6.7; 6.3 | 8.8; 4.7 |
| Band text / band muted / band accent on band | 18.4 / 8.1 / 7.8 | 17.9 / 8.0 / 7.6 |
| Band muted / band accent on band card | 7.5 / 7.2 | 7.3 / 7.0 |

### 2.3 Rules for colour

- **Blue is for actions and offers.** Primary buttons, links, focus, pressed chips, the stepper, the offer media panel, the `in_progress` badge.
- **Coral is only for needs.** The "Need" pill, the Your need ⇄ Offer reason box in suggestions, the landing's needs tile and the hero word "need". Never for buttons, errors, status or decoration.
- **Danger is crimson on purpose,** so "Declined" and errors never read as the coral Need label. The Declined badge always has its ✕ icon and text.
- **Warning (amber) is semantic only:** Pending, and warning notices. It is no longer an accent.
- **Solid colour tiles** (`--color-brand` or `--color-need-solid` as a large background) exist only on the landing bento. Signed-in screens use neutral surfaces; colour appears in small, meaningful pieces.
- **Faint text** (`--color-text-faint`) is only for display text of 24px or larger, such as the not-yet-read words of the landing statement. Never for body text, hints or placeholders (those use muted).
- **Need-solid as text** (the hero word) is 3.1:1 on white, so it is allowed only at 40px or larger and weight 600+. Smaller coral text uses `--color-need`.
- **Listing types stay neutral** (muted pill), not coloured.
- **Inside the band and the stage** set `--color-focus` and link colour to `--color-band-accent`: the light-theme blue is only 2.9:1 on near-black.
- Colour is never the only cue: every state also has an icon or text.

### 2.4 The two glows

The stage and the closing panel each have two blurred lights: coral from the left (needs) and blue from the right (offers). `filter: blur(90px)`, opacity .5, about 48% of the panel's width, clipped by the panel (`overflow: hidden`), drifting slowly (§5). They are the only glows on the site. The 2px progress rail in "How it works" runs coral → blue; it is the only other gradient.

---

## 3. Typography

One family, self-hosted with `@fontsource` (no requests to Google at runtime):

- **Geist** (variable, `@fontsource-variable/geist`) for everything: headings, body and UI. Weights 400 / 500 / 600 / 620 (display). It needs the variable font for 620.
- **Geist Mono** (variable, `@fontsource-variable/geist-mono`), weights 400 / 500, only for: micro labels (the "EXCHANGE" label on the exchange card), step numbers, the sign-up code field, and `<kbd>`.
- Remove the Fraunces and Atkinson Hyperlegible Next packages and imports.
- Fallbacks: `"Geist", -apple-system, BlinkMacSystemFont, "SF Pro Display", "Helvetica Neue", "Segoe UI", Arial, sans-serif` and `"Geist Mono", ui-monospace, "SF Mono", Menlo, Consolas, monospace`.
- Both packages were on npm at 5.3.0 on 2026-11-15.

**Tracking gets tighter as type gets larger.** Never italic. Never ALL CAPS except micro labels. Sentence case everywhere ("Request exchange").

### 3.1 Marketing scale (landing, help page hero)

| Use | Size | Weight | Line height | Tracking |
|---|---|---|---|---|
| Hero h1 | `clamp(2.6rem, 1rem + 6.6vw, 6.5rem)` = 42–104 | 620 | 0.98 | -0.05em |
| Section h2 | `clamp(2.2rem, 1.1rem + 4vw, 4.5rem)` = 35–72 | 620 | 1.02 | -0.045em |
| Statement paragraph | `clamp(1.7rem, .9rem + 3.3vw, 3.75rem)` = 27–60 | 600 | 1.15 | -0.04em |
| Tile headline h3 | `clamp(1.5rem, 1.15rem + 1.2vw, 2.3rem)` = 24–37 | 600 | 1.12 | -0.035em |
| Lead | `clamp(1.125rem, 1rem + .55vw, 1.45rem)` = 18–23 | 400 | 1.45 | -0.015em |
| Step / promise title | 1.5–1.6rem = 24–26 | 600 | 1.2 | -0.03em |

### 3.2 App scale (every signed-in screen, auth, dialogs)

| Use | Size | Weight | Line height | Tracking |
|---|---|---|---|---|
| Page title h1 | `clamp(2rem, 1.5rem + 1.8vw, 3rem)` = 32–48 | 620 | 1.05 | -0.04em |
| Section h2 | `clamp(1.375rem, 1.2rem + .6vw, 1.75rem)` = 22–28 | 600 | 1.2 | -0.03em |
| Card title h3 | 1.1875rem = 19 (large cards 1.3125rem = 21) | 600 | 1.25 | -0.02em |
| Dialog title | 1.5rem = 24 | 600 | 1.2 | -0.03em |
| Reading text (descriptions, notes) | 1.0625rem = 17 | 400 | 1.65 | 0 |
| Body / UI | 1rem = 16 | 400 (600 for emphasis) | 1.55 | 0 |
| Buttons | 1rem = 16 (large 1.125rem = 18) | 600 | 1.2 | -0.01em |
| Secondary | 0.9375rem = 15 | 400 | 1.5 | 0 |
| Meta / caption | 0.875rem = 14 | 400 | 1.45 | 0 |
| Micro label | 0.8125rem = 13, uppercase, Geist Mono | 500 | 1.3 | 0.06em |
| Tags / badges | 0.8125rem = 13 | 600 | 1.2 | 0 |

- **Nothing smaller than 13px.** Inputs are always 16px (smaller makes phones zoom in).
- Headings use `text-wrap: balance`. Reading text is at most ~68ch wide.
- Numbers in times, dates, counts and tables: `font-variant-numeric: tabular-nums`.
- Registration numbers (SP24-BCS-084) stay uppercase in the body font. Check that I, l, 1 and O, 0 are easy to tell apart on the real screens; if a place fails, set that value in Geist Mono.
- Text sizes are rem-based and must reach 200% zoom without loss.

---

## 4. Space, shape, elevation, layout

### 4.1 Spacing
Scale: 4 · 8 · 12 · 16 · 20 · 24 · 28 · 32 · 40 · 48 · 64 · 80 · 96 · 120 · 150.
- Card padding 20–24 (28–32 for the main "What's next" panel, 24–44 for landing tiles).
- Gaps inside a card 12–16; between cards 12–24; between page sections 40–64 in the app.
- Landing sections: `padding-block: clamp(80px, 10vw, 150px)`.
- Page side padding (`--gutter`): `clamp(16px, 4vw, 48px)`.

### 4.2 Radii

| Token | Value | Used for |
|---|---|---|
| `--radius-xs` | 7 | checkbox |
| `--radius-sm` | 12 | icon tiles, `<kbd>`, small inner items |
| `--radius-md` | 14 | inputs, textareas, select trigger, inner panels |
| `--radius-lg` | 20 | cards, rows, popovers and menus (16–20) |
| `--radius-xl` | 28 | dialogs, the What's next panel, landing tiles (24–34 fluid), step cards |
| `--radius-2xl` | `clamp(24px, 3vw, 40px)` | stage, closing panel |
| `--radius-pill` | 999 | **all buttons**, chips, tags, badges, search field, toasts |
| circle | 50% | avatars, stepper dots, icon circles |

Buttons are pills in v3 (v2 used 12px corners).

### 4.3 Borders and elevation
- Resting cards are flat: `--color-surface` with a 1px `--color-border`. No shadow at rest.
- Selected / active card: 2px `--color-brand` border on `--color-primary-soft`.
- The "needs your action" row: a 4px `--color-brand` bar on its left edge.
- Shadows exist for things that float or lift:

| Token | Value | Used for |
|---|---|---|
| `--shadow-lift` | `0 1px 2px rgba(11,12,16,.06), 0 8px 24px rgba(11,12,16,.08)` | clickable card on hover |
| `--shadow-pop` | `0 8px 30px rgba(11,12,16,.14)` (dark: `0 8px 30px rgba(0,0,0,.6)`) | menus, popovers, date picker, toast |
| `--shadow-dialog` | `0 24px 80px rgba(11,12,16,.22)` (dark: `0 24px 80px rgba(0,0,0,.7)`) | dialogs |
| `--shadow-stage` | `0 30px 80px rgba(0,0,0,.45)` (dark `.6`) | cards on the landing stage only |

- In dark, floating things also keep their 1px border, because shadows barely show.

### 4.4 Layout
- **Content width:** `--content-width: clamp(78rem, 82vw, 96rem)` stays for the app (header, Home, Browse share one left and right edge). The landing uses `min(1200px, 100% - 2 * var(--gutter))`.
- **Narrow pages on purpose:** Request 760; auth card 440–480; Post chooser and System status as before; reading pages (Help) ~720 for text.
- **Backgrounds:** landing, auth and Help sit on `--color-bg`. Signed-in screens sit on `--color-bg-alt` with cards on `--color-surface`.
- **Fluid first:** `flex-wrap` / `grid auto-fit minmax(...)`; grid columns `minmax(0, 1fr)`; content column `flex: 999 1 560px; min-width: 0`; side column `flex: 1 1 300–320px; max-width: 380–400px`. Wide tables scroll inside their own `overflow-x: auto` box. The page never scrolls sideways.
- **Checked widths:** 360, 390, 768, 1024, 1280, 1440, 1728, 1920, 2560.
- **Phones:** the exchange path (Browse, Listing, Request, Exchanges, Exchange) and the landing are designed at 390px: one column, the filters rail collapses into a "Filters" disclosure above the results, the main action comes before long secondary content, targets stay ≥ 44px. Every other screen must still work from 360px (one column, nothing cut off, no sideways scroll).
- **Header on small screens:** at 768–1023 the links sit closer so Post and the avatar stay on the first row; under 400px brand + Post + avatar on one row and the links on one row below.
- A hero is sized to its content, never `100vh`.

---

## 5. Motion

Motion is part of v3, with two different budgets. The landing may perform; the app must stay calm and fast.

### 5.1 Tokens

| Token | Value | Used for |
|---|---|---|
| `--ease-out` | `cubic-bezier(.2,.8,.2,1)` | everything that enters or settles |
| `--ease-in-out` | `cubic-bezier(.4,0,.2,1)` | things that move between two states |
| `--dur-fast` | 150ms | hover colour, press |
| `--dur-base` | 250ms | chips, cards lifting, menus, popovers |
| `--dur-slow` | 450ms | dialogs, theme switch |
| `--dur-reveal` | 900ms | landing reveals only |

Animate only `transform`, `opacity` and colours. Never animate layout (width, height, top, left).

### 5.2 Landing only (as in the prototype)
1. **Headline rise:** each headline line slides up from behind a mask (1s, second line 90ms later). Lead, buttons and fine print fade up after it.
2. **Stage entrance (the one orchestrated moment):** the need card slides in from the left and the listing card from the right (1.1s, delay .35s); the exchange card then pops in between them (1s, delay .75s).
3. **Stage status loop:** the exchange card moves Pending → Accepted → In progress → Completed every 3s (badge, stepper, "What's next" text), only while the stage is on screen. It starts from Accepted in the HTML.
4. **Pointer parallax:** on hover-capable devices the stage cards shift up to 14px with the pointer.
5. **Statement:** words turn from faint to text colour as the paragraph scrolls through the viewport.
6. **Section reveal:** blocks rise 30px and go from 30% to 100% opacity when 14% visible. They start visible, never at opacity 0.
7. **How it works:** the progress rail fills and the four step cards switch on in order as the section scrolls into view.
8. **Tiles:** the skills chips drift sideways in two rows (pause on hover); the five exchange modes cycle every 2.2s until the student clicks one; the rights tick draws itself; the ✓ chips pop in one after another.
9. **Glows** drift slowly (12s, alternate).

### 5.3 App (signed-in screens, auth, dialogs)
- **Hover:** clickable cards lift 4px with `--shadow-lift` (`--dur-base`); buttons change fill (`--dur-fast`); arrows in buttons and links nudge 3–4px.
- **Press:** buttons and chips scale to .97.
- **Chips, switch, segmented control:** colour and thumb move in `--dur-base`.
- **Menus and popovers:** fade + 6px rise, `--dur-base`. **Dialogs:** fade + scale from .96, `--dur-slow`; backdrop fades.
- **Status change cue (kept from v2):** when an exchange's status changes on screen, the newly reached stepper step fills over .2s and the status line appears.
- **"Not useful":** the card fades and collapses; the status line with Undo appears.
- **Theme switch:** one quick 200ms cross-fade of the whole page through the browser's View Transitions API, so text and backgrounds change together (user feedback 2026-11-15: the earlier 450ms per-element fade felt slow, as if the text lagged). Per-element transitions are off for that frame. Without View Transitions support, or under reduced motion, it is instant.
- **In-page links** (header sections, "See how it works", footer links to sections) scroll smoothly to their target (`scroll-behavior: smooth`); a new page always starts at the top instantly. Off under reduced motion.
- **Loading:** skeleton blocks pulse opacity .6 ↔ 1 (1.2s). Previous results stay visible and dimmed while new ones load.
- **Not allowed in the app:** scroll-linked effects, parallax, auto-playing loops, page-load choreography, staggered list entrances. They slow down people who use the app every day.

### 5.4 Rules for all motion
- **Reduced motion:** under `prefers-reduced-motion: reduce` every animation and transition is off, loops do not start, the marquee becomes a wrapped list, and all content is visible and complete.
- **Complete at rest:** nothing depends on an animation to become readable. With JavaScript off the landing shows everything.
- No motion longer than 1.1s except ambient glows and the marquee. Nothing flashes.

---

## 6. Components

### 6.1 Buttons
Pill shape, Geist 600, never wrap (`white-space: nowrap`), min heights: default 48, small 44, large 56–58.
- **Primary** = `--color-brand` + `--color-on-brand`; hover `--color-brand-hover`; press scale .97. One per view region.
- **Secondary** = `--color-surface` + 1px `--color-border-strong` + text colour; hover `--color-surface-muted`.
- **On dark** (band, stage, closing) = white fill + `#0B0C10` text; hover `#E9ECFF`.
- **Danger** = `--color-danger-solid` + white, used only inside confirm panels and destructive dialogs.
- **Ghost / link** = primary-coloured text, underlined on hover; quiet links (Report listing) use muted text and are always underlined.
- **Link with arrow** ("See how it works ›"): primary colour, 500, chevron nudges on hover.
- **Icon button** (theme toggle, close): 44px circle, 1px `--color-border`, hover `--color-surface-muted`.
- **Busy:** label stays, a small spinner replaces the trailing icon, `aria-busy`. **Never disable a button to say "not allowed":** hide actions the viewer can't do (`viewerCan`) and explain in text.

### 6.2 Chips, segmented control, switch
- **Chip** (filters, sort, dates, times, reasons, availability): 44 high (36 compact), pill, 1px `--color-border-strong`, 600. Pressed = brand fill + on-brand. `aria-pressed`. Hover: border becomes text colour.
- **Segmented control** (Listings | Needs, statuses, roles): a pill container on `--color-surface-muted`, 4px padding; the selected segment is a `--color-surface` pill with text colour and `--shadow-lift` (dark: `--color-border` outline). It wraps on phones.
- **Switch** ("Search with /"): 44×26 track, off = `--color-border-strong`, on = `--color-brand`, white thumb.
- **Checkbox:** 24px, radius 7; checked = brand fill + white tick. **Radio cards** (mode on Request, type on forms): card with 1px border; selected = 2px brand border + primary-soft bg + filled radio dot.

### 6.3 Tags and badges
- **Tag** (never clickable): 13px/600 pill, padding 6×10. Type = `--color-surface-muted`, icon + text, muted. Mode = outline with `--color-border`. Condition = dashed outline, muted. Need = `--color-need-soft` + `--color-need` + search icon. Tags (light border, small) never look like chips (44px, strong border).
- **Status badge:** always icon + text, one fixed style per status, the same in lists, detail and History. **Label text comes from the API.**

| Status | Label | Style | Icon |
|---|---|---|---|
| pending | Pending | warning tint (amber) | clock |
| accepted | Accepted | info tint (blue) | check |
| in_progress | In progress | info tint (blue) | arrow-right |
| completed | Completed | neutral tint | check-circle |
| rejected | Declined | danger tint (crimson) | x |
| cancelled | Cancelled | neutral tint | slashed circle |

Status badges are always soft tints (user decision 2026-11-16): solid blue is only for primary buttons. The icon tells same-coloured statuses apart.

- **Kind badge** on suggestions: Mutual match = offer tint (`--color-primary-soft` + primary text) + swap icon; Relevant suggestion = neutral badge + lightbulb. Kind badge and type tag sit on one row.
- **Role / state badges** (Super admin = brand fill; Moderator, Admin = neutral; Suspended, Hidden = danger / muted) keep their v2 meaning with v3 tokens.
- **Count badge:** 22px pill, brand fill; its `aria-label` says what it counts ("2 need your action").

### 6.4 Cards and rows
- **Card:** `--color-surface`, 1px `--color-border`, radius 20, padding 20–24. Clickable card: the title is the link and the whole card takes hover (lift 4px + `--shadow-lift` + border `--color-border-strong`) and focus. Text is clamped with an ellipsis (title 3 lines, description 2–3), never cut mid-word.
- **Listing card:** starts with the 132px media panel (§7), then type tag, title, description, tags pushed to the bottom so they line up across a row, one-line footer (long names end in "…", the date never wraps).
- **Need card:** no media panel; the coral "Need" pill sits above the title.
- **Suggestion card:** same grid, media frame and title style as a listing card; kind badge and type (one row when they fit); the need-soft box (in mixed lists such as Home: "Matches your need", the need's title on one line cut with "…", and **Open** on its own line; under a need's own heading: the API's reason sentence); then **Request exchange** with two quiet 14px links on one row below it, "Why this suggestion?" (opens SUG-02 with every reason) and "Not useful". No "why" chips on the card (user decision 2026-11-16, to keep it near listing-card height at Browse width). No score anywhere.
- **Row** (exchanges, action rows): a card with a 44–48 icon tile (radius 12, `--color-surface-muted`), text block, trailing badge or action.
- **Overview tile** (Home): a card with icon tile, big count (32px, 620, tabular), label and sub-label. "Your move" uses the selected style when the count is above 0.
- **What's next panel:** radius 28, padding 28–32, `--color-primary-soft` background, "Your move" / "Their move" label in primary, title 21–24px, then exactly the buttons `viewerCan` allows.

### 6.5 Forms
- **Input / textarea / select trigger:** 48–56 high, radius 14, `--color-surface`, 1px `--color-border-strong`, 16px text. Focus: border `--color-primary` + 3px focus ring. Placeholder in muted.
- Always a visible `<label>` (15px/600) above; hint between the label and the input; counter "n / 500" `aria-describedby`.
- **Invalid:** 2px `--color-danger-solid` border + `role="alert"` message with icon in danger text. The text says how to fix it. Limits in hints come from the API.
- **Search field (Browse):** pill, 56 high, search icon inside, quiet "Press /" hint (`<kbd>` in Geist Mono with a strong border), hidden on touch devices, below 480px and when the shortcut is off.
- **SelectMenu** (our own combobox): trigger styled as an input; the list is a popover (radius 16, `--shadow-pop`); option 44 high; selected option has a tick and primary-soft bg. Compact variant = small pill in a label row.
- **Controlled inputs:** bind `value` + `onChange`; never put the value in children.
- **Sign-up code field:** Geist Mono, 28px, tabular, wide tracking, centred.
- **Upload area:** dashed 1.5px `--color-border-strong`, radius 20, icon + one sentence + secondary button.
- **Save bar:** sticky at the bottom of long forms on phones; primary button on the right.

### 6.6 Date and time picker (our own; never native inputs)
Unchanged behaviour from v2: chips first for the common choices, "Pick another date" opens the calendar popover (month heading, previous/next, Mon-first weekday row, 44px day buttons), time chips every 15 minutes grouped Morning / Afternoon / Evening, always labelled "Campus time (PKT)", full keyboard support, the chosen value read back in words, ranges from the API. v3 look: popover radius 20 with `--shadow-pop`; today = 2px primary ring; selected day = brand fill; unavailable days muted and they say why.

### 6.7 Overlays and feedback
- **Dialog** (native `<dialog>`): `--color-surface`, radius 28, padding 28–32, max width 560, `--shadow-dialog`, backdrop `--color-overlay` with `backdrop-filter: blur(8px)`. Title 24px, then what will happen in plain words, the form, and buttons right-aligned (Cancel secondary, action primary or danger). Full-width sheet from the bottom under 480px.
- **Menu / popover** (account menu, pencil menu): radius 16–20, 1px border, `--shadow-pop`; items 44 high with icon + label; Log out in danger text.
- **Confirm panel:** inline inside the What's next card (surface, title, one-line consequence, confirm + "Go back"). Destructive confirms are danger-styled and say "cannot be undone". Cancel needs a reason chip; decline reason is optional. No modal pop-ups for these.
- **Status line:** inline `role="status"`, success bg/text, 14–15px, radius 14, with Undo where the action is reversible. After an exchange action it repeats the API's event text and `nextStep` label.
- **Notices:** radius 16, icon + text, own bg/text pair: info (primary-soft), warning, danger, success. "Hidden by a moderator: <rule>" is a warning notice.
- **Toast:** only for prototype-style floating messages; the app prefers the inline status line.
- **Empty state:** dashed 1.5px `--color-border` card, radius 20, title 22–24px/600, one calm sentence, one action. Never blank.
- **Skeleton:** `--color-surface-muted` blocks in the shape of the content, radius matching it.
- **First-time hint:** one dismissible inline note (info notice style), remembered per browser.

### 6.8 Progress and history
- **Stepper:** Pending → Accepted → In progress → Completed, derived **only** from `status`. Dots 26–28px. Done = brand fill + white tick. Current = 5px brand ring, slightly larger. Todo = 1.5px `--color-border-strong` outline. Connecting line 2px: reached = brand, otherwise `--color-border`. `aria-current="step"` + sr-only state text. Declined / cancelled / hidden / suspended endings: the steps reached, then a danger ✕ end step.
- **Timeline / History:** dot + title + date (+ "Reason: …"), viewer-aware wording, each entry its own row.
- **Tabs** (Moderation, Admin headers; My posts): text tabs, 44 high; active = text colour, 600, and a 2px brand underline; `aria-current`.
- **Pagination:** Previous / Next secondary buttons + "Page 2 of 5" text; state in the URL.

### 6.9 People
- **Avatar:** circle, sizes 32 / 44 / 52–72. Approved photo when the API sends `photoUrl`; otherwise initials (600) on `--color-surface-muted`. Always `aria-hidden` when the name is next to it. Never a placeholder face or silhouette.
- **Pencil on your own avatar:** small brand circle with a 2px surface ring, bottom right; opens the upload dialog or the small menu.
- **Crop dialog:** square frame, dimmed corners outside the round avatar, dashed face oval, drag / arrow keys / zoom slider.

### 6.10 Header and footer
- **Header:** sticky, 64px, `--color-nav-bg` with `backdrop-filter: saturate(180%) blur(20px)`; a 1px `--color-border` bottom line appears after 8px of scroll. Brand = 32px brand-fill tile (radius 10) with the white swap icon + "SwapSpace" (20px/600, -0.03em).
  - Signed out: section links (muted, 15px/500), theme toggle (icon button), Log in (text), Join (primary small).
  - Signed in: Home · Browse · Exchanges (+ count badge) · My posts; the current page is a `--color-surface-muted` pill with text colour and `aria-current="page"`; right side, left to right = Post (primary small) · light/dark icon button · avatar opening the account menu (name/email, Your profile, Moderation, Admin, Take the tour, "Search with /" switch, Log out). (User request 2026-11-16: the light/dark switch moved out of the menu.)
- **Phones, signed in (under 768px, 2026-11-18):** the links and Post move to a **bottom tab bar** (§14), so the header is one row: brand · light/dark · avatar.
- **Footer:** `--color-bg`, 1px top border. Brand + the safety line; two columns, **Help** and **Trust and safety**, linking to sections of `/help`; bottom bar "© year SwapSpace · For COMSATS Abbottabad students" and "No money, no ads. Campus email only." Stacks on phones.

### 6.11 Landing-only pieces
- **Stage:** radius `--radius-2xl`, `--color-stage`, two glows, three cards (need tilted -4°, exchange in the middle and larger, listing tilted +4°; no tilt below 980px), a centred note "Sample data, shown the way it looks in the app." The stage is `role="img"` with a full `aria-label`; its inside is `aria-hidden`.
- **Bento tile:** radius 24–34, padding 24–44, min height `clamp(340px, 34vw, 460px)`, copy at the top (eyebrow 15px/600 + headline), a small live piece of UI at the bottom.
- **Band:** always-dark section with band tokens; cards on `--color-band-card`.
- **Marquee:** two rows of chips moving in opposite directions, faded edges, duplicates `aria-hidden`.

### 6.12 Small things
- `::selection`: brand fill + white. `<kbd>`: Geist Mono 13px, 1px strong border, radius 6. `<hr>` / dividers: 1px `--color-border`.
- Links in running text are underlined. Tables: `th scope`, caption, 14–15px, row borders `--color-border`, header in muted 600.
- Scrollbars stay native.

---

## 7. Imagery and icons

**Only real photographs,** plus the product itself. No illustrations, clip-art, stock photos or AI-generated images.

| Place | What shows | Until a real photo exists |
|---|---|---|
| Landing hero | The **product stage** (§6.11): real component styles with sample data | – |
| Landing, optional later | One real campus photo as a full-width panel between the statement and the bento (taken by the team or used with permission) | Leave the panel out |
| Listing cards (physical, digital) | The owner's own photo in the 132px media panel (`object-fit: cover`) | Fallback: `--color-surface-muted` + type icon (box / file), 44px, 1.5px stroke, primary colour |
| Skill cards | No photo by design | Fallback: `--color-primary-soft` + lightbulb icon |
| Listing page | The same photo, 3:2, max 400px tall, radius 20, 1px border | No image block at all |
| Needs | No photo, no media panel | – |
| Avatars | Approved profile photo | Initials |

Rules for every photo (unchanged): rights (own photo or permission), no identifiable people without consent except profile photos, API re-saves and strips EXIF/GPS, served as WebP with fixed shapes, lazy-loaded, meaningful alt text.

**Icons:** one outline set (Lucide style), 2px stroke, round caps and joins, 14–24px (1.5–1.8px stroke at 40px and above). `aria-hidden` next to text. No filled or duotone icons.

---

## 8. Interaction and HCI rules

1. **Next action first.** Every exchange state shows one dominant "What's next" panel (role-aware). Home leads with "Needs your action". Suggestions are visually quieter and labelled "Optional".
2. **Visibility of status:** status badge + stepper + History always agree.
3. **Buttons come from `viewerCan`,** never from client-side guesses of role or status.
4. **Prevent errors:** confirm every irreversible step; validate inline; explain conflicts ("This request just changed…") with a "show latest" action; never lose typed input. Check what a form needs before showing it: if the profile lacks a display name or campus, show the shared "Add … first" notice (`ProfileSetupCard`) instead of failing on submit.
5. **Recognition over recall:** chips and pickers instead of free text; search and filters live in the URL; saved contact details prefill the share form.
6. **Privacy default:** contact details are hidden until both sides share; show lock text before acceptance. No chat or Message button in v1.
7. **Honesty:** "Campus membership and verification are signals, not guarantees." Suggestions are candidates: "Nothing is ever sent for you." Always show **why** a suggestion appears. No ratings or scores anywhere. Sample data is labelled as sample.
8. **Accessibility:** WCAG 2.2 AA (§9).
9. **Motion** follows §5: expressive on the landing, calm in the app, off under reduced motion.
10. **Filters and sort combine:** search + type + mode + category + availability + sort apply together; the result count updates; "Clear all" is always there; zero results shows the empty state.
11. **Test controls are not product.** Role/status/simulation switches live in dev tooling only.
12. **Efficiency for regular users:** the `/` search shortcut on Browse (with its off switch in the account menu, required by WCAG 2.1.4) and full keyboard support. Patterns not built yet (schedule in CLAUDE.md first): saved listings (bookmark icon + "Save" / "Saved", never a heart or star), recent searches (last 5, this browser only), Post a similar listing.
13. **Help and documentation:** `/help` "How an exchange works" linked from the footer, the Request page and the What's next card; first-time hints; one safe-handover line on the Meeting card. No coach marks; the only tour is the 6-step welcome tour after the first sign-in (§14, 2026-11-16).
14. **Clickable looks clickable at rest:** links in running text are underlined; a clickable card's title is the link; tags are never clickable and chips always are, so the two never share a look.

**HCI coverage map** (Nielsen's 10 heuristics, for the report; cite one only with a screenshot or a real test finding):

| Heuristic | Where it shows |
|---|---|
| 1. Visibility of system status | Status badge, stepper, History; Exchanges count in the header; live result counts; status line after every action; the landing stage showing the lifecycle |
| 2. Match with the real world | Vocabulary in §10; campus spots; registration numbers; "Wed 18 Nov" dates in campus time |
| 3. User control and freedom | Withdraw, cancel, archive, close; "Back to results"; Undo; Esc closes overlays |
| 4. Consistency and standards | Tokens; one badge style per status; labels and limits from the API; one button shape |
| 5. Error prevention | Confirm panels; inline validation; limits from the API; profile check before forms |
| 6. Recognition rather than recall | Chips and pickers; filters in the URL; saved contact prefill |
| 7. Flexibility and efficiency | `/` shortcut; full keyboard support |
| 8. Aesthetic and minimalist design | §1; neutral canvas; colour only where it means something; one primary button per region |
| 9. Recognise and recover from errors | Error text says how to fix it; `role="alert"`; "show latest"; invalid filters offer "Clear all" |
| 10. Help and documentation | HELP-01; first-time hints; safety notes |

**Report honesty:** v3 came from the developer's own design review on 2026-11-15, not from user testing. Say so. Report only real test results, and label mock data as mock.

---

## 9. Accessibility checklist (WCAG 2.2 AA)

- Contrast: text 4.5:1, large text and UI borders 3:1, in **both** themes (§2.2). Re-measure new pairs.
- Targets ≥ 44px. Focus: 3px ring in `--color-focus`, 3px offset, on every interactive element, `:focus-visible`.
- One h1 per page, logical heading order, landmarks (header / nav / main / footer), `aria-label` on repeated navs.
- `aria-live="polite"` on result counts; `role="alert"` on errors; `role="status"` on status lines.
- Colour is never the only cue. Tables have `th scope` and a caption. The read-only availability list has a screen-reader sentence.
- Keyboard: everything reachable and operable; Esc closes overlays and returns focus; dialogs trap focus; menus follow the WAI-ARIA menu button pattern; the date picker follows the date picker dialog pattern.
- Single-key shortcut `/` has an off switch.
- Text resizes to 200% without loss; nothing below 13px; inputs 16px.
- Reduced motion respected everywhere (§5.4). Decorative motion pieces (stage inside, marquee duplicates, glows) are hidden from assistive technology.
- The accessibility story for the HCI report is now: measured contrast in two themes, 44px targets, full keyboard support, reduced-motion support and plain-language errors. (Atkinson Hyperlegible is no longer used, so do not cite it.)

---

## 10. Content and vocabulary

- Tagline: "Share what you know. Exchange what you need."
- Landing hero: "What you need is already on campus." Lead: "Books, notes, lab kits and skills, exchanged between students. No money, ever." Fine print: "Only @cuiatd.edu.pk emails can join."
- Trust promises: Campus members only · Contacts stay hidden · No money, ever. Body copy says **"contact details"** (WhatsApp, Instagram or the university email), not "email and phone".
- Footer line: "SwapSpace is for COMSATS Abbottabad students. Being a campus member is a signal, not a safety guarantee, so meet at a listed campus spot." Never call SwapSpace a "pilot" in the UI (user decision 2026-11-16). Help link label: **How an exchange works**.
- Terms (use exactly): **Listing**, **Need**, **Exchange**, **Request exchange**, **Post** / "Post something", **Browse**, **My posts**, **Exchanges** (Received | Sent).
- Types: Physical item · Digital notes · Skill or help. Modes: Swap · Lend · Give away · Skill exchange · Free help. Statuses as in §6.3. Category names exactly as the API sends them.
- Never use: Message, chat, rating, stars, score, "criteria met", "verified student" as a guarantee, price or money words, "AI".
- Voice: plain, short, second person, no exclamation marks, no marketing superlatives. Say what happens next. Errors say how to fix.
- Dates: "Wed 18 Nov", times 24h "10:00", campus time (PKT).
- Sample names (Ali R., Sara K., Bilal A., Maryam S., Usman T., Hina M.) appear only in mocks and the landing stage, always labelled as sample data.

---

## 11. Screens

Behaviour, data and states are unchanged from v2 unless a row says otherwise. "v3" below means: new tokens, Geist, pill buttons, radius 20 cards, app-scale type, §5.3 motion.

### 11.1 Landing (PUB-01), rebuilt from the prototype
Top to bottom:
1. **Header** (signed-out version, §6.10).
2. **Hero:** small chip "Campus only · COMSATS Abbottabad" with a coral and a blue dot; h1 with "need" in `--color-need-solid` and "on campus." in `--color-primary`; lead; **Join with campus email** (primary large) + **See how it works** (link with arrow, scrolls to the steps); fine print.
3. **Product stage** (§6.11) with the entrance and the status loop.
4. **Statement:** "An Arduino kit from a finished project. Notes from last semester. Two free hours and a good grasp of Python. Someone on campus needs exactly that." Faint words light up on scroll; without JavaScript the last sentence is in text colour.
5. **What you can exchange** (`--color-bg-alt`): eyebrow, h2 "Things, notes and know-how.", lead, then five tiles in a 12-column grid: Physical items (7 columns, three sample items), Skill or help (5, brand fill, chip marquee), Digital notes (4, the rights tick), Exchange modes (4, five chips with a one-line meaning), Suggestions (4, need-solid fill, reason + ✓ chips, "No scores. Nothing is ever sent for you."). Below 1000px: items, skills and suggestions full width, notes and modes side by side; below 640px all full width.
6. **How an exchange works** (band): h2 "Four steps. Every one visible.", the rail, four step cards with number (Geist Mono), status badge, title and one sentence. 4 → 2 → 1 columns.
7. **Trust:** centred h2 "Private by default.", three promise cards on `--color-surface-muted`, then "Meet at a listed campus spot, within campus hours."
8. **Closing panel** (stage style with glows): the tagline with "know." in band accent and "need." in coral, **Join with campus email** (on-dark button), "No money, no ads. Campus email only."
9. **Footer** (§6.10).

The mode chips' meanings and any limits shown here should come from the API's option endpoints where they exist; otherwise keep the prototype's sentences. Light and dark. Sample data is always labelled.

### 11.2 Everything else

| ID | Screen | v3 notes |
|---|---|---|
| AUTH-01 | Sign up / Log in | Centred card (440–480) on `--color-bg`: brand, page title, fields, one full-width primary button, the campus-email hint, field errors from the API. |
| AUTH-02 | Enter your code (`/signup/verify`) | Same card; the code field in Geist Mono (§6.5); resend as a link. `/signup/check-email` redirects; `/auth/confirmed` only for old links. |
| – | Suspended | Notice + **Email <supportEmail>** (secondary) + Log out. |
| HOME-01 | Home | Compact welcome (avatar with pencil, full name, email with uppercase registration number); overview tiles Your move / Waiting on others / Your posts (§6.4); "Needs your action" rows with the left brand bar and the API's `nextStep`; "Suggested for you · Optional" (top 3); "New on campus". `ProfileSetupCard` when the profile is incomplete. No search bar and no second Post button here. |
| BRW-01 | Browse | Page title, pill search with the "/" hint, Listings \| Needs segmented control, filters rail (type, mode, category `SelectMenu`, availability chips: Weekdays / Weekends × Morning / Afternoon / Evening + "Flexible", Clear all), result count, sort (Newest · Oldest · A to Z), card grid, pagination. Previous results stay dimmed while loading. Designed at 390px. |
| BRW-02 | Listing | HTML order: title → owner card with **Request exchange** (primary large) → details. Photo or no image block; type and mode tags; about; read-only availability as a per-day list; quiet "Meeting safely" note; owner card ("n active listings", View profile); Report listing as a quiet link. Owner sees edit / archive and the hidden notice with appeal when it applies. |
| – | Need page | Coral Need pill, title, desired types and modes, availability, owner card; the owner's open need shows its suggestions (6 per page, `?page=`), close with confirm. |
| – | Post chooser (`/post`) | Two large radio-style cards: offer something / ask for something. Stays narrow. |
| – | Listing form, Need form | One column, sections as cards; type cards, allowed modes, condition and the rights checkbox built from `/listing-options`; category `SelectMenu`; availability chips; field errors from the API; sticky save bar on phones. |
| – | My posts | `MyPostsHeader` tabs (Listings / Needs), status tabs and page in the URL, card grid, empty states. |
| EXC-01 | Request | Width 760. Mode radio cards; return date (chips + calendar, lend only); swap: pick one of your own items; note with counter; privacy notice; **Send request**; success page with a link to the exchange. First-time hint. Stops at the profile notice when the profile is incomplete. |
| EXC-02 | Exchanges | Received \| Sent with "need you" counts; status filter chips; rows with badge and the "Your move" line. |
| EXC-03–06 | Exchange | Header + status badge; stepper; What's next panel (§6.4); Meeting card (none → suggested → confirmed; place / day / time chips + our picker; the safe-handover line); Contact card (locked → none → one-sided → revealed); request details; History; Report <name> in the person card. Status line + stepper cue after each action. |
| SUG-01 | Suggestions (`/suggestions`) | One section per open need, top 3 each + "See all N for this need". |
| SUG-02 | Why this suggestion | Dialog with the API's sentences, the mutual proof and "Nothing is ever sent for you". |
| PRF-01 | Profile (`/profile`) | Photo card on top (avatar with pencil, status, "Who can see your photo" pill); form cards **About you** and **Study and languages** (2×2 grid from 640px; one "Who can see these details" pill in the section header; languages as "Add a language" menu + removable tags; gender dropdown; registration-number suggestions as one sentence); preview card; save bar. |
| PRF-02 | Public profile (`/people/:id`) | Heading card (avatar, name at page-title size, headline, campus · member since, "You've exchanged before" badge), About, Study and languages (only what the API sent), "On SwapSpace" card, Report <name>. |
| HELP-01 | How an exchange works (`/help`) | Reading layout on `--color-bg`; marketing-scale h1; the four steps with the real Stepper and StatusBadge; when contacts are revealed; meeting safely; changing your mind; how to report. Sample data labelled. Open to signed-out visitors. |
| SAFE-01 | Report dialog | §6.7 dialog: reasons from `/report-options`, details with counter ("Details (required)" from `detailsRequired`), the reassurance line before the buttons, Cancel · **Send report** (primary, not danger). Success and "already reported" lines as before. |
| MOD-01 | Moderation queue | `ModerationHeader` tabs Reports · Appeals · Photos; status segmented control + type filter; one card per case with reason tags and counts; pagination; all state in the URL. |
| MOD-02 | Report case | Action-first: title + status, the "Decide" card on the right (first on a phone) with only the allowed actions, the reported post or person, reports without reporters, linked exchange, staff history. One action dialog (plain-words consequences, reason, internal note). Suspend uses the danger button. |
| MOD-03 | Appeals | Waiting / Decided; cards with the hide reason, internal note, the owner's message as a quote, **Restore** (primary) and **Keep it hidden** (secondary), or the sentence saying why you can't decide. |
| MOD-04 | Photos | Live photos newest first with Remove (review off, the pilot default); with review on, Waiting / Approved with Approve and Don't approve. |
| ADM-01–03 | Admin: Accounts, Categories, Campus spots | `AdminHeader` tabs; Accounts with search + role / status filters and cards whose buttons come from each row's `viewerCan`; the shared reference list (`ReferenceAdmin`) with Add, Edit, Hide / Show again and usage counts; one `FormDialog`. |
| ~~ADM-05~~ | ~~Admin: Programmes~~ | Removed 2026-11-19: students type their programme on the profile. |
| – | Admin: Audit log | Action filter (`SelectMenu`), newest first, before → after in words, links to posts. |
| – | Page not found, "Admins only", System status | Empty-state style: title, one sentence, one action. System status stays narrow. |

Not yet designed (build from §1–§10, no new colours or components): notifications, saved listings, recent searches, Post a similar listing, item photo upload on the listing form, phone-specific polish outside the exchange path.

---

## 12. Theming and implementation

- React + Vite + TS in `web/`. Components read tokens only. Light / dark via `[data-theme]` on the root, with `prefers-color-scheme` as the default when nothing is chosen; the choice is saved in localStorage as today.
- Define the complete light palette in `:root`, then redefine the same tokens for dark. Set `color-scheme` to match. A colour that exists only in one theme block is a bug.
- Scoped tokens: `.band` and `.stage` set `--color-focus` (and link colour) to `--color-band-accent`; the band also pins its status badge colours to the light-theme values so they stay bright on the dark band.
- Update `<meta name="theme-color">` when the theme changes (`#FFFFFF` / `#050608`).
- Add the motion tokens (§5.1), radius tokens (§4.2) and shadow tokens (§4.3) to `tokens.css`.
- Build the shared pieces once and reuse: `Button`, `Chip`, `Segmented`, `Switch`, `Tag`, `StatusBadge`, `Avatar`, `Photo`, `Card`, `Row`, `Field`, `SelectMenu`, `DatePicker` / `TimeChips`, `FormDialog`, `EmptyState`, `Stepper`, `Timeline`, `ConfirmPanel`, status line, `Header`, `Footer`. Landing-only: `Stage`, `Tile`, `Marquee`, `Reveal`.
- Landing motion in React: CSS keyframes for the entrance (they end visible without JavaScript); one `IntersectionObserver` for reveals; one `requestAnimationFrame`-throttled scroll listener for the statement and the rail; intervals stop when their section is off screen and never start under reduced motion. No animation library is needed.
- Data and rules still come from the API: `viewerCan`, labels, limits, reason strings, the state machine. The UI never computes permissions.
- Prettier as before: `--single-quote --no-semi --print-width 120`.

**Before finishing any screen:** keyboard-only pass; 360 (works), 390 (designed for the exchange path and landing), 768, 1366/1440 and 1920; both themes; contrast of any new pair; empty, error and loading states; reduced motion on; copy matches §10.

---

## 13. Migration plan (v2 → v3)

Small slices, each ending in a working site. Keep class names and tests; change values and styles.

1. **Tokens and fonts** (`feat/design-v3-tokens`): new values and new tokens in `tokens.css` (both themes); swap the font packages; base styles in `index.css` (body, headings, links, selection, focus); radius, shadow and motion tokens. The whole site changes colour and type here. Check every screen quickly in both themes for unreadable pairs.
2. **Base components** (`feat/design-v3-components`): buttons (pills), chips, segmented, switch, tags, status badges, cards and rows, inputs, `SelectMenu`, dialogs, menus, notices, empty states, stepper, tabs, pagination, avatar.
3. **Header and footer** (`feat/design-v3-shell`): sticky blurred header, current-page pill, account menu, footer; app pages move to `--color-bg-alt`.
4. **Landing** (`feat/design-v3-landing`): rebuild PUB-01 from `docs/prototypes/landing-v3.html` (§11.1) with its motion. Remove the old hero panel, the Resources / Skills panels, the trust band and the old closing box.
5. **Exchange path** (`feat/design-v3-exchange-path`): Home, Browse, Listing, Request, Exchanges, Exchange, at 390 and desktop. These are the M7 test screens.
6. **The rest** (`feat/design-v3-rest`): auth, profile, people, suggestions, My posts, forms, Help, moderation, admin, small pages.
7. **Checks and docs:** re-measure contrast on the built screens; width pass (§4.4); reduced-motion pass; update the UI lines in CLAUDE.md (look, fonts, "DESIGN.md v3"); log anything changed during the build in §14.

Do steps 1–5 before the M7 usability tests, so the tests run on the design that ships.

---

## 14. Decisions and changes (log)

**2026-11-15, v3 (user decision after reviewing the built site and the landing prototype):**
- **New direction:** neutral canvas, very large tight type, product as imagery, motion, light and dark. Replaces paper + forest green.
- **Palette:** electric blue (offers and actions) and coral (needs) replace forest green and amber. Warning amber stays only as a semantic colour (Pending).
- **Danger moved to crimson** so it never reads as the coral Need colour.
- **Fonts:** Geist + Geist Mono replace Fraunces + Atkinson Hyperlegible Next. The report's accessibility story changes (§9).
- **Rules reversed from v2:** "no gradients or glows" (now: two glows on the stage and closing panel, and the coral → blue rail, nothing else); "no blue-violet accents"; "no shadows" (now: shadows for floating things and hover lift); "no page-load animations" (now allowed on the landing only); button corners 12 → pills; card radius 14 → 20; page titles in a serif → Geist.
- **Kept from v2:** every HCI rule, vocabulary, labels and limits from the API, `viewerCan`, real photos only, no ratings or scores, own date picker, profile photos, phone priorities, all screen behaviour.
- **Landing content changes:** hero headline is now "What you need is already on campus." (the tagline moves to the closing panel); the bento replaces the Resources / Skills panels; "How it works" is the four lifecycle steps; the trust band became three promise cards.

**Known differences between the prototype file and this spec (this spec wins):**
- The prototype's mode chips and stepper outline use a lighter border (`#C5C9D4`); the spec uses `--color-border-strong` (3:1).
- Faint text is `#8E93A3` / `#5E6373` in the prototype; the spec uses `#848999` / `#666B7C` so it also passes 3:1 on `--color-bg-alt`.
- Dark brand hover is `#5568FF` in the prototype (4.4:1 with white); the spec uses `#4A5EFF` (4.8:1).
- The prototype loads Geist from Google Fonts; the site self-hosts it.
- In the prototype, Join and Log in only show a note; on the site they go to the real routes.
- The prototype's stage cards are hand-built copies; on the site reuse the real card styles so the stage can't drift from the app.

**2026-11-15, v3 build (branch `feat/design-v3`, steps 1–5 of §13 plus the shared components the other screens use):**
- **Stepper now has 4 steps from the status only**, as v2 and v3 both specified. The built v2 stepper had drifted to 5 steps (Requested · Accepted · Meeting agreed · Handed over · Completed). Declined / cancelled exchanges show the steps they reached (read from the history), then a crimson ✕ step. Labels come from `/exchange-options`.
- **Status badges carry their icon** from §6.3 (clock, check, arrow, check-circle, ✕, slashed circle); Declined is now danger, not neutral.
- **Header (signed out):** the button reads **Join** on screen and "Join with campus email" for assistive technology (the name starts with the visible word). Log in hides under 420px as in the prototype, so the hero fine print also has "Already a member? Log in".
- **Listing page button** is **Request exchange** (§10), not "Request this".
- **Auth pages** are one centred card with the brand tile; the v2 side band is gone (the landing explains SwapSpace).
- **Micro labels:** every v2 `.eyebrow` (small uppercase label) is now the Geist Mono micro label.
- **Date picker:** today gets the 2px primary ring (`aria-current="date"`), passed in as campus "today".
- **Initials avatars** keep a 1px border ring, because muted-on-muted disappeared on the bg-alt app background.
- **Landing:** "How an exchange works" ends with a link to `/help`; exchange-mode chips use the labels and descriptions from `/listing-options` (the prototype's sentences are only the fallback); status badges use `/exchange-options` labels. The optional campus photo panel is left out until a real photo exists.
- **User feedback (same day):** the theme switch is now one quick 200ms page cross-fade (View Transitions) instead of a 450ms per-element fade; in-page links scroll smoothly as in the prototype (§5.3); the stage status loop starts when 10% of the stage is on screen (at 25% it looked frozen on a laptop's first screen).
- Checked: landing at 1440 (light + dark) and 390; Home, Browse, Listing and Exchange at 1440 and 390 in both themes, with fake data. Contrast pairs are the §2.2 values (not re-measured on screenshots).

**2026-11-16, logo and Home polish (branch `feat/brand-home-polish`, user request):**
- **New logo** (`web/public/brand/`): the lockup in the header and footer (28px; `lockup.svg` / `lockup-dark.svg` chosen by the theme attribute in CSS), the mark alone under 400px and on the auth card, and `favicon.svg` as the tab icon. The logo's own gradients are the brand mark, an accepted exception to §1's "no gradients" (they appear nowhere else).
- **Mutual match** uses the blue offer tint, not green; v3 has no green accent for kinds.
- **Home grids** (Suggested for you, New on campus, and the Suggestions page) use auto-fill columns at least 21rem wide: 3 on a desktop, 2 on a tablet, 1 on a phone. The old 17rem grid made 4 columns for 3 cards, so they were squeezed to 277px and suggestion cards grew to 770px tall.
- **Spacing:** 32px between Home sections, 24px inside cards. The welcome avatar is 72px, and its initials sit on a surface circle with a strong ring so the avatar shows on the muted page.
- **Screen-reader fix:** visually hidden text never starts with a space inside its span (the space goes outside), or names run together ("Openyour need", "2waiting for you").

**2026-11-16, card art (user request):**
- **Listings have no photos yet:** no image column, no `listing_images` table, no upload route. So every card shows **category art** in a fixed 16:10 frame (the frame a photo will use later, so card height won't change).
- The art: one line icon per category (13 starter slugs; unknown ones fall back to the type icon), 56px and slightly off-centre, a faint larger copy behind it, and a soft two-stop gradient from tokens (blue tint for offers, coral for needs).
- Angle, tint strength and icon position come from the post id, so a post always looks the same. It is decorative: `aria-hidden`, no text.
- **Need cards now have the frame too** (coral), replacing §6.4's "no media panel", at the user's request.
- The art gradient is a second accepted exception to §1's "no gradient card backgrounds", next to the logo.
- **Home grids use Browse's rule again** (16rem minimum, 20px gap), so Home cards are the same width as Browse cards (about 280px). At that width a suggestion's kind badge and type can wrap to two rows instead of being cut.

**2026-11-16, compact suggestion card (user decision):** the "why" chips left the card (all reasons stay in "Why this suggestion?"), and that link plus "Not useful" became one quiet row under Request exchange. At Browse width (277px) a suggestion card is 619px tall, against 821px before and 529px for a listing card.

**2026-11-16, Browse and card header (user request):**
- **One card structure** for listing, need and suggestion cards:
  - the type sits on the art as a small overlay badge (top-left, a pill on a translucent surface with blur), with status top-right and a suggestion's kind bottom-left;
  - the category is a one-line eyebrow above the title, cut with "…".
  - The overlay blur is a small accepted exception to §1's "glass only in the header and dialog backdrop".
- **Card footer:** your own posts say "You" with a small "Your post" tag. Other names are cut with "…", and the date reads "11 Nov" (`<time>`) and never wraps.
- **Art:** the gradient angle can be any direction (fixed per post id). Digital notes show a document icon in front of the category's faint icon, so notes and skills in the same category look different.
- **Filters:** compact wrapping chips (36px, 44px on touch screens) with a filled blue selected state. The heading shows how many filters are on, and "Clear all" appears only when a filter or search is active.
- **Sort** moved to the results header, right-aligned next to the count, and is hidden when there are no results.
- **Phones (under 768px):** a "Filters" button opens a bottom sheet (native modal dialog) with a sticky "Show N listings" button; the search is full width. From 768px the sidebar shows (15rem, 16rem from 1024px).

**2026-11-16, Exchanges list and Exchange page (user request):**
- **One primary action per screen.** When the "Your move" card has a primary button, the Meeting card's buttons and the Contact card's default Share button are secondary (`primaryElsewhere`). A form the student opens on purpose (the meeting editor, Change contact) keeps its primary submit. Checked: every exchange state shows exactly one primary button.
- **Exchanges list:** Open | Past stays the pill switch; All / Received / Sent are link chips (`.filter-chip`, the same look as Browse's filter chips, current one filled blue).
- **Status badges** are all soft tints (table above).
- **Safety text once:** the "Meeting safely" box in the right rail; the Meeting card shows only the allowed time window.
- **"You wrote"** is a small label above the quote. **"Already handed over? Mark as handed over"** replaces "Mark it". Cancel still opens the confirm dialog that states the consequence (reason required, contact details removed for both, can't be undone).
- **Layout:** the right rail is sticky from 1024px. Below 1024px a compact person + listing row sits under the stepper (asked for below 768px; 768–1023 also has the rail at the bottom of the page, so it shows there too). The cards keep the order Your move, Meeting, Contact, Request, History.
- **Rows:** "Your move" is a 3px brand bar inset from the row's corners (the 4px left border curled). The row icon is the card art as a 48px thumbnail. Exchange responses don't include the listing's category, so it shows the type's icon: same colours and variation, but not the category picture. Adding `listing.category.slug` to the exchange response would fix that (an API change, not made).

**2026-11-16, the rest of the app (step 6, branch `feat/design-v3-screens`, user request: "full consistency"):** the remaining screens now use the same patterns as the exchange path.
- **One list toolbar:** every list page has a pill switch on the left and link chips on the right (`.list-toolbar`, `.filter-chips`), like Exchanges:
  - My posts: Listings | Needs, with Active / Archived chips (the underline tabs are gone);
  - Moderation: status, with All / Listings / Needs / People chips;
  - Admin Accounts: role, with status chips.
  Underline tabs are now only used for section navigation (the Moderation and Admin headers).
- **One row shape for staff lists:** a 48px icon tile (`.row-icon`) or avatar, a 17px/600 title, a muted facts line, and the status on the right. This covers moderation cases, appeals, admin accounts, categories, campus spots, programmes and the audit log. A case shows its report count on the right; the reasons stay as tags.
- **Titles are text colour, never blue links.** Appeals and photos use `.title-link`, which is underlined on hover.
- **One heading style inside cards:** `.detail-section-title` is now 19px with an icon in primary, the same as the Exchange page cards. It is used on the listing, need, profile, public profile and report case pages.
- **Hidden reference rows** have a dashed border, like an archived post, instead of a muted fill that made the "Hidden" badge disappear.
- **Admin Accounts search** is the same pill field as Browse.
- **The report case status badge** has an icon (clock / check-circle) like the exchange status badges.
- Checked at 1366 in light and dark and at 390, with the fake-session preview page.

**2026-11-16, header and welcome tour (user request):**
- **Header (signed in):** the light/dark switch left the account menu. It's now an icon button between Post and the avatar. The menu gained **Take the tour**.
- **Welcome tour** (`components/tour/WelcomeTour.tsx`): this **replaces the earlier "never a tour" rule** for one place only. It's a 6-step dialog (§6.7), shown once per account per browser after the first sign-in, and again from "Take the tour".
  - The steps: welcome; your profile (name + campus are needed to post); Post a listing or need; Browse + Suggestions; Request → accept → spot and time → contacts by choice → both confirm; Exchanges says whose move it is, plus safety.
  - Each step has a small picture made of the real pills, badges and Post button on the offer-tint art background (the card art exception).
  - Controls: "N of 6" micro label, Skip the tour (Close on the last step), progress dots, Back / Next, and the ← → keys. Focus moves to each step's title.
  - The last button is **Set up my profile** when name or campus is missing, otherwise **Start browsing**.
  - Short fade between steps, off under reduced motion. Full-width sheet under 480px.
  - Inline first-time hints (§6.7) stay as they are on Request and Exchange.

**2026-11-18, phones (user feedback: "the website on mobile is so cluttered"):** measured at 390px, Browse showed one listing per screen, Home was 6.6 screens and an exchange 4.4. Everything below is inside `max-width: 47.99rem` (`PHONE_QUERY` in `lib/useMediaQuery.ts`), signed in only; 768px and wider are unchanged, and the landing is the next step.
- **Bottom tab bar** (`layout/TabBar.tsx`): Home · Browse · **Post** (the one filled pill) · Exchanges (+ count badge) · My posts, with icons over 13px labels. Same names, order, `aria-current` rule and "Main" nav label as the header's links; only one of the two is mounted at a time. Glass like the header, 64px + the safe area, current page = a muted pill behind the icon. The header keeps brand · light/dark · avatar.
- **Compact cards** (listing, need, suggestion): the 16:10 art becomes a 64px square tile on the left (no ghost icon); the type / status / suggestion-kind pills sit beside it on a muted surface; the description is left for the post's own page; no line above the owner row. About four cards per screen instead of one. On suggestion cards the type pill is kept for screen readers only (the kind matters more there).
- **Home:** the three status tiles sit in one row (number + label; icon and hint hidden).
- **Short footer:** three help/safety links, the "signal, not a safety guarantee" line and the © line. The landing keeps the full footer.
- **Exchange page:** the contact form starts folded behind **Share my contact details**; opening it moves focus to the first field.
- Result at 390px with sample data: Browse 6 listings in 2.5 screens (was 4 listings in 4), Home 4.1 (was 6.6), exchange 3.5 (was 4.4). Checked light/dark at 360 and 390, and 768 unchanged.
- **Phone polish (user check, same day):** every signed-in screen audited at 360 and 390 with sample data and as a brand-new empty account (nothing sticks out past the screen edge). Compact menus (`SelectMenu compact`, e.g. "Who can see these details") open towards the side of their pill with more room and are never wider than it (it opened 75px off the left edge on phones). Home's three status tiles became **one card split into three equal columns** (centred number + label; "Your move" with work waiting = soft blue fill instead of a thicker border, which made it look bigger); **reversed 2026-11-20**, see below. Home section links ("All … →") always sit under the title on phones. The need page's "Meeting safely" box now matches the listing page's; its button reads "Post a listing that fits"; Home's empty text links "post something" instead of pointing "to the top of the page". Second pass (user's iPhone screenshot): on phones form buttons (Send request / Cancel, Post / Cancel, Save / Discard) are full width and stacked; Home sections all have the same spacing (the always-present empty status line of the suggestion list is taken out of the layout instead of adding a gap, on every screen size); a card with no owner keeps its date on the left; exchange-row dates never break ("8 / Nov").
- **Landing on phones (part 2, same day):** the stage keeps only its middle card (the exchange whose status moves; the need and the listing come back in the next sections). **What you can exchange** is one sideways-swipe row (scroll-snap, the next tile peeks in at 86% width, a quiet "Swipe for more →" line, and the row is a focusable named region so keyboards reach it). How-it-works steps and the trust promises are compact (smaller step numbers; icon beside the text). Section padding 56px. The visitors' full footer puts its two link columns side by side. 9.2 → 6.0 screens at 390px (6.3 at 360), light and dark; 768px unchanged.
- **Programme typed, not picked (2026-11-19, user decision):** the profile's Programme is a plain text field ("e.g. BS Computer Science", empty = not saying) instead of a menu, and Admin → Programmes is gone. A suggestion line under it says "What classmates with your registration code wrote: Use …".

**2026-11-20, text matches the build:** §8.13 no longer says "never a tour" (the welcome tour of 2026-11-16 is the one exception) and the footer lines in §6.10 and §10 now quote the real footer, which never says "pilot". `docs/hci-evaluation.md` was rewritten for v3 at the same time.

**2026-11-20, Home tiles on phones (user feedback: the joined card "looks not good"):** back to **three separate cards** in one row, identical in size: the same 1px border on all three ("Your move" with work waiting = blue border + soft blue fill, never a thicker border), the same padding, equal height (the grid row stretches every card) and an 8px gap. The number sits on top so the three line up; "Waiting on others" wraps to two lines without changing its card's size. Checked at 390 and 360, light and dark.

**2026-11-23, physical-item examples (user feedback: a calculator is too small an example):** the lead example for physical items is now a **lab kit / Arduino kit** (bought for one course or project, then idle, so it shows why lending is worth it). Changed: landing lead and statement, the landing sample "Lab coat, size M" (Give away) replaces the Casio calculator, Post chooser, Browse search hint, welcome tour, and the API's physical-item type description ("Books, lab kits, drawing tools"). Calculators can still be posted; the "General & Other" category hint keeps them so students know where one goes. Tests and docs that use a calculator as sample data are unchanged.

**2026-11-23, version tag in the footer (user request: shows the site is maintained):** the bottom bar ends with a small Geist Mono tag "Beta · v0.9.0" (light border, pill, 11px, muted) in both footers (full and the short phone one); when its line wraps, the tag starts the next line flush left. The number comes only from `web/package.json` (Vite `define` → `APP_VERSION` in `src/config.ts`); the word comes from `RELEASE_STAGE`. "Beta" rather than 1.0 because v1 is the M8 release; at M8 set 1.0.0 and an empty stage. Checked at 1366 (light), 390 (dark) and 360 (light).

**2026-11-23, Privacy page (PRIV-01, `/privacy`, user request):** plain-words notice on the Help page's reading layout (white background, narrow column), opening with a "The short version" card, then: who runs SwapSpace, what we keep, who can see what, services that handle your data, how long we keep it, your choices, your browser, changes, plus a "Last updated" date. The support address and the contact-days number come from the API. Linked as "Privacy" in the footer's Trust and safety column (and the short phone footer), and as "How we handle your data" under the sign-up button. Every sentence must match what the API does; change the page and its date whenever that changes. Checked at 1366 (light) and 390 (dark).

**2026-11-23, Delete account (ACC-DEL, `/profile/delete`, user request):** reached from Profile → Account ("Delete account…", a small secondary button in danger text, under a one-line explanation: never a loud red button on the profile). The page reads like Help: "What happens" card first (7 days to change your mind, posts hidden, what's deleted, what stays as "Deleted student"), then blockers in plain words (open exchanges as links with their status; staff; not set up), then two step cards "Step 1 of 2: Confirm it's you" (email me a code → the sign-up code field, Send a new code with a 60 s countdown) and "Step 2 of 2: Enter your password" (password + bot check, the only solid danger button "Delete my account", Cancel). While the account waits, every signed-in page shows one state screen: amber clock, "Your account will be deleted on <weekday, date>", what that means, **Keep my account** (primary) and Log out. The welcome tour never opens over it. Checked at 1366 / 390, light and dark.

**2026-11-23, alignment audit (user report: profile boxes not lined up):** every route (33) at 360 / 390 / 768 / 1366 / 1920 and every dialog / in-page form (10) were checked with a script that compares side-by-side boxes, labels and buttons and looks for sideways scrolling. Fixed at the root:
- **Side-by-side fields use `.field-grid`** (profile Study and languages, exchange contact form): label, hint, box, error and the note under it sit on rows shared by both columns (CSS subgrid), so the boxes line up even when only one field has a hint. Phones: one column. Any new two-column form uses it.
- **Dropdowns are white like text boxes:** `.input:read-only` also matched every `<button>`, so SelectMenu and the date picker looked greyed out; the read-only look is now only for real `<input>`s.
- **Long dropdown text shortens with "…"** and never widens a phone layout (`contain: inline-size` on the value; compact pills excluded).
- **Editor pages** (post / edit listing or need) have a shrinkable phone column; the edit page scrolled sideways at 360px.
- **Site-wide fieldset / legend reset:** legends line up with field labels (the staff dialogs' reason groups were 2px in).

**Still-valid decisions carried over from v2 (details in `docs/design-v2.md` §11):** Home is a dashboard answering "what should I do now?"; the header owns Post and Browse owns search; Exchanges is a top-level item with a count; suggestion cards match listing cards and never show a score; availability is chosen with chips and shown as a per-day list; campus is required like the display name; one "Who can see these details" setting for study details; the photo is edited from the avatar's pencil; no photo approval step for the pilot (`PHOTO_REVIEW` off); report, moderation, admin and appeal screens are action-first with plain-words dialogs; card tags line up at the bottom; content width grows on large monitors.
