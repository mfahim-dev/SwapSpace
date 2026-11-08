import { z } from "zod";
import type { Prisma } from "../generated/prisma/client.js";
import type { AuthUser } from "../lib/auth/tokenVerifier.js";
import type { SignedInUser } from "../lib/auth/types.js";
import {
  SEARCH_MAX_WORDS,
  type BrowseListingsQuery,
  type CreateListingInput,
  type MyListingsQuery,
  type UpdateListingInput,
} from "../schemas/listing.schema.js";
import { toPage, type Page } from "../schemas/pagination.js";
import { AppError } from "../utils/AppError.js";
import { fieldError } from "../utils/validation.js";
import { listingRuleIssues } from "./listingRules.js";
import { requireDatabase } from "./profile.service.js";

// Related rows loaded with every listing. Only the owner's PUBLIC fields are selected
// (never email, role or status), so they can't leak even by accident.
const listingInclude = {
  owner: { select: { id: true, displayName: true } },
  category: { select: { id: true, slug: true, name: true } },
} satisfies Prisma.ListingInclude;

type ListingRow = Prisma.ListingGetPayload<{ include: typeof listingInclude }>;

// What clients see for a listing (same shape for create, detail and browse later).
export interface ListingView {
  id: string;
  type: ListingRow["type"];
  title: string;
  description: string;
  category: { id: string; slug: string; name: string };
  exchangeModes: ListingRow["exchangeModes"];
  condition: ListingRow["condition"];
  availability: ListingRow["availability"];
  rightsDeclared: boolean; // shown as "Owner confirmed these are their own notes"
  status: ListingRow["status"];
  archivedAt: string | null;
  owner: { id: string; displayName: string | null };
  // What the person asking may do with it, decided HERE so clients never re-implement
  // the rule (the website just shows or hides the Edit/Archive buttons).
  viewerCan: { edit: boolean; archive: boolean };
  createdAt: string;
  updatedAt: string;
}

