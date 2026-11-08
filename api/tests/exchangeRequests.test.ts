import request from "supertest";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import {
  createExchangeRequest,
  getExchangeRequest,
  listMyExchangeRequests,
  type ExchangeRequestView,
} from "../src/services/exchange.service.js";
import { createTestAuth, SARA_EMAIL, SARA_ID } from "./helpers/testAuth.js";

vi.mock("../src/services/exchange.service.js", () => ({
  createExchangeRequest: vi.fn(),
  getExchangeRequest: vi.fn(),
  listMyExchangeRequests: vi.fn(),
}));
const mocks = {
  create: vi.mocked(createExchangeRequest),
  get: vi.mocked(getExchangeRequest),
  list: vi.mocked(listMyExchangeRequests),
};

let auth: Awaited<ReturnType<typeof createTestAuth>>;
beforeAll(async () => {
  auth = await createTestAuth();
});
beforeEach(() => {
  Object.values(mocks).forEach((m) => m.mockReset());
  mocks.list.mockResolvedValue({ items: [], page: 1, limit: 20, total: 0, totalPages: 1 });
});

const EXCHANGE_ID = "6b5a4c3d-2e1f-4a0b-9c8d-7e6f5a4b3c2d";
const LISTING_ID = "3f2a1b4c-5d6e-4f70-8a9b-0c1d2e3f4a5b";
const saraUser = { userId: SARA_ID, email: SARA_EMAIL, role: "member" };
const view = { id: EXCHANGE_ID, status: "pending", viewerRole: "requester" } as ExchangeRequestView;

describe("exchange request routes", () => {
  it.each([
    ["get", "/api/v1/exchange-requests"],
    ["post", "/api/v1/exchange-requests"],
    ["get", `/api/v1/exchange-requests/${EXCHANGE_ID}`],
  ] as const)("%s %s needs a signed-in user (401)", async (method, path) => {
    const res = await request(auth.app)[method](path);
    expect(res.status).toBe(401);
  });

  it("POST returns 201 with a Location; the requester comes from the token", async () => {
    mocks.create.mockResolvedValue(view);

    const res = await request(auth.app)
      .post("/api/v1/exchange-requests")
      .set("Authorization", await auth.bearer())
      .send({ listingId: LISTING_ID, mode: "give_away", note: "Would really help with my OS course." });

    expect(res.status).toBe(201);
    expect(res.headers.location).toBe(`/api/v1/exchange-requests/${EXCHANGE_ID}`);
    expect(mocks.create).toHaveBeenCalledWith(saraUser, expect.objectContaining({ mode: "give_away" }));
  });

  it("POST rejects a forged requester or status with field messages", async () => {
    const res = await request(auth.app)
      .post("/api/v1/exchange-requests")
      .set("Authorization", await auth.bearer())
      .send({ listingId: LISTING_ID, mode: "swap", note: "Swap for my calculator?", requesterId: SARA_ID, status: "accepted" });

    expect(res.status).toBe(400);
    expect(res.body.error.details.issues).toEqual(
      expect.arrayContaining([
        { field: "requesterId", message: "This field can't be set here" },
        { field: "status", message: "This field can't be set here" },
      ]),
    );
    expect(mocks.create).not.toHaveBeenCalled();
  });

  it("GET lists my requests with role and status filters", async () => {
    const res = await request(auth.app)
      .get("/api/v1/exchange-requests?role=sent&status=pending,accepted&limit=5")
      .set("Authorization", await auth.bearer());

    expect(res.status).toBe(200);
    expect(mocks.list).toHaveBeenCalledWith(saraUser, { role: "sent", status: ["pending", "accepted"], page: 1, limit: 5 });
  });

  it("GET rejects an unknown status (400)", async () => {
    const res = await request(auth.app).get("/api/v1/exchange-requests?status=done").set("Authorization", await auth.bearer());
    expect(res.status).toBe(400);
    expect(mocks.list).not.toHaveBeenCalled();
  });

  it("GET /:id passes the id to the service (which decides 404 for non-participants)", async () => {
    mocks.get.mockResolvedValue(view);

    const res = await request(auth.app).get(`/api/v1/exchange-requests/${EXCHANGE_ID}`).set("Authorization", await auth.bearer());

    expect(res.status).toBe(200);
    expect(mocks.get).toHaveBeenCalledWith(saraUser, EXCHANGE_ID);
  });
});
