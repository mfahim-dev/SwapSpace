import request from "supertest";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { listActiveCategories, type PublicCategory } from "../src/services/category.service.js";
import { AppError } from "../src/utils/AppError.js";
import { createTestAuth } from "./helpers/testAuth.js";

// Route-level tests: the database part is faked, routing/headers/error format are real.
vi.mock("../src/services/category.service.js", () => ({ listActiveCategories: vi.fn() }));
const listActiveCategoriesMock = vi.mocked(listActiveCategories);

let app: Awaited<ReturnType<typeof createTestAuth>>["app"];
let bearer: Awaited<ReturnType<typeof createTestAuth>>["bearer"];

beforeAll(async () => {
  ({ app, bearer } = await createTestAuth());
});

beforeEach(() => {
  listActiveCategoriesMock.mockReset();
});

const categories: PublicCategory[] = [
  { id: "7d1c2a9e-0f3b-4c6d-8e2a-1b3c5d7e9f01", slug: "programming", name: "Programming & Software", description: "Coding help" },
  { id: "7d1c2a9e-0f3b-4c6d-8e2a-1b3c5d7e9f02", slug: "databases", name: "Databases", description: null },
];

describe("GET /api/v1/categories", () => {
  it("is public: returns 200 with { items } and no Authorization header", async () => {
    listActiveCategoriesMock.mockResolvedValue(categories);

    const res = await request(app).get("/api/v1/categories");

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ items: categories });
  });

  it("keeps the order the service returns (display order)", async () => {
    listActiveCategoriesMock.mockResolvedValue(categories);

    const res = await request(app).get("/api/v1/categories");

    expect(res.body.items.map((c: PublicCategory) => c.slug)).toEqual(["programming", "databases"]);
  });

  it("lets browsers cache the response for 5 minutes", async () => {
    listActiveCategoriesMock.mockResolvedValue(categories);

    const res = await request(app).get("/api/v1/categories");

    expect(res.headers["cache-control"]).toBe("public, max-age=300");
  });

  it("also works for a signed-in user (the token is simply not needed)", async () => {
    listActiveCategoriesMock.mockResolvedValue(categories);

    const res = await request(app).get("/api/v1/categories").set("Authorization", await bearer());

    expect(res.status).toBe(200);
  });

  it("returns 200 with an empty list when there are no active categories", async () => {
    listActiveCategoriesMock.mockResolvedValue([]);

    const res = await request(app).get("/api/v1/categories");

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ items: [] });
  });

  it("returns 503 DATABASE_NOT_CONFIGURED in the standard error format", async () => {
    listActiveCategoriesMock.mockRejectedValue(
      new AppError(503, "DATABASE_NOT_CONFIGURED", "Database is not configured"),
    );

    const res = await request(app).get("/api/v1/categories");

    expect(res.status).toBe(503);
    expect(res.body.error.code).toBe("DATABASE_NOT_CONFIGURED");
  });

  it("returns a generic 500 without leaking internals on an unexpected error", async () => {
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
    listActiveCategoriesMock.mockRejectedValue(new Error("connection refused at 10.0.0.5:5432"));

    const res = await request(app).get("/api/v1/categories");

    expect(res.status).toBe(500);
    expect(res.body).toEqual({
      error: { code: "INTERNAL_ERROR", message: "Something went wrong", details: null },
    });
    consoleError.mockRestore();
  });
});
