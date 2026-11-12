# SwapSpace v1: full prototype specification (every screen)

**What this is:** the complete list of screens for SwapSpace v1, with what each one shows, what you can do on it, and every state it must have. Build the Figma prototype from it. When the prototype is ready, hand it back and the screens get built from your designs.

**Look and wording: [`DESIGN.md`](../DESIGN.md) wins** wherever this file differs (e.g. `rejected` is shown as **Declined**, no ratings, real photos only, our own date picker). This file still defines the screen list, IDs, states and flows.

**Use together with:**
- ~~`design-system.md`~~ (superseded by DESIGN.md).
- [`exchange-flow.md`](exchange-flow.md): exchange rules. [`profile-photo.md`](profile-photo.md): photo rules. `openapi.yaml`: exact API fields.

**Status when written (2026-11-08):** API built up to M4d (exchanges, transitions, meeting plans). Website built up to M3 (accounts, profile, listings, needs, browse). Everything below is specified; screens marked **NEW** don't exist on the site yet.

---

## Contents
1. How to use this document
2. Product in one page
3. Sitemap and navigation
4. Global elements (on every page)
5. Shared vocabulary (labels, statuses, colours)
6. Screens
   - 6.1 Public and sign-in (PUB, AUTH, SYS)
   - 6.2 Home (HOME)
   - 6.3 Profile (PROF)
   - 6.4 Posting (POST)
   - 6.5 Browse and details (BRW)
   - 6.6 My posts (MINE)
   - 6.7 Exchanges (EXC)
   - 6.8 Suggestions (SUG)
   - 6.9 Safety and reporting (SAFE)
   - 6.10 Moderation and admin (MOD, ADM)
   - 6.11 Optional extras (OPT) and v2 concept
7. Flows to link in the prototype
8. Responsive rules
9. Accessibility checklist for every design
10. Example content (fictional)
11. Hand-off checklist

---

## 1. How to use this document

- **Every screen has an ID** (e.g. `EXC-03`). Use it in the Figma frame name: `EXC-03 Exchange page / accepted / owner / 390 / light`. That way each frame maps straight onto a screen to build.
- Each screen lists: **Route** · **Who** · **Purpose** · **Content** · **Actions** · **States** · **Copy** (suggested wording; improve it freely) · **Notes**.
- **Buttons follow the API.** Exchange pages only show the actions the API allows right now (`viewerCan`). Design every button, but expect some to be hidden in some states.
- **Labels come from the API** (types, modes, statuses). Use the exact words in §5 so the design matches what users will see.
- **Design order (recommended):** global elements and navigation (§3–4) → the exchange screens (EXC) → report dialog (SAFE-01) → suggestions (SUG) → profile photo (PROF-02) → moderation (MOD/ADM) → redesign the built screens if you want → optional extras.
- If a design needs something not described here (a new field, a different rule), **write it on the frame**. The API gets changed before that screen is built.

**Process that also covers the HCI coursework:**
1. Interview 5–8 students (with consent).
2. Make 2–3 personas and a journey map.
3. Draw the flows in §7.
4. Make grey wireframes at 390 px, then 1366 px.
5. Run an early test with 3–5 students.
6. Produce the high-fidelity design with all states.
7. Run the final test with 5–8 participants on the live site (task success, time, errors, SUS).

Report real results only.

---

## 2. Product in one page

- **What:** a campus platform where students **offer** things (books, own notes, calculators, skills like tutoring) and **ask** for things (needs), then **exchange** them through a tracked process. **No money, ever.**
- **Who:** COMSATS Abbottabad students with an `@cuiatd.edu.pk` email. Roles: **member** (everyone), **moderator** (reviews reports and photos), **admin** (also manages categories, campus spots and accounts).
- **Tagline:** *Share what you know. Exchange what you need.*
- **The target demo:** one complete exchange from offer to completion, clearly explained.
- **Principles the design must show (graded HCI):**
  - **Visibility of status:** pending, accepted, completed are always visible.
  - **Consistency:** the same words and colours everywhere.
  - **Error prevention:** validation, plus confirmation before anything irreversible.
  - **User control:** edit, archive, withdraw, dismiss.
  - **Accessibility:** labels, contrast, focus, scalable text.
  - **Trust:** clear terms, reporting, privacy by default.

---

## 3. Sitemap and navigation

### 3.1 Sitemap (all v1 screens)

```
Signed out
├── PUB-01  Landing (/)
├── AUTH-01 Sign up (/signup) ──► AUTH-02 Enter your code ──► Profile set-up
├── AUTH-04 Log in (/login)
└── AUTH-05 Forgot / reset password (optional)

Signed in
├── HOME-01 Home dashboard (/)
├── BRW-01  Browse (/listings | /needs)
│   ├── BRW-02 Listing page (/listings/:id) ──► EXC-01 Request exchange · SAFE-01 Report
│   └── BRW-03 Need page (/needs/:id) ──► SUG suggestions for this need (own need)
├── POST-01 Post chooser (/post)
│   ├── POST-02 Listing form (/listings/new, /listings/:id/edit)
│   └── POST-03 Need form (/needs/new, /needs/:id/edit)
├── MINE-01 My posts (/me/listings | /me/needs)
├── EXC-02  Exchanges (/exchanges?tab=received|sent)   NEW
│   └── EXC-03 Exchange page (/exchanges/:id)            NEW
│       ├── EXC-04 Meeting planner (+ date-time picker)
│       ├── EXC-05 Share contact
│       └── EXC-06 Confirmation dialogs
├── SUG-01  Suggestions (/suggestions; also sections on HOME-01 and BRW-03)   NEW
├── PROF-01 My profile (/profile) ──► PROF-02 Photo upload & crop   NEW parts
├── PROF-03 Person card (popover/sheet when tapping a name)          NEW (proposed)
├── SAFE-02 Safety guide (/safety)                                   NEW
└── Staff only (moderator/admin)
    ├── MOD-01 Moderation queue (/moderation)                        NEW
    ├── MOD-02 Report detail (/moderation/reports/:id)               NEW
    ├── MOD-03 Photo review (/moderation/photos)                     NEW
    ├── ADM-01 Accounts (/admin/users)                               NEW (admin)
    ├── ADM-02 Categories (/admin/categories)                        NEW (admin)
    └── ADM-03 Campus spots (/admin/spots)                           NEW (admin)

System: SYS-01 Account blocked · SYS-02 Page not found · SYS-03 Error / offline
Optional: OPT-01 Saved · OPT-02 Notifications · ~~OPT-03 Feedback~~ (dropped: no ratings) · OPT-04 Accessibility preferences · OPT-05 Stats
```

