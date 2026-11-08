import { z } from "zod";
import { Availability, ExchangeMode, ItemCondition, ListingType } from "../generated/prisma/enums.js";
import { allowedModesMessage, LISTING_LIMITS, LISTING_TYPE_RULES } from "../services/listingRules.js";
import { collapseWhitespace, CONTROL_CHARS, normaliseLineEndings } from "./text.js";

const { titleMin, titleMax, descriptionMin, descriptionMax } = LISTING_LIMITS;

// ["swap", "swap", "lend"] -> ["swap", "lend"]. Harmless repeats are tidied, not rejected.
function unique<T>(values: T[]): T[] {
  return [...new Set(values)];
}

const title = z
  .string({ error: "Title must be text" })
  .trim()
  .overwrite(collapseWhitespace) // a title is one line
  .min(titleMin, { error: `Title must be at least ${titleMin} characters`, abort: true })
  .max(titleMax, { error: `Title can be at most ${titleMax} characters`, abort: true })
  .refine((value) => !CONTROL_CHARS.test(value), "Title contains characters that aren't allowed");

const description = z
  .string({ error: "Description must be text" })
  .overwrite(normaliseLineEndings) // line breaks are allowed here
  .trim()
  .min(descriptionMin, {
    error: `Description must be at least ${descriptionMin} characters, so people know what you're offering`,
    abort: true,
  })
  .max(descriptionMax, { error: `Description can be at most ${descriptionMax} characters`, abort: true })
  .refine((value) => !CONTROL_CHARS.test(value), "Description contains characters that aren't allowed");

const exchangeModes = z
  .array(z.enum(ExchangeMode, { error: "Unknown exchange mode" }), {
    error: "Exchange modes must be a list",
  })
  .min(1, "Choose at least one way to exchange")
  .max(10, "Too many exchange modes")
  .transform(unique);

const availability = z
  .array(z.enum(Availability, { error: "Unknown availability option" }), {
    error: "Availability must be a list",
  })
  .max(10, "Too many availability options")
  .transform(unique);

// POST /api/v1/listings
// strictObject: ownerId, status, id, archivedAt... are REJECTED (400), never silently used.
// The owner always comes from the verified token.
export const createListingSchema = z
  .strictObject(
    {
      type: z.enum(ListingType, { error: "Choose a listing type" }),
      categoryId: z.uuid({ error: "Choose a category" }),
      title,
      description,
      exchangeModes,
      condition: z.enum(ItemCondition, { error: "Choose the item's condition" }).nullish(),
      availability: availability.optional().default([]),
      rightsDeclaration: z.boolean({ error: "Rights declaration must be true or false" }).optional(),
    },
    { error: "Request body must be a JSON object" },
  )
  // Rules that compare fields with each other. Only run once every field is valid on its
  // own, and each problem is reported on the field the user has to fix.
  .superRefine((listing, ctx) => {
    const rule = LISTING_TYPE_RULES[listing.type];

    if (!listing.exchangeModes.every((mode) => rule.allowedExchangeModes.includes(mode))) {
      ctx.addIssue({ code: "custom", path: ["exchangeModes"], message: allowedModesMessage(listing.type) });
    }

    if (rule.requiresCondition && !listing.condition) {
      ctx.addIssue({ code: "custom", path: ["condition"], message: "Choose the item's condition" });
    }
    if (!rule.requiresCondition && listing.condition) {
      ctx.addIssue({ code: "custom", path: ["condition"], message: "Condition only applies to physical items" });
    }

    if (rule.requiresRightsDeclaration && listing.rightsDeclaration !== true) {
      ctx.addIssue({
        code: "custom",
        path: ["rightsDeclaration"],
        message: "Confirm these are your own materials or that you have the right to share them",
      });
    }
    if (!rule.requiresRightsDeclaration && listing.rightsDeclaration === true) {
      ctx.addIssue({
        code: "custom",
        path: ["rightsDeclaration"],
        message: "The rights declaration only applies to digital notes",
      });
    }
  });

export type CreateListingInput = z.output<typeof createListingSchema>;
