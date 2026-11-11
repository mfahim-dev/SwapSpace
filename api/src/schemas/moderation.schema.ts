import { z } from "zod";
import { ReportStatus, ReportTargetType } from "../generated/prisma/enums.js";
import { DISMISS_REASONS, MODERATION_LIMITS, RESOLVE_ACTIONS, RESTORE_REASONS } from "../services/moderationRules.js";
import { REPORT_REASONS } from "../services/reportRules.js";
import { paginationFields } from "./pagination.js";
import { CONTROL_CHARS, normaliseLineEndings } from "./text.js";

const { noteMin, noteMax } = MODERATION_LIMITS;

// The internal note every staff decision needs (staff-only; never shown to the student).
const note = z
  .string({ error: "Add an internal note" })
  .overwrite(normaliseLineEndings)
  .trim()
  .min(noteMin, `Add an internal note (at least ${noteMin} characters): what you checked and why`)
  .max(noteMax, `Note can be at most ${noteMax} characters`)
  .refine((value) => !CONTROL_CHARS.test(value), "Note contains characters that aren't allowed");

const reasonCode = z.string({ error: "Choose a reason" }).min(1, "Choose a reason").max(40);

// GET /api/v1/admin/reports?status=open&targetType=listing&page=1
export const adminReportsQuerySchema = z.object({
  status: z.enum(ReportStatus, { error: "status must be open, dismissed or resolved" }).default("open"),
  targetType: z.enum(ReportTargetType, { error: "targetType must be listing, need or user" }).optional(),
  ...paginationFields,
});
export type AdminReportsQuery = z.output<typeof adminReportsQuerySchema>;

// POST /api/v1/admin/reports/:id/resolve
// Which reasons fit: dismiss -> DISMISS_REASONS; hide / suspend -> the rule broken (a report
// reason). Whether a hide reason fits THIS case's target is checked by the service.
export const resolveReportSchema = z
  .strictObject(
    {
      action: z.enum(RESOLVE_ACTIONS, { error: "action must be dismiss_reports, hide_target or suspend_owner" }),
      reason: reasonCode,
      note,
    },
    { error: "Request body must be a JSON object" },
  )
  .superRefine((input, ctx) => {
    const list: Record<string, unknown> = input.action === "dismiss_reports" ? DISMISS_REASONS : REPORT_REASONS;
    if (!(input.reason in list)) ctx.addIssue({ code: "custom", path: ["reason"], message: "Choose one of the reasons" });
  });
export type ResolveReportInput = z.output<typeof resolveReportSchema>;

const restoreReasonCodes = Object.keys(RESTORE_REASONS) as [keyof typeof RESTORE_REASONS, ...(keyof typeof RESTORE_REASONS)[]];

// POST /api/v1/admin/listings/:id/restore and /admin/needs/:id/restore
export const restorePostSchema = z.strictObject(
  { reason: z.enum(restoreReasonCodes, { error: "Choose one of the reasons" }), note },
  { error: "Request body must be a JSON object" },
);
export type RestorePostInput = z.output<typeof restorePostSchema>;
