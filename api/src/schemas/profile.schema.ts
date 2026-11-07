import { z } from "zod";

// Letters from any language (so Urdu names work), combining marks, digits,
// spaces and . ' - _   Nothing else, so no emoji walls or invisible characters.
const DISPLAY_NAME_PATTERN = /^[\p{L}\p{M}\p{N} .'_-]+$/u;

// Control characters other than tab and newline (e.g. NUL, backspace, escape codes).
const CONTROL_CHARS = /[\u0000-\u0008\u000B-\u001F\u007F]/;

const displayName = z
  .string({ error: "Display name must be text" })
  .trim()
  .overwrite((value) => value.replace(/\s+/g, " ")) // "Sara    K." -> "Sara K."
  // abort: stop at the first problem, so the user sees one clear message per field
  .min(2, { error: "Display name must be at least 2 characters", abort: true })
  .max(50, { error: "Display name can be at most 50 characters", abort: true })
  .regex(DISPLAY_NAME_PATTERN, "Display name can only use letters, numbers, spaces and . ' - _");

const bio = z
  .string({ error: "Bio must be text or null" })
  .overwrite((value) => value.replace(/\r\n?/g, "\n")) // Windows line endings -> \n
  .trim()
  .max(300, { error: "Bio can be at most 300 characters", abort: true })
  .refine((value) => !CONTROL_CHARS.test(value), "Bio contains characters that aren't allowed")
  .transform((value) => (value === "" ? null : value)) // empty bio = no bio
  .nullable(); // null also clears it

// PATCH /api/v1/me
// strictObject = any field not listed here (role, accountStatus, email, id...) is REJECTED,
// not silently ignored. Users can only ever change these two fields about themselves.
export const updateMyProfileSchema = z
  .strictObject(
    {
      displayName: displayName.optional(),
      bio: bio.optional(),
    },
    { error: "Request body must be a JSON object" },
  )
  .refine((data) => Object.keys(data).length > 0, {
    message: "Send at least one field to update: displayName, bio",
  });

export type UpdateMyProfileInput = z.output<typeof updateMyProfileSchema>;
