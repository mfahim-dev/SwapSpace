# Profile photo and profile details (plan)

**Status:** agreed with the user on 2026-11-08. Built **right after M4**, together with listing photos (P1), because both need the same upload pipeline. Until then, avatars show initials.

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

## 4. Open items for the user (when this is built)
1. Default photo visibility: "only exchange partners" (proposed) or "everyone"?
2. Which extra details beyond semester, programme and gender?
3. Should a photo be required before a student can propose an exchange? (Proposal: no, keep it optional.)
