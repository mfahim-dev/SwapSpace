import type { Prisma } from "../generated/prisma/client.js";
import type { SignedInUser } from "../lib/auth/types.js";
import type { MatchesQuery } from "../schemas/match.schema.js";
import { toPage, type Page } from "../schemas/pagination.js";
import { OPEN_STATUSES } from "./exchangeRules.js";
import { toListingView, type ListingView } from "./listing.service.js";
import { scoreMatch, type MatchNeed, type MatchSignal } from "./matchRules.js";
import { findOwnOpenNeed } from "./need.service.js";
import { requireDatabase } from "./profile.service.js";

// GET /matches: suggestions for the viewer's OPEN needs. The rules (what counts, how many
// points, the sentences) are in matchRules.ts; this file only loads the rows and pages them.
//
// How it runs (fine at pilot scale, see docs/matching.md for the upgrade path):
//   1. the viewer's open needs (one, or all)
//   2. ONE query for candidate listings: active, owner not suspended, not the viewer's,
//      in one of those needs' categories, sharing at least one mode, and not already
//      requested by the viewer (an open request exists, so "Request exchange" would fail)
//   3. score every (need, listing) pair in TypeScript, sort, cut out the page.

// Newest-updated candidates considered per request. At pilot size there are far fewer
// active listings than this in any one category; the cap stops a huge category from
// making one request slow.
export const MATCH_CANDIDATE_LIMIT = 500;

export interface MatchView {
  need: { id: string; title: string };
  listing: ListingView;
  // "relevant" = fits YOUR need. "mutual" (both sides' needs checked) comes in M5b; it is
  // never claimed unless verified.
  kind: "relevant";
  score: number; // for sorting and tests only; the website shows the signals, not this
  reason: string;
  signals: MatchSignal[];
}

const matchNeedSelect = {
  id: true,
  ownerId: true,
  title: true,
  categoryId: true,
  desiredTypes: true,
  acceptableModes: true,
  availability: true,
  category: { select: { name: true } },
} satisfies Prisma.NeedSelect;

type NeedForMatching = Prisma.NeedGetPayload<{ select: typeof matchNeedSelect }>;

const candidateInclude = {
  owner: { select: { id: true, displayName: true, campusId: true } },
  category: { select: { id: true, slug: true, name: true } },
} satisfies Prisma.ListingInclude;

async function openNeedsFor(viewer: SignedInUser, needId: string | undefined): Promise<NeedForMatching[]> {
  // One need: same answers as editing it (404 can't see -> 403 not yours -> 409 closed).
  if (needId) return [await findOwnOpenNeed(needId, viewer)];
  return requireDatabase().need.findMany({
    where: { ownerId: viewer.userId, status: "open" },
    select: matchNeedSelect,
  });
}

export async function listMatches(viewer: SignedInUser, query: MatchesQuery): Promise<Page<MatchView>> {
  const db = requireDatabase();
  const [needs, me] = await Promise.all([
    openNeedsFor(viewer, query.needId),
    db.profile.findUnique({ where: { id: viewer.userId }, select: { campus: { select: { id: true, name: true } } } }),
  ]);
  if (needs.length === 0) return toPage([], 0, query.page, query.limit);

  const candidates = await db.listing.findMany({
    where: {
      status: "active",
      ownerId: { not: viewer.userId },
      owner: { accountStatus: "active" }, // suspended students' listings are never suggested
      categoryId: { in: [...new Set(needs.map((need) => need.categoryId))] },
      exchangeModes: { hasSome: [...new Set(needs.flatMap((need) => need.acceptableModes))] },
      exchangeRequests: { none: { requesterId: viewer.userId, status: { in: [...OPEN_STATUSES] } } },
    },
    orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
    take: MATCH_CANDIDATE_LIMIT,
    include: candidateInclude,
  });

  const now = new Date();
  const ownerCampus = me?.campus ?? null;
  const matches: (MatchView & { updatedAt: number })[] = [];

  for (const need of needs) {
    const matchNeed: MatchNeed & { ownerId: string } = {
      ownerId: need.ownerId,
      title: need.title,
      categoryId: need.categoryId,
      categoryName: need.category.name,
      desiredTypes: need.desiredTypes,
      acceptableModes: need.acceptableModes,
      availability: need.availability,
      ownerCampus,
    };
    for (const row of candidates) {
      const result = scoreMatch(
        matchNeed,
        { ...row, ownerCampusId: row.owner.campusId },
        now,
      );
      if (!result) continue; // e.g. right category for ANOTHER of my needs, not this one
      matches.push({
        need: { id: need.id, title: need.title },
        // Only the owner's public fields go out (the campus id stays here).
        listing: toListingView({ ...row, owner: { id: row.owner.id, displayName: row.owner.displayName } }, viewer),
        kind: "relevant",
        ...result,
        updatedAt: row.updatedAt.getTime(),
      });
    }
  }

  // Best first; then the more recently updated listing; then ids, so the order is the same
  // on every request and pages never repeat or skip an item.
  matches.sort(
    (a, b) =>
      b.score - a.score ||
      b.updatedAt - a.updatedAt ||
      a.listing.id.localeCompare(b.listing.id) ||
      a.need.id.localeCompare(b.need.id),
  );

  const start = (query.page - 1) * query.limit;
  const items = matches.slice(start, start + query.limit).map(({ updatedAt: _updatedAt, ...match }) => match);
  return toPage(items, matches.length, query.page, query.limit);
}
