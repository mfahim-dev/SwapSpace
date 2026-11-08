import { z } from "zod";
import { ExchangeMode, ExchangeStatus } from "../generated/prisma/enums.js";
import { EXCHANGE_LIMITS, requestRuleIssues } from "../services/exchangeRules.js";
import { queryList } from "./listing.schema.js";
import { paginationFields } from "./pagination.js";
import { CONTROL_CHARS, normaliseLineEndings } from "./text.js";

const { noteMin, noteMax } = EXCHANGE_LIMITS;
const RULE_FIELDS = new Set(["mode", "offeredListingId", "returnDueOn"]);

// No `abort: true` here (unlike listing titles): Zod skips the cross-field rules below if any
// field was explicitly aborted, and we want "note too short" and "choose a return date"
// reported together.
const note = z
  .string({ error: "Note must be text" })
  .overwrite(normaliseLineEndings)
  .trim()
  .min(noteMin, `Add a short note (at least ${noteMin} characters): what you need or offer`)
  .max(noteMax, `Note can be at most ${noteMax} characters`)
  .refine((value) => !CONTROL_CHARS.test(value), "Note contains characters that aren't allowed");

// POST /api/v1/exchange-requests
// strictObject: requesterId, ownerId, status... are REJECTED (400). The requester is the
// token's user, the owner comes from the listing.
export const createExchangeRequestSchema = z
  .strictObject(
    {
      listingId: z.uuid({ error: "Choose a listing" }),
      mode: z.enum(ExchangeMode, { error: "Choose how you'd like to exchange" }),
      note,
      offeredListingId: z.uuid({ error: "Choose one of your listings" }).optional(),
      // A calendar date, e.g. "2026-12-01" (campus time), not a timestamp.
      returnDueOn: z.iso.date({ error: "Return date must be a date like 2026-12-01" }).optional(),
    },
    { error: "Request body must be a JSON object" },
  )
  .superRefine(
    (request, ctx) => {
      for (const issue of requestRuleIssues(request)) {
        ctx.addIssue({ code: "custom", path: [issue.field], message: issue.message });
      }
    },
    // Skip the rules when a field they read is already invalid (e.g. returnDueOn "1 Dec"
    // would otherwise also get "must be after today"). Other fields' errors don't stop them,
    // so a short note and a missing return date are both reported at once.
    { when: (payload) => !payload.issues.some((issue) => RULE_FIELDS.has(String(issue.path?.[0]))) },
  );

export type CreateExchangeRequestInput = z.output<typeof createExchangeRequestSchema>;

// GET /api/v1/exchange-requests?role=received&status=pending,accepted&page=1
// No role = both sent and received.
export const myExchangeRequestsQuerySchema = z.object({
  role: z.enum(["sent", "received"], { error: "role must be sent or received" }).optional(),
  status: queryList(ExchangeStatus, "Unknown exchange status"),
  ...paginationFields,
});

export type MyExchangeRequestsQuery = z.output<typeof myExchangeRequestsQuerySchema>;

// POST /api/v1/exchange-requests/:id/status
// The statuses a participant may ASK for (the API decides if it's allowed right now):
//   in_progress = "handed over" / "session happened"
//   completed   = "I confirm it's done" (completes once both sides confirmed; give-away: the receiver)
//   cancelled   = call off an accepted exchange (a pending one is withdrawn instead)
// pending, accepted and rejected have their own endpoints or can't be asked for.
export const STATUS_ACTIONS = { in_progress: "start", completed: "confirm", cancelled: "cancel" } as const;

export const exchangeStatusChangeSchema = z.strictObject(
  {
    status: z.enum(["in_progress", "completed", "cancelled"], {
      error: "status must be in_progress, completed or cancelled",
    }),
  },
  { error: "Request body must be a JSON object" },
);

export type ExchangeStatusChangeInput = z.output<typeof exchangeStatusChangeSchema>;