### 3.2 Navigation (proposal; this is your design decision)

The **built** header is: Logo · Browse · My posts · **Post** · profile chip · Log out. v1 adds **Exchanges** (the most important new place), plus Suggestions and Moderation.

**Desktop and tablet (≥ 768 px):** a frosted sticky header with Logo · Browse · Exchanges (with a count badge) · My posts · **[+ Post]** · avatar menu. The avatar menu holds Profile, Saved (optional), Moderation (staff only), Safety guide, Theme, Log out.

**Phone (< 768 px):** a top bar with Logo and the avatar menu, plus a **bottom tab bar** with Home · Browse · **(+) Post** · Exchanges (badge) · Profile. The tabs keep the thumb near the main actions. Each tab target is at least 44 × 44 px with a label under the icon.

**Badge on Exchanges:** the number of exchanges waiting for *my* action (answer a request, confirm a meeting, confirm completion). Use a dot plus a number, never colour alone.

**Signed out:** Logo · Log in · **Sign up**.

---

## 4. Global elements (on every page)

| Element | Notes |
|---|---|
| **Header / bottom tabs** | §3.2. "Skip to content" link appears on keyboard focus. |
| **Footer** | Small: tagline, "Campus pilot, COMSATS Abbottabad", links: Safety guide, About, Status. |
| **Page header** | h1 + one-sentence description; optional actions on the right (desktop) / below (phone). |
| **Toast / inline success** | After saving: "Listing saved", "Request sent to Sara". Success is announced politely; errors inline. |
| **Confirm dialog** | Title as a question ("Reject this request?"), one line about the consequence, **Cancel** + a specific verb ("Yes, reject"). Destructive = red button. |
| **Loading** | Skeleton cards for lists; spinner with a label for actions ("Sending…"). Old results stay visible (dimmed) while a list reloads. |
| **Empty state** | Icon + friendly title + one line + the next action button. |
| **Error state** | What happened + **Try again**. Field errors under the field, in words. |
| **Not found / no access** | Same "not found" screen for both, so private things can't be guessed. |
| **Avatar** | Photo when allowed, else initials on the brand gradient. Name always shown next to it. |
| **Status badge** | Word + colour + icon (§5.4). |
| **Theme** | Light and dark for **every** frame (at least for the key screens). |

---

## 5. Shared vocabulary (use these exact words)

### 5.1 Listing types (offers) and the "Need" marker
| Type | Label | Description | Pill colour / icon |
|---|---|---|---|
| physical_resource | Physical item | Books, calculators, lab kits: anything you can hand over in person | info (indigo) / calculator |
| digital_resource | Digital notes | Your own original notes, slides or files. No pirated or copyrighted books. | success (green) / file |
| skill | Skill or help | Tutoring, programming help, design feedback and similar | primary soft / sparkles |
| (need) | Need | a request, not an offer | warning (amber) / search |

### 5.2 Exchange modes (which fit which type)
| Mode | Label | Description | Allowed for |
|---|---|---|---|
| swap | Swap | Trade it for something of yours | Physical, Digital |
| lend | Lend | Borrow it and return it by an agreed date | Physical only |
| give_away | Give away | Free, nothing expected back | Physical, Digital |
| skill_exchange | Skill exchange | Help in return for help or an item | Skill |
| free_help | Free help | Help with nothing expected back | Skill |

**Condition** (physical only): New · Like new · Good · Fair · Worn.
**Availability grid:** Mon–Sun × Morning (8:00–12:00) · Afternoon (12:00–17:00) · Evening (17:00–21:00). Empty = flexible.

### 5.3 Categories (the real 13, in this order)
Programming & Software · Databases · Networks & Computer Systems · AI & Data Science · Mathematics & Statistics · Physics · Electrical & Electronics · Civil Engineering & Architecture · Business & Economics · Life Sciences · Languages & Writing · Design & Creative · General & Other.

### 5.4 Statuses
| Thing | Status → label → tone |
|---|---|
| Listing | active → Active (green) · archived → Archived (grey) |
| Need | open → Open (green) · closed → Closed (grey) |
| **Exchange** | pending → **Pending** (amber, clock) · accepted → **Accepted** (indigo, check) · in_progress → **In progress** (teal, swap) · completed → **Completed** (green, check-circle) · rejected → **Rejected** (red, x) · cancelled → **Cancelled** (grey, ban) |
| Meeting | proposed → Waiting for confirmation (amber) · confirmed → Confirmed (green) |
| Profile photo | pending → Waiting for approval · approved → Approved · rejected → Rejected (with reason) |
| Report | open → Open · resolved → Resolved · dismissed → Dismissed |

(Exchange colours are a proposal; confirm them in your design.)

