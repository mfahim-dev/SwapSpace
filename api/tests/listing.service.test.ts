import { beforeEach, describe, expect, it, vi } from "vitest";
import type { CreateListingInput } from "../src/schemas/listing.schema.js";
import type { SignedInUser } from "../src/lib/auth/types.js";
import {
  archiveListing,
  browseListings,
  createListing,
  escapeLike,
  getListing,
  listMyListings,
  updateListing,
} from "../src/services/listing.service.js";
import { AppError } from "../src/utils/AppError.js";

// Fake Prisma client: only the methods the service uses.
const { db } = vi.hoisted(() => ({
  db: {
    profile: { findUnique: vi.fn() },
    category: { findFirst: vi.fn() },
    listing: { create: vi.fn(), findUnique: vi.fn(), update: vi.fn(), findMany: vi.fn(), count: vi.fn() },
    exchangeRequest: { updateManyAndReturn: vi.fn() },
    exchangeEvent: { createMany: vi.fn() },
    moderationAction: { findUnique: vi.fn() },
    // $transaction has two forms: an array of queries (results in order), or a callback that
    // gets a transaction client (here: the same fake).
    $transaction: vi.fn((arg: unknown): Promise<unknown> =>
      typeof arg === "function" ? (arg as (tx: unknown) => Promise<unknown>)(db) : Promise.all(arg as Promise<unknown>[]),
    ),
  },
}));
vi.mock("../src/lib/prisma.js", () => ({ prisma: db }));
vi.mock("../src/services/notification.service.js", () => ({ notifyExchange: vi.fn() }));
import { notifyExchange } from "../src/services/notification.service.js";

const auth = { userId: "0b6f3a52-6a4e-4c8e-9d1e-2f6c1b9a7e11", email: "sara.test@cuiatd.edu.pk" };
const CATEGORY_ID = "7d1c2a9e-0f3b-4c6d-8e2a-1b3c5d7e9f02";

const skillInput: CreateListingInput = {
  type: "skill",
  categoryId: CATEGORY_ID,
  title: "SQL help for beginners",
  description: "I can explain joins, GROUP BY and subqueries with practice queries.",
  exchangeModes: ["free_help"],
  availability: ["sat_morning"],
};

// What Prisma returns from create (with the include).
function rowFor(overrides: Record<string, unknown> = {}) {
  return {
    id: "3f9a1c7e-5b2d-4e8f-9a6c-0d1e2f3a4b5c",
    ownerId: auth.userId,
    categoryId: CATEGORY_ID,
    type: "skill",
    title: skillInput.title,
    description: skillInput.description,
    exchangeModes: ["free_help"],
    condition: null,
    availability: ["sat_morning"],
    rightsDeclaredAt: null,
    status: "active",
    archivedAt: null,
    createdAt: new Date("2026-11-08T10:00:00Z"),
    updatedAt: new Date("2026-11-08T10:00:00Z"),
    owner: { id: auth.userId, displayName: "Sara K." },
    category: { id: CATEGORY_ID, slug: "databases", name: "Databases" },
    ...overrides,
  };
}

beforeEach(() => {
  db.exchangeRequest.updateManyAndReturn.mockReset().mockResolvedValue([]);
  db.exchangeEvent.createMany.mockReset().mockResolvedValue({ count: 0 });
  db.profile.findUnique.mockReset().mockResolvedValue({ displayName: "Sara K.", campusId: "3e1f6a2b-7c4d-4e8f-9a0b-1c2d3e4f5a6b" });
  db.category.findFirst.mockReset().mockResolvedValue({ id: CATEGORY_ID });
  db.listing.create.mockReset().mockResolvedValue(rowFor());
  db.listing.findUnique.mockReset().mockResolvedValue(rowFor());
  db.listing.update.mockReset().mockImplementation(async ({ data }: { data: Record<string, unknown> }) =>
    rowFor(Object.fromEntries(Object.entries(data).filter(([, value]) => value !== undefined))),
  );
});

