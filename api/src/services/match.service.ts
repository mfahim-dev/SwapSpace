import { z } from "zod";
import type { Prisma } from "../generated/prisma/client.js";
import type { SignedInUser } from "../lib/auth/types.js";
import type { MatchesQuery } from "../schemas/match.schema.js";
import { toPage, type Page } from "../schemas/pagination.js";
import { AppError } from "../utils/AppError.js";
import { OPEN_STATUSES } from "./exchangeRules.js";
import { toListingView, type ListingView } from "./listing.service.js";
import { isCandidate, scoreMatch, type MatchNeed, type MatchSignal } from "./matchRules.js";
import { findOwnOpenNeed } from "./need.service.js";
import { attachPhotos } from "./photo.service.js";
import { requireDatabase } from "./profile.service.js";
import { isUniqueViolation } from "./serviceHelpers.js";

// GET /matches: suggestions for the viewer's OPEN needs. The rules (what counts, how many
// points, the sentences) are in matchRules.ts; this file only loads the rows and pages them.
//
// How it runs (fine at pilot scale, see docs/matching.md for the upgrade path):
//   1. the viewer's open needs (one, or all), and which listings they dismissed for them
//   2. ONE query for candidate listings: active, owner not suspended, not the viewer's,
//      in one of those needs' categories, sharing at least one mode, and not already
//      requested by the viewer (an open request exists, so "Request exchange" would fail)
//   3. score every (need, listing) pair in TypeScript, skip dismissed pairs, sort, cut out
//      the page
//   4. for the people on THIS page only: is it a mutual match? (two small queries)

// Newest-updated candidates considered per request. At pilot size there are far fewer
// active listings than this in any one category; the cap stops a huge category from
// making one request slow.
export const MATCH_CANDIDATE_LIMIT = 500;

// Proof of a mutual match: which of THEIR open needs one of YOUR active listings fits.
// Their needs are visible to every signed-in student anyway (Browse > Needs).
export interface MutualMatch {
  theirNeed: { id: string; title: string };
  yourListing: { id: string; title: string };
  detail: string; // "Your “Casio fx-991” fits Ali K.'s need “Calculator for the exam”"
}

