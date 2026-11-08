import type { Prisma } from "../generated/prisma/client.js";
import type { AuthUser } from "../lib/auth/tokenVerifier.js";
import type { CreateListingInput } from "../schemas/listing.schema.js";
import { AppError } from "../utils/AppError.js";
import { fieldError } from "../utils/validation.js";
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
  owner: { id: string; displayName: string | null };
  createdAt: string;
  updatedAt: string;
}

function toListingView(row: ListingRow): ListingView {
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
    owner: row.owner,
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

  return toListingView(listing);
}
