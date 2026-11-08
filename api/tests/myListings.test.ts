import request from "supertest";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { listMyListings } from "../src/services/listing.service.js";
import { createTestAuth, SARA_EMAIL, SARA_ID } from "./helpers/testAuth.js";

vi.mock("../src/services/listing.service.js", () => ({ listMyListings: vi.fn() }));
const listMyListingsMock = vi.mocked(listMyListings);

let auth: Awaited<ReturnType<typeof createTestAuth>>;

beforeAll(async () => {
  auth = await createTestAuth();
});

beforeEach(() => {
  listMyListingsMock.mockReset();
  listMyListingsMock.mockResolvedValue({ items: [], page: 1, limit: 20, total: 0, totalPages: 1 });
});

const saraUser = { userId: SARA_ID, email: SARA_EMAIL, role: "member" };

describe("GET /api/v1/me/listings", () => {
  it("returns 401 without a token", async () => {
    const res = await request(auth.app).get("/api/v1/me/listings");

    expect(res.status).toBe(401);
    expect(listMyListingsMock).not.toHaveBeenCalled();
  });

  it("uses page 1, limit 20 and no status filter by default", async () => {
    const res = await request(auth.app).get("/api/v1/me/listings").set("Authorization", await auth.bearer());

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ items: [], page: 1, limit: 20, total: 0, totalPages: 1 });
    expect(listMyListingsMock).toHaveBeenCalledWith(saraUser, { page: 1, limit: 20 });
  });

  it("turns query text into numbers and passes the status filter", async () => {
    await request(auth.app)
      .get("/api/v1/me/listings?status=archived&page=2&limit=5")
      .set("Authorization", await auth.bearer());

    expect(listMyListingsMock).toHaveBeenCalledWith(saraUser, { status: "archived", page: 2, limit: 5 });
  });

  it("ignores a user id in the query: you only ever get your own listings", async () => {
    await request(auth.app)
      .get("/api/v1/me/listings?ownerId=someone-else")
      .set("Authorization", await auth.bearer());

    expect(listMyListingsMock).toHaveBeenCalledWith(saraUser, { page: 1, limit: 20 });
  });

  it.each([
    ["page=0", "page", "page starts at 1"],
    ["page=abc", "page", "page must be a number"],
    ["limit=51", "limit", "limit can be at most 50"],
    ["limit=2.5", "limit", "limit must be a whole number"],
    ["status=deleted", "status", "status must be active or archived"],
  ])("returns 400 for ?%s", async (query, field, message) => {
    const res = await request(auth.app).get(`/api/v1/me/listings?${query}`).set("Authorization", await auth.bearer());

    expect(res.status).toBe(400);
    expect(res.body.error.details.issues).toEqual([{ field, message }]);
    expect(listMyListingsMock).not.toHaveBeenCalled();
  });
});
