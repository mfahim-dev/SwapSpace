import type { CryptoKey } from "jose";
import request from "supertest";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app.js";
import { getOrCreateMyProfile, type MyProfile } from "../src/services/profile.service.js";
import { createTestAuth, SARA_EMAIL, SARA_ID, type TokenOverrides } from "./helpers/testAuth.js";

// The database part is replaced with a fake; everything else (token checks, routing,
// error format) is the real code.
vi.mock("../src/services/profile.service.js", () => ({ getOrCreateMyProfile: vi.fn() }));
const getOrCreateMyProfileMock = vi.mocked(getOrCreateMyProfile);

let app: ReturnType<typeof createApp>;
let makeToken: (overrides?: TokenOverrides) => Promise<string>;
let otherPrivateKey: CryptoKey; // an attacker's own key

beforeAll(async () => {
  ({ app, makeToken, otherPrivateKey } = await createTestAuth());
});

beforeEach(() => {
  getOrCreateMyProfileMock.mockReset();
});

const saraProfile: MyProfile = {
  id: SARA_ID,
  email: SARA_EMAIL,
  displayName: null,
  bio: null,
  savedContacts: { whatsapp: null, instagram: null },
  campus: null,
  headline: null,
  programme: null,
  semester: null,
  languages: [],
  gender: null,
  visibility: { programme: "everyone", semester: "everyone", languages: "everyone", gender: "only_me" },
  suggested: { programme: null, semester: null },
  emailNotifications: true,
  photo: { url: null, visibility: "partners", pending: null, decision: null, configured: false },
  role: "member",
  accountStatus: "active",
  viewerCan: { moderate: false, administer: false, manageAdmins: false },
  isSuperAdmin: false,
  deletion: null,
  createdAt: "2026-11-07T10:00:00.000Z",
  updatedAt: "2026-11-07T10:00:00.000Z",
};

describe("GET /api/v1/me", () => {
  it("returns 401 UNAUTHENTICATED without an Authorization header", async () => {
    const res = await request(app).get("/api/v1/me");

    expect(res.status).toBe(401);
    expect(res.body).toEqual({
      error: { code: "UNAUTHENTICATED", message: "Sign in to use this endpoint", details: null },
    });
    expect(getOrCreateMyProfileMock).not.toHaveBeenCalled();
  });

  it("returns 401 when the header is not a Bearer token", async () => {
    const res = await request(app).get("/api/v1/me").set("Authorization", "Basic abc123");

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe("UNAUTHENTICATED");
  });

  it("returns 200 with the profile, using the identity from the token", async () => {
    getOrCreateMyProfileMock.mockResolvedValue(saraProfile);

    const res = await request(app)
      .get("/api/v1/me")
      .set("Authorization", `Bearer ${await makeToken()}`);

    expect(res.status).toBe(200);
    expect(res.body).toEqual(saraProfile);
    // The id comes from the token's "sub"; the email is normalised to lowercase.
    expect(getOrCreateMyProfileMock).toHaveBeenCalledWith({
      userId: SARA_ID,
      email: SARA_EMAIL,
      role: "member",
    });
  });

  it("ignores a user id sent in the query or body", async () => {
    getOrCreateMyProfileMock.mockResolvedValue(saraProfile);

    await request(app)
      .get("/api/v1/me?userId=someone-else")
      .set("Authorization", `Bearer ${await makeToken()}`);

    expect(getOrCreateMyProfileMock).toHaveBeenCalledWith(
      expect.objectContaining({ userId: SARA_ID }),
    );
  });
});

describe("token verification", () => {
  async function getMeWith(token: string) {
    return request(app).get("/api/v1/me").set("Authorization", `Bearer ${token}`);
  }

  it("rejects a token signed by a different key (forged)", async () => {
    const res = await getMeWith(await makeToken({ key: otherPrivateKey }));
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe("INVALID_TOKEN");
  });

  it("rejects a token whose payload was edited after signing", async () => {
    const [header, , signature] = (await makeToken()).split(".");
    const fakePayload = Buffer.from(
      JSON.stringify({ sub: SARA_ID, email: "x@y.z", role: "admin" }),
    ).toString("base64url");

    const res = await getMeWith(`${header}.${fakePayload}.${signature}`);
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe("INVALID_TOKEN");
  });

  it("returns TOKEN_EXPIRED for an expired token", async () => {
    const res = await getMeWith(await makeToken({ expiresIn: Math.floor(Date.now() / 1000) - 60 }));
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe("TOKEN_EXPIRED");
  });

  it("rejects a token from another issuer (another Supabase project)", async () => {
    const res = await getMeWith(await makeToken({ issuer: "https://evil.supabase.co/auth/v1" }));
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe("INVALID_TOKEN");
  });

  it("rejects a token without the 'authenticated' audience", async () => {
    const res = await getMeWith(await makeToken({ audience: "anon" }));
    expect(res.status).toBe(401);
  });

  it("rejects a token without an email", async () => {
    const res = await getMeWith(await makeToken({ claims: {} }));
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe("INVALID_TOKEN");
  });

  it("rejects anonymous Supabase sessions", async () => {
    const res = await getMeWith(
      await makeToken({ claims: { email: "anon.test@cuiatd.edu.pk", is_anonymous: true } }),
    );
    expect(res.status).toBe(401);
  });

  it("rejects a random string", async () => {
    const res = await getMeWith("not-a-jwt");
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe("INVALID_TOKEN");
  });
});

describe("campus email rule", () => {
  it.each(["outsider@gmail.com", "ali@evilcuiatd.edu.pk", "ali@cuiatd.edu.pk.evil.com"])(
    "returns 403 EMAIL_DOMAIN_NOT_ALLOWED for %s",
    async (email) => {
      const res = await request(app)
        .get("/api/v1/me")
        .set("Authorization", `Bearer ${await makeToken({ claims: { email } })}`);

      expect(res.status).toBe(403);
      expect(res.body).toEqual({
        error: {
          code: "EMAIL_DOMAIN_NOT_ALLOWED",
          message: "SwapSpace is only open to university email addresses",
          details: { allowedDomains: ["cuiatd.edu.pk"] },
        },
      });
      // Outsiders never get a profile row.
      expect(getOrCreateMyProfileMock).not.toHaveBeenCalled();
    },
  );
});

describe("when sign-in is not configured", () => {
  it("returns 503 AUTH_NOT_CONFIGURED instead of letting requests through", async () => {
    const lookupAccount = vi.fn();
    const res = await request(createApp({ tokenVerifier: null, lookupAccount }))
      .get("/api/v1/me")
      .set("Authorization", "Bearer whatever");

    expect(res.status).toBe(503);
    expect(res.body.error.code).toBe("AUTH_NOT_CONFIGURED");
    expect(lookupAccount).not.toHaveBeenCalled();
  });
});
