import request from "supertest";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { browseNeeds, closeNeed, createNeed, getNeed, listMyNeeds, updateNeed, type NeedView } from "../src/services/need.service.js";
import { AppError } from "../src/utils/AppError.js";
import { createTestAuth, SARA_EMAIL, SARA_ID } from "./helpers/testAuth.js";

vi.mock("../src/services/need.service.js", () => ({
  browseNeeds: vi.fn(),
  createNeed: vi.fn(),
  getNeed: vi.fn(),
  updateNeed: vi.fn(),
  closeNeed: vi.fn(),
  listMyNeeds: vi.fn(),
}));
const mocks = {
  browse: vi.mocked(browseNeeds),
  create: vi.mocked(createNeed),
  get: vi.mocked(getNeed),
  update: vi.mocked(updateNeed),
  close: vi.mocked(closeNeed),
  mine: vi.mocked(listMyNeeds),
};

let auth: Awaited<ReturnType<typeof createTestAuth>>;
beforeAll(async () => {
  auth = await createTestAuth();
});
beforeEach(() => {
  Object.values(mocks).forEach((m) => m.mockReset());
  const empty = { items: [], page: 1, limit: 20, total: 0, totalPages: 1 };
  mocks.browse.mockResolvedValue(empty);
  mocks.mine.mockResolvedValue(empty);
});

const NEED_ID = "4a5b6c7d-8e9f-4a0b-9c1d-2e3f4a5b6c7d";
const saraUser = { userId: SARA_ID, email: SARA_EMAIL, role: "member" };
const view: NeedView = {
  id: NEED_ID,
  title: "Need help with SQL joins",
  description: "Quiz on Thursday; I keep mixing up LEFT and INNER joins.",
  category: { id: "c", slug: "databases", name: "Databases" },
  desiredTypes: ["skill"],
  acceptableModes: ["free_help"],
  availability: [],
  status: "open",
  closedAt: null,
  owner: { id: SARA_ID, displayName: "Sara K." },
  viewerCan: { edit: true, close: true, report: false, appeal: false },
  createdAt: "2026-11-08T10:00:00.000Z",
  updatedAt: "2026-11-08T10:00:00.000Z",
};
const body = {
  categoryId: "7d1c2a9e-0f3b-4c6d-8e2a-1b3c5d7e9f02",
  title: view.title,
  description: view.description,
  desiredTypes: ["skill"],
  acceptableModes: ["free_help"],
};

describe("needs routes", () => {
  it.each([
    ["get", "/api/v1/needs"],
    ["post", "/api/v1/needs"],
    ["get", `/api/v1/needs/${NEED_ID}`],
    ["patch", `/api/v1/needs/${NEED_ID}`],
    ["post", `/api/v1/needs/${NEED_ID}/close`],
    ["get", "/api/v1/me/needs"],
  ] as const)("%s %s needs a signed-in user (401)", async (method, path) => {
    const res = await request(auth.app)[method](path);
    expect(res.status).toBe(401);
  });

  it("GET /needs passes the same filters as browsing listings", async () => {
    await request(auth.app).get("/api/v1/needs?q=sql&type=skill&mode=free_help&sort=oldest").set("Authorization", await auth.bearer());

    expect(mocks.browse).toHaveBeenCalledWith(saraUser, {
      q: "sql",
      type: ["skill"],
      mode: ["free_help"],
      sort: "oldest",
      page: 1,
      limit: 20,
    });
  });

  it("POST /needs returns 201 with a Location, owner from the token", async () => {
    mocks.create.mockResolvedValue(view);

    const res = await request(auth.app).post("/api/v1/needs").set("Authorization", await auth.bearer()).send(body);

    expect(res.status).toBe(201);
    expect(res.headers.location).toBe(`/api/v1/needs/${NEED_ID}`);
    expect(mocks.create).toHaveBeenCalledWith(saraUser, expect.objectContaining({ title: view.title, availability: [] }));
  });

  it("POST /needs rejects ownerId and broken rules with field messages", async () => {
    const res = await request(auth.app)
      .post("/api/v1/needs")
      .set("Authorization", await auth.bearer())
      .send({ ...body, ownerId: SARA_ID, acceptableModes: ["lend"] });

    expect(res.status).toBe(400);
    expect(res.body.error.details.issues).toContainEqual({ field: "ownerId", message: "This field can't be set here" });
    expect(mocks.create).not.toHaveBeenCalled();
  });

  it("GET /needs/:id, PATCH and close pass the id and pass errors through", async () => {
    mocks.get.mockResolvedValue(view);
    mocks.update.mockRejectedValue(new AppError(409, "NEED_CLOSED", "This need is closed and can't be changed"));
    mocks.close.mockRejectedValue(new AppError(403, "FORBIDDEN", "Only the owner can change this need"));

    const got = await request(auth.app).get(`/api/v1/needs/${NEED_ID}`).set("Authorization", await auth.bearer());
    const patched = await request(auth.app).patch(`/api/v1/needs/${NEED_ID}`).set("Authorization", await auth.bearer()).send({ title: "Need help with subqueries" });
    const closed = await request(auth.app).post(`/api/v1/needs/${NEED_ID}/close`).set("Authorization", await auth.bearer());

    expect(got.status).toBe(200);
    expect(mocks.get).toHaveBeenCalledWith(saraUser, NEED_ID);
    expect(patched.status).toBe(409);
    expect(mocks.update).toHaveBeenCalledWith(saraUser, NEED_ID, { title: "Need help with subqueries" });
    expect(closed.status).toBe(403);
  });

  it("GET /me/needs reads status and paging", async () => {
    await request(auth.app).get("/api/v1/me/needs?status=closed&page=2").set("Authorization", await auth.bearer());

    expect(mocks.mine).toHaveBeenCalledWith(saraUser, { status: "closed", page: 2, limit: 20 });
  });

  it("GET /me/needs rejects an unknown status", async () => {
    const res = await request(auth.app).get("/api/v1/me/needs?status=done").set("Authorization", await auth.bearer());

    expect(res.status).toBe(400);
    expect(res.body.error.details.issues).toEqual([{ field: "status", message: "status must be open or closed" }]);
  });
});