describe("createListing", () => {
  it("creates the listing owned by the token's user, with every column set explicitly", async () => {
    await createListing(auth, skillInput);

    expect(db.listing.create).toHaveBeenCalledWith({
      data: {
        ownerId: auth.userId,
        categoryId: CATEGORY_ID,
        type: "skill",
        title: skillInput.title,
        description: skillInput.description,
        exchangeModes: ["free_help"],
        condition: null,
        availability: ["sat_morning"],
        rightsDeclaredAt: null,
      },
      include: {
        owner: { select: { id: true, displayName: true } },
        category: { select: { id: true, slug: true, name: true } },
      },
    });
  });

  it("only accepts ACTIVE categories", async () => {
    await createListing(auth, skillInput);

    expect(db.category.findFirst).toHaveBeenCalledWith({
      where: { id: CATEGORY_ID, isActive: true },
      select: { id: true },
    });
  });

  it("returns 400 on categoryId when the category is missing or hidden", async () => {
    db.category.findFirst.mockResolvedValue(null);

    const error = await createListing(auth, skillInput).catch((err: unknown) => err);

    expect(error).toBeInstanceOf(AppError);
    expect(error).toMatchObject({
      statusCode: 400,
      code: "VALIDATION_ERROR",
      details: { issues: [{ field: "categoryId", message: "Choose one of the available categories" }] },
    });
    expect(db.listing.create).not.toHaveBeenCalled();
  });

  it("returns 409 PROFILE_INCOMPLETE without a campus", async () => {
    db.profile.findUnique.mockResolvedValue({ displayName: "Sara K.", campusId: null });

    await expect(createListing(auth, skillInput)).rejects.toMatchObject({
      statusCode: 409,
      code: "PROFILE_INCOMPLETE",
      details: { missing: ["campusId"] },
    });
    expect(db.listing.create).not.toHaveBeenCalled();
  });

  it("returns 409 PROFILE_INCOMPLETE when the owner has no display name yet", async () => {
    db.profile.findUnique.mockResolvedValue({ displayName: null, campusId: "3e1f6a2b-7c4d-4e8f-9a0b-1c2d3e4f5a6b" });

    await expect(createListing(auth, skillInput)).rejects.toMatchObject({
      statusCode: 409,
      code: "PROFILE_INCOMPLETE",
    });
    expect(db.listing.create).not.toHaveBeenCalled();
  });

  it("records WHEN digital rights were declared", async () => {
    vi.useFakeTimers({ now: new Date("2026-11-08T12:00:00Z") });
    db.listing.create.mockResolvedValue(
      rowFor({ type: "digital_resource", rightsDeclaredAt: new Date("2026-11-08T12:00:00Z") }),
    );

    const view = await createListing(auth, {
      ...skillInput,
      type: "digital_resource",
      exchangeModes: ["give_away"],
      rightsDeclaration: true,
    });

    expect(db.listing.create.mock.calls[0]![0].data.rightsDeclaredAt).toEqual(new Date("2026-11-08T12:00:00Z"));
    expect(view.rightsDeclared).toBe(true);
    vi.useRealTimers();
  });

  it("returns the public view: owner name only, ISO dates, no internal columns", async () => {
    const view = await createListing(auth, skillInput);

    expect(view).toEqual({
      id: "3f9a1c7e-5b2d-4e8f-9a6c-0d1e2f3a4b5c",
      type: "skill",
      title: skillInput.title,
      description: skillInput.description,
      category: { id: CATEGORY_ID, slug: "databases", name: "Databases" },
      exchangeModes: ["free_help"],
      condition: null,
      availability: ["sat_morning"],
      rightsDeclared: false,
      status: "active",
      archivedAt: null,
      owner: { id: auth.userId, displayName: "Sara K." },
      viewerCan: { edit: true, archive: true, report: false, appeal: false },
      createdAt: "2026-11-08T10:00:00.000Z",
      updatedAt: "2026-11-08T10:00:00.000Z",
    });
    // Internal columns stay internal (archivedAt IS shown: the owner sees when they archived).
    expect(view).not.toHaveProperty("ownerId");
    expect(view).not.toHaveProperty("categoryId");
    expect(view).not.toHaveProperty("rightsDeclaredAt");
  });
});

// Viewers for the read/edit/archive rules (all fictional).
const sara: SignedInUser = { ...auth, role: "member" }; // the owner
const bilal: SignedInUser = { userId: "5c2e8f1a-3b4d-4a6e-8f9a-1b2c3d4e5f60", email: "bilal.test@cuiatd.edu.pk", role: "member" };
const moderator: SignedInUser = { userId: "9d8c7b6a-5f4e-4d3c-8b2a-0f1e2d3c4b5a", email: "mod.test@cuiatd.edu.pk", role: "moderator" };
const LISTING_ID = "3f9a1c7e-5b2d-4e8f-9a6c-0d1e2f3a4b5c";
const archivedRow = () => rowFor({ status: "archived", archivedAt: new Date("2026-11-09T09:00:00Z") });

