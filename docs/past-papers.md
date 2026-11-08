# Past Papers: feature specification

**Status:** designed 2026-11-08, **deferred to a future version (v2)**, after the v1 release (M8). Not part of the v1 milestones. When built, it reuses the moderator checks and the `moderation_actions` audit log from M6.
**Owner:** M.Fahim. **Scope:** one campus (COMSATS Abbottabad), signed-in students only.

A separate section of SwapSpace where students share and find **past exam papers** by course, exam and term. Unlike listings, nothing is exchanged and there is no lifecycle between two students. It is a shared, moderated library.

> Why it belongs in SwapSpace: "Share what you know" covers more than one-to-one swaps. Past papers are among the most requested study resources on campus, and they're currently scattered across WhatsApp groups and photocopy shops. A searchable, moderated library is a clear improvement. User research (interviews) must confirm this; don't assume it.

---

## 1. Decisions (and why)

| # | Decision | Why |
|---|---|---|
| D1 | **Separate section**, not a listing type | No owner-to-requester exchange, no modes, no lifecycle. Mixing it into listings would make every listing rule full of exceptions. Own tables, own routes, own screens. |
| D2 | **Signed-in campus students only** (every endpoint needs `requireAuth`) | Keeps papers inside the university community (the same audience that sat the exam). Nothing is publicly downloadable or indexable. |
| D3 | **Pre-moderation:** new uploads are `pending_review` until a moderator approves | Stops wrong-course uploads, unreadable photos, copyrighted books disguised as "papers", and personal data (names or roll numbers on answer sheets) *before* anyone sees them. Uses the existing moderator role. |
| D4 | **Question papers, plus clearly labelled unofficial student solutions.** No assignments, no official answer keys, no graded answer sheets with names | Assignments invite plagiarism (academic integrity). Official keys are not students' to share. Graded scripts contain personal data. |
| D5 | **Uploader hidden from other students** ("Shared by a student"); moderators can see who uploaded | Privacy: students may worry about how faculty would react. Accountability is kept because moderators see the uploader and the audit log. |
| D6 | **No instructor names** | Avoids rating or targeting individual faculty. Course + term + exam is enough to find a paper. |
| D7 | **Courses are a managed list** (admins/moderators), imported from the official catalogue | Free-typed course codes would split one course into `CSC270`, `CSC-270` and `csc 270`. A managed list keeps search reliable. |
| D8 | **Files go through the API** and are stored in a **private** Supabase Storage bucket; downloads use **short-lived signed URLs** | Follows the "uploads via the API / signed URLs" rule. The API checks type, size and content, and decides who may download. No permanent public links. |
| D9 | **Accept a PDF, or 1–10 photos (JPEG/PNG) that the API combines into one PDF** | Many students have phone photos, not scans. One PDF per paper keeps viewing and downloading simple on every device. |
| D10 | **Strip metadata** (photo EXIF/GPS, PDF author/creator) | Phone photos can contain the exact location where they were taken. Privacy by default. |
| D11 | **Exact duplicates are blocked** by a SHA-256 hash of the stored file; near-duplicates are flagged to the moderator | The same PDF uploaded twice adds nothing. Different photos of the same paper can't be detected automatically, so a human decides. |
| D12 | **Withdraw, don't delete.** Uploader can withdraw; moderators can remove; rows are kept | Same "archive instead of delete" rule as listings; reports and the audit log keep pointing at real rows. The stored file **is** deleted on withdraw/remove, so the content really disappears. |
| D13 | **Upload rate limit:** 10 uploads per user per 24 hours (429) | Prevents spam and accidental bulk uploads; moderators can't be flooded. |

---

## 2. User stories

