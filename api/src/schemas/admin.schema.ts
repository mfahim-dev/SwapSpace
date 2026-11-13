import { z } from "zod";
import { AccountStatus, Role } from "../generated/prisma/enums.js";
import { spotInputSchema } from "../services/campusSpot.service.js";
import {
  MODERATION_ACTION_LABELS,
  MODERATION_LIMITS,
  REINSTATE_REASONS,
  ROLE_REASONS,
  TRANSFER_REASONS,
} from "../services/moderationRules.js";
import { REPORT_REASONS } from "../services/reportRules.js";
import { paginationFields } from "./pagination.js";
import { collapseWhitespace, CONTROL_CHARS, normaliseLineEndings } from "./text.js";

const { noteMin, noteMax } = MODERATION_LIMITS;

const note = z
  .string({ error: "Add an internal note" })
  .overwrite(normaliseLineEndings)
  .trim()
  .min(noteMin, `Add an internal note (at least ${noteMin} characters): what you checked and why`)
  .max(noteMax, `Note can be at most ${noteMax} characters`)
  .refine((value) => !CONTROL_CHARS.test(value), "Note contains characters that aren't allowed");

// Config changes don't need a note, but may have one.
const optionalNote = z
  .string({ error: "Note must be text" })
  .overwrite(normaliseLineEndings)
  .trim()
  .max(noteMax, `Note can be at most ${noteMax} characters`)
  .refine((value) => !CONTROL_CHARS.test(value), "Note contains characters that aren't allowed")
  .transform((value) => value || undefined) // "" = no note
  .optional(); // last, so the key stays optional in the output type

const oneLine = (label: string, min: number, max: number) =>
  z
    .string({ error: `${label} must be text` })
    .trim()
    .overwrite(collapseWhitespace)
    .min(min, `${label} must be at least ${min} characters`)
    .max(max, `${label} can be at most ${max} characters`)
    .refine((v) => !CONTROL_CHARS.test(v), `${label} contains characters that aren't allowed`);

// ---------------------------------------------------------------------------------------
// Accounts
// ---------------------------------------------------------------------------------------

// GET /api/v1/admin/users?q=fa23&role=moderator&status=suspended&page=1
export const adminUsersQuerySchema = z.object({
  q: z
    .string()
    .trim()
    .max(100, "Search can be at most 100 characters")
    .transform((v) => v || undefined)
    .optional(),
  role: z.enum(Role, { error: "role must be member, moderator or admin" }).optional(),
  status: z.enum(AccountStatus, { error: "status must be active or suspended" }).optional(),
  ...paginationFields,
});
export type AdminUsersQuery = z.output<typeof adminUsersQuerySchema>;

// PATCH /api/v1/admin/users/:id: ONE change per request (role OR account status), each with
// its own reason list and its own audit row:
//   suspend   -> the rule broken (a report reason)
//   reinstate -> REINSTATE_REASONS
//   role      -> ROLE_REASONS
export const updateUserSchema = z
  .strictObject(
    {
      role: z.enum(Role, { error: "role must be member, moderator or admin" }).optional(),
      accountStatus: z.enum(AccountStatus, { error: "accountStatus must be active or suspended" }).optional(),
      reason: z.string({ error: "Choose a reason" }).min(1, "Choose a reason").max(40),
      note,
    },
    { error: "Request body must be a JSON object" },
  )
  .superRefine((input, ctx) => {
    if ((input.role === undefined) === (input.accountStatus === undefined)) {
      ctx.addIssue({ code: "custom", path: [], message: "Change either the role or the account status, one at a time" });
      return;
    }
    const list: Record<string, unknown> =
      input.role !== undefined ? ROLE_REASONS : input.accountStatus === "suspended" ? REPORT_REASONS : REINSTATE_REASONS;
    if (!(input.reason in list)) ctx.addIssue({ code: "custom", path: ["reason"], message: "Choose one of the reasons" });
  });
export type UpdateUserInput = z.output<typeof updateUserSchema>;

const transferReasonCodes = Object.keys(TRANSFER_REASONS) as [keyof typeof TRANSFER_REASONS, ...(keyof typeof TRANSFER_REASONS)[]];

// POST /api/v1/admin/super-admin/transfer: hand the super admin role to another active admin.
export const transferSuperAdminSchema = z.strictObject(
  {
    userId: z.uuid({ error: "Choose an admin" }),
    reason: z.enum(transferReasonCodes, { error: "Choose one of the reasons" }),
    note,
  },
  { error: "Request body must be a JSON object" },
);
export type TransferSuperAdminInput = z.output<typeof transferSuperAdminSchema>;

// ---------------------------------------------------------------------------------------
// Categories (reference data: hidden, never deleted; the slug never changes)
// ---------------------------------------------------------------------------------------

