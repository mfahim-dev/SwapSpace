import express, { type RequestHandler } from "express";
import request from "supertest";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { createApp } from "../src/app.js";
import type { Role } from "../src/generated/prisma/enums.js";
import { errorHandler } from "../src/middleware/errorHandler.js";
import { requireRole } from "../src/middleware/requireRole.js";
import { getOrCreateMyProfile, updateMyProfile } from "../src/services/profile.service.js";
import { createTestAuth, SARA_EMAIL, SARA_ID, type TokenOverrides } from "./helpers/testAuth.js";

vi.mock("../src/services/profile.service.js", () => ({
  getOrCreateMyProfile: vi.fn(),
  updateMyProfile: vi.fn(),
}));
const getOrCreateMyProfileMock = vi.mocked(getOrCreateMyProfile);
const updateMyProfileMock = vi.mocked(updateMyProfile);

// ---------------------------------------------------------------------------
// requireRole on its own: a tiny app where we decide the signed-in user's role.
// ---------------------------------------------------------------------------
function appWithRoleGate(currentRole: Role | null, gate: RequestHandler) {
  const app = express();
  app.use((req, _res, next) => {
    if (currentRole) req.auth = { userId: SARA_ID, email: SARA_EMAIL, role: currentRole };
    next();
  });
  app.get("/protected", gate, (_req, res) => {
    res.json({ ok: true });
  });
  app.use(errorHandler);
  return app;
}

describe("requireRole", () => {
  it.each<[Role, number]>([
    ["member", 403],
    ["moderator", 403],
    ["admin", 200],
  ])('requireRole("admin"): %s gets %i', async (role, status) => {
    const res = await request(appWithRoleGate(role, requireRole("admin"))).get("/protected");
    expect(res.status).toBe(status);
  });

  it.each<[Role, number]>([
    ["member", 403],
    ["moderator", 200],
    ["admin", 200],
  ])('requireRole("moderator", "admin"): %s gets %i', async (role, status) => {
    const res = await request(appWithRoleGate(role, requireRole("moderator", "admin"))).get(
      "/protected",
    );
    expect(res.status).toBe(status);
  });

  it("uses the standard error format for 403", async () => {
    const res = await request(appWithRoleGate("member", requireRole("admin"))).get("/protected");

    expect(res.body).toEqual({
      error: { code: "FORBIDDEN", message: "You don't have permission to do this", details: null },
    });
  });

  it("fails closed with 401 if requireAuth didn't run first (wiring bug)", async () => {
    const res = await request(appWithRoleGate(null, requireRole("admin"))).get("/protected");
    expect(res.status).toBe(401);
  });
});

// ---------------------------------------------------------------------------
// Role and status inside requireAuth, through the real app.
// ---------------------------------------------------------------------------
let app: ReturnType<typeof createApp>;
let bearer: (overrides?: TokenOverrides) => Promise<string>;
let setAccount: Awaited<ReturnType<typeof createTestAuth>>["setAccount"];
let resetAccounts: () => void;

beforeAll(async () => {
  ({ app, bearer, setAccount, resetAccounts } = await createTestAuth());
});

beforeEach(() => {
  resetAccounts();
  getOrCreateMyProfileMock.mockReset();
  updateMyProfileMock.mockReset();
});

describe("suspended accounts", () => {
  it("are blocked from GET /me with 403 ACCOUNT_SUSPENDED", async () => {
    setAccount(SARA_ID, { accountStatus: "suspended" });

    const res = await request(app).get("/api/v1/me").set("Authorization", await bearer());

    expect(res.status).toBe(403);
    expect(res.body.error).toEqual({
      code: "ACCOUNT_SUSPENDED",
      message: "Your account is suspended. Contact a SwapSpace admin if you think this is a mistake.",
      details: null,
    });
    expect(getOrCreateMyProfileMock).not.toHaveBeenCalled();
  });

  it("are blocked from changing their profile too", async () => {
    setAccount(SARA_ID, { accountStatus: "suspended" });

    const res = await request(app)
      .patch("/api/v1/me")
      .set("Authorization", await bearer())
      .send({ displayName: "Still here" });

    expect(res.status).toBe(403);
    expect(updateMyProfileMock).not.toHaveBeenCalled();
  });

  it("even if they are an admin", async () => {
    setAccount(SARA_ID, { role: "admin", accountStatus: "suspended" });

    const res = await request(app).get("/api/v1/me").set("Authorization", await bearer());
    expect(res.status).toBe(403);
  });

  it("get access back on the very next request once reinstated (same token)", async () => {
    const token = await bearer();
    setAccount(SARA_ID, { accountStatus: "suspended" });
    expect((await request(app).get("/api/v1/me").set("Authorization", token)).status).toBe(403);

    setAccount(SARA_ID, { accountStatus: "active" });
    getOrCreateMyProfileMock.mockResolvedValue({} as never);
    expect((await request(app).get("/api/v1/me").set("Authorization", token)).status).toBe(200);
  });
});

describe("where the role comes from", () => {
  it("is read from our database and passed to controllers", async () => {
    setAccount(SARA_ID, { role: "moderator" });
    getOrCreateMyProfileMock.mockResolvedValue({} as never);

    await request(app).get("/api/v1/me").set("Authorization", await bearer());

    expect(getOrCreateMyProfileMock).toHaveBeenCalledWith(
      expect.objectContaining({ userId: SARA_ID, role: "moderator" }),
    );
  });

  it("ignores any role claim inside the token", async () => {
    getOrCreateMyProfileMock.mockResolvedValue({} as never);
    const token = await bearer({ claims: { email: SARA_EMAIL, role: "admin", app_role: "admin" } });

    await request(app).get("/api/v1/me").set("Authorization", token);

    expect(getOrCreateMyProfileMock).toHaveBeenCalledWith(
      expect.objectContaining({ role: "member" }),
    );
  });
});
