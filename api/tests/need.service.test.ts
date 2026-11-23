import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SignedInUser } from "../src/lib/auth/types.js";
import { browseNeeds, closeNeed, createNeed, getNeed, listMyNeeds, updateNeed } from "../src/services/need.service.js";

const { db } = vi.hoisted(() => ({
  db: {
    profile: { findUnique: vi.fn() },
    category: { findFirst: vi.fn() },
    need: { create: vi.fn(), findUnique: vi.fn(), update: vi.fn(), findMany: vi.fn(), count: vi.fn() },
    $transaction: vi.fn((queries: Promise<unknown>[]) => Promise.all(queries)),
  },
}));
vi.mock("../src/lib/prisma.js", () => ({ prisma: db }));

const sara: SignedInUser = { userId: "0b6f3a52-6a4e-4c8e-9d1e-2f6c1b9a7e11", email: "sara.test@cuiatd.edu.pk", role: "member" };
const bilal: SignedInUser = { userId: "5c2e8f1a-3b4d-4a6e-8f9a-1b2c3d4e5f60", email: "bilal.test@cuiatd.edu.pk", role: "member" };
const moderator: SignedInUser = { userId: "9d8c7b6a-5f4e-4d3c-8b2a-0f1e2d3c4b5a", email: "mod.test@cuiatd.edu.pk", role: "moderator" };
const CATEGORY_ID = "7d1c2a9e-0f3b-4c6d-8e2a-1b3c5d7e9f02";
const NEED_ID = "4a5b6c7d-8e9f-4a0b-9c1d-2e3f4a5b6c7d";

function rowFor(overrides: Record<string, unknown> = {}) {
  return {
    id: NEED_ID,
    ownerId: sara.userId,
    categoryId: CATEGORY_ID,
    title: "Need help with SQL joins",
    description: "Quiz on Thursday; I keep mixing up LEFT and INNER joins.",
    desiredTypes: ["skill"],
    acceptableModes: ["free_help"],
    availability: [],
    status: "open",
    closedAt: null,
    createdAt: new Date("2026-11-08T10:00:00Z"),
    updatedAt: new Date("2026-11-08T10:00:00Z"),
    owner: { id: sara.userId, displayName: "Sara K." },
    category: { id: CATEGORY_ID, slug: "databases", name: "Databases" },
    ...overrides,
  };
}
const closedRow = () => rowFor({ status: "closed", closedAt: new Date("2026-11-09T09:00:00Z") });
const input = {
  categoryId: CATEGORY_ID,
  title: "Need help with SQL joins",
  description: "Quiz on Thursday; I keep mixing up LEFT and INNER joins.",
  desiredTypes: ["skill" as const],
  acceptableModes: ["free_help" as const],
  availability: [],
};

beforeEach(() => {
  db.profile.findUnique.mockReset().mockResolvedValue({ displayName: "Sara K.", campusId: "3e1f6a2b-7c4d-4e8f-9a0b-1c2d3e4f5a6b" });
  db.category.findFirst.mockReset().mockResolvedValue({ id: CATEGORY_ID });
  db.need.create.mockReset().mockResolvedValue(rowFor());
  db.need.findUnique.mockReset().mockResolvedValue(rowFor());
  db.need.update.mockReset().mockImplementation(async ({ data }: { data: Record<string, unknown> }) =>
    rowFor(Object.fromEntries(Object.entries(data).filter(([, v]) => v !== undefined))),
  );
  db.need.findMany.mockReset().mockResolvedValue([rowFor()]);
  db.need.count.mockReset().mockResolvedValue(1);
});

describe("createNeed", () => {
  it("creates it for the token's user with every column named", async () => {
    const view = await createNeed(sara, input);

    expect(db.need.create).toHaveBeenCalledWith({
      data: { ownerId: sara.userId, ...input },
      include: expect.any(Object),
    });
    expect(view).toMatchObject({ status: "open", viewerCan: { edit: true, close: true }, closedAt: null });
    expect(view).not.toHaveProperty("ownerId");
  });

  it("requires a display name (409) and an active category (400)", async () => {
    db.profile.findUnique.mockResolvedValueOnce({ displayName: null, campusId: "3e1f6a2b-7c4d-4e8f-9a0b-1c2d3e4f5a6b" });
    await expect(createNeed(sara, input)).rejects.toMatchObject({ statusCode: 409, code: "PROFILE_INCOMPLETE" });

    db.category.findFirst.mockResolvedValueOnce(null);
    await expect(createNeed(sara, input)).rejects.toMatchObject({ statusCode: 400, details: { issues: [{ field: "categoryId" }] } });
    expect(db.need.create).not.toHaveBeenCalled();
  });
});

