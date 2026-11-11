import { z } from "zod";
import { instagramInput, whatsappInput } from "./contact.schema.js";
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
    },
    { error: "Request body must be a JSON object" },
  )
  .refine((data) => Object.keys(data).length > 0, {
    message: "Send at least one field to update: displayName, bio, whatsapp, instagram, campusId",
    // Only when nothing else is wrong: a body of only forbidden fields ({ "role": "admin" })
    // should get just "This field can't be set here", not a second, confusing message.
    when: (payload) => payload.issues.length === 0,
  });

export type UpdateMyProfileInput = z.output<typeof updateMyProfileSchema>;
