# Profile photo and profile details (plan)

**Status:** agreed with the user on 2026-11-08; **built 2026-11-13** (after M6, which it needs for the approval queue). Listing photos (P1) can reuse the same pipeline later. §5 lists what was built.

---

## 1. Profile photo

### What the user asked for
- **Optional.** Nobody has to add a photo.
- **The student chooses who sees it:**
  - **Everyone on campus:** shown on their listings, needs, header chip and everywhere their avatar appears.
  - **Only people I exchange with:** shown only to the other student once an exchange (or another two-person action) between them is accepted. Everyone else sees initials.
- **A real, original photo with the face clearly visible:** no cartoons, logos, filters, group photos or someone else's picture.
- **Shown in place of the initials** wherever the avatar appears, starting with the welcome banner on the home screen ("Welcome, Sara" + photo).

### How "real photo, face clearly visible" is enforced (no AI)
1. **Clear rules at upload** with good and bad examples: recent photo of you, face clearly visible and centred, no filters/cartoons/logos/sunglasses/group photos.
2. **A required confirmation:** "This is a real, recent photo of me, and my face is clearly visible."
3. **Crop step with a face guide** (a circle overlay), so the face ends up centred and large enough.
4. **Moderator approval before others see it.** A new photo is `pending` (only its owner sees it, marked "Waiting for approval"); a moderator approves or rejects it with a reason ("face not visible", "not a real photo"). Uses the M6 moderation queue and audit log.
5. **Reportable afterwards** (M6), so a photo that slips through can be removed.

Automatic face detection is deliberately not used (the project avoids AI/ML features, and it would still need a human check).

### Visibility rules (enforced by the API, never by the client)
| Photo setting | Who sees the photo |
|---|---|
| Everyone on campus | every signed-in campus student |
| Only exchange partners (proposed default: privacy by default) | the owner; the other participant of an **accepted** exchange; moderators |
| No photo / pending / rejected | initials for everyone else |

The API returns `photoUrl` only to viewers allowed to see it, as a **short-lived signed URL**. The file itself is in a **private** storage bucket.

### Upload pipeline (shared with listing photos)
`POST /api/v1/me/photo` (multipart): size limit (e.g. 5 MB) → real type from the file's bytes (JPEG/PNG/WebP only) → `sharp`: auto-rotate, square crop, 512 px, re-encode, which **removes EXIF/GPS** → private Supabase Storage → `pending`. `DELETE /api/v1/me/photo` removes it at once. Replacing a photo deletes the old file.
New dependencies when built (explained then): `multer`, `file-type`, `sharp`, server-side `@supabase/supabase-js`; server-only `SUPABASE_SERVICE_ROLE_KEY`.

### Screens
- Profile page: photo card (upload, crop with face guide, rules, confirmation checkbox, visibility choice, status: waiting/approved/rejected + reason, remove).
- `Avatar` component used everywhere (header chip, welcome banner, owner cards, listing cards, exchange screens): photo if the API sent one, otherwise initials.
- Moderation queue (M6): pending photos with Approve / Reject (reason).

---

## 2. Extra profile details (optional)

| Field | Values | Who sees it |
|---|---|---|
| Current semester | 1–8 (or "Graduated") | student's choice: everyone / exchange partners / only me |
| Programme / department | e.g. BS Computer Science | same choice |
| Gender | Female, Male, Prefer not to say | **only me by default**; may be used later for a safety preference ("prefer exchanges with the same gender"), never shown publicly unless the student chooses |

- Registration-number emails (`fa23-bcs-084@…`) already contain the **intake (FA23)** and **programme (BCS)**, so programme and semester can be **suggested automatically**, and the student confirms or corrects them.
- Every detail is optional; values come from the API (enum labels), never hard-coded in the client.
- "Other necessaries" to confirm with the user when this is built (e.g. campus, a short "can help with" list).

---

## 3. Already done (2026-11-08)
- The home screen welcome shows **just the email** (registration number in capitals) under "Welcome, …", without "Signed in as".

## 4. Open items (answered 2026-11-13)
1. Photo visibility: **the student chooses** at every upload (everyone on campus / exchange partners). Stored default before any choice: exchange partners (privacy by default).
2. Extra details: **headline** (one line, 80 chars), **programme**, **current semester**, **languages** (up to 6), **gender**; bio and campus already existed. The user asked for "the details a professional app's profile has".
3. Photo required for exchanges: **no**, optional.
4. Programme list: **not invented**. Admins add the real programmes (Admin → Programmes, code as in registration numbers). Until then the picker says none were added.
   **Changed 2026-11-19 (user decision):** keeping a list of departments up to date was too much work for admins, so students **type** their programme (2–80 characters). See §5a.

