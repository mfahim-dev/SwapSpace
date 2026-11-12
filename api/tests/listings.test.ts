import request from "supertest";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import {
  archiveListing,
  browseListings,
  createListing,
  getListing,
  updateListing,
  type ListingView,
} from "../src/services/listing.service.js";
import { AppError } from "../src/utils/AppError.js";
import { createTestAuth, SARA_EMAIL, SARA_ID } from "./helpers/testAuth.js";

// Route-level tests: the database part is faked; tokens, validation and errors are real.
vi.mock("../src/services/listing.service.js", () => ({
  createListing: vi.fn(),
  browseListings: vi.fn(),
  getListing: vi.fn(),
  updateListing: vi.fn(),
  archiveListing: vi.fn(),
}));
const createListingMock = vi.mocked(createListing);
const getListingMock = vi.mocked(getListing);
const updateListingMock = vi.mocked(updateListing);
const archiveListingMock = vi.mocked(archiveListing);
const browseListingsMock = vi.mocked(browseListings);

let auth: Awaited<ReturnType<typeof createTestAuth>>;

beforeAll(async () => {
  auth = await createTestAuth();
});

beforeEach(() => {
  createListingMock.mockReset();
  getListingMock.mockReset();
  updateListingMock.mockReset();
  archiveListingMock.mockReset();
  browseListingsMock.mockReset().mockResolvedValue({ items: [], page: 1, limit: 20, total: 0, totalPages: 1 });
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
  archivedAt: null,
  owner: { id: SARA_ID, displayName: "Sara K." },
  viewerCan: { edit: true, archive: true, report: false, appeal: false },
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

const saraUser = { userId: SARA_ID, email: SARA_EMAIL, role: "member" };

describe("GET /api/v1/listings/:id", () => {
  it("returns 401 without a token (listings show student names, so they aren't public)", async () => {
    const res = await request(auth.app).get(`/api/v1/listings/${LISTING_ID}`);

    expect(res.status).toBe(401);
    expect(getListingMock).not.toHaveBeenCalled();
  });

  it("returns 200 with the listing for a signed-in student", async () => {
    getListingMock.mockResolvedValue(created);

    const res = await request(auth.app).get(`/api/v1/listings/${LISTING_ID}`).set("Authorization", await auth.bearer());

    expect(res.status).toBe(200);
    expect(res.body).toEqual(created);
    expect(getListingMock).toHaveBeenCalledWith(saraUser, LISTING_ID);
  });

  it("passes the service's 404 through in the standard format", async () => {
    getListingMock.mockRejectedValue(new AppError(404, "NOT_FOUND", "Listing not found"));

    const res = await request(auth.app).get("/api/v1/listings/not-a-uuid").set("Authorization", await auth.bearer());

    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: { code: "NOT_FOUND", message: "Listing not found", details: null } });
  });
});

describe("PATCH /api/v1/listings/:id", () => {
  function patch(token?: string) {
    const req = request(auth.app).patch(`/api/v1/listings/${LISTING_ID}`);
    return token ? req.set("Authorization", token) : req;
  }

  it("returns 401 without a token", async () => {
    const res = await patch().send({ title: "New title here" });

    expect(res.status).toBe(401);
    expect(updateListingMock).not.toHaveBeenCalled();
  });

  it("returns 200 and passes the user, id and cleaned changes to the service", async () => {
    updateListingMock.mockResolvedValue({ ...created, title: "SQL and joins help" });

    const res = await patch(await auth.bearer()).send({ title: "  SQL and   joins help " });

    expect(res.status).toBe(200);
    expect(res.body.title).toBe("SQL and joins help");
    expect(updateListingMock).toHaveBeenCalledWith(saraUser, LISTING_ID, { title: "SQL and joins help" });
  });

  it("rejects an empty body", async () => {
    const res = await patch(await auth.bearer()).send({});

    expect(res.status).toBe(400);
    expect(res.body.error.details.issues[0].message).toMatch(/^Send at least one field to change/);
  });

  it("refuses to change the type, with a helpful message", async () => {
    const res = await patch(await auth.bearer()).send({ type: "physical_resource" });

    expect(res.status).toBe(400);
    expect(res.body.error.details.issues).toEqual([
      { field: "type", message: "A listing's type can't be changed. Archive it and create a new one." },
    ]);
    expect(updateListingMock).not.toHaveBeenCalled();
  });

  it("rejects fields nobody may set: ownerId, status, archivedAt, rightsDeclaration", async () => {
    const res = await patch(await auth.bearer()).send({
      ownerId: SARA_ID,
      status: "active",
      archivedAt: null,
      rightsDeclaration: true,
    });

    expect(res.status).toBe(400);
    expect(res.body.error.details.issues.map((i: { field: string }) => i.field)).toEqual([
      "ownerId",
      "status",
      "archivedAt",
      "rightsDeclaration",
    ]);
  });

  it("passes the service's 403 (not the owner) and 409 (archived) through", async () => {
    updateListingMock.mockRejectedValueOnce(new AppError(403, "FORBIDDEN", "Only the owner can change this listing"));
    updateListingMock.mockRejectedValueOnce(new AppError(409, "LISTING_ARCHIVED", "This listing is archived and can't be changed"));

    const forbidden = await patch(await auth.bearer()).send({ title: "Someone else's" });
    const archived = await patch(await auth.bearer()).send({ title: "Too late now" });

    expect(forbidden.status).toBe(403);
    expect(archived.status).toBe(409);
    expect(archived.body.error.code).toBe("LISTING_ARCHIVED");
  });
});

