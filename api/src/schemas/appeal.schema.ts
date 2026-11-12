import { z } from "zod";
import { APPEAL_LIMITS, APPEAL_OUTCOMES, APPEAL_DECISION_REASONS } from "../services/appealRules.js";
import { MODERATION_LIMITS } from "../services/moderationRules.js";
import { paginationFields } from "./pagination.js";
import { CONTROL_CHARS, normaliseLineEndings } from "./text.js";

const { messageMin, messageMax } = APPEAL_LIMITS;

// POST /api/v1/appeals. The appellant is the token's user; strictObject rejects anything else.
export const createAppealSchema = z.strictObject(
  {
    actionId: z.uuid({ error: "Say which moderator action you are asking about" }),
    message: z
      .string({ error: "Tell us why you think this was a mistake" })
      .overwrite(normaliseLineEndings)
      .trim()
      .min(messageMin, `Tell us a bit more (at least ${messageMin} characters)`)
      .max(messageMax, `Message can be at most ${messageMax} characters`)
      .refine((value) => !CONTROL_CHARS.test(value), "Message contains characters that aren't allowed"),
  },
  { error: "Request body must be a JSON object" },
);
export type CreateAppealInput = z.output<typeof createAppealSchema>;

// GET /api/v1/admin/appeals?status=pending&page=1
export const adminAppealsQuerySchema = z.object({
  status: z.enum(["pending", "decided"], { error: "status must be pending or decided" }).default("pending"),
  ...paginationFields,
});
export type AdminAppealsQuery = z.output<typeof adminAppealsQuerySchema>;

const staffNote = z
  .string({ error: "Add an internal note" })
  .overwrite(normaliseLineEndings)
  .trim()
  .min(MODERATION_LIMITS.noteMin, `Add an internal note (at least ${MODERATION_LIMITS.noteMin} characters)`)
  .max(MODERATION_LIMITS.noteMax, `Note can be at most ${MODERATION_LIMITS.noteMax} characters`)
  .refine((value) => !CONTROL_CHARS.test(value), "Note contains characters that aren't allowed");

// POST /api/v1/admin/appeals/:id/decide. Each outcome has its own reason list.
export const decideAppealSchema = z
  .strictObject(
    {
      outcome: z.enum(APPEAL_OUTCOMES, { error: "outcome must be upheld or overturned" }),
      reason: z.string({ error: "Choose a reason" }).min(1, "Choose a reason").max(40),
      note: staffNote,
    },
    { error: "Request body must be a JSON object" },
  )
  .superRefine((input, ctx) => {
    if (!(input.reason in APPEAL_DECISION_REASONS[input.outcome])) {
      ctx.addIssue({ code: "custom", path: ["reason"], message: "Choose one of the reasons" });
    }
  });
export type DecideAppealInput = z.output<typeof decideAppealSchema>;
