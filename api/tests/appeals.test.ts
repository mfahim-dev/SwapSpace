import request from "supertest";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app.js";
import { createAppeal } from "../src/services/appeal.service.js";
import { AppError } from "../src/utils/AppError.js";
import { createTestAuth, SARA_EMAIL, SARA_ID } from "./helpers/testAuth.js";

vi.mock("../src/services/appeal.service.js", () => ({ createAppeal: vi.fn(), listAppeals: vi.fn(), decideAppeal: vi.fn() }));
const createMock = vi.mocked(createAppeal);

let auth: Awaited<ReturnType<typeof createTestAuth>>;
beforeAll(async () => {
  auth = await createTestAuth();
});
beforeEach(() => {
  createMock.mockReset();
  auth.resetAccounts();
});

const ACTION = "ffffffff-0000-4000-8000-000000000001";
const body = { actionId: ACTION, message: "It was my own notes, please look again." };

describe("POST /api/v1/appeals", () => {
  it("needs a signed-in user (401) and a non-suspended one (403)", async () => {
    expect((await request(auth.app).post("/api/v1/appeals").send(body)).status).toBe(401);
    auth.setAccount(SARA_ID, { accountStatus: "suspended" });
    const res = await request(auth.app).post("/api/v1/appeals").set("Authorization", await auth.bearer()).send(body);
    expect(res.status).toBe(403);
    expect(createMock).not.toHaveBeenCalled();
  });

  it("201 with only the id; the appellant comes from the token", async () => {
    createMock.mockResolvedValue({ id: "99999999-0000-4000-8000-000000000001" });
    const res = await request(auth.app).post("/api/v1/appeals").set("Authorization", await auth.bearer()).send(body);
    expect(res.status).toBe(201);
    expect(res.body).toEqual({ id: "99999999-0000-4000-8000-000000000001" });
    expect(createMock).toHaveBeenCalledWith({ userId: SARA_ID, email: SARA_EMAIL, role: "member" }, body);
  });

  it("400 before the service: short message, bad id, or an appellantId in the body", async () => {
    const post = async (data: object) =>
      request(auth.app).post("/api/v1/appeals").set("Authorization", await auth.bearer()).send(data);
    const short = await post({ ...body, message: "too short" });
    expect(short.status).toBe(400);
    expect(short.body.error.details.issues[0].field).toBe("message");
    expect((await post({ ...body, actionId: "nope" })).status).toBe(400);
    expect((await post({ ...body, appellantId: SARA_ID })).status).toBe(400);
    expect(createMock).not.toHaveBeenCalled();
  });

  it("passes the service's 409 on in the standard error format", async () => {
    createMock.mockRejectedValue(new AppError(409, "ALREADY_APPEALED", "You already asked for a review of this decision"));
    const res = await request(auth.app).post("/api/v1/appeals").set("Authorization", await auth.bearer()).send(body);
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe("ALREADY_APPEALED");
  });
});

describe("support email for suspended accounts (docs/moderation.md §4a)", () => {
  async function appWith(supportEmail: string | null) {
    const t = await createTestAuth();
    const app = createApp({
      tokenVerifier: t.verifier,
      allowedEmailDomains: ["cuiatd.edu.pk"],
      lookupAccount: async () => ({ role: "member", accountStatus: "suspended" }),
      supportEmail,
    });
    return { app, bearer: await t.bearer() };
  }

  it("the 403 message says where to write when SUPPORT_EMAIL is set", async () => {
    const { app, bearer } = await appWith("help@example.test");
    const res = await request(app).get("/api/v1/me").set("Authorization", bearer);
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe("ACCOUNT_SUSPENDED");
    expect(res.body.error.message).toBe("Your account is suspended. If you think this is a mistake, email help@example.test.");
  });

  it("without it, the message has no address", async () => {
    const { app, bearer } = await appWith(null);
    const res = await request(app).get("/api/v1/me").set("Authorization", bearer);
    expect(res.body.error.message).not.toContain("@");
  });

  it("GET /auth/config serves it before sign-in (null when unset)", async () => {
    const make = (supportEmail: string | null) =>
      createApp({ tokenVerifier: null, allowedEmailDomains: ["cuiatd.edu.pk"], lookupAccount: async () => ({ role: "member", accountStatus: "active" }), supportEmail });
    expect((await request(make("help@example.test")).get("/api/v1/auth/config")).body.supportEmail).toBe("help@example.test");
    expect((await request(make(null)).get("/api/v1/auth/config")).body.supportEmail).toBeNull();
  });
});