const slug = z
  .string({ error: "Slug must be text" })
  .trim()
  .min(2, "Slug must be at least 2 characters")
  .max(40, "Slug can be at most 40 characters")
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Use lowercase letters, digits and single hyphens, e.g. data-structures");

const description = z
  .string({ error: "Description must be text" })
  .trim()
  .overwrite(collapseWhitespace)
  .max(200, "Description can be at most 200 characters")
  .refine((v) => !CONTROL_CHARS.test(v), "Description contains characters that aren't allowed");

const sortOrder = z.number({ error: "Order must be a number" }).int("Order must be a whole number").min(0).max(999);

export const createCategorySchema = z.strictObject(
  {
    slug,
    name: oneLine("Name", 2, 60),
    description: description.optional().transform((v) => v || null),
    sortOrder: sortOrder.default(0),
    note: optionalNote,
  },
  { error: "Request body must be a JSON object" },
);
export type CreateCategoryInput = z.output<typeof createCategorySchema>;

export const updateCategorySchema = z
  .strictObject(
    {
      name: oneLine("Name", 2, 60).optional(),
      description: description.nullable().transform((v) => (v === "" ? null : v)).optional(), // "" or null clears it
      sortOrder: sortOrder.optional(),
      isActive: z.boolean({ error: "isActive must be true or false" }).optional(),
      note: optionalNote,
    },
    { error: "Request body must be a JSON object" },
  )
  .refine((input) => Object.keys(input).some((key) => key !== "note" && input[key as keyof typeof input] !== undefined), {
    message: "Send at least one field to change: name, description, sortOrder, isActive",
  });
export type UpdateCategoryInput = z.output<typeof updateCategorySchema>;

// ---------------------------------------------------------------------------------------
// Campus spots (same text rules as the `npm run spots` command)
// ---------------------------------------------------------------------------------------

export const createSpotSchema = z.strictObject(
  {
    name: spotInputSchema.shape.name,
    description: spotInputSchema.shape.description,
    sortOrder: sortOrder.default(0),
    note: optionalNote,
  },
  { error: "Request body must be a JSON object" },
);
export type CreateSpotInput = z.output<typeof createSpotSchema>;

export const updateSpotSchema = z
  .strictObject(
    {
      name: spotInputSchema.shape.name.optional(),
      description: description.nullable().transform((v) => (v === "" ? null : v)).optional(), // "" or null clears it
      sortOrder: sortOrder.optional(),
      isActive: z.boolean({ error: "isActive must be true or false" }).optional(),
      note: optionalNote,
    },
    { error: "Request body must be a JSON object" },
  )
  .refine((input) => Object.keys(input).some((key) => key !== "note" && input[key as keyof typeof input] !== undefined), {
    message: "Send at least one field to change: name, description, sortOrder, isActive",
  });
export type UpdateSpotInput = z.output<typeof updateSpotSchema>;

// ---------------------------------------------------------------------------------------
// Programmes (admin-managed, never seeded: the code is what registration numbers contain)
// ---------------------------------------------------------------------------------------

const programmeCode = z
  .string({ error: "Code must be text" })
  .trim()
  .toUpperCase()
  .regex(/^[A-Z]{2,6}$/, "Use 2 to 6 letters, as in the registration number (e.g. BCS in SP24-BCS-084)");

export const createProgrammeSchema = z.strictObject(
  {
    code: programmeCode,
    name: oneLine("Name", 2, 80),
    sortOrder: sortOrder.default(0),
    note: optionalNote,
  },
  { error: "Request body must be a JSON object" },
);
export type CreateProgrammeInput = z.output<typeof createProgrammeSchema>;

export const updateProgrammeSchema = z
  .strictObject(
    {
      name: oneLine("Name", 2, 80).optional(),
      sortOrder: sortOrder.optional(),
      isActive: z.boolean({ error: "isActive must be true or false" }).optional(),
      note: optionalNote,
    },
    { error: "Request body must be a JSON object" },
  )
  .refine((input) => Object.keys(input).some((key) => key !== "note" && input[key as keyof typeof input] !== undefined), {
    message: "Send at least one field to change: name, sortOrder, isActive",
  });
export type UpdateProgrammeInput = z.output<typeof updateProgrammeSchema>;

// ---------------------------------------------------------------------------------------
// The audit log
// ---------------------------------------------------------------------------------------

const actionCodes = Object.keys(MODERATION_ACTION_LABELS) as [string, ...string[]];

// GET /api/v1/admin/audit?action=hide_listing&page=1
export const auditQuerySchema = z.object({
  action: z.enum(actionCodes, { error: "Unknown action" }).optional(),
  ...paginationFields,
});
export type AuditQuery = z.output<typeof auditQuerySchema>;