export interface MatchView {
  need: { id: string; title: string };
  listing: ListingView;
  // "relevant" = the listing fits YOUR need. "mutual" = also verified the other way: one of
  // your active listings fits one of the owner's open needs (`mutual` says which). Never
  // claimed without that check.
  kind: "relevant" | "mutual";
  mutual: MutualMatch | null;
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

const pairKey = (needId: string, listingId: string) => `${needId}:${listingId}`;

export async function listMatches(viewer: SignedInUser, query: MatchesQuery): Promise<Page<MatchView>> {
  const db = requireDatabase();
  const [needs, me] = await Promise.all([
    openNeedsFor(viewer, query.needId),
    db.profile.findUnique({ where: { id: viewer.userId }, select: { campus: { select: { id: true, name: true } } } }),
  ]);
  if (needs.length === 0) return toPage([], 0, query.page, query.limit);

  const [candidates, dismissals] = await Promise.all([
    db.listing.findMany({
      where: {
        status: "active",
        ownerId: { not: viewer.userId },
        owner: { accountStatus: "active", deletionDueAt: null }, // suspended or leaving students' listings are never suggested
        categoryId: { in: [...new Set(needs.map((need) => need.categoryId))] },
        exchangeModes: { hasSome: [...new Set(needs.flatMap((need) => need.acceptableModes))] },
        exchangeRequests: { none: { requesterId: viewer.userId, status: { in: [...OPEN_STATUSES] } } },
      },
      orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
      take: MATCH_CANDIDATE_LIMIT,
      include: candidateInclude,
    }),
    db.matchDismissal.findMany({
      where: { needId: { in: needs.map((need) => need.id) } },
      select: { needId: true, listingId: true },
    }),
  ]);
  const dismissed = new Set(dismissals.map((row) => pairKey(row.needId, row.listingId)));

  const now = new Date();
  const ownerCampus = me?.campus ?? null;
  const matches: (Omit<MatchView, "kind" | "mutual"> & { updatedAt: number })[] = [];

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
      if (dismissed.has(pairKey(need.id, row.id))) continue; // "Not useful" for this need
      const result = scoreMatch(matchNeed, { ...row, ownerCampusId: row.owner.campusId }, now);
      if (!result) continue; // e.g. right category for ANOTHER of my needs, not this one
      matches.push({
        need: { id: need.id, title: need.title },
        // Only the owner's public fields go out (the campus id stays here).
        listing: toListingView({ ...row, owner: { id: row.owner.id, displayName: row.owner.displayName } }, viewer),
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
  const pageItems = matches.slice(start, start + query.limit);
  const mutualByOwner = await mutualMatches(
    viewer,
    pageItems.map((match) => match.listing.owner),
  );

  const items: MatchView[] = pageItems.map(({ updatedAt: _updatedAt, ...match }) => {
    const mutual = mutualByOwner.get(match.listing.owner.id) ?? null;
    return { ...match, kind: mutual ? "mutual" : "relevant", mutual };
  });
  await attachPhotos(
    viewer,
    items.map((item) => item.listing.owner),
  );
  return toPage(items, matches.length, query.page, query.limit);
}

// For each listing owner on the page: does one of the viewer's ACTIVE listings fit one of
// that owner's OPEN needs (the same hard rules as a suggestion: same category, shared mode)?
// Only the people on the current page are checked, so this costs two small queries however
// many suggestions there are. It doesn't change the order (it's a label, not points).
async function mutualMatches(
  viewer: SignedInUser,
  owners: { id: string; displayName: string | null }[],
): Promise<Map<string, MutualMatch>> {
  const result = new Map<string, MutualMatch>();
  if (owners.length === 0) return result;
  const db = requireDatabase();

  const myListings = await db.listing.findMany({
    where: { ownerId: viewer.userId, status: "active" },
    select: { id: true, title: true, ownerId: true, categoryId: true, exchangeModes: true },
    orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
  });
  if (myListings.length === 0) return result; // nothing of mine can fit anyone's need

  const theirNeeds = await db.need.findMany({
    where: {
      ownerId: { in: [...new Set(owners.map((owner) => owner.id))] },
      status: "open",
      categoryId: { in: [...new Set(myListings.map((listing) => listing.categoryId))] },
    },
    select: { id: true, title: true, ownerId: true, categoryId: true, acceptableModes: true },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
  });

  for (const owner of owners) {
    if (result.has(owner.id)) continue;
    for (const need of theirNeeds) {
      if (need.ownerId !== owner.id) continue;
      const mine = myListings.find((listing) => isCandidate(need, listing));
      if (!mine) continue;
      const whose = owner.displayName ? `${owner.displayName}'s` : "their";
      result.set(owner.id, {
        theirNeed: { id: need.id, title: need.title },
        yourListing: { id: mine.id, title: mine.title },
        detail: `Your “${mine.title}” fits ${whose} need “${need.title}”`,
      });
      break; // one proof is enough (their newest fitting need, your most recently updated listing)
    }
  }
  return result;
}

// ---------------------------------------------------------------------------------------
// "Not useful" (dismiss) and Undo. Both are idempotent: doing them twice changes nothing,
// so a double click or a retried request is harmless.
// ---------------------------------------------------------------------------------------

function listingNotFound(): AppError {
  return new AppError(404, "NOT_FOUND", "Listing not found");
}

// PUT /needs/:needId/dismissed-listings/:listingId
export async function dismissMatch(viewer: SignedInUser, needId: string, listingId: string): Promise<void> {
  const db = requireDatabase();
  await findOwnOpenNeed(needId, viewer); // 404 / 403 / 409 NEED_CLOSED
  if (!z.uuid().safeParse(listingId).success) throw listingNotFound();
  // Only listings that could be suggested at all; archived ones aren't shown anywhere.
  const listing = await db.listing.findFirst({ where: { id: listingId, status: "active" }, select: { id: true } });
  if (!listing) throw listingNotFound();

  try {
    await db.matchDismissal.upsert({
      where: { needId_listingId: { needId, listingId } },
      create: { needId, listingId },
      update: {}, // already dismissed: keep the original time
    });
  } catch (err) {
    // Two clicks at the same moment: both tried to insert; the other one won. Same result.
    if (!isUniqueViolation(err)) throw err;
  }
}

// DELETE /needs/:needId/dismissed-listings/:listingId (Undo)
export async function undoDismissMatch(viewer: SignedInUser, needId: string, listingId: string): Promise<void> {
  await findOwnOpenNeed(needId, viewer);
  if (!z.uuid().safeParse(listingId).success) throw listingNotFound();
  // deleteMany, not delete: "nothing to undo" is fine, not an error.
  await requireDatabase().matchDismissal.deleteMany({ where: { needId, listingId } });
}
