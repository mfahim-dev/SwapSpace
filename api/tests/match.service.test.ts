import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SignedInUser } from "../src/lib/auth/types.js";
import { dismissMatch, listMatches, MATCH_CANDIDATE_LIMIT, undoDismissMatch } from "../src/services/match.service.js";

const { db } = vi.hoisted(() => ({
  db: {
    need: { findMany: vi.fn(), findUnique: vi.fn() },
    profile: { findUnique: vi.fn() },
    listing: { findMany: vi.fn(), findFirst: vi.fn() },
    matchDismissal: { findMany: vi.fn(), upsert: vi.fn(), deleteMany: vi.fn() },
  },
}));
vi.mock("../src/lib/prisma.js", () => ({ prisma: db }));

// Fictional students.
const sara: SignedInUser = { userId: "0b6f3a52-6a4e-4c8e-9d1e-2f6c1b9a7e11", email: "sara.test@cuiatd.edu.pk", role: "member" };
const ALI = "5c2e8f1a-3b4d-4a6e-8f9a-1b2c3d4e5f60";
const BILAL = "9d8c7b6a-5f4e-4d3c-8b2a-0f1e2d3c4b5a";
const DATABASES = "7d1c2a9e-0f3b-4c6d-8e2a-1b3c5d7e9f02";
const MATHS = "7d1c2a9e-0f3b-4c6d-8e2a-1b3c5d7e9f05";
const DHAMTOUR = { id: "3e1f6a2b-7c4d-4e8f-9a0b-1c2d3e4f5a6b", name: "Dhamtour" };
const NEED_SQL = "4a5b6c7d-8e9f-4a0b-9c1d-2e3f4a5b6c71";
const NEED_CALC = "4a5b6c7d-8e9f-4a0b-9c1d-2e3f4a5b6c72";
const NOW = new Date("2026-11-10T12:00:00Z");

function need(overrides: Record<string, unknown> = {}) {
  return {
    id: NEED_SQL,
    ownerId: sara.userId,
    title: "SQL joins help",
    categoryId: DATABASES,
    desiredTypes: ["skill"],
    acceptableModes: ["free_help", "skill_exchange"],
    availability: ["tue_morning"],
    status: "open",
    category: { id: DATABASES, slug: "databases", name: "Databases" },
    owner: { id: sara.userId, displayName: "Sara K." },
    ...overrides,
  };
}

function listing(id: string, overrides: Record<string, unknown> = {}) {
  return {
    id,
    ownerId: ALI,
    categoryId: DATABASES,
    type: "skill",
    title: "SQL help",
    description: "I can explain joins and normalisation.",
    exchangeModes: ["free_help"],
    condition: null,
    availability: ["tue_morning"],
    rightsDeclaredAt: null,
    status: "active",
    archivedAt: null,
    createdAt: new Date("2026-11-01T10:00:00Z"),
    updatedAt: new Date("2026-11-09T12:00:00Z"),
    owner: { id: ALI, displayName: "Ali K.", campusId: DHAMTOUR.id },
    category: { id: DATABASES, slug: "databases", name: "Databases" },
    ...overrides,
  };
}

// The fake listings table answers two different questions: candidates (other people's
// listings) and, for the mutual check, MY active listings (where.ownerId is my id).
let candidateRows: ReturnType<typeof listing>[] = [];
let myListingRows: { id: string; title: string; ownerId: string; categoryId: string; exchangeModes: string[] }[] = [];
// Same for needs: MY open needs, or (mutual check) the listing owners' open needs.
let myNeedRows: ReturnType<typeof need>[] = [];
let theirNeedRows: { id: string; title: string; ownerId: string; categoryId: string; acceptableModes: string[] }[] = [];

const listingId = (n: number) => `1b2c3d4e-5f6a-4b7c-8d9e-0f1a2b3c4d${String(n).padStart(2, "0")}`;
const query = { page: 1, limit: 20 };

