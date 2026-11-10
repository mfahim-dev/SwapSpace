import request from "supertest";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { listActiveCampuses, type PublicCampus } from "../src/services/campus.service.js";
import { createTestAuth } from "./helpers/testAuth.js";

vi.mock("../src/services/campus.service.js", () => ({ listActiveCampuses: vi.fn() }));
const listMock = vi.mocked(listActiveCampuses);

let app: Awaited<ReturnType<typeof createTestAuth>>["app"];
beforeAll(async () => {
  ({ app } = await createTestAuth());
});
beforeEach(() => listMock.mockReset());

const campuses: PublicCampus[] = [
  { id: "3e1f6a2b-7c4d-4e8f-9a0b-1c2d3e4f5a6b", slug: "dhamtour", name: "Dhamtour", description: "The new campus" },
  { id: "3e1f6a2b-7c4d-4e8f-9a0b-1c2d3e4f5a6c", slug: "main", name: "Main campus", description: null },
];

describe("GET /api/v1/campuses", () => {
  it("is public and returns { items } in display order, cacheable for 5 minutes", async () => {
    listMock.mockResolvedValue(campuses);

    const res = await request(app).get("/api/v1/campuses");

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ items: campuses });
    expect(res.headers["cache-control"]).toBe("public, max-age=300");
  });
});
