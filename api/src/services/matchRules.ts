import type { Availability, ExchangeMode, ListingType } from "../generated/prisma/enums.js";
import { AVAILABILITY_SLOTS, EXCHANGE_MODE_LABELS, LISTING_TYPE_RULES } from "./listingRules.js";

// Suggestions ("matching"), M5. Deterministic and explainable: no AI, no randomness. The
// same need and listing always give the same score and the same reasons, and every point
// comes with a sentence that says where it came from. Spec: docs/matching.md.
//
// Two steps:
//   1. isCandidate: the hard rules. A listing that fails one is never suggested.
//   2. scoreMatch: points for each signal, used to SORT. The website never shows the
//      number (DESIGN.md: no "match %" scores); it shows the reasons as chips.
//
// Pure functions (no database), so every rule is unit-tested on its own.

export const MATCH_POINTS = {
  category: 40,
  type: 20,
  mode: 15,
  availability: 10,
  recencyMax: 10, // updated today = 10, yesterday = 9 ... 10 days or more = 0
  campus: 5,
} as const;

// Only the fields matching looks at, so tests can build them by hand.
export interface MatchNeed {
  title: string;
  categoryId: string;
  categoryName: string;
  desiredTypes: readonly ListingType[];
  acceptableModes: readonly ExchangeMode[];
  availability: readonly Availability[];
  ownerCampus: { id: string; name: string } | null;
}

export interface MatchListing {
  ownerId: string;
  categoryId: string;
  type: ListingType;
  exchangeModes: readonly ExchangeMode[];
  availability: readonly Availability[];
  updatedAt: Date;
  ownerCampusId: string | null;
}

export type MatchSignalCode = "category" | "type" | "mode" | "availability" | "recency" | "campus";

export interface MatchSignal {
  code: MatchSignalCode;
  label: string; // short chip text: "Same category"
  detail: string; // the full sentence for "Why this?": "Both are in Databases"
  points: number;
}

export interface MatchResult {
  score: number;
  reason: string; // the one-line summary on the card
  signals: MatchSignal[]; // only signals that scored, in a fixed order (strongest first)
}

const DAY_MS = 24 * 60 * 60 * 1000;

// "Free help", "Swap" -> "free help", "swap" (inside a sentence)
function modeName(mode: ExchangeMode): string {
  return EXCHANGE_MODE_LABELS[mode].label.toLowerCase();
}

function typeName(type: ListingType): string {
  return LISTING_TYPE_RULES[type].label.toLowerCase();
}

// ["a"] -> "a"; ["a", "b"] -> "a or b"; ["a", "b", "c"] -> "a, b or c"
function joinWords(words: readonly string[], last: "or" | "and"): string {
  if (words.length <= 1) return words.join("");
  return `${words.slice(0, -1).join(", ")} ${last} ${words[words.length - 1]}`;
}

// The hard rules (CLAUDE.md "candidate filters"). The database query applies the same
// filters for speed (match.service.ts); this function is the single definition the tests
// pin down, and the service runs it again on every pair, so the two can't drift apart.
//   - not the need owner's own listing
//   - same category (the subject must be related)
//   - at least one of the listing's modes is one the need accepts (respect exchange mode)
// Active listing, active owner, open need and "not already requested" are database facts,
// checked by the query.
// Takes only the fields it reads, so the mutual check (their need vs MY listing) can use it too.
export function isCandidate(
  need: Pick<MatchNeed, "categoryId" | "acceptableModes"> & { ownerId: string },
  listing: Pick<MatchListing, "ownerId" | "categoryId" | "exchangeModes">,
): boolean {
  if (listing.ownerId === need.ownerId) return false;
  if (listing.categoryId !== need.categoryId) return false;
  return listing.exchangeModes.some((mode) => need.acceptableModes.includes(mode));
}

// Whole days since the listing changed (0 = in the last 24 hours). A clock that is slightly
// ahead (updatedAt "in the future") counts as today.
export function daysSince(updatedAt: Date, now: Date): number {
  return Math.max(0, Math.floor((now.getTime() - updatedAt.getTime()) / DAY_MS));
}

export function recencyPoints(updatedAt: Date, now: Date): number {
  return Math.max(0, MATCH_POINTS.recencyMax - daysSince(updatedAt, now));
}

function updatedPhrase(days: number): string {
  if (days === 0) return "Updated today";
  if (days === 1) return "Updated yesterday";
  return `Updated ${days} days ago`;
}

// "You're both free Tuesday morning and Thursday evening" (at most 3 named, then "and N more").
function sharedTimesSentence(shared: readonly Availability[]): string {
  const names = shared.slice(0, 3).map((slot) => AVAILABILITY_SLOTS[slot].label);
  const extra = shared.length - names.length;
  if (extra > 0) names.push(`${extra} more ${extra === 1 ? "time" : "times"}`);
  return `You're both free ${joinWords(names, "and")}`;
}

// The score for ONE need and ONE listing, or null when the listing isn't a candidate.
export function scoreMatch(need: MatchNeed & { ownerId: string }, listing: MatchListing, now: Date): MatchResult | null {
  if (!isCandidate(need, listing)) return null;

  const signals: MatchSignal[] = [
    // Always true for a candidate, but still listed: it is the main reason, and showing it
    // keeps the breakdown honest about where the points came from.
    {
      code: "category",
      label: "Same category",
      detail: `Both are in ${need.categoryName}`,
      points: MATCH_POINTS.category,
    },
  ];

  if (need.desiredTypes.includes(listing.type)) {
    signals.push({
      code: "type",
      label: "Type fits",
      detail: `You asked for ${joinWords(need.desiredTypes.map(typeName), "or")}, and this is ${typeName(listing.type)}`,
      points: MATCH_POINTS.type,
    });
  }

  // Also always true for a candidate (it's a hard rule); listed for the same reason.
  const sharedModes = listing.exchangeModes.filter((mode) => need.acceptableModes.includes(mode));
  signals.push({
    code: "mode",
    label: "Exchange mode fits",
    detail: `It's offered as ${joinWords(sharedModes.map(modeName), "or")}, which you accept`,
    points: MATCH_POINTS.mode,
  });

  // Listing order of the slots (Monday morning first), whatever order they were saved in.
  const sharedTimes = listing.availability.filter((slot) => need.availability.includes(slot));
  if (sharedTimes.length > 0) {
    signals.push({
      code: "availability",
      label: "Free at the same times",
      detail: sharedTimesSentence(sharedTimes),
      points: MATCH_POINTS.availability,
    });
  }

  const recency = recencyPoints(listing.updatedAt, now);
  if (recency > 0) {
    signals.push({
      code: "recency",
      label: "Recently updated",
      detail: updatedPhrase(daysSince(listing.updatedAt, now)),
      points: recency,
    });
  }

  // Unknown campus on either side = no points (never a guess).
  if (need.ownerCampus && listing.ownerCampusId === need.ownerCampus.id) {
    signals.push({
      code: "campus",
      label: "Same campus",
      detail: `You're both at ${need.ownerCampus.name}`,
      points: MATCH_POINTS.campus,
    });
  }

  return {
    score: signals.reduce((sum, signal) => sum + signal.points, 0),
    reason: `Matches your need for “${need.title}”`,
    signals,
  };
}
