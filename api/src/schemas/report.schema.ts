import { z } from "zod";
import { ReportTargetType } from "../generated/prisma/enums.js";
import { REPORT_LIMITS, REPORT_REASON_CODES, REPORT_REASONS, reasonFitsTarget } from "../services/reportRules.js";
import { CONTROL_CHARS, normaliseLineEndings } from "./text.js";

const { detailsMin, detailsMax } = REPORT_LIMITS;

// Optional free text. When present it's trimmed and length-checked; whether it's REQUIRED
// (REPORT_REASONS[reason].detailsRequired, i.e. 'other') is decided in the refinement below, where the reason is known.
const details = z
  .string({ error: "Details must be text" })
  .overwrite(normaliseLineEndings)
  .trim()
  .min(detailsMin, `Add a bit more detail (at least ${detailsMin} characters)`)
  .max(detailsMax, `Details can be at most ${detailsMax} characters`)
  .refine((value) => !CONTROL_CHARS.test(value), "Details contain characters that aren't allowed")
  .optional();

// POST /api/v1/reports
// strictObject: reporterId, status... are rejected (400). The reporter is the token's user.
// `targetId` is the id of the listing / need / person being reported; the service maps it to
// the right column based on `targetType`.
export const createReportSchema = z
  .strictObject(
    {
      targetType: z.enum(ReportTargetType, { error: "Choose what you're reporting" }),
      targetId: z.uuid({ error: "Choose what you're reporting" }),
      reason: z.enum(REPORT_REASON_CODES, { error: "Choose a reason" }),
      details,
      // Only for a person report raised from an exchange, so a moderator can see what happened.
      exchangeId: z.uuid({ error: "exchangeId must be an exchange id" }).optional(),
    },
    { error: "Request body must be a JSON object" },
  )
  .superRefine((report, ctx) => {
    if (!reasonFitsTarget(report.reason, report.targetType)) {
      ctx.addIssue({ code: "custom", path: ["reason"], message: "That reason doesn't apply to what you're reporting" });
    }
    if (REPORT_REASONS[report.reason].detailsRequired && !report.details) {
      ctx.addIssue({ code: "custom", path: ["details"], message: "Tell us what's wrong (required for Other)" });
    }
    if (report.exchangeId && report.targetType !== "user") {
      ctx.addIssue({ code: "custom", path: ["exchangeId"], message: "Only a person report can link an exchange" });
    }
  });

export type CreateReportInput = z.output<typeof createReportSchema>;
