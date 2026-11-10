import { describe, expect, it } from "vitest";
import {
  daysSince,
  isCandidate,
  MATCH_POINTS,
  recencyPoints,
  scoreMatch,
  type MatchListing,
  type MatchNeed,
} from "../src/services/matchRules.js";

// Pure rules: no database, no mocks. Fictional people (Sara, Ali).
const SARA = "0b6f3a52-6a4e-4c8e-9d1e-2f6c1b9a7e11";
const ALI = "5c2e8f1a-3b4d-4a6e-8f9a-1b2c3d4e5f60";
const DATABASES = "7d1c2a9e-0f3b-4c6d-8e2a-1b3c5d7e9f02";
const PROGRAMMING = "7d1c2a9e-0f3b-4c6d-8e2a-1b3c5d7e9f01";
const DHAMTOUR = { id: "3e1f6a2b-7c4d-4e8f-9a0b-1c2d3e4f5a6b", name: "Dhamtour" };
const MAIN = "3e1f6a2b-7c4d-4e8f-9a0b-1c2d3e4f5a6c";
const NOW = new Date("2026-11-10T12:00:00Z");

// Sara needs database tutoring (CLAUDE.md worked example).
function saraNeed(overrides: Partial<MatchNeed> = {}): MatchNeed & { ownerId: string } {
  return {
    ownerId: SARA,
    title: "Database tutoring",
    categoryId: DATABASES,
    categoryName: "Databases",
    desiredTypes: ["skill"],
    acceptableModes: ["skill_exchange"],
    availability: ["tue_morning", "thu_evening"],
    ownerCampus: DHAMTOUR,
    ...overrides,
  };
}

// Ali's "SQL help", updated yesterday, at the same campus.
function aliListing(overrides: Partial<MatchListing> = {}): MatchListing {
  return {
    ownerId: ALI,
    categoryId: DATABASES,
    type: "skill",
    exchangeModes: ["skill_exchange", "free_help"],
    availability: ["tue_morning", "wed_afternoon"],
    updatedAt: new Date("2026-11-09T12:00:00Z"),
    ownerCampusId: DHAMTOUR.id,
    ...overrides,
  };
}

describe("scoreMatch: the worked example", () => {
  it("Sara's need + Ali's SQL help = 40 + 20 + 15 + 10 + 9 + 5 = 99, with a reason for every point", () => {
    const result = scoreMatch(saraNeed(), aliListing(), NOW);

    expect(result).toEqual({
      score: 99,
      reason: "Matches your need for “Database tutoring”",
      signals: [
        { code: "category", label: "Same category", detail: "Both are in Databases", points: 40 },
        { code: "type", label: "Type fits", detail: "You asked for skill or help, and this is skill or help", points: 20 },
        { code: "mode", label: "Exchange mode fits", detail: "It's offered as skill exchange, which you accept", points: 15 },
        { code: "availability", label: "Free at the same times", detail: "You're both free Tuesday morning", points: 10 },
        { code: "recency", label: "Recently updated", detail: "Updated yesterday", points: 9 },
        { code: "campus", label: "Same campus", detail: "You're both at Dhamtour", points: 5 },
      ],
    });
  });

  it("the points always add up to the score", () => {
    const result = scoreMatch(saraNeed(), aliListing({ availability: [] }), NOW)!;
    expect(result.score).toBe(result.signals.reduce((sum, s) => sum + s.points, 0));
  });
});

describe("isCandidate: the hard rules", () => {
  it("never suggests your own listing", () => {
    expect(isCandidate(saraNeed(), aliListing({ ownerId: SARA }))).toBe(false);
    expect(scoreMatch(saraNeed(), aliListing({ ownerId: SARA }), NOW)).toBeNull();
  });

  it("requires the same category", () => {
    expect(scoreMatch(saraNeed(), aliListing({ categoryId: PROGRAMMING }), NOW)).toBeNull();
  });

  it("requires at least one exchange mode the need accepts", () => {
    expect(scoreMatch(saraNeed(), aliListing({ exchangeModes: ["free_help"] }), NOW)).toBeNull();
    expect(scoreMatch(saraNeed({ acceptableModes: ["free_help", "skill_exchange"] }), aliListing({ exchangeModes: ["free_help"] }), NOW)).not.toBeNull();
  });
});