function toListingView(row: ListingRow, viewer: AuthUser): ListingView {
  const ownerActive = row.ownerId === viewer.userId && row.status === "active";
  return {
    id: row.id,
    type: row.type,
    title: row.title,
    description: row.description,
    category: row.category,
    exchangeModes: row.exchangeModes,
    condition: row.condition,
    availability: row.availability,
    rightsDeclared: row.rightsDeclaredAt !== null,
    status: row.status,
    archivedAt: row.archivedAt?.toISOString() ?? null,
    owner: row.owner,
    viewerCan: { edit: ownerActive, archive: ownerActive },
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

// POST /listings. The input is already validated by the schema; here are the rules that
// need the database.
export async function createListing(auth: AuthUser, input: CreateListingInput): Promise<ListingView> {
  const db = requireDatabase();

  // Two independent lookups, run at the same time.
  const [owner, category] = await Promise.all([
    db.profile.findUnique({ where: { id: auth.userId }, select: { displayName: true } }),
    db.category.findFirst({ where: { id: input.categoryId, isActive: true }, select: { id: true } }),
  ]);

  // Listings show the owner's name; "anonymous" offers are harder to trust (HCI: trust).
  // 409 = the request is fine, but the current state of the profile doesn't allow it yet.
  if (!owner?.displayName) {
    throw new AppError(
      409,
      "PROFILE_INCOMPLETE",
      "Add a display name to your profile before posting a listing",
    );
  }
  // Missing and hidden categories get the same answer: neither can be chosen.
  if (!category) {
    throw fieldError("categoryId", "Choose one of the available categories");
  }

  const listing = await db.listing.create({
    // Every column written explicitly. ownerId comes from the verified token; status,
    // archivedAt and timestamps are left to the database defaults.
    data: {
      ownerId: auth.userId,
      categoryId: input.categoryId,
      type: input.type,
      title: input.title,
      description: input.description,
      exchangeModes: input.exchangeModes,
      condition: input.condition ?? null,
      availability: input.availability,
      // Record WHEN the owner declared it, not just a yes/no (useful if a report comes in).
      rightsDeclaredAt: input.rightsDeclaration === true ? new Date() : null,
    },
    include: listingInclude,
  });

  return toListingView(listing, auth);
}

// ---------------------------------------------------------------------------------------
// Reading, editing and archiving one listing
// ---------------------------------------------------------------------------------------

function isStaff(viewer: SignedInUser): boolean {
  return viewer.role === "moderator" || viewer.role === "admin";
}

// Active listings are visible to every signed-in student. Archived ones only to their
// owner and to moderators/admins (who review reports in M6).
function canSee(row: ListingRow, viewer: SignedInUser): boolean {
  return row.status === "active" || row.ownerId === viewer.userId || isStaff(viewer);
}

// Same answer for "doesn't exist", "malformed id" and "exists but you may not see it",
// so nobody can probe which archived listings exist.
function listingNotFound(): AppError {
  return new AppError(404, "NOT_FOUND", "Listing not found");
}

function listingArchived(): AppError {
  return new AppError(409, "LISTING_ARCHIVED", "This listing is archived and can't be changed");
}

// P2025 = Prisma's "the row to update wasn't found" (here: it matched no ACTIVE listing).
function isRecordNotFound(err: unknown): boolean {
  return typeof err === "object" && err !== null && "code" in err && err.code === "P2025";
}

// Loads a listing the viewer is allowed to see, or throws 404.
async function findVisibleListing(id: string, viewer: SignedInUser): Promise<ListingRow> {
  // Checked first: Postgres would reject a non-UUID with an error (a 500), not "not found".
  if (!z.uuid().safeParse(id).success) throw listingNotFound();

  const row = await requireDatabase().listing.findUnique({ where: { id }, include: listingInclude });
  if (!row || !canSee(row, viewer)) throw listingNotFound();
  return row;
}

// Edit and archive: only the owner, only while active. Order matters:
//   404 (can't see it) -> 403 (can see it, not yours) -> 409 (yours, but archived).
// Moderators editing/archiving other people's listings arrives in M6, together with the
// audit log every moderator action must write.
async function findOwnActiveListing(id: string, viewer: SignedInUser): Promise<ListingRow> {
  const row = await findVisibleListing(id, viewer);
  if (row.ownerId !== viewer.userId) {
    throw new AppError(403, "FORBIDDEN", "Only the owner can change this listing");
  }
  if (row.status !== "active") throw listingArchived();
  return row;
}

// GET /listings/:id
export async function getListing(viewer: SignedInUser, id: string): Promise<ListingView> {
  return toListingView(await findVisibleListing(id, viewer), viewer);
}

// PATCH /listings/:id
export async function updateListing(
  viewer: SignedInUser,
  id: string,
  input: UpdateListingInput,
): Promise<ListingView> {
  const db = requireDatabase();
  const current = await findOwnActiveListing(id, viewer);

  // Check the cross-field rules on the listing as it WOULD be after this edit. Example:
  // a skill offered as free_help; the owner sends only { exchangeModes: ["lend"] }.
  // That field is fine on its own, but the merged listing breaks the rules -> 400.
  const issues = listingRuleIssues({
    type: current.type,
    exchangeModes: input.exchangeModes ?? current.exchangeModes,
    condition: input.condition !== undefined ? input.condition : current.condition,
    rightsDeclared: current.rightsDeclaredAt !== null,
  });
  if (issues.length > 0) {
    throw new AppError(400, "VALIDATION_ERROR", "Some fields are invalid", { issues });
  }

  // Only a NEW category has to be active. Keeping a category that an admin has hidden
  // since the listing was created is fine (the listing stays where it was).
  if (input.categoryId !== undefined && input.categoryId !== current.categoryId) {
    const category = await db.category.findFirst({
      where: { id: input.categoryId, isActive: true },
      select: { id: true },
    });
    if (!category) throw fieldError("categoryId", "Choose one of the available categories");
  }

  try {
    const updated = await db.listing.update({
      // The conditions are repeated in the UPDATE itself, so if the listing was archived
      // between our check and this line (another tab), nothing is changed.
      where: { id: current.id, ownerId: viewer.userId, status: "active" },
      // Field by field: type, owner, status and rights can never be changed here.
      // Prisma skips undefined, so unsent fields keep their values.
      data: {
        categoryId: input.categoryId,
        title: input.title,
        description: input.description,
        exchangeModes: input.exchangeModes,
        condition: input.condition,
        availability: input.availability,
      },
      include: listingInclude,
    });
    return toListingView(updated, viewer);
  } catch (err) {
    if (isRecordNotFound(err)) throw listingArchived();
    throw err;
  }
}

// POST /listings/:id/archive
// Hides the listing from browsing but keeps the row (exchanges will point to it in M4).
export async function archiveListing(viewer: SignedInUser, id: string): Promise<ListingView> {
  const db = requireDatabase();
  const current = await findOwnActiveListing(id, viewer);

  try {
    const archived = await db.listing.update({
      // "Only if still active" is part of the UPDATE, so two archive clicks at once can't
      // both succeed: the second one matches no row and gets 409.
      where: { id: current.id, ownerId: viewer.userId, status: "active" },
      data: { status: "archived", archivedAt: new Date() },
      include: listingInclude,
    });
    return toListingView(archived, viewer);
  } catch (err) {
    if (isRecordNotFound(err)) throw listingArchived();
    throw err;
  }
}

// GET /me/listings: the caller's own listings (active, archived or both), newest first.
export async function listMyListings(viewer: SignedInUser, query: MyListingsQuery): Promise<Page<ListingView>> {
  const db = requireDatabase();
  const where = { ownerId: viewer.userId, ...(query.status ? { status: query.status } : {}) };

  // Both queries in one transaction, so the total always matches the rows we return.
  const [rows, total] = await db.$transaction([
    db.listing.findMany({
      where,
      // id as a tie-breaker: two listings created in the same millisecond still have a
      // fixed order, so nothing appears on two pages or on none.
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      skip: (query.page - 1) * query.limit,
      take: query.limit,
      include: listingInclude,
    }),
    db.listing.count({ where }),
  ]);

  return toPage(
    rows.map((row) => toListingView(row, viewer)),
    total,
    query.page,
    query.limit,
  );
}

// ---------------------------------------------------------------------------------------
// GET /listings: browse, search and filter
// ---------------------------------------------------------------------------------------

// Prisma's `contains` becomes SQL LIKE '%word%' WITHOUT escaping LIKE's own wildcards, so
// a search for "%" would match every listing (tested on the real database). Escaping them
// makes the user's text match literally. (Not an injection risk either way: Prisma always
// sends the value as a parameter, never pasted into the SQL.)
export function escapeLike(text: string): string {
  return text.replace(/[\\%_]/g, (char) => `\\${char}`);
}

export async function browseListings(viewer: SignedInUser, query: BrowseListingsQuery): Promise<Page<ListingView>> {
  const db = requireDatabase();

  // ?category=databases -> its id. An unknown or hidden slug is a mistake worth telling the
  // client about (400 on that field), rather than silently showing nothing.
  let categoryId: string | undefined;
  if (query.category) {
    const category = await db.category.findFirst({
      where: { slug: query.category, isActive: true },
      select: { id: true },
    });
    if (!category) throw fieldError("category", "Unknown category");
    categoryId = category.id;
  }

  // "sql joins" -> every word must appear, in the title OR the description (case-insensitive).
  const words = (query.q ?? "").split(" ").filter(Boolean).slice(0, SEARCH_MAX_WORDS);

  const where: Prisma.ListingWhereInput = {
    status: "active", // archived listings are never browsable
    owner: { accountStatus: "active" }, // a suspended student's listings disappear at once
    ...(categoryId ? { categoryId } : {}),
    ...(query.type ? { type: { in: query.type } } : {}),
    // "Any of these" (OR) within one filter; different filters combine with AND.
    ...(query.mode ? { exchangeModes: { hasSome: query.mode } } : {}),
    ...(query.availability ? { availability: { hasSome: query.availability } } : {}),
    AND: words.map((word) => {
      const pattern = escapeLike(word);
      return {
        OR: [
          { title: { contains: pattern, mode: "insensitive" as const } },
          { description: { contains: pattern, mode: "insensitive" as const } },
        ],
      };
    }),
  };

  const direction = query.sort === "oldest" ? "asc" : "desc";
  const [rows, total] = await db.$transaction([
    db.listing.findMany({
      where,
      orderBy: [{ createdAt: direction }, { id: direction }], // id: stable order across pages
      skip: (query.page - 1) * query.limit,
      take: query.limit,
      include: listingInclude,
    }),
    db.listing.count({ where }),
  ]);

  return toPage(
    rows.map((row) => toListingView(row, viewer)),
    total,
    query.page,
    query.limit,
  );
}