### 5.5 Exchange timeline entries (from the API's event types)
| Event | Text (requester view example) |
|---|---|
| requested | "You sent a request" / "Ali sent a request" |
| accepted | "Sara accepted" |
| rejected | "Sara declined" |
| withdrawn | "You withdrew the request" |
| cancelled | "Sara cancelled the exchange" |
| listing_archived | "The listing was archived, so this request was cancelled" |
| meeting_proposed | "Ali proposed a meeting" |
| meeting_confirmed | "Sara confirmed the meeting" |
| started | "Ali marked it as handed over" (skills: "…as the session happened") |
| confirmed | "Ali confirmed it's done" |
| completed | "Exchange completed" |
| contact_shared (M4f, planned) | "Sara shared a contact" |

---

## 6. Screens

### 6.1 Public and sign-in

#### PUB-01 Landing page (built)
- **Route:** `/` signed out. **Who:** anyone.
- **Purpose:** explain SwapSpace in 10 seconds and get campus students to sign up.
- **Content (as built):**
  1. **Hero:** an eyebrow, the h1 *"Share what you know. Exchange what you need."* with a serif accent word, a lead sentence, and the buttons **Create your account** / **Log in**. Beside it, a decorative showcase: an example exchange card (Ali K. · Database Systems textbook ⇄ Sara K. · 1 hour of Python help) and an example suggestion ("Suggested for you · SQL help": "Matches your need for database tutoring").
  2. **How it works**, in three steps: Post what you have or need → See suggestions that fit → Exchange step by step.
  3. **Built on trust**, three promises: Campus members only · Private by default · No money, ever.
  4. **Final call to action:** "Create your account with your university email. It takes less than a minute."
- **States:** both themes, every width (the showcase sits under the hero text on phones).
- **Notes:** redesign allowed. Keep the "campus only" and "no money" messages prominent (trust).

#### AUTH-01 Sign up (built)
- **Route:** `/signup`. **Layout:** split on desktop (left: dark gradient panel with a short pitch; right: the form). The form alone on phones.
- **Content:** h1 "Create your account" · "Join the students sharing books, notes and skills on campus." · fields **University email**, **Password**, **Confirm password** · **Create account** · "Already have an account? Log in".
- **Validation (as built):** only `@cuiatd.edu.pk` emails ("Use your university email."); password hint "At least 8 characters. Don't reuse a password from another site."; weak password: "That password is too weak. Use at least 8 characters with a mix of letters and numbers."; "The passwords don't match." Errors appear under each field, and a top alert reads "Couldn't create your account".
- **States:** default · typing · field errors · submitting ("Creating account…") · server error.

#### AUTH-02 Enter your code (built 2026-11-13, replaced "Check your email")
- **Content:** "Enter your code" · "We sent a 6-digit code to <email>. Enter it here to activate your account." · field **6-digit code** (large spaced digits, numeric keyboard, phones offer the code from the email; spaces/dashes from a paste are dropped) · **Confirm email** · "Didn't get it?" tips (spam folder, typo, existing account → Log in) · **Send a new code** (60 s cooldown) · "Wrong email? Sign up again".
- **States:** code incomplete ("Enter all 6 digits from the email.") · wrong or expired code ("That code is wrong or has expired. Check the digits, or send a new code.") · after a reload the page also asks for the email · correct code → signed in → `/profile`.
- Reached from sign-up and from log-in ("Please confirm your email first…" + **Enter your code**).

#### AUTH-03 Email confirmed / link failed (built, legacy)
- Only for confirmation links sent before the switch to codes. "Email confirmed" + **Log in** · "That link didn't work" + **Go to log in**.

#### AUTH-04 Log in (built)
- **Content:** "Welcome back" · "Log in to continue swapping on campus." · University email, Password · **Log in** · "Create an account". Error alert: "Couldn't log you in" (e.g. "That email and password don't match. Check them and try again.").

#### AUTH-05 Forgot / reset password (optional, not planned for v1)
- Email field → "Check your email" → new password + confirm → "Password changed". Design it only if you want the prototype complete. (If built, use a 6-digit code like AUTH-02, not a link.)

#### SYS-01 Account blocked (built)
- **Variants:** **Suspended**, "You can't use SwapSpace right now" + message + **Log out**. **Wrong email domain**, "Campus email required" + "You're signed in as X. Log out and sign up again with your university email." + **Log out**.

#### SYS-02 Page not found (built)
- "Page not found" · "The page you're looking for doesn't exist or has moved." · **Go to the home page**. Also used for things you aren't allowed to see.

