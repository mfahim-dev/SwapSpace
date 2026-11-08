import { z } from "zod";
import { ListingType, NeedStatus } from "../generated/prisma/enums.js";
import { needRuleIssues } from "../services/listingRules.js";
import { availability, canonical, description, exchangeModes, title } from "./listing.schema.js";
import { paginationFields } from "./pagination.js";

// Needs use the same text rules and lists as listings (one definition, two uses).

const desiredTypes = z
  .array(z.enum(ListingType, { error: "Unknown listing type" }), { error: "Desired types must be a list" })
  .min(1, "Choose at least one kind of offer that would help")
  .max(Object.keys(ListingType).length, "Too many types")
  .transform(canonical(ListingType));

// "Choose at least one way to exchange" etc. come from the shared exchangeModes schema.
const acceptableModes = exchangeModes;

// POST /api/v1/needs. strictObject: ownerId, status, closedAt... are rejected (400).
export const createNeedSchema = z
  .strictObject(
    {
      categoryId: z.uuid({ error: "Choose a category" }),
      title,
      description,
      desiredTypes,
      acceptableModes,
      availability: availability.optional().default([]),
    },
    { error: "Request body must be a JSON object" },
  )
  .superRefine((need, ctx) => {
    for (const issue of needRuleIssues(need)) {
      ctx.addIssue({ code: "custom", path: [issue.field], message: issue.message });
    }
  });

export type CreateNeedInput = z.output<typeof createNeedSchema>;

// PATCH /api/v1/needs/:id. Rules between fields are checked by the service on the merged need.
export const updateNeedSchema = z
  .strictObject(
    {
      categoryId: z.uuid({ error: "Choose a category" }).optional(),
      title: title.optional(),
      description: description.optional(),
      desiredTypes: desiredTypes.optional(),
      acceptableModes: acceptableModes.optional(),
      availability: availability.optional(),
    },
    { error: "Request body must be a JSON object" },
  )
  .refine((data) => Object.keys(data).length > 0, {
    message: "Send at least one field to change: categoryId, title, description, desiredTypes, acceptableModes, availability",
    when: (payload) => payload.issues.length === 0,
  });

export type UpdateNeedInput = z.output<typeof updateNeedSchema>;

// GET /api/v1/me/needs?status=open&page=1
export const myNeedsQuerySchema = z.object({
  status: z.enum(NeedStatus, { error: "status must be open or closed" }).optional(),
  ...paginationFields,
});

export type MyNeedsQuery = z.output<typeof myNeedsQuerySchema>;

// Browsing needs uses the SAME query parameters as browsing listings
// (q, category, type, mode, availability, sort, page, limit): see browseListingsQuerySchema.