## 5. Built (2026-11-13)

**Details** (API `feat/profile-details-api`, web `feat/web-profile-details`):
- `profiles`: `headline`, `programme_id` → `programmes` (admin-managed, never seeded), `semester` ('1'–'12' or 'graduated'), `languages[]`, `gender`, and one visibility per detail (`everyone` / `partners` / `only_me`; gender defaults to only me). CHECKs mirror `services/profileRules.ts`.
- "Exchange partners" = the two students share an exchange that is accepted, in progress or completed. Staff see partner-level details (to judge reports), never "only me".
- `GET /profile-options` (labels, defaults, limits, photo rules), `GET /programmes`, `GET /profiles/:id` (filtered: a hidden detail looks exactly like an empty one), new `PATCH /me` fields, `/admin/programmes` (audited `programme_*`).
- Suggestions from the registration number: `sp24-bcs-084` → the programme with code BCS (if an admin added it) and the current semester (spring = Feb–Aug, fall = Sep–Jan). Never saved without the student's click.
- Web: profile form (About you · Study and languages, "Who can see your …" under each detail), public profile `/people/:id`, owner names link there, Admin → Programmes.

**5a. Programme typed by the student (2026-11-19, branch `feat/programme-free-text`):**
- Migration `20261119120000_programme_free_text`: `profiles.programme` VARCHAR(80) (CHECK: not blank) replaces `programme_id`; the empty `programmes` table is dropped. `GET /programmes` and `/admin/programmes` are gone (404), and so is Admin → Programmes. Old `programme_*` audit codes stay allowed by the audit CHECKs (no rows; audit rows are permanent).
- `PATCH /me { programme }` (trimmed, spaces collapsed, 2–80 characters, "" or null clears it). `GET /me`, `GET /profiles/:id` return it as a string.
- Suggestion: `suggested.programme` is the name most often typed by **active** students with the **same registration code** (BCS), counting only names shown to **everyone** and used by **at least two** people (so a private detail or a joke entry never spreads). Spellings that differ only in capitals count as one. The form says "What classmates with your registration code wrote".

**Photo** (branch `feat/profile-photo`):
- `profile_photos` (pending / approved / rejected / removed; at most one pending and one approved per student; a file path only while pending or approved; decided by exactly one audit row) and `profiles.photo_visibility` (everyone / partners).
- `POST /me/photo?visibility=&confirmed=true` with the image as the body (no multipart library): 5 MB limit (413), real type read from the bytes by `sharp` (415), at least 256 px (400), auto-rotated, 512 px square WebP, **all metadata dropped**. Stored in a private bucket through Supabase Storage's REST API (plain fetch). `DELETE /me/photo`. A new photo waits; the old approved one stays visible until the new one is approved.
- Every person object (listing / need owners, suggestions, exchange people, public profile) carries `photoUrl`: a 1-hour signed link, only when the viewer may see it. Storage down = initials, never an error.
- Staff: `GET /admin/photos?status=pending|approved&userId=`, `POST /admin/photos/:id/approve | reject | remove` (audited `approve_photo` / `reject_photo` (reason) / `remove_photo` (reason + note)). Nobody decides about their own photo (403 `OWN_CASE`).
- Web: `Avatar` everywhere (photo or initials; falls back if a link expired), photo card + upload dialog (rules, crop with a circle and a face oval, zoom, arrow keys, who sees it, confirmation), Moderation → Photos (MOD-04), report cases about a person link to "Their photo".
- Setup: `SUPABASE_SECRET_KEY` in `api/.env` + `npm run storage:setup` (see `api/README.md`).

**Change (user decision 2026-11-13): no approval step for the pilot.** "We can't verify every student in person and have no service to verify them yet." `PHOTO_REVIEW` (api/.env, default `off`): photos go **live at once** and replace the old one; the rules and the "real, recent photo of me" confirmation stay; moderators can still **remove** a photo that breaks the rules (Moderation → Photos lists live photos; report cases link to the person's photo). `PHOTO_REVIEW=on` brings back the waiting queue unchanged. A live-at-once photo is `approved` with no audit row behind it (migration `20261113090000_photos_live_without_review` relaxed the CHECK).