**Student (member)**
1. Search for a course by code or title ("CSC270", "database") and see its papers grouped by term.
2. Filter by exam type (quiz, sessional I/II, midterm, final) and term, and by "includes a student solution".
3. Open a paper, preview it in the browser, and download it with a sensible file name (`CSC270-Final-Fall2024.pdf`).
4. Upload a paper: pick the course, exam type and term, attach a PDF or photos, confirm the declaration, and submit. The paper shows **Pending review**.
5. See all my uploads with their status (Pending review / Published / Rejected + reason / Withdrawn) and withdraw one.
6. Report a published paper (wrong course, unreadable, contains personal data, copyright).

**Moderator / admin**
7. Review the queue (oldest first): preview, see possible duplicates, then **approve** or **reject with a reason**.
8. Remove a published paper (e.g. after a report), with a reason.
9. Admin: add, rename or hide courses; import the course list from a CSV.

---

## 3. Data model

```
categories ✅ <──category── courses ──< past_papers >── uploader ── profiles ✅
                                             │
                     moderation_actions >────┘ (also used for listings, reports in M6)
```

### `courses`
| Column | Type | Rules |
|---|---|---|
| `id` | uuid PK | `gen_random_uuid()` |
| `code` | varchar(10), unique | normalised uppercase, no spaces/hyphens; CHECK `^[A-Z]{2,4}[0-9]{3}$` |
| `title` | varchar(100) | e.g. "Database Systems" |
| `category_id` | uuid FK → categories | links a course to a subject, so "Databases" can show related papers |
| `is_active` | boolean | hide instead of delete |
| `created_at`, `updated_at` | timestamptz | |

The course list comes from the official catalogue via `npm run courses:import <file.csv>`. **No invented course data:** the real list must be supplied (see Open items).

### `past_papers`
| Column | Type | Rules |
|---|---|---|
| `id` | uuid PK | |
| `uploader_id` | uuid FK → profiles | from the token; hidden from other students |
| `course_id` | uuid FK → courses | must be active at upload time |
| `exam_type` | enum `ExamType` | `quiz`, `sessional_1`, `sessional_2`, `midterm`, `final`, `other` |
| `term_season` | enum `TermSeason` | `fall`, `spring`, `summer` |
| `term_year` | smallint | CHECK 2000–2100; API also rejects future terms |
| `has_solution` | boolean | true = contains an **unofficial student** solution, shown as a badge |
| `notes` | varchar(300), nullable | e.g. "Section B paper", "page 3 slightly blurred" |
| `storage_path` | text, unique | `papers/<uuid>.pdf`, **never sent to clients** |
| `file_size_bytes` | integer | CHECK > 0 and ≤ 15 MB (after combining) |
| `page_count` | smallint | CHECK 1–40 |
| `file_sha256` | char(64), unique | exact-duplicate guard (D11) |
| `rights_declared_at` | timestamptz, not null | when the declaration was ticked |
| `status` | enum `PaperStatus` | see lifecycle |
| `reviewed_by` | uuid FK → profiles, nullable | moderator who approved/rejected |
| `reviewed_at` | timestamptz, nullable | |
| `rejection_reason` | varchar(300), nullable | required when rejected (CHECK) |
| `removed_reason` | varchar(300), nullable | required when removed (CHECK) |
| `download_count` | integer, default 0 | basic stats |
| `created_at`, `updated_at` | timestamptz | |

Indexes: `(course_id, status, term_year DESC)` for the course page, `(status, created_at)` for the review queue, `(uploader_id)` for "my uploads".
CHECKs: `status = 'rejected'` ⇔ `rejection_reason IS NOT NULL`; `status = 'removed'` ⇔ `removed_reason IS NOT NULL`; `status IN ('published','rejected')` ⇒ `reviewed_by` and `reviewed_at` set. RLS enabled.

### `moderation_actions` (audit log, shared with M6)
| Column | Type |
|---|---|
| `id` | uuid PK |
| `moderator_id` | uuid FK → profiles |
| `action` | enum (`approve_paper`, `reject_paper`, `remove_paper`, … listing/report actions added in M6) |
| `target_type` | enum (`past_paper`, `listing`, `profile`, `report`) |
| `target_id` | uuid |
| `reason` | varchar(300), nullable |
| `created_at` | timestamptz |

