import request from "supertest";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createListing, type ListingView } from "../src/services/listing.service.js";
import { AppError } from "../src/utils/AppError.js";
import { createTestAuth, SARA_EMAIL, SARA_ID } from "./helpers/testAuth.js";

// Route-level tests: the database part is faked; tokens, validation and errors are real.
vi.mock("../src/services/listing.service.js", () => ({ createListing: vi.fn() }));
const createListingMock = vi.mocked(createListing);

let auth: Awaited<ReturnType<typeof createTestAuth>>;

beforeAll(async () => {
  auth = await createTestAuth();
});

beforeEach(() => {
  createListingMock.mockReset();
  auth.resetAccounts();
});

const CATEGORY_ID = "7d1c2a9e-0f3b-4c6d-8e2a-1b3c5d7e9f02";
const LISTING_ID = "3f9a1c7e-5b2d-4e8f-9a6c-0d1e2f3a4b5c";

const body = {
  type: "skill",
  categoryId: CATEGORY_ID,
  title: "SQL help for beginners",
  description: "I can explain joins, GROUP BY and subqueries with practice queries.",
  exchangeModes: ["free_help"],
};

const created: ListingView = {
  id: LISTING_ID,
  type: "skill",
  title: body.title,
  description: body.description,
  category: { id: CATEGORY_ID, slug: "databases", name: "Databases" },
  exchangeModes: ["free_help"],
  condition: null,
  availability: [],
  rightsDeclared: false,
  status: "active",
  owner: { id: SARA_ID, displayName: "Sara K." },
  createdAt: "2026-11-08T10:00:00.000Z",
  updatedAt: "2026-11-08T10:00:00.000Z",
};

function post(token?: string) {
  const req = request(auth.app).post("/api/v1/listings");
  return token ? req.set("Authorization", token) : req;
}

describe("POST /api/v1/listings", () => {
  it("returns 401 without a token, before looking at the body", async () => {
    const res = await post().send(body);

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe("UNAUTHENTICATED");
    expect(createListingMock).not.toHaveBeenCalled();
  });

  it("returns 403 for a suspended account", async () => {
    auth.setAccount(SARA_ID, { accountStatus: "suspended" });

    const res = await post(await auth.bearer()).send(body);

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe("ACCOUNT_SUSPENDED");
    expect(createListingMock).not.toHaveBeenCalled();
  });

  it("returns 201 with the listing and a Location header", async () => {
    createListingMock.mockResolvedValue(created);

    const res = await post(await auth.bearer()).send(body);

    expect(res.status).toBe(201);
    expect(res.headers.location).toBe(`/api/v1/listings/${LISTING_ID}`);
    expect(res.body).toEqual(created);
  });

  it("passes the user from the token and the cleaned input to the service", async () => {
    createListingMock.mockResolvedValue(created);

    await post(await auth.bearer()).send({ ...body, title: "  SQL   help for beginners " });

    expect(createListingMock).toHaveBeenCalledWith(
      { userId: SARA_ID, email: SARA_EMAIL, role: "member" },
      expect.objectContaining({ title: "SQL help for beginners", availability: [] }),
    );
  });

  it("rejects an ownerId in the body with 400 (the owner always comes from the token)", async () => {
    const res = await post(await auth.bearer()).send({ ...body, ownerId: "0b6f3a52-0000-4000-8000-000000000000" });

    expect(res.status).toBe(400);
    expect(res.body.error.details.issues).toContainEqual({
      field: "ownerId",
      message: "This field can't be set here",
    });
    expect(createListingMock).not.toHaveBeenCalled();
  });

  it("returns 400 VALIDATION_ERROR with per-field issues", async () => {
    const res = await post(await auth.bearer()).send({ ...body, exchangeModes: ["lend"] });

    expect(res.status).toBe(400);
    expect(res.body).toEqual({
      error: {
        code: "VALIDATION_ERROR",
        message: "Some fields are invalid",
        details: {
          issues: [{ field: "exchangeModes", message: "Skill or help can be offered as: Skill exchange, Free help" }],
        },
      },
    });
  });

  it("returns 400 for an empty or non-object body", async () => {
    const res = await post(await auth.bearer()).send([]);

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("VALIDATION_ERROR");
  });

  it("returns 400 MALFORMED_JSON for broken JSON", async () => {
    const res = await post(await auth.bearer()).set("Content-Type", "application/json").send('{"type": ');

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("MALFORMED_JSON");
  });

  it("passes the service's 409 PROFILE_INCOMPLETE through unchanged", async () => {
    createListingMock.mockRejectedValue(
      new AppError(409, "PROFILE_INCOMPLETE", "Add a display name to your profile before posting a listing"),
    );

    const res = await post(await auth.bearer()).send(body);

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe("PROFILE_INCOMPLETE");
  });
});