describe("POST /api/v1/listings/:id/archive", () => {
  it("returns 401 without a token", async () => {
    const res = await request(auth.app).post(`/api/v1/listings/${LISTING_ID}/archive`);

    expect(res.status).toBe(401);
    expect(archiveListingMock).not.toHaveBeenCalled();
  });

  it("returns 200 with the archived listing (no body needed)", async () => {
    const archived: ListingView = {
      ...created,
      status: "archived",
      archivedAt: "2026-11-09T09:00:00.000Z",
      viewerCan: { edit: false, archive: false, report: false, appeal: false },
    };
    archiveListingMock.mockResolvedValue(archived);

    const res = await request(auth.app)
      .post(`/api/v1/listings/${LISTING_ID}/archive`)
      .set("Authorization", await auth.bearer());

    expect(res.status).toBe(200);
    expect(res.body).toEqual(archived);
    expect(archiveListingMock).toHaveBeenCalledWith(saraUser, LISTING_ID);
  });

  it("passes the service's 409 through when it's already archived", async () => {
    archiveListingMock.mockRejectedValue(new AppError(409, "LISTING_ARCHIVED", "This listing is archived and can't be changed"));

    const res = await request(auth.app)
      .post(`/api/v1/listings/${LISTING_ID}/archive`)
      .set("Authorization", await auth.bearer());

    expect(res.status).toBe(409);
  });
});

describe("GET /api/v1/listings (browse)", () => {
  it("returns 401 without a token", async () => {
    const res = await request(auth.app).get("/api/v1/listings");

    expect(res.status).toBe(401);
    expect(browseListingsMock).not.toHaveBeenCalled();
  });

  it("passes the parsed filters to the service and returns the page", async () => {
    const res = await request(auth.app)
      .get("/api/v1/listings?q=sql%20joins&category=databases&type=skill&mode=free_help,skill_exchange&page=2")
      .set("Authorization", await auth.bearer());

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ items: [], page: 1, limit: 20, total: 0, totalPages: 1 });
    expect(browseListingsMock).toHaveBeenCalledWith(saraUser, {
      q: "sql joins",
      category: "databases",
      type: ["skill"],
      mode: ["skill_exchange", "free_help"],
      sort: "newest",
      page: 2,
      limit: 20,
    });
  });

  it("returns 400 with the field for an unknown filter value", async () => {
    const res = await request(auth.app).get("/api/v1/listings?mode=sell").set("Authorization", await auth.bearer());

    expect(res.status).toBe(400);
    expect(res.body.error.details.issues).toEqual([{ field: "mode.0", message: "Unknown exchange mode" }]);
    expect(browseListingsMock).not.toHaveBeenCalled();
  });

  it("doesn't confuse /listings with /listings/:id", async () => {
    getListingMock.mockResolvedValue(created);

    await request(auth.app).get(`/api/v1/listings/${LISTING_ID}`).set("Authorization", await auth.bearer());

    expect(getListingMock).toHaveBeenCalled();
    expect(browseListingsMock).not.toHaveBeenCalled();
  });
});