M6 (v1) creates this table, so v2 only adds the new enum values.

---

## 4. Status lifecycle (enforced in the API, invalid → 409)

```
                ┌── approve (moderator) ──> published ── remove (moderator, reason) ──> removed (terminal)
pending_review ─┤                              │
                ├── reject (moderator, reason) ──> rejected (terminal; uploader may upload again)
                └── withdraw (uploader) ──> withdrawn (terminal)
                                published ── withdraw (uploader) ──> withdrawn
```

| From → To | Who | Side effects (one transaction) |
|---|---|---|
| pending_review → published | moderator/admin | set `reviewed_by/at`; audit row |
| pending_review → rejected | moderator/admin | reason required; audit row; delete the stored file |
| pending_review/published → withdrawn | the uploader only | delete the stored file |
| published → removed | moderator/admin | reason required; audit row; delete the stored file |

Moderators **cannot review their own uploads** (403), so no one approves their own work. File deletion happens after the DB transaction commits; if it fails, a log line records the orphan file for cleanup.

---

## 5. API

All routes are under `/api/v1`, all need `requireAuth` (D2), and all errors use the standard error format. Business rules live in `services/pastPaper.service.ts` and `services/pastPaperRules.ts`.

| Route | Purpose | Access |
|---|---|---|
| `GET /past-paper-options` | exam types, seasons, allowed years, file limits, labels | signed in |
| `GET /courses?q=&page=&limit=` | search active courses by code/title, with published-paper counts | signed in |
| `GET /courses/:code` | one course + its published papers grouped by term | signed in |
| `GET /past-papers?course=&examType=&season=&year=&hasSolution=&page=&limit=` | browse published papers (paginated, newest term first) | signed in |
| `GET /past-papers/:id` | details (published; or own; or any for moderators) | signed in |
| `POST /past-papers` | upload (`multipart/form-data`) → `201`, status `pending_review` | signed in |
| `GET /past-papers/:id/download` | `200 { url, expiresAt }`: signed URL valid 60 s; counts a download | as for details |
| `POST /past-papers/:id/withdraw` | withdraw own paper | uploader |
| `GET /me/past-papers?status=` | my uploads with status and rejection reasons | signed in |
| `GET /admin/past-papers?status=pending_review` | review queue (oldest first), includes uploader and possible duplicates | moderator/admin |
| `POST /admin/past-papers/:id/approve` | approve | moderator/admin (not own) |
| `POST /admin/past-papers/:id/reject` | body `{ reason }` | moderator/admin (not own) |
| `POST /admin/past-papers/:id/remove` | body `{ reason }` | moderator/admin |
| `POST/PATCH /admin/courses[/:id]` | manage courses | admin |

Reporting a paper uses the general `POST /reports` from M6 with `targetType: "past_paper"`.