beforeEach(() => {
  vi.useFakeTimers({ now: NOW, toFake: ["Date"] });
  candidateRows = [listing(listingId(1))];
  myListingRows = [];
  myNeedRows = [need()];
  theirNeedRows = [];
  db.need.findMany
    .mockReset()
    .mockImplementation(async ({ where }: { where: { ownerId: unknown } }) =>
      where.ownerId === sara.userId ? myNeedRows : theirNeedRows,
    );
  db.need.findUnique.mockReset().mockResolvedValue(need());
  db.profile.findUnique.mockReset().mockResolvedValue({ campus: DHAMTOUR });
  db.listing.findMany
    .mockReset()
    .mockImplementation(async ({ where }: { where: { ownerId: unknown } }) =>
      where.ownerId === sara.userId ? myListingRows : candidateRows,
    );
  db.listing.findFirst.mockReset().mockResolvedValue({ id: listingId(1) });
  db.matchDismissal.findMany.mockReset().mockResolvedValue([]);
  db.matchDismissal.upsert.mockReset().mockResolvedValue({});
  db.matchDismissal.deleteMany.mockReset().mockResolvedValue({ count: 1 });
});
afterEach(() => vi.useRealTimers());

describe("listMatches: what is loaded", () => {
  it("uses only the viewer's OPEN needs", async () => {
    await listMatches(sara, query);

    expect(db.need.findMany).toHaveBeenCalledWith({
      where: { ownerId: sara.userId, status: "open" },
      select: expect.any(Object),
    });
  });

  it("asks the database only for real candidates (the hard rules + not already requested)", async () => {
    myNeedRows = [
      need(),
      need({ id: NEED_CALC, categoryId: MATHS, acceptableModes: ["free_help"], category: { name: "Maths" } }),
    ];

    await listMatches(sara, query);

    const args = db.listing.findMany.mock.calls[0]![0];
    expect(args.where).toEqual({
      status: "active",
      ownerId: { not: sara.userId },
      owner: { accountStatus: "active", deletionDueAt: null },
      categoryId: { in: [DATABASES, MATHS] }, // each category once
      exchangeModes: { hasSome: ["free_help", "skill_exchange"] }, // each mode once
      exchangeRequests: { none: { requesterId: sara.userId, status: { in: ["pending", "accepted", "in_progress"] } } },
    });
    expect(args.take).toBe(MATCH_CANDIDATE_LIMIT);
    expect(args.orderBy).toEqual([{ updatedAt: "desc" }, { id: "desc" }]);
  });

  it("returns an empty page without querying listings when there are no open needs", async () => {
    myNeedRows = [];

    await expect(listMatches(sara, query)).resolves.toEqual({ items: [], page: 1, limit: 20, total: 0, totalPages: 1 });
    expect(db.listing.findMany).not.toHaveBeenCalled();
  });
});

describe("listMatches: one need (?needId=)", () => {
  it("uses just that need", async () => {
    const page = await listMatches(sara, { ...query, needId: NEED_SQL });

    expect(db.need.findUnique).toHaveBeenCalledWith(expect.objectContaining({ where: { id: NEED_SQL } }));
    expect(db.need.findMany).not.toHaveBeenCalled();
    expect(page.items[0]!.need).toEqual({ id: NEED_SQL, title: "SQL joins help" });
  });

  it("someone else's open need -> 403; missing -> 404; my closed need -> 409", async () => {
    db.need.findUnique.mockResolvedValueOnce(need({ ownerId: BILAL }));
    await expect(listMatches(sara, { ...query, needId: NEED_SQL })).rejects.toMatchObject({ statusCode: 403 });

    db.need.findUnique.mockResolvedValueOnce(null);
    await expect(listMatches(sara, { ...query, needId: NEED_SQL })).rejects.toMatchObject({ statusCode: 404 });

    db.need.findUnique.mockResolvedValueOnce(need({ status: "closed" }));
    await expect(listMatches(sara, { ...query, needId: NEED_SQL })).rejects.toMatchObject({ statusCode: 409, code: "NEED_CLOSED" });

    expect(db.listing.findMany).not.toHaveBeenCalled();
  });
});

