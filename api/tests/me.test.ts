import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT, type CryptoKey } from "jose";
import request from "supertest";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app.js";
import { createTokenVerifier } from "../src/lib/auth/tokenVerifier.js";
import { getOrCreateMyProfile, type MyProfile } from "../src/services/profile.service.js";

// The database part is replaced with a fake; everything else (token checks, routing,
// error format) is the real code.
vi.mock("../src/services/profile.service.js", () => ({ getOrCreateMyProfile: vi.fn() }));
const getOrCreateMyProfileMock = vi.mocked(getOrCreateMyProfile);

const ISSUER = "https://test-project.supabase.co/auth/v1";
// Fictional test user. Emails in these tests are made up, never real students.
const SARA_ID = "0b6f3a52-6a4e-4c8e-9d1e-2f6c1b9a7e11";

let privateKey: CryptoKey; // plays the role of Supabase (signs tokens)
let otherPrivateKey: CryptoKey; // plays an attacker with their own key
let app: ReturnType<typeof createApp>;

beforeAll(async () => {
  const pair = await generateKeyPair("ES256");
  privateKey = pair.privateKey;
  otherPrivateKey = (await generateKeyPair("ES256")).privateKey;

  // The API only ever sees the PUBLIC key, exactly like Supabase's JWKS.
  const jwk = { ...(await exportJWK(pair.publicKey)), kid: "test-key", alg: "ES256" };
  const verifier = createTokenVerifier({
    keys: createLocalJWKSet({ keys: [jwk] }),
    issuer: ISSUER,
  });
  app = createApp({ tokenVerifier: verifier, allowedEmailDomains: ["cuiatd.edu.pk"] });
});

beforeEach(() => {
  getOrCreateMyProfileMock.mockReset();
});

interface TokenOverrides {
  key?: CryptoKey;
  issuer?: string;
  audience?: string;
  expiresIn?: string | number;
  claims?: Record<string, unknown>;
}

// Builds a token shaped like a Supabase access token.
function makeToken({
  key = privateKey,
  issuer = ISSUER,
  audience = "authenticated",
  expiresIn = "1h",
  claims = { email: "Sara.Test@CUIATD.edu.pk" },
}: TokenOverrides = {}) {
  return new SignJWT(claims)
    .setProtectedHeader({ alg: "ES256", kid: "test-key" })
    .setSubject(SARA_ID)
    .setIssuer(issuer)
    .setAudience(audience)
    .setIssuedAt()
    .setExpirationTime(expiresIn)
    .sign(key);
}

const saraProfile: MyProfile = {
  id: SARA_ID,
  email: "sara.test@cuiatd.edu.pk",
  displayName: null,
  bio: null,
  role: "member",
  accountStatus: "active",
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
      email: "sara.test@cuiatd.edu.pk",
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
    const res = await request(createApp({ tokenVerifier: null }))
      .get("/api/v1/me")
      .set("Authorization", "Bearer whatever");

    expect(res.status).toBe(503);
    expect(res.body.error.code).toBe("AUTH_NOT_CONFIGURED");
  });
});