**Status codes used:** 201 upload, 400 validation (field issues), 401/403 auth and role, 404 not found **or not visible to you** (a pending paper of someone else is 404, not 403, so its existence isn't revealed), 409 invalid status change or duplicate file (`DUPLICATE_FILE`), 413 file too large (`FILE_TOO_LARGE`), 415 wrong file type (`UNSUPPORTED_FILE_TYPE`), 429 upload limit (`RATE_LIMITED`).

**Public view of a paper (what students see):**
```json
{
  "id": "…",
  "course": { "code": "CSC270", "title": "Database Systems" },
  "examType": "final",
  "term": { "season": "fall", "year": 2024 },
  "hasSolution": false,
  "notes": "Section B paper",
  "pageCount": 3,
  "status": "published",
  "downloadCount": 41,
  "createdAt": "…"
}
```
No uploader, no storage path, no hash. The owner's own view (`/me/past-papers`) adds `rejectionReason`. The moderator view adds `uploader { id, displayName }` and `possibleDuplicates[]`.

---

## 6. Upload pipeline (security-critical)

`POST /past-papers` with fields `courseId`, `examType`, `termSeason`, `termYear`, `hasSolution`, `notes?`, `rightsDeclaration=true`, and either one `file` (PDF) or `photos[]` (1–10 JPEG/PNG).

1. **Auth + rate limit**: count the caller's uploads in the last 24 h; ≥ 10 → 429.
2. **Parse multipart in memory** (`multer`, memory storage) with hard limits: PDF ≤ 15 MB; each photo ≤ 8 MB; ≤ 10 photos; total request ≤ 40 MB; no other file fields. Over the limit → 413.
3. **Validate the text fields with Zod** (strict object, same `parseInput` → 400 format). The term must not be in the future. The course must exist and be active.
4. **Check the real file type from its bytes** (`file-type`, magic numbers). Never trust the extension or the browser's `Content-Type`. Only `application/pdf`, `image/jpeg` and `image/png` are allowed, else 415.
5. **Process:**
   - PDF: open with `pdf-lib`; reject encrypted/unparseable (400); count pages (≤ 40); clear metadata (title, author, creator, producer); save a fresh copy.
   - Photos: `sharp` auto-rotates, scales to max 2000 px on the long side, re-encodes as JPEG (which **drops EXIF/GPS**); then `pdf-lib` places them one per page in upload order.
6. **Hash** the final PDF (SHA-256). If it already exists → 409 `DUPLICATE_FILE`.
7. **Store** in the private bucket `past-papers` at `papers/<new uuid>.pdf` using the server-only service-role key, with `contentType: application/pdf`.
8. **Insert the row** (`pending_review`, `rights_declared_at = now()`). If the insert fails, delete the uploaded object (no orphan files).
9. Respond `201` with the owner view and `Location`.

**Downloads:** the API checks visibility, then asks Storage for a signed URL valid for **60 seconds** with `download: "CSC270-Final-Fall2024.pdf"` (a safe, generated name; never user text). The client opens it right away. Files are served from Supabase's domain, not ours, with `Content-Disposition`, so a malicious PDF can't run scripts on the SwapSpace site.

**Not in the pilot:** virus scanning (mitigated by type checks, re-saving, size limits and the separate domain); OCR/text search inside PDFs.

---

## 7. Website screens

A **"Past papers"** entry in the main navigation, next to the exchange section, so it reads as its own part of the app.

| Route | Screen | Key states and details |
|---|---|---|
| `/papers` | **Hub:** course search with suggestions as you type, "recently added" papers, filter chips | loading skeletons; empty "No papers yet for this course: be the first to share one"; search by code or title |
| `/papers/courses/:code` | **Course page:** papers grouped by term (newest first), exam-type chips | badge "Includes student solution (unofficial)"; page count; download count |
| `/papers/:id` | **Paper detail:** metadata, inline PDF preview (signed URL in an `<iframe>` on desktop, "Open" on phones), Download, Report | trust note: "Shared by a student. Not an official university document." |
| `/papers/upload` | **Upload form:** course picker (search), exam type, term (season + year), solution toggle, notes, drop zone (PDF or photos, thumbnails, drag to reorder, remove), declaration checkbox | client hints from `/past-paper-options` (sizes, types) but the API decides; progress bar; success screen "Submitted for review: you'll see it in My uploads" |
| `/me/papers` | **My uploads:** list with status chips | Pending review / Published / Rejected (reason shown) / Withdrawn; Withdraw with a confirmation dialog |
| `/moderation/papers` | **Review queue** (moderators only) | preview side-by-side with metadata, possible duplicates, Approve, Reject (reason required); keyboard friendly |

Every screen: light and dark themes, checked at 390 / 768 / 1366 / 1920 px, labels on every input, visible focus, error messages next to fields, and status names identical everywhere (Consistency).

**HCI principles shown:** visibility of status (pending/published chips), error prevention (file checks before upload, a confirmation before withdraw, required declaration), user control (withdraw), trust (moderation, report, unofficial-solution label, privacy of the uploader), accessibility (keyboard, contrast, screen-reader text on chips and the drop zone).

---

## 8. Tests (definition of done)

- **Rules (unit):** lifecycle table (every allowed and disallowed transition), term not in the future, course code normalisation, file-name generation.
- **Upload (HTTP):** 401 anonymous; 400 bad fields / missing declaration; 415 a `.pdf` that's really a PNG and an `.exe` renamed to `.pdf`; 413 too large; 409 duplicate hash; 429 after 10 uploads; 201 happy path (Storage faked); uploaded row is `pending_review` and the uploader comes from the token.
- **Visibility:** other students get 404 for pending/rejected papers; the uploader sees their own; moderators see all; the public view never contains uploader, path or hash.
- **Moderation:** members get 403 on admin routes; a moderator can't approve their own upload; reject/remove need a reason; each action writes an audit row in the same transaction.
- **Privacy:** photos with GPS EXIF come out without it; PDF author metadata is cleared.
- **Real Supabase check** (manual, like every slice): upload → approve → download through a signed URL → withdraw deletes the object.
- **Web:** form validation messages, upload progress and failure, status chips, empty states, moderation queue permissions.

---

## 9. Build slices (v2)

| Slice | Contents |
|---|---|
| PPa | `courses` table + CSV import script + `GET /courses`, `GET /courses/:code` |
| PPb | `past_papers` table, Storage bucket, upload pipeline (PDF first), `GET /me/past-papers` |
| PPc | photos → PDF (`sharp` + `pdf-lib`), metadata stripping |
| PPd | browse/detail/download API (signed URLs), withdraw |
| PPe | moderation: queue, approve/reject/remove, audit rows |
| PPf | web: hub, course page, paper detail |
| PPg | web: upload form + My uploads |
| PPh | web: moderation queue; reports hooked in (`targetType: past_paper`) |

**New dependencies (explain each when added):** `multer` (read `multipart/form-data` uploads), `file-type` (detect the real type from file bytes), `pdf-lib` (open, combine and clean PDFs; count pages), `sharp` (rotate, resize and re-encode photos, removing EXIF), `@supabase/supabase-js` on the server (Storage upload, delete, signed URLs).
**New server-only secret:** `SUPABASE_SERVICE_ROLE_KEY` in `api/.env` (never in `web/`). Bucket `past-papers` created as **private**.
**Storage budget:** Supabase free tier gives 1 GB; at ~1–3 MB per paper that's several hundred papers, plenty for the pilot.

---

## 10. HCI research and testing

- **Interviews:** ask how students find past papers today (WhatsApp groups, seniors, photocopy shops), what's frustrating (wrong course, unreadable photos, missing years), and whether they'd upload and what would stop them (fear of faculty, effort).
- **Usability tasks** (for v2 testing): "Find the final-term paper for Database Systems from Fall 2024 and download it." "Upload a past paper from photos on your phone." "Find out why one of your uploads was rejected."
- **Measure:** task success, time, errors, as for the other tasks. Report real results only.

---

## 11. Open items (need the user's input before v2)

1. **The official course list** (code + title, e.g. from the department scheme of studies) as a CSV. Claude won't invent course codes.
2. **Exam names used at CUI Abbottabad:** confirm `quiz`, `sessional_1`, `sessional_2`, `midterm`, `final` (and labels like "Sessional I", "Terminal") match what students call them.
3. **Earliest year** to accept (default: 2015).
4. **Who moderates during the pilot:** you alone, or one or two trusted student moderators.
5. Optional: check whether the department has a policy on sharing past papers, and mention it in the HCI report.

## 12. Out of scope

Public (non-campus) access, AI-generated solutions, OCR/full-text search inside papers, comments or ratings on papers, instructor names, assignment sharing, paper "requests" (possible P1 later: a need of type "past paper" that notifies when one is published).