describe("listMatches: what comes back", () => {
  it("each item: the need, the listing card, kind, score, reason and signals", async () => {
    const page = await listMatches(sara, query);

    expect(page.total).toBe(1);
    expect(page.items[0]).toMatchObject({
      need: { id: NEED_SQL, title: "SQL joins help" },
      listing: { id: listingId(1), title: "SQL help", owner: { id: ALI, displayName: "Ali K." }, viewerCan: { edit: false, archive: false } },
      kind: "relevant",
      mutual: null,
      score: 99, // 40 + 20 + 15 + 10 + 9 (yesterday) + 5 (both at Dhamtour)
      reason: "Matches your need for “SQL joins help”",
    });
    expect(page.items[0]!.signals.map((s) => s.code)).toEqual(["category", "type", "mode", "availability", "recency", "campus"]);
  });

  it("never sends the listing owner's campus id (or anything else private) to the client", async () => {
    const page = await listMatches(sara, query);

    // photoUrl is null here: no photo storage in tests (and it's only ever a signed link).
    expect(page.items[0]!.listing.owner).toEqual({ id: ALI, displayName: "Ali K.", photoUrl: null });
    expect(page.items[0]).not.toHaveProperty("updatedAt"); // the sort helper field is removed
  });

  it("no campus on my profile = no campus points, but still suggested", async () => {
    db.profile.findUnique.mockResolvedValue({ campus: null });

    const page = await listMatches(sara, query);

    expect(page.items[0]!.score).toBe(94);
    expect(page.items[0]!.signals.map((s) => s.code)).not.toContain("campus");
  });

  it("pairs a listing only with the needs it really fits", async () => {
    // Two needs; the listing is in Databases, so it only pairs with the SQL need.
    myNeedRows = [need(), need({ id: NEED_CALC, title: "Calculus notes", categoryId: MATHS, category: { name: "Maths" } })];

    const page = await listMatches(sara, query);

    expect(page.items.map((m) => m.need.id)).toEqual([NEED_SQL]);
  });

  it("sorts best first, then most recently updated, then by id (stable across pages)", async () => {
    candidateRows = [
      listing(listingId(1), { availability: [] }), // 89
      listing(listingId(2)), // 99, updated yesterday
      listing(listingId(4), { updatedAt: new Date("2026-11-09T12:00:00Z") }), // 99, same time as 2
      listing(listingId(3), { updatedAt: new Date("2026-11-09T18:00:00Z") }), // 99, newer
    ];

    const page = await listMatches(sara, query);

    expect(page.items.map((m) => m.listing.id)).toEqual([listingId(3), listingId(2), listingId(4), listingId(1)]);
  });

  it("pages after scoring: total counts every match, items are one page", async () => {
    candidateRows = Array.from({ length: 5 }, (_, i) => listing(listingId(i + 1)));

    const second = await listMatches(sara, { page: 2, limit: 2 });

    expect(second).toMatchObject({ page: 2, limit: 2, total: 5, totalPages: 3 });
    expect(second.items.map((m) => m.listing.id)).toEqual([listingId(3), listingId(4)]);
    await expect(listMatches(sara, { page: 9, limit: 2 })).resolves.toMatchObject({ items: [], total: 5 });
  });
});

describe("listMatches: dismissed pairs", () => {
  it("hides a listing dismissed for THIS need, but still suggests it for my other needs", async () => {
    // Both needs are in Databases and accept free help, so the listing fits both.
    myNeedRows = [need(), need({ id: NEED_CALC, title: "Normalisation help" })];
    db.matchDismissal.findMany.mockResolvedValue([{ needId: NEED_SQL, listingId: listingId(1) }]);

    const page = await listMatches(sara, query);

    expect(db.matchDismissal.findMany).toHaveBeenCalledWith({
      where: { needId: { in: [NEED_SQL, NEED_CALC] } },
      select: { needId: true, listingId: true },
    });
    expect(page.items.map((m) => m.need.id)).toEqual([NEED_CALC]);
    expect(page.total).toBe(1); // dismissed pairs don't count
  });
});

