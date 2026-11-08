import type { SignedInUser } from "../lib/auth/types.js";
import { SEARCH_MAX_WORDS } from "../schemas/listing.schema.js";

// Small helpers shared by the listing and need services.

export function isStaff(viewer: SignedInUser): boolean {
  return viewer.role === "moderator" || viewer.role === "admin";
}

// P2025 = Prisma's "the row to update wasn't found" (e.g. it matched no OPEN/ACTIVE row
// because it changed between our check and the update).
export function isRecordNotFound(err: unknown): boolean {
  return typeof err === "object" && err !== null && "code" in err && err.code === "P2025";
}

// Prisma's `contains` becomes SQL LIKE '%word%' WITHOUT escaping LIKE's own wildcards, so
// a search for "%" would match everything (tested on the real database). Escaping them
// makes the user's text match literally. (Not an injection risk either way: Prisma always
// sends the value as a parameter, never pasted into the SQL.)
export function escapeLike(text: string): string {
  return text.replace(/[\\%_]/g, (char) => `\\${char}`);
}

// "sql joins" -> every word must appear in the title OR the description (case-insensitive).
export function searchWordConditions(q: string | undefined) {
  const words = (q ?? "").split(" ").filter(Boolean).slice(0, SEARCH_MAX_WORDS);
  return words.map((word) => {
    const pattern = escapeLike(word);
    return {
      OR: [
        { title: { contains: pattern, mode: "insensitive" as const } },
        { description: { contains: pattern, mode: "insensitive" as const } },
      ],
    };
  });
}

// P2002 = a unique constraint/index refused the row (e.g. a second open request for the
// same listing that slipped past our check at the same moment).
export function isUniqueViolation(err: unknown): boolean {
  return typeof err === "object" && err !== null && "code" in err && err.code === "P2002";
}

// Browse orders, shared by listings and needs. Every order ends with id, so rows with the
// same date or title keep a stable order across pages.
export function browseOrder(sort: "newest" | "oldest" | "title") {
  if (sort === "title") return [{ title: "asc" as const }, { id: "asc" as const }];
  const direction = sort === "oldest" ? ("asc" as const) : ("desc" as const);
  return [{ createdAt: direction }, { id: direction }];
}
