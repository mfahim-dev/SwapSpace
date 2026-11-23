import { createRemoteJWKSet, errors, jwtVerify, type JWTVerifyGetKey } from "jose";
import { env } from "../../config/env.js";
import { AppError } from "../../utils/AppError.js";

// Who is calling, as proven by a verified token. Never taken from the request body.
export interface AuthUser {
  userId: string;
  email: string;
  // When this session last proved the password (Supabase's "amr" claim, seconds since 1970).
  // Used to confirm a sensitive step, e.g. deleting the account (docs/account-deletion.md D4).
  passwordAt?: number | null;
}

// Supabase lists how the session was proven: [{ method: "password", timestamp: 1700000000 }, ...]
export function passwordTimestamp(amr: unknown): number | null {
  if (!Array.isArray(amr)) return null;
  let latest: number | null = null;
  for (const entry of amr) {
    if (entry && typeof entry === "object" && (entry as { method?: unknown }).method === "password") {
      const at = (entry as { timestamp?: unknown }).timestamp;
      if (typeof at === "number" && Number.isFinite(at) && (latest === null || at > latest)) latest = at;
    }
  }
  return latest;
}

export type TokenVerifier = (token: string) => Promise<AuthUser>;

interface VerifierOptions {
  // Where the public keys come from (Supabase's JWKS in real use, a local key in tests).
  keys: JWTVerifyGetKey;
  // Who must have issued the token, e.g. https://abcd.supabase.co/auth/v1
  issuer: string;
}

// Builds a function that turns a raw JWT into an AuthUser, or throws a 401 AppError.
export function createTokenVerifier({ keys, issuer }: VerifierOptions): TokenVerifier {
  return async (token) => {
    try {
      const { payload } = await jwtVerify(token, keys, {
        issuer,
        audience: "authenticated", // Supabase puts this on tokens of signed-in users
        algorithms: ["ES256", "RS256"], // asymmetric only: never accept "none" or a shared secret
      });

      if (typeof payload.sub !== "string" || typeof payload.email !== "string" || !payload.email) {
        throw new AppError(401, "INVALID_TOKEN", "Token is missing the user id or email");
      }
      if (payload.is_anonymous === true) {
        throw new AppError(401, "INVALID_TOKEN", "Anonymous sessions cannot use SwapSpace");
      }

      const passwordAt = passwordTimestamp(payload.amr);
      // Only present when the token says so, so every other caller sees the same { userId, email }.
      return { userId: payload.sub, email: payload.email.toLowerCase(), ...(passwordAt ? { passwordAt } : {}) };
    } catch (err) {
      if (err instanceof AppError) throw err;
      if (err instanceof errors.JWTExpired) {
        // A separate code lets the client know it should refresh the session, not log out.
        throw new AppError(401, "TOKEN_EXPIRED", "Your session has expired, please sign in again");
      }
      // Bad signature, wrong issuer/audience, garbage string, unknown key...
      // Same answer for all of them so attackers learn nothing about why it failed.
      throw new AppError(401, "INVALID_TOKEN", "Invalid access token");
    }
  };
}

// The verifier the running API uses. Null when SUPABASE_URL isn't set (tests, CI).
// createRemoteJWKSet downloads the keys once and caches them, so this isn't a network
// call per request.
export const supabaseTokenVerifier: TokenVerifier | null = env.SUPABASE_URL
  ? createTokenVerifier({
      keys: createRemoteJWKSet(new URL("/auth/v1/.well-known/jwks.json", env.SUPABASE_URL)),
      issuer: new URL("/auth/v1", env.SUPABASE_URL).href,
    })
  : null;
