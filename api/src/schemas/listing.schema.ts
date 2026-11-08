import { z } from "zod";
import { Availability, ExchangeMode, ItemCondition, ListingStatus, ListingType } from "../generated/prisma/enums.js";
import { LISTING_LIMITS, listingRuleIssues } from "../services/listingRules.js";
import { paginationFields } from "./pagination.js";
import { collapseWhitespace, CONTROL_CHARS, normaliseLineEndings } from "./text.js";

const { titleMin, titleMax, descriptionMin, descriptionMax } = LISTING_LIMITS;

// Tidies a list of enum values: repeats removed, then sorted into the enum's own order.
// ["sat_evening", "tue_morning", "tue_morning"] -> ["tue_morning", "sat_evening"]
// So every client (website, a future app) gets the same order back, whatever it sent.
function canonical<T extends string>(enumObject: Record<string, T>) {
  const order = Object.values(enumObject);
  return (values: T[]) => [...new Set(values)].sort((a, b) => order.indexOf(a) - order.indexOf(b));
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
  .transform(canonical(ExchangeMode));

const availability = z
  .array(z.enum(Availability, { error: "Unknown availability option" }), {
    error: "Availability must be a list",
  })
  .max(Object.keys(Availability).length, "Too many availability options")
  .transform(canonical(Availability));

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
  // Rules that compare fields with each other (shared with edit, see listingRules.ts).
  // Only run once every field is valid on its own; each problem is reported on the field
  // the user has to fix.
  .superRefine((listing, ctx) => {
    const issues = listingRuleIssues({
      type: listing.type,
      exchangeModes: listing.exchangeModes,
      condition: listing.condition,
      rightsDeclared: listing.rightsDeclaration === true,
    });
    for (const issue of issues) {
      ctx.addIssue({ code: "custom", path: [issue.field], message: issue.message });
    }
  });

export type CreateListingInput = z.output<typeof createListingSchema>;

// PATCH /api/v1/listings/:id. Send only the fields to change.
// Rules between fields (e.g. modes that fit the type) can't be checked here, because they
// depend on the listing as it is now; the service checks them on the merged result.
export const updateListingSchema = z
  .strictObject(
    {
      // A listing can't change what it IS: a skill turning into a textbook would make its
      // condition, rights declaration and any exchange history meaningless.
      type: z.never({ error: "A listing's type can't be changed. Archive it and create a new one." }).optional(),
      categoryId: z.uuid({ error: "Choose a category" }).optional(),
      title: title.optional(),
      description: description.optional(),
      exchangeModes: exchangeModes.optional(),
      condition: z.enum(ItemCondition, { error: "Choose the item's condition" }).nullable().optional(),
      availability: availability.optional(),
    },
    { error: "Request body must be a JSON object" },
  )
  .refine((data) => Object.keys(data).length > 0, {
    message: "Send at least one field to change: categoryId, title, description, exchangeModes, condition, availability",
    // Only when nothing else is wrong: a body of only forbidden fields ({ "role": "admin" })
    // should get just "This field can't be set here", not a second, confusing message.
    when: (payload) => payload.issues.length === 0,
  });

export type UpdateListingInput = z.output<typeof updateListingSchema>;

// GET /api/v1/me/listings?status=active&page=1&limit=20
// z.object (not strict): unknown query parameters (e.g. a cache-buster) are ignored.
export const myListingsQuerySchema = z.object({
  status: z.enum(ListingStatus, { error: "status must be active or archived" }).optional(),
  ...paginationFields,
});

export type MyListingsQuery = z.output<typeof myListingsQuerySchema>;