describe("listMatches: mutual match (verified both ways)", () => {
  const MY_CALCULATOR = "6f7a8b9c-0d1e-4f2a-8b3c-4d5e6f7a8b9c";
  const ALI_NEED = "8a9b0c1d-2e3f-4a4b-9c5d-6e7f8a9b0c1d";
  const myCalculator = { id: MY_CALCULATOR, title: "Casio fx-991", ownerId: sara.userId, categoryId: MATHS, exchangeModes: ["lend"] };

  it("is mutual when one of MY active listings fits one of the owner's OPEN needs, and says which", async () => {
    myListingRows = [myCalculator];
    theirNeedRows = [{ id: ALI_NEED, title: "Calculator for the exam", ownerId: ALI, categoryId: MATHS, acceptableModes: ["lend", "swap"] }];

    const page = await listMatches(sara, query);

    expect(page.items[0]).toMatchObject({
      kind: "mutual",
      mutual: {
        theirNeed: { id: ALI_NEED, title: "Calculator for the exam" },
        yourListing: { id: MY_CALCULATOR, title: "Casio fx-991" },
        detail: "Your “Casio fx-991” fits Ali K.'s need “Calculator for the exam”",
      },
      score: 99, // a label, not extra points
    });
    // Only the listing owners on this page, only categories my listings are in, only open needs.
    expect(db.need.findMany).toHaveBeenLastCalledWith(
      expect.objectContaining({ where: { ownerId: { in: [ALI] }, status: "open", categoryId: { in: [MATHS] } } }),
    );
    expect(db.listing.findMany).toHaveBeenLastCalledWith(expect.objectContaining({ where: { ownerId: sara.userId, status: "active" } }));
  });

  it("is NOT mutual when their need is in my category but accepts none of my modes", async () => {
    myListingRows = [myCalculator];
    theirNeedRows = [{ id: ALI_NEED, title: "Calculator", ownerId: ALI, categoryId: MATHS, acceptableModes: ["give_away"] }];

    expect((await listMatches(sara, query)).items[0]).toMatchObject({ kind: "relevant", mutual: null });
  });

  it("is NOT mutual for a different person's need, and skips the needs query when I have no active listings", async () => {
    myListingRows = [myCalculator];
    theirNeedRows = [{ id: ALI_NEED, title: "Calculator", ownerId: BILAL, categoryId: MATHS, acceptableModes: ["lend"] }];
    expect((await listMatches(sara, query)).items[0]!.kind).toBe("relevant");

    myListingRows = [];
    db.need.findMany.mockClear();
    await listMatches(sara, query);
    expect(db.need.findMany).toHaveBeenCalledTimes(1); // only my own needs
  });
});

describe("dismissMatch / undoDismissMatch", () => {
  it("dismiss: my open need + an active listing -> one row per pair (upsert, so twice is harmless)", async () => {
    await dismissMatch(sara, NEED_SQL, listingId(1));

    expect(db.listing.findFirst).toHaveBeenCalledWith({ where: { id: listingId(1), status: "active" }, select: { id: true } });
    expect(db.matchDismissal.upsert).toHaveBeenCalledWith({
      where: { needId_listingId: { needId: NEED_SQL, listingId: listingId(1) } },
      create: { needId: NEED_SQL, listingId: listingId(1) },
      update: {},
    });
  });

  it("dismiss: a simultaneous duplicate (P2002) still counts as done", async () => {
    db.matchDismissal.upsert.mockRejectedValue(Object.assign(new Error("Unique"), { code: "P2002" }));
    await expect(dismissMatch(sara, NEED_SQL, listingId(1))).resolves.toBeUndefined();
  });

  it("dismiss: someone else's need 403, closed need 409, missing/archived/malformed listing 404", async () => {
    db.need.findUnique.mockResolvedValueOnce(need({ ownerId: BILAL }));
    await expect(dismissMatch(sara, NEED_SQL, listingId(1))).rejects.toMatchObject({ statusCode: 403 });

    db.need.findUnique.mockResolvedValueOnce(need({ status: "closed" }));
    await expect(dismissMatch(sara, NEED_SQL, listingId(1))).rejects.toMatchObject({ statusCode: 409, code: "NEED_CLOSED" });

    db.listing.findFirst.mockResolvedValueOnce(null);
    await expect(dismissMatch(sara, NEED_SQL, listingId(1))).rejects.toMatchObject({ statusCode: 404 });

    await expect(dismissMatch(sara, NEED_SQL, "not-an-id")).rejects.toMatchObject({ statusCode: 404 });
    expect(db.matchDismissal.upsert).not.toHaveBeenCalled();
  });

  it("undo: deletes the pair; nothing to undo is fine too", async () => {
    await undoDismissMatch(sara, NEED_SQL, listingId(1));
    expect(db.matchDismissal.deleteMany).toHaveBeenCalledWith({ where: { needId: NEED_SQL, listingId: listingId(1) } });

    db.matchDismissal.deleteMany.mockResolvedValue({ count: 0 });
    await expect(undoDismissMatch(sara, NEED_SQL, listingId(1))).resolves.toBeUndefined();
  });

  it("undo: only the need's owner (403)", async () => {
    db.need.findUnique.mockResolvedValueOnce(need({ ownerId: BILAL }));
    await expect(undoDismissMatch(sara, NEED_SQL, listingId(1))).rejects.toMatchObject({ statusCode: 403 });
    expect(db.matchDismissal.deleteMany).not.toHaveBeenCalled();
  });
});
