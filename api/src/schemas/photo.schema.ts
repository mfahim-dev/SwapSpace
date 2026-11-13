import { z } from "zod";
import { MODERATION_LIMITS } from "../services/moderationRules.js";
import { PHOTO_REJECT_REASONS, type PhotoRejectReason } from "../services/photoRules.js";
import { paginationFields } from "./pagination.js";
import { CONTROL_CHARS, normaliseLineEndings } from "./text.js";

// POST /api/v1/me/photo?visibility=partners&confirmed=true  (body: the image itself)
// The student must tick the confirmation every time; the API checks it too.
export const uploadPhotoQuerySchema = z.object({
  visibility: z.enum(["everyone", "partners"], { error: "Choose who can see your photo" }),
  confirmed: z.literal("true", { error: "Confirm that this is a real, recent photo of you with your face clearly visible" }),
});
export type UploadPhotoQuery = z.output<typeof uploadPhotoQuerySchema>;

// GET /api/v1/admin/photos?status=pending&userId=&page=
export const adminPhotosQuerySchema = z.object({
  status: z.enum(["pending", "approved"], { error: "Status must be pending or approved" }).default("pending"),
  userId: z.uuid({ error: "userId must be a user id" }).optional(),
  ...paginationFields,
});
export type AdminPhotosQuery = z.output<typeof adminPhotosQuerySchema>;

const reason = z.enum(Object.keys(PHOTO_REJECT_REASONS) as [PhotoRejectReason, ...PhotoRejectReason[]], {
  error: "Choose a reason",
});

const noteText = z
  .string({ error: "Note must be text" })
  .overwrite(normaliseLineEndings)
  .trim()
  .max(MODERATION_LIMITS.noteMax, `Note can be at most ${MODERATION_LIMITS.noteMax} characters`)
  .refine((v) => !CONTROL_CHARS.test(v), "Note contains characters that aren't allowed");

const optionalNote = noteText.transform((v) => v || undefined).optional();

const requiredNote = noteText.refine((v) => v.length >= MODERATION_LIMITS.noteMin, {
  message: `Add an internal note (at least ${MODERATION_LIMITS.noteMin} characters): what you checked and why`,
});

const body = { error: "Request body must be a JSON object" };

// Approving needs no reason. Rejecting names one (the student sees its label). Removing a
// live photo is a decision about a person (often after a report): reason AND note.
export const approvePhotoSchema = z.strictObject({ note: optionalNote }, body);
export const rejectPhotoSchema = z.strictObject({ reason, note: optionalNote }, body);
export const removePhotoSchema = z.strictObject({ reason, note: requiredNote }, body);

export interface PhotoDecisionInput {
  reason?: PhotoRejectReason;
  note?: string;
}
