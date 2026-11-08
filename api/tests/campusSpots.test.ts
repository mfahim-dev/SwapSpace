import request from "supertest";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { addSpot, listActiveSpots, setSpotActive, spotInputSchema } from "../src/services/campusSpot.service.js";
import { createTestAuth } from "./helpers/testAuth.js";

const { db } = vi.hoisted(() => ({
  db: { campusSpot: { findMany: vi.fn(), findFirst: vi.fn(), create: vi.fn(), update: vi.fn() } },
}));
vi.mock("../src/lib/prisma.js", () => ({ prisma: db }));

// Fictional examples only; the real list is added by an admin.
const spot = { id: "2b3c4d5e-6f70-4812-9a3b-4c5d6e7f8091", name: "Example spot A", description: null, isActive: true, sortOrder: 1 };

let auth: Awaited<ReturnType<typeof createTestAuth>>;
beforeAll(async () => {
  auth = await createTestAuth();
});
beforeEach(() => {
  db.campusSpot.findMany.mockReset().mockResolvedValue([spot]);
  db.campusSpot.findFirst.mockReset().mockResolvedValue(null);
  db.campusSpot.create.mockReset().mockImplementation(async ({ data }) => ({ ...spot, ...data }));
  db.campusSpot.update.mockReset().mockImplementation(async ({ data }) => ({ ...spot, ...data }));
});

describe("GET /api/v1/campus-spots", () => {
  it("returns active spots as { items }, public fields only, for signed-in students", async () => {
    const res = await request(auth.app).get("/api/v1/campus-spots").set("Authorization", await auth.bearer());

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ items: [{ id: spot.id, name: spot.name, description: null }] });
    expect(res.headers["cache-control"]).toBe("private, max-age=300");
    expect(db.campusSpot.findMany).toHaveBeenCalledWith({
      where: { isActive: true },
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    });
  });

  it("an empty list is fine (none seeded yet)", async () => {
    db.campusSpot.findMany.mockResolvedValue([]);
    expect(await listActiveSpots()).toEqual([]);
  });
});

describe("managing spots (admin script)", () => {
  it("tidies input and refuses a duplicate name in any letter case", async () => {
    const input = spotInputSchema.parse({ name: "  Example   spot B ", description: "" });
    expect(input).toEqual({ name: "Example spot B", description: null, sortOrder: 0 });
    await addSpot(input);
    expect(db.campusSpot.findFirst).toHaveBeenCalledWith({ where: { name: { equals: "Example spot B", mode: "insensitive" } } });

    db.campusSpot.findFirst.mockResolvedValue(spot);
    await expect(addSpot({ ...input, name: "example SPOT a" })).rejects.toMatchObject({ statusCode: 409, code: "SPOT_EXISTS" });
  });

  it("hides and shows by name; unknown names are 404", async () => {
    db.campusSpot.findFirst.mockResolvedValue(spot);
    expect((await setSpotActive("Example spot A", false)).isActive).toBe(false);

    db.campusSpot.findFirst.mockResolvedValue(null);
    await expect(setSpotActive("Nowhere", true)).rejects.toMatchObject({ statusCode: 404 });
  });
});
