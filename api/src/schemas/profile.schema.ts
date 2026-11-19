import { z } from "zod";
import { instagramInput, whatsappInput } from "./contact.schema.js";
import {
  DETAIL_FIELDS,
  GENDERS,
  LANGUAGES,
  PROFILE_LIMITS,
  SEMESTERS,
  VISIBILITIES,
  type DetailField,
  type GenderCode,
  type LanguageCode,
  type SemesterCode,
  type VisibilityCode,
} from "../services/profileRules.js";
import { collapseWhitespace, CONTROL_CHARS, normaliseLineEndings } from "./text.js";

// Letters from any language (so Urdu names work), combining marks, digits,
// spaces and . ' - _   Nothing else, so no emoji walls or invisible characters.
const DISPLAY_NAME_PATTERN = /^[\p{L}\p{M}\p{N} .'_-]+$/u;

const displayName = z
  .string({ error: "Display name must be text" })
  .trim()
  .overwrite(collapseWhitespace) // "Sara    K." -> "Sara K."
  // abort: stop at the first problem, so the user sees one clear message per field
  .min(2, { error: "Display name must be at least 2 characters", abort: true })
  .max(50, { error: "Display name can be at most 50 characters", abort: true })
  .regex(DISPLAY_NAME_PATTERN, "Display name can only use letters, numbers, spaces and . ' - _");

const bio = z
  .string({ error: "Bio must be text or null" })
  .overwrite(normaliseLineEndings)
  .trim()
  .max(300, { error: "Bio can be at most 300 characters", abort: true })
  .refine((value) => !CONTROL_CHARS.test(value), "Bio contains characters that aren't allowed")
  .transform((value) => (value === "" ? null : value)) // empty bio = no bio
  .nullable(); // null also clears it

// A one-line introduction, e.g. "BS CS · happy to help with Python and databases".
const headline = z
  .string({ error: "Headline must be text or null" })
  .trim()
  .overwrite(collapseWhitespace)
  .max(PROFILE_LIMITS.headlineMax, {
    error: `Headline can be at most ${PROFILE_LIMITS.headlineMax} characters`,
    abort: true,
  })
  .refine((value) => !CONTROL_CHARS.test(value), "Headline contains characters that aren't allowed")
  .transform((value) => (value === "" ? null : value))
  .nullable();

// The degree programme, typed by the student (e.g. "BS Computer Science"). No list to pick
// from: admins don't have to keep departments up to date (user decision 2026-11-19).
const programme = z
  .string({ error: "Programme must be text or null" })
  .trim()
  .overwrite(collapseWhitespace)
  .max(PROFILE_LIMITS.programmeMax, {
    error: `Programme can be at most ${PROFILE_LIMITS.programmeMax} characters`,
    abort: true,
  })
  .refine((value) => !CONTROL_CHARS.test(value), "Programme contains characters that aren't allowed")
  .refine((value) => value === "" || value.length >= PROFILE_LIMITS.programmeMin, {
    error: `Programme needs at least ${PROFILE_LIMITS.programmeMin} characters`,
  })
  .transform((value) => (value === "" ? null : value)) // empty = clear it
  .nullable();

const keysOf = <T extends object>(obj: T) => Object.keys(obj) as [keyof T & string, ...(keyof T & string)[]];

const semester = z
  .enum(keysOf(SEMESTERS) as [SemesterCode, ...SemesterCode[]], { error: "Choose one of the semesters" })
  .nullable();

const gender = z.enum(keysOf(GENDERS) as [GenderCode, ...GenderCode[]], { error: "Choose one of the options" }).nullable();

const languages = z
  .array(z.enum(keysOf(LANGUAGES) as [LanguageCode, ...LanguageCode[]], { error: "Choose languages from the list" }), {
    error: "Languages must be a list",
  })
  .max(PROFILE_LIMITS.languagesMax, { error: `Choose at most ${PROFILE_LIMITS.languagesMax} languages` })
  // Stored without duplicates, in the list's order (like availability).
  .transform((list) => (Object.keys(LANGUAGES) as LanguageCode[]).filter((code) => list.includes(code)));

const visibilityCode = z.enum(keysOf(VISIBILITIES) as [VisibilityCode, ...VisibilityCode[]], {
  error: "Choose who can see it",
});

// { programme: "everyone", gender: "only_me" }: send only the ones that change.
const visibility = z.strictObject(
  Object.fromEntries(DETAIL_FIELDS.map((field) => [field, visibilityCode.optional()])) as Record<
    DetailField,
    z.ZodOptional<typeof visibilityCode>
  >,
  { error: "Visibility must be an object like { \"gender\": \"only_me\" }" },
);

// PATCH /api/v1/me
// strictObject = any field not listed here (role, accountStatus, email, id...) is REJECTED,
// not silently ignored. Users can only ever change these fields about themselves.
export const updateMyProfileSchema = z
  .strictObject(
    {
      displayName: displayName.optional(),
      bio: bio.optional(),
      // Private prefill for sharing on exchanges (never shown on the profile). null clears it.
      whatsapp: whatsappInput.nullable().optional(),
      instagram: instagramInput.nullable().optional(),
      // Which campus you're usually at. Required for a complete profile (2026-11-11), so it can
      // be changed but not cleared. Must be an active campus (checked in the service).
      campusId: z.uuid({ error: "Choose your campus" }).optional(),
      // Optional details (docs/profile-photo.md §2). null (or "") clears one.
      headline: headline.optional(),
      programme: programme.optional(),
      semester: semester.optional(),
      languages: languages.optional(),
      gender: gender.optional(),
      visibility: visibility.optional(),
      // Who sees the approved photo (a photo has no "only me").
      photoVisibility: z.enum(["everyone", "partners"], { error: "Choose who can see your photo" }).optional(),
      // Exchange emails on / off (docs/notifications.md).
      emailNotifications: z.boolean({ error: "emailNotifications must be true or false" }).optional(),
    },
    { error: "Request body must be a JSON object" },
  )
  .refine((data) => Object.keys(data).length > 0, {
    message:
      "Send at least one field to update: displayName, bio, whatsapp, instagram, campusId, headline, programme, semester, languages, gender, visibility, photoVisibility, emailNotifications",
    // Only when nothing else is wrong: a body of only forbidden fields ({ "role": "admin" })
    // should get just "This field can't be set here", not a second, confusing message.
    when: (payload) => payload.issues.length === 0,
  });

export type UpdateMyProfileInput = z.output<typeof updateMyProfileSchema>;