describe("scoreMatch: each signal", () => {
  it("type: no points (and no chip) when the listing isn't a wanted type, but it can still be suggested", () => {
    // Wants a printed book by swap; digital notes offered by swap still help a bit.
    const need = saraNeed({ desiredTypes: ["physical_resource"], acceptableModes: ["swap"] });
    const result = scoreMatch(need, aliListing({ type: "digital_resource", exchangeModes: ["swap"] }), NOW)!;

    expect(result.signals.map((s) => s.code)).not.toContain("type");
    expect(result.score).toBe(99 - MATCH_POINTS.type);
  });

  it("type: names every wanted type in the sentence", () => {
    const need = saraNeed({ desiredTypes: ["physical_resource", "digital_resource"], acceptableModes: ["swap"] });
    const result = scoreMatch(need, aliListing({ type: "digital_resource", exchangeModes: ["swap", "give_away"] }), NOW)!;

    expect(result.signals.find((s) => s.code === "type")!.detail).toBe(
      "You asked for physical item or digital notes, and this is digital notes",
    );
  });

  it("mode: lists only the modes BOTH sides have", () => {
    const need = saraNeed({ desiredTypes: ["physical_resource"], acceptableModes: ["swap", "lend", "give_away"] });
    const listing = aliListing({ type: "physical_resource", exchangeModes: ["lend", "give_away"] });

    expect(scoreMatch(need, listing, NOW)!.signals.find((s) => s.code === "mode")!.detail).toBe(
      "It's offered as lend or give away, which you accept",
    );
  });

  it("availability: no points when there is no shared time, or when either side left it empty", () => {
    for (const [needSlots, listingSlots] of [
      [["mon_morning"], ["sun_evening"]],
      [[], ["tue_morning"]],
      [["tue_morning"], []],
    ] as const) {
      const result = scoreMatch(saraNeed({ availability: needSlots }), aliListing({ availability: listingSlots }), NOW)!;
      expect(result.signals.map((s) => s.code)).not.toContain("availability");
    }
  });

  it("availability: names up to three shared times in week order, then counts the rest", () => {
    const slots = ["mon_morning", "tue_morning", "wed_evening", "thu_evening", "fri_afternoon"] as const;
    const result = scoreMatch(saraNeed({ availability: slots }), aliListing({ availability: slots }), NOW)!;

    expect(result.signals.find((s) => s.code === "availability")).toMatchObject({
      points: 10, // a fixed bonus: more shared times don't add more
      detail: "You're both free Monday morning, Tuesday morning, Wednesday evening and 2 more times",
    });
  });

  it("campus: points only when both sides chose the SAME campus; unknown is never a guess", () => {
    const codes = (need: Partial<MatchNeed>, listing: Partial<MatchListing>) =>
      scoreMatch(saraNeed(need), aliListing(listing), NOW)!.signals.map((s) => s.code);

    expect(codes({}, { ownerCampusId: MAIN })).not.toContain("campus");
    expect(codes({ ownerCampus: null }, {})).not.toContain("campus");
    expect(codes({}, { ownerCampusId: null })).not.toContain("campus");
  });
});

describe("recency", () => {
  it("10 points today, one less per full day, never below 0", () => {
    const at = (iso: string) => recencyPoints(new Date(iso), NOW);
    expect(at("2026-11-10T09:00:00Z")).toBe(10); // 3 hours ago
    expect(at("2026-11-09T12:00:00Z")).toBe(9); // exactly 1 day
    expect(at("2026-11-09T12:00:01Z")).toBe(10); // 1 second short of a day
    expect(at("2026-11-01T12:00:00Z")).toBe(1);
    expect(at("2026-10-31T12:00:00Z")).toBe(0); // 10 days
    expect(at("2025-01-01T00:00:00Z")).toBe(0);
  });

  it("treats a timestamp slightly in the future (clock skew) as today", () => {
    expect(daysSince(new Date("2026-11-10T12:05:00Z"), NOW)).toBe(0);
  });

  it("drops the recency chip once it gives no points", () => {
    const result = scoreMatch(saraNeed(), aliListing({ updatedAt: new Date("2026-09-01T00:00:00Z") }), NOW)!;
    expect(result.signals.map((s) => s.code)).not.toContain("recency");
    expect(result.score).toBe(90);
  });

  it("says 'today' and 'N days ago'", () => {
    const detail = (iso: string) =>
      scoreMatch(saraNeed(), aliListing({ updatedAt: new Date(iso) }), NOW)!.signals.find((s) => s.code === "recency")!.detail;
    expect(detail("2026-11-10T08:00:00Z")).toBe("Updated today");
    expect(detail("2026-11-07T12:00:00Z")).toBe("Updated 3 days ago");
  });
});
