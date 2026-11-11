import request from "supertest";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createReport } from "../src/services/report.service.js";
import { AppError } from "../src/utils/AppError.js";
import { createTestAuth, SARA_EMAIL, SARA_ID } from "./helpers/testAuth.js";

vi.mock("../src/services/report.service.js", () => ({ createReport: vi.fn() }));
const createMock = vi.mocked(createReport);

let auth: Awaited<ReturnType<typeof createTestAuth>>;
beforeAll(async () => {
  auth = await createTestAuth();
});
beforeEach(() => {
  createMock.mockReset();
  auth.resetAccounts();
});

const LISTING_ID = "3f9a1c7e-5b2d-4e8f-9a6c-0d1e2f3a4b5c";
const REPORT_ID = "6d7e8f9a-0b1c-4d2e-9f3a-4b5c6d7e8f9a";
const saraUser = { userId: SARA_ID, email: SARA_EMAIL, role: "member" };
const body = { targetType: "listing", targetId: LISTING_ID, reason: "spam_scam" };

describe("POST /api/v1/reports", () => {
  it("needs a signed-in user (401)", async () => {
    const res = await request(auth.app).post("/api/v1/reports").send(body);
    expect(res.status).toBe(401);
    expect(createMock).not.toHaveBeenCalled();
  });

  it("is blocked for a suspended account (403)", async () => {
    auth.setAccount(SARA_ID, { accountStatus: "suspended" });
    const res = await request(auth.app).post("/api/v1/reports").set("Authorization", await auth.bearer()).send(body);
    expect(res.status).toBe(403);
    expect(createMock).not.toHaveBeenCalled();
  });

  it("201 with only the id; the reporter comes from the token", async () => {
    createMock.mockResolvedValue({ id: REPORT_ID });

    const res = await request(auth.app).post("/api/v1/reports").set("Authorization", await auth.bearer()).send(body);

    expect(res.status).toBe(201);
    expect(res.body).toEqual({ id: REPORT_ID });
    expect(createMock).toHaveBeenCalledWith(saraUser, body);
  });

  it("400 before the service when the body is invalid ('other' without details)", async () => {
    const res = await request(auth.app)
      .post("/api/v1/reports")
      .set("Authorization", await auth.bearer())
      .send({ ...body, reason: "other" });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("VALIDATION_ERROR");
    expect(res.body.error.details.issues).toEqual([{ field: "details", message: "Tell us what's wrong (required for Other)" }]);
    expect(createMock).not.toHaveBeenCalled();
  });

  it("400 when trying to set the reporter in the body", async () => {
    const res = await request(auth.app)
      .post("/api/v1/reports")
      .set("Authorization", await auth.bearer())
      .send({ ...body, reporterId: LISTING_ID });
    expect(res.status).toBe(400);
    expect(createMock).not.toHaveBeenCalled();
  });

  it("passes the service's 409 on in the standard error format", async () => {
    createMock.mockRejectedValue(new AppError(409, "ALREADY_REPORTED", "You already reported this. A moderator will look at it."));

    const res = await request(auth.app).post("/api/v1/reports").set("Authorization", await auth.bearer()).send(body);

    expect(res.status).toBe(409);
    expect(res.body).toEqual({
      error: { code: "ALREADY_REPORTED", message: "You already reported this. A moderator will look at it.", details: null },
    });
  });
});

describe("GET /api/v1/report-options (public)", () => {
  it("returns reasons per target type, statuses and limits without signing in", async () => {
    const res = await request(auth.app).get("/api/v1/report-options");

    expect(res.status).toBe(200);
    expect(res.body.targetTypes).toEqual(["listing", "need", "user"]);
    expect(res.body.reasons.listing.map((r: { code: string }) => r.code)).not.toContain("harassment");
    expect(res.body.reasons.user.map((r: { code: string }) => r.code)).not.toContain("pirated");
    expect(res.body.reasons.user).toContainEqual({ code: "harassment", label: "Harassment or misuse of contact details", detailsRequired: false });
    expect(res.body.statuses).toEqual([
      { value: "open", label: "Open" },
      { value: "dismissed", label: "Dismissed" },
      { value: "resolved", label: "Resolved" },
    ]);
    expect(res.body.limits).toEqual({ detailsMin: 10, detailsMax: 500, perUserPer24h: 10 });
  });
});