describe("getListing: owner card", () => {
  it("adds how many active listings the owner has (only on the listing page)", async () => {
    db.listing.count.mockResolvedValueOnce(2);
    const view = await getListing(bilal, LISTING_ID);
    expect(db.listing.count).toHaveBeenCalledWith({ where: { ownerId: sara.userId, status: "active" } });
    expect(view.owner).toMatchObject({ displayName: expect.any(String), activeListings: 2 });
  });
});

describe("getListing (who can see what)", () => {
  it("shows an active listing to any signed-in student, without edit rights", async () => {
    const view = await getListing(bilal, LISTING_ID);

    expect(view.id).toBe(LISTING_ID);
    expect(view.viewerCan).toEqual({ edit: false, archive: false, report: true, appeal: false });
  });

  it("gives the owner edit and archive rights on an active listing", async () => {
    expect((await getListing(sara, LISTING_ID)).viewerCan).toEqual({ edit: true, archive: true, report: false, appeal: false });
  });

  it("hides an archived listing from other students (404, not 403)", async () => {
    db.listing.findUnique.mockResolvedValue(archivedRow());

    await expect(getListing(bilal, LISTING_ID)).rejects.toMatchObject({ statusCode: 404, code: "NOT_FOUND" });
  });

  it("still shows an archived listing to its owner (no edit rights) and to moderators", async () => {
    db.listing.findUnique.mockResolvedValue(archivedRow());

    const ownerView = await getListing(sara, LISTING_ID);
    expect(ownerView.status).toBe("archived");
    expect(ownerView.archivedAt).toBe("2026-11-09T09:00:00.000Z");
    expect(ownerView.viewerCan).toEqual({ edit: false, archive: false, report: false, appeal: false });
    expect((await getListing(moderator, LISTING_ID)).status).toBe("archived");
  });

  it("tells the owner (and staff) a moderator hid it, with the reason's label but never the note", async () => {
    const hiddenRow = () => ({ ...archivedRow(), hiddenByActionId: "ffffffff-0000-4000-8000-000000000001" });
    db.listing.findUnique.mockResolvedValue(hiddenRow());
    db.moderationAction.findUnique.mockResolvedValue({
      action: "hide_listing",
      reason: "pirated",
      createdAt: new Date("2026-11-09T09:00:00Z"),
      appealAgainst: null,
    });

    const ownerView = await getListing(sara, LISTING_ID);
    expect(ownerView.moderation).toEqual({
      actionId: "ffffffff-0000-4000-8000-000000000001",
      hiddenReasonLabel: "Pirated or copyrighted material",
      hiddenAt: "2026-11-09T09:00:00.000Z",
      appealableUntil: "2026-11-23T09:00:00.000Z", // 14 days later
      appeal: null,
    });
    expect(db.moderationAction.findUnique.mock.calls[0]![0].select).not.toHaveProperty("note");
    expect((await getListing(moderator, LISTING_ID)).moderation?.hiddenReasonLabel).toBe("Pirated or copyrighted material");
  });

  it("lets only the owner appeal a hide, once, within 14 days", async () => {
    vi.useFakeTimers();
    try {
      vi.setSystemTime(new Date("2026-11-12T09:00:00Z"));
      db.listing.findUnique.mockResolvedValue({ ...archivedRow(), hiddenByActionId: "ffffffff-0000-4000-8000-000000000001" });
      const hide = { action: "hide_listing", reason: "pirated", createdAt: new Date("2026-11-09T09:00:00Z") };
      db.moderationAction.findUnique.mockResolvedValue({ ...hide, appealAgainst: null });
      expect((await getListing(sara, LISTING_ID)).viewerCan.appeal).toBe(true);
      expect((await getListing(moderator, LISTING_ID)).viewerCan.appeal).toBe(false); // staff don't appeal

      // Already appealed: the button goes away and the notice carries the appeal.
      db.moderationAction.findUnique.mockResolvedValue({
        ...hide,
        appealAgainst: {
          status: "upheld",
          message: "It was my own work",
          createdAt: new Date("2026-11-10T09:00:00Z"),
          decidedAt: new Date("2026-11-11T09:00:00Z"),
          decidedBy: { action: "uphold_appeal", reason: "rule_broken" },
        },
      });
      const upheld = await getListing(sara, LISTING_ID);
      expect(upheld.viewerCan.appeal).toBe(false);
      expect(upheld.moderation?.appeal).toMatchObject({ status: "upheld", decidedReasonLabel: "The rule was broken" });

      // Too late: 15 days after the hide.
      db.moderationAction.findUnique.mockResolvedValue({ ...hide, appealAgainst: null });
      vi.setSystemTime(new Date("2026-11-24T09:00:00Z"));
      expect((await getListing(sara, LISTING_ID)).viewerCan.appeal).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });

  it("has no moderation notice on a listing nobody hid (and doesn't look one up)", async () => {
    const view = await getListing(sara, LISTING_ID);
    expect(view.moderation).toBeNull();
    expect(db.moderationAction.findUnique).not.toHaveBeenCalled();
  });

  it("returns 404 for a missing listing", async () => {
    db.listing.findUnique.mockResolvedValue(null);

    await expect(getListing(sara, LISTING_ID)).rejects.toMatchObject({ statusCode: 404 });
  });

  it("returns 404 for a malformed id without asking the database", async () => {
    await expect(getListing(sara, "1 OR 1=1")).rejects.toMatchObject({ statusCode: 404 });
    expect(db.listing.findUnique).not.toHaveBeenCalled();
  });
});

describe("updateListing", () => {
  it("updates only the sent fields, only on the owner's still-active listing", async () => {
    await updateListing(sara, LISTING_ID, { title: "SQL and joins help" });

    expect(db.listing.update).toHaveBeenCalledWith({
      where: { id: LISTING_ID, ownerId: sara.userId, status: "active" },
      data: {
        categoryId: undefined,
        title: "SQL and joins help",
        description: undefined,
        exchangeModes: undefined,
        condition: undefined,
        availability: undefined,
      },
      include: expect.any(Object),
    });
  });

  it("returns 403 to another student, and changes nothing", async () => {
    await expect(updateListing(bilal, LISTING_ID, { title: "Hijacked title" })).rejects.toMatchObject({
      statusCode: 403,
      code: "FORBIDDEN",
    });
    expect(db.listing.update).not.toHaveBeenCalled();
  });

  it("returns 403 to a moderator for now (moderator edits + audit log come in M6)", async () => {
    await expect(updateListing(moderator, LISTING_ID, { title: "Moderated title" })).rejects.toMatchObject({
      statusCode: 403,
    });
  });

  it("returns 409 LISTING_ARCHIVED when the owner edits an archived listing", async () => {
    db.listing.findUnique.mockResolvedValue(archivedRow());

    await expect(updateListing(sara, LISTING_ID, { title: "Too late now" })).rejects.toMatchObject({
      statusCode: 409,
      code: "LISTING_ARCHIVED",
    });
  });

  it("returns 404 (not 403) to another student for an archived listing", async () => {
    db.listing.findUnique.mockResolvedValue(archivedRow());

    await expect(updateListing(bilal, LISTING_ID, { title: "Probing" })).rejects.toMatchObject({ statusCode: 404 });
  });

  it("checks the rules on the MERGED listing: a skill can't be switched to lend", async () => {
    await expect(updateListing(sara, LISTING_ID, { exchangeModes: ["lend"] })).rejects.toMatchObject({
      statusCode: 400,
      details: {
        issues: [{ field: "exchangeModes", message: "Skill or help can be offered as: Skill exchange, Free help" }],
      },
    });
    expect(db.listing.update).not.toHaveBeenCalled();
  });

  it("won't let a physical item's condition be cleared", async () => {
    db.listing.findUnique.mockResolvedValue(rowFor({ type: "physical_resource", exchangeModes: ["lend"], condition: "good" }));

    await expect(updateListing(sara, LISTING_ID, { condition: null })).rejects.toMatchObject({
      details: { issues: [{ field: "condition", message: "Choose the item's condition" }] },
    });
  });

  it("lets a physical item's condition change", async () => {
    db.listing.findUnique.mockResolvedValue(rowFor({ type: "physical_resource", exchangeModes: ["lend"], condition: "good" }));

    const view = await updateListing(sara, LISTING_ID, { condition: "fair" });

    expect(view.condition).toBe("fair");
  });

  it("requires a NEW category to be active", async () => {
    db.category.findFirst.mockResolvedValue(null);

    await expect(
      updateListing(sara, LISTING_ID, { categoryId: "1a2b3c4d-5e6f-4a1b-8c2d-3e4f5a6b7c8d" }),
    ).rejects.toMatchObject({ statusCode: 400, details: { issues: [{ field: "categoryId" }] } });
  });

  it("doesn't re-check the category when it isn't changing (even if it was hidden since)", async () => {
    await updateListing(sara, LISTING_ID, { categoryId: CATEGORY_ID, title: "Same category" });

    expect(db.category.findFirst).not.toHaveBeenCalled();
  });

  it("returns 409 if the listing was archived between the check and the update (race)", async () => {
    db.listing.update.mockRejectedValue(Object.assign(new Error("Record not found"), { code: "P2025" }));

    await expect(updateListing(sara, LISTING_ID, { title: "Other tab won" })).rejects.toMatchObject({
      statusCode: 409,
      code: "LISTING_ARCHIVED",
    });
  });
});

describe("archiveListing", () => {
  it("archives the owner's active listing and records when", async () => {
    vi.useFakeTimers({ now: new Date("2026-11-09T09:00:00Z") });

    const view = await archiveListing(sara, LISTING_ID);

    expect(db.listing.update).toHaveBeenCalledWith({
      where: { id: LISTING_ID, ownerId: sara.userId, status: "active" },
      data: { status: "archived", archivedAt: new Date("2026-11-09T09:00:00Z") },
      include: expect.any(Object),
    });
    expect(view).toMatchObject({
      status: "archived",
      archivedAt: "2026-11-09T09:00:00.000Z",
      viewerCan: { edit: false, archive: false },
    });
    vi.useRealTimers();
  });

  it("cancels the listing's pending exchange requests in the same transaction, each with an event", async () => {
    vi.useFakeTimers({ now: new Date("2026-11-09T09:00:00Z") });
    db.exchangeRequest.updateManyAndReturn.mockResolvedValueOnce([{ id: "req-1" }, { id: "req-2" }]);

    await archiveListing(sara, LISTING_ID);

    expect(db.exchangeRequest.updateManyAndReturn).toHaveBeenCalledWith({
      where: { listingId: LISTING_ID, status: "pending" }, // accepted/in-progress carry on
      data: { status: "cancelled", endedAt: new Date("2026-11-09T09:00:00Z") },
      select: { id: true },
    });
    expect(db.exchangeEvent.createMany.mock.calls[0]![0].data).toEqual(
      ["req-1", "req-2"].map((exchangeId) => ({
        exchangeId,
        actorId: sara.userId,
        type: "listing_archived",
        fromStatus: "pending",
        toStatus: "cancelled",
      })),
    );
    // Each requester's email is asked for once, after the transaction committed.
    expect(vi.mocked(notifyExchange)).toHaveBeenCalledWith(
      ["req-1", "req-2"].map((exchangeId) => ({ exchangeId, type: "listing_archived", actorId: sara.userId, reason: null })),
    );
    vi.useRealTimers();
  });

  it("writes no events when nothing was pending", async () => {
    await archiveListing(sara, LISTING_ID);
    expect(db.exchangeEvent.createMany).not.toHaveBeenCalled();
  });

  it("returns 403 to another student and to a moderator (for now)", async () => {
    await expect(archiveListing(bilal, LISTING_ID)).rejects.toMatchObject({ statusCode: 403 });
    await expect(archiveListing(moderator, LISTING_ID)).rejects.toMatchObject({ statusCode: 403 });
    expect(db.listing.update).not.toHaveBeenCalled();
  });

  it("returns 409 when it's already archived", async () => {
    db.listing.findUnique.mockResolvedValue(archivedRow());

    await expect(archiveListing(sara, LISTING_ID)).rejects.toMatchObject({ statusCode: 409, code: "LISTING_ARCHIVED" });
  });

  it("returns 409 when two archive clicks race and the other one won", async () => {
    db.listing.update.mockRejectedValue(Object.assign(new Error("Record not found"), { code: "P2025" }));

    await expect(archiveListing(sara, LISTING_ID)).rejects.toMatchObject({ statusCode: 409 });
  });

  it("doesn't hide unexpected database errors as 409", async () => {
    db.listing.update.mockRejectedValue(new Error("connection lost"));

    await expect(archiveListing(sara, LISTING_ID)).rejects.toThrow("connection lost");
  });
});

describe("listMyListings", () => {
  it("asks only for the caller's listings, newest first with a stable tie-breaker, one page", async () => {
    db.listing.findMany.mockResolvedValue([rowFor()]);
    db.listing.count.mockResolvedValue(41);

    const page = await listMyListings(sara, { page: 3, limit: 20 });

    expect(db.listing.findMany).toHaveBeenCalledWith({
      where: { ownerId: sara.userId },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      skip: 40,
      take: 20,
      include: expect.any(Object),
    });
    expect(db.listing.count).toHaveBeenCalledWith({ where: { ownerId: sara.userId } });
    expect(page).toMatchObject({ page: 3, limit: 20, total: 41, totalPages: 3 });
    expect(page.items[0]!.viewerCan).toEqual({ edit: true, archive: true, report: false, appeal: false });
  });

  it("filters by status when asked", async () => {
    db.listing.findMany.mockResolvedValue([]);
    db.listing.count.mockResolvedValue(0);

    const page = await listMyListings(sara, { status: "archived", page: 1, limit: 20 });

    expect(db.listing.findMany.mock.calls[0]![0].where).toEqual({ ownerId: sara.userId, status: "archived" });
    expect(page).toEqual({ items: [], page: 1, limit: 20, total: 0, totalPages: 1 });
  });
});

describe("escapeLike", () => {
  it("makes LIKE wildcards match literally (Prisma doesn't escape them)", () => {
    expect(escapeLike("100%")).toBe("100\\%");
    expect(escapeLike("c_programming")).toBe("c\\_programming");
    expect(escapeLike("a\\b")).toBe("a\\\\b");
    expect(escapeLike("sql")).toBe("sql");
  });
});

describe("browseListings", () => {
  const defaults = { sort: "newest" as const, page: 1, limit: 20 };

  it("sorts A to Z by title (then id, stable across pages)", async () => {
    await browseListings(sara, { ...defaults, sort: "title" });
    expect(db.listing.findMany.mock.calls[0]![0].orderBy).toEqual([{ title: "asc" }, { id: "asc" }]);
  });

  beforeEach(() => {
    db.listing.findMany.mockReset().mockResolvedValue([rowFor()]);
    db.listing.count.mockReset().mockResolvedValue(1);
  });

  it("without filters: only active listings of active owners, newest first", async () => {
    const page = await browseListings(bilal, defaults);

    expect(db.listing.findMany).toHaveBeenCalledWith({
      where: { status: "active", owner: { accountStatus: "active", deletionDueAt: null }, AND: [] },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      skip: 0,
      take: 20,
      include: expect.any(Object),
    });
    expect(page.total).toBe(1);
    // Bilal isn't the owner, so no edit rights in the results.
    expect(page.items[0]!.viewerCan).toEqual({ edit: false, archive: false, report: true, appeal: false });
  });

  it("every search word must appear in the title or description", async () => {
    await browseListings(bilal, { ...defaults, q: "sql 100%" });

    expect(db.listing.findMany.mock.calls[0]![0].where.AND).toEqual([
      { OR: [{ title: { contains: "sql", mode: "insensitive" } }, { description: { contains: "sql", mode: "insensitive" } }] },
      {
        OR: [
          { title: { contains: "100\\%", mode: "insensitive" } },
          { description: { contains: "100\\%", mode: "insensitive" } },
        ],
      },
    ]);
  });

  it("combines filters: category (by slug), type, modes and times (any of)", async () => {
    await browseListings(bilal, {
      ...defaults,
      category: "databases",
      type: ["skill"],
      mode: ["free_help"],
      availability: ["tue_morning", "tue_afternoon"],
      sort: "oldest",
      page: 2,
    });

    expect(db.category.findFirst).toHaveBeenCalledWith({ where: { slug: "databases", isActive: true }, select: { id: true } });
    const call = db.listing.findMany.mock.calls[0]![0];
    expect(call.where).toMatchObject({
      categoryId: CATEGORY_ID,
      type: { in: ["skill"] },
      exchangeModes: { hasSome: ["free_help"] },
      availability: { hasSome: ["tue_morning", "tue_afternoon"] },
    });
    expect(call.orderBy).toEqual([{ createdAt: "asc" }, { id: "asc" }]);
    expect(call.skip).toBe(20);
    expect(db.listing.count).toHaveBeenCalledWith({ where: call.where }); // total uses the same filters
  });

  it("returns 400 on category for an unknown or hidden category", async () => {
    db.category.findFirst.mockResolvedValue(null);

    await expect(browseListings(bilal, { ...defaults, category: "astrology" })).rejects.toMatchObject({
      statusCode: 400,
      details: { issues: [{ field: "category", message: "Unknown category" }] },
    });
    expect(db.listing.findMany).not.toHaveBeenCalled();
  });

  it("uses at most 6 search words", async () => {
    await browseListings(bilal, { ...defaults, q: "a b c d e f g h" });

    expect(db.listing.findMany.mock.calls[0]![0].where.AND).toHaveLength(6);
  });
});