#### SYS-03 Error / offline (pattern)
- A full-page variant (the server can't be reached) and an inline variant (one section failed) · **Try again**.

---

### 6.2 Home

#### HOME-01 Home dashboard (built in part; NEW sections)
- **Route:** `/` signed in. **Purpose:** "what needs my attention" plus quick starts.
- **Content, top to bottom:**
  1. **Welcome banner** (built): avatar (photo later), "Welcome, Sara", the email with the registration number in capitals (FA23-BCS-084@cuiatd.edu.pk).
  2. **Finish your profile** card (built; only when there's no display name): "Add a display name so other students know who they're exchanging with." · **Go to profile**.
  3. **NEW: Needs your action**: up to 3 exchange rows (EXC-02 row style) such as "Ali wants to borrow your textbook · Answer", "Confirm Wednesday 10:00 at Library entrance", "Confirm the exchange is done" · link "All exchanges".
  4. **NEW: Suggested for you** (M5): up to 3 suggestion cards (SUG-01 card) · "See all".
  5. **Get started** quick actions (built): Browse · Post · My posts.
  6. *(Remove the built "Coming next" section once these features exist.)*
- **States:** new user (nothing yet: show quick actions and "Post a need to get suggestions"), busy user, loading (skeletons per section), a section failed (inline error in that section only).

---

### 6.3 Profile

#### PROF-01 My profile (built in part; NEW sections)
- **Route:** `/profile`. **Layout:** form on the left, **live preview** card on the right (desktop) / under the form (phone).
- **Sections:**
  1. **Public profile** (built): Display name (required to post), Bio (optional, 300 characters, counter). Preview: "This is how other students see you."
  2. **NEW: Profile photo:** the current photo or initials, its status badge (Waiting for approval / Approved / Rejected: reason), **Add photo** / **Change** / **Remove**, a visibility choice (*Everyone on campus* · *Only people I exchange with*), opening PROF-02.
  3. **NEW: More about you (optional):** Current semester (1–8, Graduated), Programme (suggested from the registration number, e.g. "BS Computer Science (from FA23-BCS)", confirm or change), Gender (Female / Male / Prefer not to say). Each has its own visibility: *Everyone* · *Exchange partners* · *Only me*. Gender defaults to *Only me*.
  4. **NEW: Saved contact details (private):** WhatsApp number, Instagram handle. "Only used to fill in the share form on an exchange. Never shown on your profile."
  5. **Account** (built): email (private), role badge for staff, **Log out**.
- **States:** saved ("Profile saved: other students see your changes right away"), unsaved changes warning, field errors, loading, save failed.

#### PROF-02 Photo upload and crop (NEW, multi-step dialog)
1. **Rules:** "Use a real, recent photo of you" with good examples (face clearly visible, centred, plain background) and bad examples (cartoon, logo, sunglasses, group photo, filters). **Choose photo**.
2. **Crop:** a square crop with a **circle face guide**; zoom slider; keyboard alternative (arrow keys move, +/- zoom).
3. **Confirm:** a required checkbox "This is a real, recent photo of me, and my face is clearly visible." plus the visibility choice. **Upload**.
4. **Result:** "Waiting for approval. Others see your initials until a moderator approves it."
- **Errors:** too big (over 5 MB), wrong type (only JPG, PNG, WebP), upload failed.

#### PROF-03 Person card (NEW, proposed)
- Opens when you tap a name or avatar (listing owner, exchange partner). A popover on desktop, a bottom sheet on phone.
- **Content:** avatar (photo only if allowed), display name, bio, the optional details they chose to show, "Member since Nov 2026". **No email, no contacts.**
- **Actions:** **Report this person** (SAFE-01).
- **Note:** there is no full public profile page in v1. Design one only as an idea, marked "proposal".

---

### 6.4 Posting

#### POST-01 Post chooser (built)
- **Route:** `/post`. "What would you like to post?" · "Offer something you have or know, or ask for something you need."
- Two big cards: **Offer something** ("A book, your own notes, a calculator, or help with a subject you know.") → POST-02. **Ask for something** ("Looking for a book, someone's notes, or help before a quiz? Let others find your request.") → POST-03.

#### POST-02 Listing form: create and edit (built)
- **Routes:** `/listings/new`, `/listings/:id/edit`. **Layout:** form plus a sticky **live preview** card (desktop) / preview under the form (phone).
- **Fields in order:**
  1. **What are you offering?** Three type cards (Physical item / Digital notes / Skill or help) with descriptions. (Type can't change when editing.)
  2. **Title**: 5–80 characters, placeholder "e.g. SQL help for beginners".
  3. **Category**: a dropdown with name plus description for each category.
  4. **Description**: 20–2000 characters with a counter. Placeholder: "What exactly is it? Edition, topics you can help with, anything someone should know before asking."
  5. **How would you like to exchange?** Chips, showing only the modes allowed for the chosen type.
  6. **Condition**: physical items only.
  7. **Rights checkbox**: digital notes only. "These are my own notes or materials, or I have the right to share them." Hint: "No pirated books or copyrighted course material."
  8. **When are you usually free to meet? (optional)**: the availability grid (day and part headers toggle a whole row or column).
- **Buttons:** **Post listing** / **Save changes** · Cancel.
- **States:** no display name yet (block the form: "Add a display name first" with **Go to your profile**) · field errors · submitting · server error · unsaved changes warning · success → listing page with "Your listing is live".

#### POST-03 Need form: create and edit (built)
- Same layout. **Fields:**
  1. **What are you looking for?** (title, e.g. "Need help with SQL joins").
  2. Category.
  3. **Details** (e.g. "quiz on Thursday, chapter 7").
  4. **What kind of offer would help?** (several types allowed).
  5. **How would you like to exchange?** (modes from all the chosen types combined).
  6. Availability grid.
- Success → need page with "Your need is posted".

---

### 6.5 Browse and details

#### BRW-01 Browse (built)
- **Routes:** `/listings`, `/needs`. h1 "Browse" plus a **Listings | Needs** switch (search and filters carry over).
- **Search:** "Search: e.g. SQL, calculator, Discrete Maths notes" (runs on submit).
- **Filters** (a side panel on desktop, a "Filters" disclosure with a count on phone):
  - Category
  - Type (chips)
  - Exchange (mode chips, limited to the chosen types)
  - "When do you need it?" (availability grid)
  - Sort: Newest first / Oldest first
  - **Clear all**
- **Results:** a grid of cards with pagination ("Page 2 of 5").
  - **Listing card:** type pill, category, title (link), 2-line description, mode tags, condition, owner (avatar and name), "Posted 8 Nov".
  - **Need card:** an amber "Need" pill, plus "Looking for" types.
- **States:**
  - Loading: skeletons, or old results dimmed while new ones load.
  - Empty everywhere: "Nothing posted yet. Be the first to offer a book, your notes or a skill." / "No needs posted yet."
  - No results for the filters: "No matches. Try fewer filters" + Clear.
  - Old link with invalid filters: "Some filters in this link aren't valid any more" + Clear.
  - Error: "We couldn't load this page" + Try again.

#### BRW-02 Listing page (built; NEW parts)
- **Route:** `/listings/:id`. "Back to results" when coming from Browse.
- **Content:** type pill, category, title, status (owner view), description, **Ways to exchange** (mode chips, each with its description, e.g. "Usually free" for give-away), condition, **availability** (read-only grid plus a sentence for screen readers: "Usually free Tuesday mornings and Thursday evenings"), **Sharing rights** note (digital), owner (avatar and name → PROF-03), posted and updated dates.
- **Side panel / bottom:**
  - **NEW: Request exchange** (primary) → EXC-01. If I already have an open request: "You've requested this · View request" → EXC-03.
  - **Safety tips** (built): "Meet in a busy place on campus, like the library or cafeteria." · "Check items before you exchange them." · "SwapSpace has no payments. Never send money."
  - **NEW: Report this listing** → SAFE-01 (replaces "Reporting arrives soon").
- **Owner view:** **Edit** · **Archive** (confirm "Archive this listing?" → "Archive listing"; new copy: "Pending requests on it will be cancelled"), plus **NEW: "3 requests"** → EXC-02 filtered to this listing.
- **States:**
  - Loading.
  - Not found: "Listing not found".
  - Archived, seen by the owner: "This listing is archived. Only you can see it. Archived listings can't be edited."
  - Just created: "Your listing is live".
  - Just saved: "Other students see the new version right away".
  - Error.

#### BRW-03 Need page (built; NEW parts)
- **Content:** amber "Need" pill, title, details, **Looking for** (types), Ways to exchange, availability, owner, dates, safety tips, **NEW: Report**.
- **Owner view:** Edit · **Close need** (confirm "Close this need?" → "Yes, close it") · **NEW: "Suggestions for this need"** section (SUG-01 cards).
- **Other students' view:** **NEW (proposal):** "Can you help? Post a matching offer" → POST-02 prefilled. (Responding directly to a need is not in v1; it goes through listings.)
- **States:** like BRW-02 ("This need is closed").

---

### 6.6 My posts

#### MINE-01 My posts (built)
- **Routes:** `/me/listings`, `/me/needs`. A **Listings | Needs** switch, plus status tabs (**Active | Archived**; **Open | Closed**).
- Cards are the same as in Browse, plus quick actions (Edit, View). **NEW:** a badge on a card with pending requests ("2 requests").
- **Empty:** "You haven't posted anything yet" + Post. "No archived listings."

---

### 6.7 Exchanges (all NEW; the core of the demo)

#### EXC-01 Request exchange
- **Opens from:** BRW-02 → **Request exchange**. A dialog on desktop, a full-screen sheet on phone.
- **Header:** the listing being requested (small card: title, type, owner).
- **Fields:**
  1. **How would you like to exchange?** One choice per mode the listing offers (label plus description).
  2. **Note** (required, 10–500 characters, counter): "Say what you need, or what you offer in return." Example: "Need it for the DB quiz on Thursday."
  3. **Swap only: What will you offer in return?** Pick **one of your own active items or notes** (small selectable cards). If there are none: "You have no items to offer. Post one first" + **Post an item**. Skill listings can't be offered in a swap ("Offer help through a skill exchange").
  4. **Skill exchange: What will you teach in return? (optional)**: pick one of your listings, or say it in the note.
  5. **Lend only: Return by**: a date picker (from tomorrow to 120 days ahead), with the hint "The owner sees this date before accepting."
- **Footer:** **Send request** · Cancel. Small print: "Your contact details aren't shared. You'll plan the meeting after Sara accepts."
- **Errors:**
  - Field errors.
  - "You already have an open request for this listing" + **View it**.
  - "Add a display name to your profile first" + **Go to profile**.
  - "You have 20 requests waiting for answers. Withdraw one or wait for replies."
  - "This listing isn't available any more."
- **Success:** go to EXC-03 with the message "Request sent to Sara".

#### EXC-02 Exchanges list
- **Route:** `/exchanges`. h1 "Exchanges" · tabs **Received | Sent** (counts) · status filter chips (All, Pending, Accepted, In progress, Completed, Rejected, Cancelled).
- **Row / card content:**
  - Listing thumbnail (icon by type), title, mode.
  - The other person (avatar and name).
  - Status badge.
  - **What's next for me**, in bold when it needs my action: "Needs your answer" · "Waiting for Sara" · "Confirm the meeting" · "Meeting Wed 10:00 · Library entrance" · "Confirm it's done" · "Return by Mon 1 Dec".
  - "Updated 2 h ago".
- **Order:** most recently changed first; pagination.
- **States:**
  - Loading.
  - Empty, Received: "When someone asks for one of your listings, it shows up here."
  - Empty, Sent: "Requests you send show up here. Browse listings to find something."
  - Empty for a filter: "No cancelled exchanges".
  - Error.

#### EXC-03 Exchange page (the most important screen)
- **Route:** `/exchanges/:id`. Only the two participants can open it (others get SYS-02).
- **Layout:**
  - **Desktop:** a status header across the top; a left column with "What's next", the details and the timeline; a right column with the meeting card (EXC-04), the contact card (EXC-05) and safety tips.
  - **Phone:** one column, with the main actions in a **sticky bottom bar**.
- **Status header:** listing (title, type pill, link), "with **Sara K.**" (→ PROF-03), mode, a **large status badge**, and a **progress stepper**: Requested → Accepted → In progress → Completed. Rejected and Cancelled are shown as an end state, not a step.
- **Details:** the note (whose), plus by mode: **Lend**, "Return by Monday 1 December"; **Swap**, the offered item as a small card (link); **Give away**, "Free"; **Skill exchange**, what's offered in return.
- **"What's next" panel and buttons, for every status and both sides:**

| Status | Requester (e.g. Ali) | Owner (e.g. Sara) |
|---|---|---|
| **Pending** | "Waiting for Sara to reply." · **Withdraw request** | "Ali wants to borrow your *Database Systems textbook*." · **Accept** · **Reject** |
| **Accepted** | "Plan when and where to meet, and share a contact if you like." · meeting card · contact card · **Mark as handed over** (skills: **Session happened**) · **Cancel exchange** | same |
| **In progress** (nobody confirmed) | "Confirm once everything is done." · **Confirm it's done** | same |
| **In progress** (I confirmed) | "You confirmed. Waiting for Sara to confirm." (no button) | mirror |
| **In progress** (they confirmed) | "Sara confirmed. Confirm too to complete it." · **Confirm it's done** | mirror |
| **Completed** | "Exchange completed. Contacts stay visible until *15 Nov*." | same |
| **Rejected** | "Sara declined this request." · **Browse similar** | "You declined this request." |
| **Cancelled** | "You withdrew this request." / "Sara cancelled the exchange." / "The listing was archived, so this request was cancelled." | matching text |

- **Give-away:** only the receiver (requester) needs to confirm. The owner sees "Ali confirms when they've received it."
- **Lend:** after completion, show "Returned ✓". While in progress, show "Return by 1 Dec" in amber when it's within 2 days.
- **Timeline:** oldest first, with icon · text (§5.5) · relative time ("2 h ago", exact time on hover/focus).
- **Errors:**
  - "This request just changed. Reload to see the latest." (the other person acted at the same moment)
  - "This listing isn't available any more, so it can't be accepted."
  - "The item offered in return is no longer available."
- **States:**
  - Loading skeleton.
  - Not found.
  - One frame for each status in the table, for each side. That's about 14 frames at 390 px; repeat the main ones at 1366.

#### EXC-04 Meeting planner (meeting card + date-time picker)
- **Where:** the right column of EXC-03, only while **Accepted** (read-only afterwards).
- **Card states:**
  1. **No plan:** "No meeting planned yet." · **Propose a meeting**
  2. **I proposed:** the plan (place, date, time) + amber "Waiting for Sara to confirm" + **Change plan**
  3. **They proposed:** the plan + "Sara proposed this" + **Confirm** + **Suggest another time**
  4. **Confirmed:** the plan + green "Confirmed ✓" + **Change plan** (hint: "A change needs confirming again")
  5. **Plan changed while I was looking:** "The plan was changed. Check the new plan before confirming."
  6. **Time has passed:** "This time has passed. Propose a new one."
- **Propose / change form** (opens in the card or a dialog):
  - **Format:** *In person* · *Online, arranged between you* ("You'll arrange the call yourselves. No links are stored.").
  - **Campus spot** (in person): a dropdown with name and description, e.g. "Library entrance: main doors, ground floor". **If there are no spots yet:** "No campus meeting places yet. Choose online for now."
  - **Date and time** (in person: required; online: optional) using our own **DateTimePicker**:
    - **Calendar grid:** month header with previous/next, weekday row, day cells. Today is marked. Past days, days more than 60 days ahead, and (for a loan) days on or after the return date are disabled with a reason in the tooltip.
    - **Time list:** every 15 minutes. In person: 08:00–20:45 only (with the hint "Campus meeting hours"). Online: any time.
    - Shows "Campus time (PKT)".
    - **Keyboard:** arrows move between days, Page Up/Down change month, Enter selects, Esc closes.
    - The selected value reads back as "Wednesday 12 November, 10:00".
  - **Buttons:** **Send proposal** · Cancel.
- **Next to it, a safety note:** "Meet at a listed campus spot during the day. Tell a friend where you're going."

#### EXC-05 Share contact (contact card)
- **Where:** the right column of EXC-03, after acceptance.
- **Card states:**
  1. **Nobody shared:** "Share a contact to coordinate. You'll see Sara's once you've both shared." · **Share my contact**
  2. **I shared, waiting:** "You shared WhatsApp. You'll see Sara's contact once she shares hers." · **Edit** · **Stop sharing**
  3. **They shared, I haven't:** "Sara shared a contact. Share yours to see it." · **Share my contact**
  4. **Both shared:** Sara's contacts, each with a button: **Message on WhatsApp** (opens wa.me), **Instagram @handle**, **Email** (university email). Plus "Only for this exchange."
  5. **Ended:** cancelled/rejected: "Contact details are no longer shown." Completed: still visible until a date (7 days), then hidden.
- **Share form (dialog):**
  - A notice at the top (warning tone): "Only share with people you're comfortable meeting. You can report misuse."
  - Checkboxes, each revealing a field:
    - **WhatsApp:** Pakistani mobile, "0312 3456789" or "+92 312 3456789", shown back as "+92 312 3456789".
    - **Instagram:** "@handle".
    - **University email:** shows my email, read-only.
  - Prefilled from my saved details (PROF-01), with "Save to my profile for next time" (checkbox).
  - **Share** · Cancel.
- **Errors:** "Enter a Pakistani mobile number like 0312 3456789" · "Instagram handles use letters, numbers, . and _ (up to 30)".

#### EXC-06 Confirmation dialogs (one frame each)
| Action | Title | Body | Confirm button |
|---|---|---|---|
| Accept | Accept Ali's request? | You'll plan the meeting next. Other pending requests stay open. | **Accept request** |
| Reject | Reject this request? | Ali will see it was declined. This can't be undone. | **Yes, reject** (red) |
| Withdraw | Withdraw your request? | Sara won't be able to accept it any more. | **Yes, withdraw** (red) |
| Cancel exchange | Cancel this exchange? | Use this if you can't go ahead. Shared contacts are hidden at once. | **Yes, cancel exchange** (red) |
| Mark handed over | Mark as handed over? | Do this once the item has changed hands (or the session happened). Cancelling isn't possible after this. | **Yes, it's handed over** |
| Confirm done | Confirm the exchange is done? | When you both confirm, it's completed. | **Yes, it's done** |

---

### 6.8 Suggestions (NEW, M5)

#### SUG-01 Suggestions (page + sections)
- **Where:**
  - A **page** at `/suggestions`, grouped by my open needs ("For your need: *Need help with SQL joins*").
  - A **section** on HOME-01 (top 3).
  - A **section** on my own need page (BRW-03).
- **Suggestion card:**
  - The listing card (compact).
  - The **reason in words**: "Matches your need for database tutoring".
  - "Why" chips with ✓: Same category · Type fits · Exchange mode fits · Free at the same times · Recently updated.
  - A label, visually distinct: **Relevant suggestion** (default) vs **Mutual match** (only when verified both ways; a different icon and colour).
- **Actions:** **View** → BRW-02 · **Request exchange** → EXC-01 · **Dismiss** ("Not useful"; it disappears, with **Undo** in a toast) · "Why am I seeing this?" → SUG-02.
- **States:**
  - No needs yet: "Post a need to get suggestions" + **Post a need**.
  - Needs but no matches: "No suggestions yet. We'll show matches as students post offers."
  - Loading.
  - Error.
- **Rules to show honestly:** suggestions are only candidates; nothing is ever sent automatically.
- **Open question for testing:** show a score (e.g. 99) or words only? Make both variants and test.

#### SUG-02 "Why this suggestion?" (popover / sheet)
- Plain-language breakdown, e.g. "Same category: Databases ✓ · You want a skill, this is a skill ✓ · You accept free help, it's offered as free help ✓ · You're both free Tuesday mornings ✓ · Updated yesterday". Plus: "Suggestions never start an exchange for you."

---

### 6.9 Safety and reporting (NEW, M6)

#### SAFE-01 Report dialog
- **Opens from:** listing page, need page, person card, exchange page ("Report Sara").
- **Content:**
  - Title "Report this listing" / "Report this person".
  - Reasons (radio; proposed, to confirm): Spam or scam · Inappropriate or offensive · Pirated or copyrighted material · Harassment or misuse of contact details · Fake or misleading · Not a real photo (people only) · Other.
  - **Details** (optional, 500 characters; required for "Other").
  - The note "Moderators review every report. The person won't know who reported them."
- **Buttons:** **Send report** · Cancel.
- **Result:** "Thanks for reporting. A moderator will review it."
- **Errors:** "You already reported this" · failed to send.
- **Note:** reporting must never feel risky. Keep it to two taps.

#### SAFE-02 Safety guide
- **Route:** `/safety`. Short sections:
  - Meeting on campus: use the listed spots, daytime, tell a friend.
  - Checking items before exchanging.
  - No money, ever.
  - Sharing contacts: per exchange, hidden afterwards.
  - Ratings are signals, not guarantees.
  - How to report.
- Linked from the footer, the exchange page and the meeting card.

---

### 6.10 Moderation and admin (NEW, M6; staff only)

**Access:** moderators and admins see **Moderation** in the avatar menu. Admin-only items are marked. Everyone else gets "not found".

#### MOD-01 Moderation queue
- Tabs: **Reports** (count) · **Photos** (count). Report filters: Open / Resolved / Dismissed; type: Listing / Need / Person.
- **Row content:** target (title or name), main reason, number of reports, first reported date, status.
- **Empty:** "No open reports. Nice."

#### MOD-02 Report detail
- **Content:**
  - The reported item (preview card) or person (person card).
  - A list of reports: reason, details, date. **Reporter identity is not shown**; at most "Report 1, 2, 3".
  - History of earlier actions on this target.
- **Actions** (each needs a **required reason**, then a confirm):
  - **Dismiss report**.
  - **Hide listing / need** (it gets archived, and the owner is told why).
  - **Suspend account** (admin only).
- **After acting:** "Action recorded" + the audit line ("Dismissed by Hina, 8 Nov, reason: …").

#### MOD-03 Photo review
- A grid of pending photos (large) with the name and upload date · **Approve** · **Reject** + reason (Face not clearly visible · Not a real photo · Not you / someone else · Inappropriate · Other).
- **Empty:** "No photos waiting."

#### ADM-01 Accounts (admin)
- Search by email or name → a row with role, status, joined date → **Change role** (Member / Moderator / Admin) · **Suspend / Reinstate** (with a reason and a confirm).

#### ADM-02 Categories (admin)
- List: name, description, order, active/hidden, number of listings · **Add** · **Edit** · **Hide / Show** (never delete; hidden categories stay on existing listings).

#### ADM-03 Campus spots (admin)
- List: name, description, order, visible/hidden · **Add spot** (name 3–60, description up to 200) · **Edit** · **Hide / Show** (never delete; hidden spots stay on past meetings). Hint: "Only real, public places on campus."

---

### 6.11 Optional extras (P1, if time) and v2 concept

| ID | Screen | Content |
|---|---|---|
| OPT-01 | **Saved listings** | A heart/bookmark on cards and the listing page; `/saved` page with the same cards; empty: "Save listings to find them later". |
| OPT-02 | **Notifications** | Bell with a count in the header; a list: "Sara accepted your request", "Ali proposed a meeting", "Confirm the exchange is done"; read/unread; **Mark all as read**. |
| ~~OPT-03~~ | ~~Feedback after completion~~ | **Dropped 2026-11-09: no ratings in v1** (DESIGN.md). |
| OPT-04 | **Accessibility preferences** | In profile: theme (System / Light / Dark), larger text, reduce motion, high-contrast focus. |
| OPT-05 | **Basic stats** (admin) | Counts: users, listings, needs, exchanges by status, completed this week. |
| V2-01 | **Past papers (future work, not v1)** | Only as a concept for the report: browse by course / exam / term, upload with moderation. See `past-papers.md`. Label the frame "v2 concept". |

---

## 7. Flows to link in the prototype

Link frames along these paths. T1–T5 are the usability-test tasks.

| Flow | Frames |
|---|---|
| **T1 Post an offer** | HOME-01 → POST-01 → POST-02 (fill in, errors, success) → BRW-02 "Your listing is live" |
| **T2 Find Python help and read the terms** | HOME-01 → BRW-01 (search "python", Type: Skill) → BRW-02 (modes, availability, owner) |
| **T3 Open a suggestion and explain why** | HOME-01 "Suggested for you" → SUG-01 → SUG-02 "Why" → BRW-02 |
| **T4 Send a proposal and find its status** | BRW-02 → EXC-01 → EXC-03 (Pending, requester) → EXC-02 Sent tab → EXC-03 |
| **T5 Report a listing** | BRW-02 → SAFE-01 → confirmation |
| **F6 The full demo: offer to completion** | Sara: POST-02 → BRW-02 · Ali: BRW-01 → BRW-02 → EXC-01 → EXC-03 Pending · Sara: HOME-01 "Needs your action" → EXC-03 → EXC-06 Accept → Accepted · Ali: EXC-04 propose → Sara: confirm · both: EXC-05 share → both shared · Ali: EXC-06 Mark handed over → In progress · both: EXC-06 Confirm done → **Completed** |
| **F7 Sign-up to first post** | PUB-01 → AUTH-01 → AUTH-02 → AUTH-03 → HOME-01 (finish profile) → PROF-01 → POST-01 |
| **F8 Moderation** | MOD-01 → MOD-02 → action with reason → audit line |

---

## 8. Responsive rules

| Width | Layout |
|---|---|
| **390 (phone)** | One column; bottom tab bar; filters behind a "Filters" button; forms full width with the preview under the form; dialogs become full-screen sheets; sticky action bar on the exchange page. Side gutter 16 px. |
| **768 (tablet)** | Two-column card grids; header shows Browse, Exchanges, My posts; filters still a disclosure. Gutter 24 px. |
| **1366 (laptop)** | Filters as a side panel; forms with a sticky preview on the right; exchange page in two columns; max content width 1216 px. |
| **1920 (large)** | Same as 1366, centred, with more whitespace; cards up to 4 per row. Gutter 32 px. |

No horizontal scrolling at any width. Long titles (80 characters) and names wrap cleanly.

---

## 9. Accessibility checklist for every design

- [ ] Text contrast at least 4.5:1, borders and focus rings at least 3:1, **in both themes** (use the design-system tokens; they're already checked).
- [ ] Every input has a **visible label** (placeholders are examples, not labels).
- [ ] Errors are text next to the field, not only red.
- [ ] Status is never shown by colour alone (word + icon).
- [ ] Touch targets at least 44 × 44 px.
- [ ] A visible focus ring is designed for buttons, links, chips, calendar days and cards.
- [ ] Headings form a logical order (one h1 per page).
- [ ] Dialogs have a title, can be closed with Esc, and have a clear primary button.
- [ ] Text can grow to 200 % without breaking the layout (test one screen with a large font).
- [ ] Motion is subtle; nothing depends on animation.

---

## 10. Example content (fictional only, never real students)

**People:**
- Sara Khan (FA23-BCS-084), member, owner of the textbook.
- Ali Raza (FA22-BCS-117), member, requester.
- Bilal Ahmed (SP23-BSE-042), member.
- Hina Malik (FA21-BCS-009), moderator.
- Usman Tariq, admin.

**Listings:**
- *Database Systems textbook (Elmasri, 7th ed.)*: Physical item · Databases · Lend / Give away · Good · Sara
- *SQL help for beginners*: Skill or help · Databases · Free help / Skill exchange · Tue & Thu evenings · Sara
- *Casio fx-991ES calculator*: Physical item · General & Other · Swap / Lend · Like new · Ali
- *My Discrete Maths notes (Fall 2025)*: Digital notes · Mathematics & Statistics · Give away · Bilal
- *Figma feedback on your UI project*: Skill or help · Design & Creative · Skill exchange · Hina

**Needs:**
- *Need help with SQL joins before Thursday's quiz*: Skill · Free help · Ali
- *Looking for a lab coat for one week*: Physical item · Lend · Bilal

**Exchange for the demo:** Ali → Sara's textbook, Lend, return by Mon 1 Dec, note "Need it for the DB quiz on Thursday". Meeting: in person, "Library entrance", Wed 12 Nov, 10:00. Contacts: both share WhatsApp.

**Campus spots:** use placeholders ("Spot A: main entrance") until the real list is decided. Don't invent real place names.

---

## 11. Hand-off checklist (when you give the prototype back)

1. **Figma link** with view access (the Figma connector can read it directly), or exported PNGs per frame.
2. **Frame names** use the IDs: `EXC-03 Exchange page / accepted / owner / 390 / light`.
3. **Variables and styles** keep the token names from `design-system.md` (or list what you changed, e.g. a new accent colour).
4. **Components** named after the code where they exist (Button, Card, Badge, SelectMenu, AvailabilityGrid, ConfirmDialog) and new ones named clearly (DateTimePicker, StatusStepper, MeetingCard, ContactCard, Timeline, SuggestionCard).
5. **Notes on frames** for anything not in this document (new fields, changed rules, new copy).
6. **Which screens are final** and which are still drafts.

**What happens next:** each area is built as a "web slice" in this order:
1. EXC-01–03 (request, list, exchange page)
2. EXC-04 (meeting + date-time picker)
3. EXC-05 (contacts)
4. PROF-01/02 (photo)
5. SUG (suggestions)
6. SAFE/MOD/ADM (reports, moderation)
7. Redesigns of the built screens, if your prototype changed them

Each slice gets your design, both themes, all four widths and all states. The API work (contact sharing, matching, reports) continues in parallel, so screens can be built as soon as your designs are ready.
