import { beforeEach, describe, expect, it, vi } from "vitest";
import { listActiveCategories } from "../src/services/category.service.js";

// Fake Prisma client: only the method the service uses.
const { categoryTable } = vi.hoisted(() => ({ categoryTable: { findMany: vi.fn() } }));
vi.mock("../src/lib/prisma.js", () => ({ prisma: { category: categoryTable } }));

const row = {
  id: "7d1c2a9e-0f3b-4c6d-8e2a-1b3c5d7e9f02",
  slug: "databases",
  name: "Databases",
  description: "SQL, database design, DBMS courses",
  isActive: true,
  sortOrder: 20,
  createdAt: new Date("2026-11-08T10:00:00Z"),
  updatedAt: new Date("2026-11-08T10:00:00Z"),
};

beforeEach(() => {
  categoryTable.findMany.mockReset();
});

describe("listActiveCategories", () => {
  it("asks only for active categories, in display order (sortOrder, then name)", async () => {
    categoryTable.findMany.mockResolvedValue([]);

    await listActiveCategories();

    expect(categoryTable.findMany).toHaveBeenCalledWith({
      where: { isActive: true },
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    });
  });

  it("returns only the public fields (no isActive, sortOrder or timestamps)", async () => {
    categoryTable.findMany.mockResolvedValue([row]);

    const result = await listActiveCategories();

    expect(result).toEqual([
      {
        id: row.id,
        slug: "databases",
        name: "Databases",
        description: "SQL, database design, DBMS courses",
      },
    ]);
  });
});
