import request from "supertest";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import {
  createExchangeRequest,
  getExchangeRequest,
  getExchangeSummary,
  listMyExchangeRequests,
  confirmMeeting,
  performExchangeAction,
  proposeMeeting,
  removeContact,
  shareContact,
  type ExchangeRequestView,
} from "../src/services/exchange.service.js";
import { AppError } from "../src/utils/AppError.js";
import { createTestAuth, SARA_EMAIL, SARA_ID } from "./helpers/testAuth.js";

vi.mock("../src/services/exchange.service.js", () => ({
  createExchangeRequest: vi.fn(),
  getExchangeRequest: vi.fn(),
  getExchangeSummary: vi.fn(),
  listMyExchangeRequests: vi.fn(),
  performExchangeAction: vi.fn(),
  proposeMeeting: vi.fn(),
  confirmMeeting: vi.fn(),
  shareContact: vi.fn(),
  removeContact: vi.fn(),
}));
const mocks = {
  create: vi.mocked(createExchangeRequest),
  get: vi.mocked(getExchangeRequest),
  summary: vi.mocked(getExchangeSummary),
  list: vi.mocked(listMyExchangeRequests),
  act: vi.mocked(performExchangeAction),
  propose: vi.mocked(proposeMeeting),
  confirm: vi.mocked(confirmMeeting),
  share: vi.mocked(shareContact),
  unshare: vi.mocked(removeContact),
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
    ["post", `/api/v1/exchange-requests/${EXCHANGE_ID}/accept`],
    ["post", `/api/v1/exchange-requests/${EXCHANGE_ID}/reject`],
    ["post", `/api/v1/exchange-requests/${EXCHANGE_ID}/withdraw`],
    ["post", `/api/v1/exchange-requests/${EXCHANGE_ID}/status`],
    ["put", `/api/v1/exchange-requests/${EXCHANGE_ID}/meeting`],
    ["post", `/api/v1/exchange-requests/${EXCHANGE_ID}/meeting/confirm`],
    ["get", "/api/v1/campus-spots"],
    ["get", "/api/v1/exchange-requests/summary"],
    ["put", `/api/v1/exchange-requests/${EXCHANGE_ID}/contact`],
    ["delete", `/api/v1/exchange-requests/${EXCHANGE_ID}/contact`],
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

  it.each([
    ["accept", "accept"],
    ["withdraw", "withdraw"],
  ] as const)("POST /:id/%s runs the %s action for the token's user", async (path, action) => {
    mocks.act.mockResolvedValue(view);

    const res = await request(auth.app).post(`/api/v1/exchange-requests/${EXCHANGE_ID}/${path}`).set("Authorization", await auth.bearer());

    expect(res.status).toBe(200);
    expect(mocks.act).toHaveBeenCalledWith(saraUser, EXCHANGE_ID, action);
  });

  it("POST /:id/reject takes an optional reason code (and no body at all is fine)", async () => {
    mocks.act.mockResolvedValue(view);
    const path = `/api/v1/exchange-requests/${EXCHANGE_ID}/reject`;

    expect((await request(auth.app).post(path).set("Authorization", await auth.bearer())).status).toBe(200);
    expect(mocks.act).toHaveBeenLastCalledWith(saraUser, EXCHANGE_ID, "reject", null);

    await request(auth.app).post(path).set("Authorization", await auth.bearer()).send({ reason: "timing" });
    expect(mocks.act).toHaveBeenLastCalledWith(saraUser, EXCHANGE_ID, "reject", "timing");

    const bad = await request(auth.app).post(path).set("Authorization", await auth.bearer()).send({ reason: "rude person" });
    expect(bad.status).toBe(400);
    expect(mocks.act).toHaveBeenCalledTimes(2);
  });

  it.each([
    [{ status: "in_progress" }, "start", null],
    [{ status: "completed" }, "confirm", null],
    [{ status: "cancelled", reason: "not_needed" }, "cancel", "not_needed"],
  ] as const)("POST /:id/status %j runs %s", async (body, action, reason) => {
    mocks.act.mockResolvedValue(view);

    const res = await request(auth.app)
      .post(`/api/v1/exchange-requests/${EXCHANGE_ID}/status`)
      .set("Authorization", await auth.bearer())
      .send(body);

    expect(res.status).toBe(200);
    expect(mocks.act).toHaveBeenCalledWith(saraUser, EXCHANGE_ID, action, reason);
  });

  it.each([
    [{ status: "cancelled" }, "Choose a reason for cancelling"],
    [{ status: "completed", reason: "not_needed" }, "Only cancelling takes a reason"],
    [{ status: "cancelled", reason: "timing" }, "Choose one of the reasons for cancelling"], // a decline reason
  ])("POST /:id/status %j -> 400 %s", async (body, message) => {
    const res = await request(auth.app)
      .post(`/api/v1/exchange-requests/${EXCHANGE_ID}/status`)
      .set("Authorization", await auth.bearer())
      .send(body);

    expect(res.status).toBe(400);
    expect(res.body.error.details.issues).toEqual([{ field: "reason", message }]);
    expect(mocks.act).not.toHaveBeenCalled();
  });

  it.each([{ status: "accepted" }, { status: "rejected" }, { status: "pending" }, {}, { status: "completed", by: SARA_ID }])(
    "POST /:id/status rejects %j (400): clients can't set arbitrary statuses",
    async (body) => {
      const res = await request(auth.app)
        .post(`/api/v1/exchange-requests/${EXCHANGE_ID}/status`)
        .set("Authorization", await auth.bearer())
        .send(body);

      expect(res.status).toBe(400);
      expect(mocks.act).not.toHaveBeenCalled();
    },
  );

  it("passes the service's 409 through in the standard error format", async () => {
    mocks.act.mockRejectedValue(new AppError(409, "INVALID_TRANSITION", "This request is Accepted, so it can't be accepted.", { status: "accepted" }));

    const res = await request(auth.app).post(`/api/v1/exchange-requests/${EXCHANGE_ID}/accept`).set("Authorization", await auth.bearer());

    expect(res.status).toBe(409);
    expect(res.body).toEqual({
      error: { code: "INVALID_TRANSITION", message: "This request is Accepted, so it can't be accepted.", details: { status: "accepted" } },
    });
  });

  it("PUT /:id/meeting validates the plan and passes it on", async () => {
    vi.useFakeTimers({ now: new Date("2026-11-10T05:00:00Z"), toFake: ["Date"] });
    mocks.propose.mockResolvedValue(view);
    const plan = { format: "in_person", spotId: "2b3c4d5e-6f70-4812-9a3b-4c5d6e7f8091", startsAt: "2026-11-12T14:30:00+05:00" };

    const ok = await request(auth.app).put(`/api/v1/exchange-requests/${EXCHANGE_ID}/meeting`).set("Authorization", await auth.bearer()).send(plan);
    expect(ok.status).toBe(200);
    expect(mocks.propose).toHaveBeenCalledWith(saraUser, EXCHANGE_ID, plan);

    // 22:00 in person, a Zoom link, a time without a zone: all refused before the service.
    for (const bad of [
      { ...plan, startsAt: "2026-11-12T22:00:00+05:00" },
      { ...plan, link: "https://zoom.us/j/123" },
      { ...plan, startsAt: "2026-11-12T14:30:00" },
    ]) {
      const res = await request(auth.app).put(`/api/v1/exchange-requests/${EXCHANGE_ID}/meeting`).set("Authorization", await auth.bearer()).send(bad);
      expect(res.status).toBe(400);
    }
    expect(mocks.propose).toHaveBeenCalledTimes(1);
    vi.useRealTimers();
  });

  it("POST /:id/meeting/confirm needs the proposedAt of the plan being confirmed", async () => {
    mocks.confirm.mockResolvedValue(view);
    const path = `/api/v1/exchange-requests/${EXCHANGE_ID}/meeting/confirm`;

    const missing = await request(auth.app).post(path).set("Authorization", await auth.bearer()).send({});
    expect(missing.status).toBe(400);

    const ok = await request(auth.app).post(path).set("Authorization", await auth.bearer()).send({ proposedAt: "2026-11-09T08:00:00.000Z" });
    expect(ok.status).toBe(200);
    expect(mocks.confirm).toHaveBeenCalledWith(saraUser, EXCHANGE_ID, { proposedAt: "2026-11-09T08:00:00.000Z" });
  });

  it("PUT /:id/contact normalises the contact and passes it on for the token's user", async () => {
    mocks.share.mockResolvedValue(view);
    const path = `/api/v1/exchange-requests/${EXCHANGE_ID}/contact`;

    const ok = await request(auth.app).put(path).set("Authorization", await auth.bearer()).send({ whatsapp: "0312 3456789", uniEmail: true });
    expect(ok.status).toBe(200);
    expect(mocks.share).toHaveBeenCalledWith(saraUser, EXCHANGE_ID, { whatsapp: "+923123456789", uniEmail: true });

    for (const bad of [{}, { whatsapp: "051 1234567" }, { instagram: "sa..ra" }, { uniEmail: true, userId: SARA_ID }]) {
      const res = await request(auth.app).put(path).set("Authorization", await auth.bearer()).send(bad);
      expect(res.status).toBe(400);
    }
    expect(mocks.share).toHaveBeenCalledTimes(1);
  });

  it("DELETE /:id/contact stops sharing", async () => {
    mocks.unshare.mockResolvedValue(view);
    const res = await request(auth.app).delete(`/api/v1/exchange-requests/${EXCHANGE_ID}/contact`).set("Authorization", await auth.bearer());
    expect(res.status).toBe(200);
    expect(mocks.unshare).toHaveBeenCalledWith(saraUser, EXCHANGE_ID);
  });

  it("GET /summary is routed before /:id (\"summary\" is not an exchange id)", async () => {
    const summary = { needsAction: { total: 0, received: 0, sent: 0 }, items: [], counts: {} } as unknown as Awaited<ReturnType<typeof getExchangeSummary>>;
    mocks.summary.mockResolvedValue(summary);

    const res = await request(auth.app).get("/api/v1/exchange-requests/summary").set("Authorization", await auth.bearer());

    expect(res.status).toBe(200);
    expect(mocks.summary).toHaveBeenCalledWith(saraUser);
    expect(mocks.get).not.toHaveBeenCalled();
  });

  it("GET /exchange-options is public and gives labels, reasons and limits", async () => {
    const res = await request(auth.app).get("/api/v1/exchange-options");

    expect(res.status).toBe(200);
    expect(res.body.statuses).toContainEqual({ value: "rejected", label: "Declined" });
    expect(res.body.cancelReasons).toContainEqual({ value: "no_reply", label: "The other person stopped replying" });
    expect(res.body.declineReasons.map((r: { value: string }) => r.value)).toEqual(["not_available", "timing", "chose_another", "other"]);
    expect(res.body.events).toContainEqual({ value: "accepted", you: "You accepted", other: "{name} accepted" });
    expect(res.body.limits).toMatchObject({
      note: { min: 10, max: 500 },
      lendMaxDays: 120,
      meeting: { stepMinutes: 15, earliestStart: "08:00", latestStart: "20:45", timeZone: "Asia/Karachi" },
      contactVisibleDaysAfterCompletion: 7,
    });
  });
});
