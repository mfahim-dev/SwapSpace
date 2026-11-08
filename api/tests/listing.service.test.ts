import { beforeEach, describe, expect, it, vi } from "vitest";
import type { CreateListingInput } from "../src/schemas/listing.schema.js";
import { createListing } from "../src/services/listing.service.js";
import { AppError } from "../src/utils/AppError.js";

// Fake Prisma client: only the methods the service uses.
const { db } = vi.hoisted(() => ({
  db: {
    profile: { findUnique: vi.fn() },
    category: { findFirst: vi.fn() },
    listing: { create: vi.fn() },
  },
}));
vi.mock("../src/lib/prisma.js", () => ({ prisma: db }));

const auth = { userId: "0b6f3a52-6a4e-4c8e-9d1e-2f6c1b9a7e11", email: "sara.test@cuiatd.edu.pk" };
const CATEGORY_ID = "7d1c2a9e-0f3b-4c6d-8e2a-1b3c5d7e9f02";

const skillInput: CreateListingInput = {
  type: "skill",
  categoryId: CATEGORY_ID,
  title: "SQL help for beginners",
  description: "I can explain joins, GROUP BY and subqueries with practice queries.",
  exchangeModes: ["free_help"],
  availability: ["weekends"],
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
    availability: ["weekends"],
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
  db.profile.findUnique.mockReset().mockResolvedValue({ displayName: "Sara K." });
  db.category.findFirst.mockReset().mockResolvedValue({ id: CATEGORY_ID });
  db.listing.create.mockReset().mockResolvedValue(rowFor());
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
        availability: ["weekends"],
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

  it("returns 409 PROFILE_INCOMPLETE when the owner has no display name yet", async () => {
    db.profile.findUnique.mockResolvedValue({ displayName: null });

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
      availability: ["weekends"],
      rightsDeclared: false,
      status: "active",
      owner: { id: auth.userId, displayName: "Sara K." },
      createdAt: "2026-11-08T10:00:00.000Z",
      updatedAt: "2026-11-08T10:00:00.000Z",
    });
    expect(view).not.toHaveProperty("ownerId");
    expect(view).not.toHaveProperty("archivedAt");
  });
});
