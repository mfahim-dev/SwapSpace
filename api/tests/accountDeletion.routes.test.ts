import request from "supertest";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import {
  cancelDeletion,
  getDeletionStatus,
  scheduleDeletion,
  sendDeletionCode,
  verifyDeletionCode,
} from "../src/services/accountDeletion.service.js";
import { getOrCreateMyProfile } from "../src/services/profile.service.js";
import { createTestAuth, SARA_ID } from "./helpers/testAuth.js";

// The services are fakes; the routing, token checks and the "leaving" gate are real.
vi.mock("../src/services/accountDeletion.service.js", () => ({
  getDeletionStatus: vi.fn(),
  sendDeletionCode: vi.fn(),
  verifyDeletionCode: vi.fn(),
  scheduleDeletion: vi.fn(),
  cancelDeletion: vi.fn(),
  finishDueDeletions: vi.fn(),
  purgeStaleDeletionCodes: vi.fn(),
}));
vi.mock("../src/services/profile.service.js", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../src/services/profile.service.js")>()),
  getOrCreateMyProfile: vi.fn(),
}));

let auth: Awaited<ReturnType<typeof createTestAuth>>;
beforeAll(async () => {
  auth = await createTestAuth();
});
beforeEach(() => {
  auth.resetAccounts();
  vi.mocked(getOrCreateMyProfile).mockReset().mockResolvedValue({ id: SARA_ID } as never);
  vi.mocked(getDeletionStatus).mockReset().mockResolvedValue({ status: "none" } as never);
  vi.mocked(sendDeletionCode).mockReset().mockResolvedValue({ sentTo: "sara.test@cuiatd.edu.pk", expiresAt: "x" });
  vi.mocked(verifyDeletionCode).mockReset().mockResolvedValue({ verifiedUntil: "x" });
  vi.mocked(scheduleDeletion).mockReset().mockResolvedValue({ deletionDueAt: "2026-11-30T10:00:00.000Z" });
  vi.mocked(cancelDeletion).mockReset().mockResolvedValue({ status: "none" });
});

describe("deletion routes", () => {
  it("need sign-in", async () => {
    const res = await request(auth.app).get("/api/v1/me/deletion");
    expect(res.status).toBe(401);
  });

  it("send the code (202), verify it (spaces allowed), schedule and cancel", async () => {
    const bearer = await auth.bearer();
    expect((await request(auth.app).post("/api/v1/me/deletion/code").set("Authorization", bearer)).status).toBe(202);

    const verify = await request(auth.app)
      .post("/api/v1/me/deletion/code/verify")
      .set("Authorization", bearer)
      .send({ code: "482 913" });
    expect(verify.status).toBe(200);
    expect(vi.mocked(verifyDeletionCode).mock.calls[0]![1]).toBe("482913");

    expect((await request(auth.app).post("/api/v1/me/deletion").set("Authorization", bearer)).body).toEqual({
      deletionDueAt: "2026-11-30T10:00:00.000Z",
    });
    expect((await request(auth.app).post("/api/v1/me/deletion/cancel").set("Authorization", bearer)).status).toBe(200);
  });

  it("a code that isn't 6 digits is a 400 with the field message", async () => {
    const res = await request(auth.app)
      .post("/api/v1/me/deletion/code/verify")
      .set("Authorization", await auth.bearer())
      .send({ code: "12ab" });
    expect(res.status).toBe(400);
    expect(JSON.stringify(res.body)).toContain("The code is 6 digits");
    expect(verifyDeletionCode).not.toHaveBeenCalled();
  });

  it("passes the password time from the token's amr claim, never from the body", async () => {
    const at = Math.floor(Date.now() / 1000);
    const bearer = await auth.bearer({
      claims: { email: "sara.test@cuiatd.edu.pk", amr: [{ method: "password", timestamp: at }] },
    });
    await request(auth.app).post("/api/v1/me/deletion").set("Authorization", bearer).send({ passwordAt: 1 });
    expect(vi.mocked(scheduleDeletion).mock.calls[0]![0]).toMatchObject({ userId: SARA_ID, passwordAt: at });
  });
});

describe("while the account waits to be deleted (D6)", () => {
  beforeEach(() => auth.setAccount(SARA_ID, { deletionDueAt: new Date("2026-11-30T10:00:00.000Z") }));

  it("only GET /me, GET /me/deletion and Keep my account work", async () => {
    const bearer = await auth.bearer();
    expect((await request(auth.app).get("/api/v1/me").set("Authorization", bearer)).status).toBe(200);
    expect((await request(auth.app).get("/api/v1/me/deletion").set("Authorization", bearer)).status).toBe(200);
    expect((await request(auth.app).post("/api/v1/me/deletion/cancel").set("Authorization", bearer)).status).toBe(200);
  });

  it("everything else answers 403 ACCOUNT_DELETION_SCHEDULED with the date", async () => {
    const bearer = await auth.bearer();
    for (const [method, path] of [
      ["get", "/api/v1/listings"],
      ["patch", "/api/v1/me"],
      ["post", "/api/v1/me/deletion/code"],
      ["get", "/api/v1/exchange-requests"],
    ] as const) {
      const res = await request(auth.app)[method](path).set("Authorization", bearer);
      expect(res.status, `${method} ${path}`).toBe(403);
      expect(res.body.error).toMatchObject({
        code: "ACCOUNT_DELETION_SCHEDULED",
        details: { deletionDueAt: "2026-11-30T10:00:00.000Z" },
      });
    }
  });
});

describe("after the account was deleted", () => {
  it("an old token gets 401 ACCOUNT_DELETED", async () => {
    auth.setAccount(SARA_ID, { deletedAt: new Date("2026-11-30T11:00:00.000Z") });
    const res = await request(auth.app).get("/api/v1/me").set("Authorization", await auth.bearer());
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe("ACCOUNT_DELETED");
  });
});
