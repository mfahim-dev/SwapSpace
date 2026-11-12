import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT, type CryptoKey } from "jose";
import { createApp } from "../../src/app.js";
import { createTokenVerifier } from "../../src/lib/auth/tokenVerifier.js";
import type { AccountInfo } from "../../src/lib/auth/types.js";

// Shared test setup: plays the role of Supabase by signing real ES256 tokens with a
// locally generated key. The app under test only ever sees the PUBLIC key.
// All users and emails here are fictional.

export const TEST_ISSUER = "https://test-project.supabase.co/auth/v1";
export const SARA_ID = "0b6f3a52-6a4e-4c8e-9d1e-2f6c1b9a7e11";
export const SARA_EMAIL = "sara.test@cuiatd.edu.pk";

export interface TokenOverrides {
  key?: CryptoKey;
  subject?: string;
  issuer?: string;
  audience?: string;
  expiresIn?: string | number;
  claims?: Record<string, unknown>;
}

export async function createTestAuth() {
  const pair = await generateKeyPair("ES256");
  const otherPrivateKey = (await generateKeyPair("ES256")).privateKey; // an attacker's own key

  const jwk = { ...(await exportJWK(pair.publicKey)), kid: "test-key", alg: "ES256" };
  const verifier = createTokenVerifier({
    keys: createLocalJWKSet({ keys: [jwk] }),
    issuer: TEST_ISSUER,
  });
  // Pretend "profiles" table for role/status. Anyone not listed is an active member,
  // which is exactly what the real lookup gives a brand-new user.
  const accounts = new Map<string, AccountInfo>();
  const app = createApp({
    tokenVerifier: verifier,
    allowedEmailDomains: ["cuiatd.edu.pk"],
    supportEmail: null, // never the developer's own .env value
    lookupAccount: async ({ userId }) =>
      accounts.get(userId) ?? { role: "member", accountStatus: "active" },
  });

  function setAccount(userId: string, account: Partial<AccountInfo>) {
    accounts.set(userId, { role: "member", accountStatus: "active", ...account });
  }

  // Builds a token shaped like a Supabase access token (Sara by default).
  function makeToken({
    key = pair.privateKey,
    subject = SARA_ID,
    issuer = TEST_ISSUER,
    audience = "authenticated",
    expiresIn = "1h",
    claims = { email: "Sara.Test@CUIATD.edu.pk" },
  }: TokenOverrides = {}) {
    return new SignJWT(claims)
      .setProtectedHeader({ alg: "ES256", kid: "test-key" })
      .setSubject(subject)
      .setIssuer(issuer)
      .setAudience(audience)
      .setIssuedAt()
      .setExpirationTime(expiresIn)
      .sign(key);
  }

  async function bearer(overrides?: TokenOverrides) {
    return `Bearer ${await makeToken(overrides)}`;
  }

  return { app, verifier, makeToken, bearer, otherPrivateKey, setAccount, resetAccounts: () => accounts.clear() };
}