describe("getNeed (who can see what)", () => {
  it("shows an open need to anyone signed in, without edit rights", async () => {
    expect((await getNeed(bilal, NEED_ID)).viewerCan).toEqual({ edit: false, close: false, report: true, appeal: false });
  });

  it("hides a closed need from others (404) but not from its owner or moderators", async () => {
    db.need.findUnique.mockResolvedValue(closedRow());

    await expect(getNeed(bilal, NEED_ID)).rejects.toMatchObject({ statusCode: 404 });
    expect((await getNeed(sara, NEED_ID)).status).toBe("closed");
    expect((await getNeed(moderator, NEED_ID)).status).toBe("closed");
  });

  it("returns 404 for a malformed id without asking the database", async () => {
    await expect(getNeed(sara, "nope")).rejects.toMatchObject({ statusCode: 404 });
    expect(db.need.findUnique).not.toHaveBeenCalled();
  });
});

describe("updateNeed / closeNeed", () => {
  it("updates only sent fields on the owner's still-open need", async () => {
    await updateNeed(sara, NEED_ID, { title: "Need help with SQL subqueries" });

    expect(db.need.update.mock.calls[0]![0].where).toEqual({ id: NEED_ID, ownerId: sara.userId, status: "open" });
    expect(db.need.update.mock.calls[0]![0].data.title).toBe("Need help with SQL subqueries");
  });

  it("checks the type/mode rule on the merged need", async () => {
    await expect(updateNeed(sara, NEED_ID, { acceptableModes: ["lend"] })).rejects.toMatchObject({
      statusCode: 400,
      details: { issues: [{ field: "acceptableModes" }] },
    });
    // Changing the types to match makes the same modes valid:
    await expect(updateNeed(sara, NEED_ID, { desiredTypes: ["physical_resource"], acceptableModes: ["lend"] })).resolves.toBeDefined();
  });

  it("403 for another student, 409 when closed, 409 when a race was lost", async () => {
    await expect(updateNeed(bilal, NEED_ID, { title: "Hijacked title" })).rejects.toMatchObject({ statusCode: 403 });

    db.need.findUnique.mockResolvedValueOnce(closedRow());
    await expect(closeNeed(sara, NEED_ID)).rejects.toMatchObject({ statusCode: 409, code: "NEED_CLOSED" });

    db.need.update.mockRejectedValueOnce(Object.assign(new Error("not found"), { code: "P2025" }));
    await expect(closeNeed(sara, NEED_ID)).rejects.toMatchObject({ statusCode: 409 });
  });

  it("closes the owner's need and records when", async () => {
    vi.useFakeTimers({ now: new Date("2026-11-09T09:00:00Z") });

    const view = await closeNeed(sara, NEED_ID);

    expect(db.need.update.mock.calls[0]![0].data).toEqual({ status: "closed", closedAt: new Date("2026-11-09T09:00:00Z") });
    expect(view).toMatchObject({ status: "closed", closedAt: "2026-11-09T09:00:00.000Z", viewerCan: { edit: false, close: false } });
    vi.useRealTimers();
  });
});

describe("listMyNeeds / browseNeeds", () => {
  it("lists only the caller's needs, optionally by status", async () => {
    await listMyNeeds(sara, { status: "closed", page: 2, limit: 20 });

    expect(db.need.findMany.mock.calls[0]![0]).toMatchObject({
      where: { ownerId: sara.userId, status: "closed" },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      skip: 20,
    });
  });

  it("browses open needs of active students with the same filters as listings", async () => {
    await browseNeeds(bilal, {
      q: "sql",
      category: "databases",
      type: ["skill"],
      mode: ["free_help"],
      availability: ["tue_morning"],
      sort: "newest",
      page: 1,
      limit: 20,
    });

    const where = db.need.findMany.mock.calls[0]![0].where;
    expect(where).toMatchObject({
      status: "open",
      owner: { accountStatus: "active", deletionDueAt: null },
      categoryId: CATEGORY_ID,
      desiredTypes: { hasSome: ["skill"] },
      acceptableModes: { hasSome: ["free_help"] },
      availability: { hasSome: ["tue_morning"] },
    });
    expect(where.AND).toHaveLength(1);
  });

  it("400 for an unknown category", async () => {
    db.category.findFirst.mockResolvedValue(null);

    await expect(browseNeeds(bilal, { category: "astrology", sort: "newest", page: 1, limit: 20 })).rejects.toMatchObject({
      statusCode: 400,
      details: { issues: [{ field: "category", message: "Unknown category" }] },
    });
  });
});
