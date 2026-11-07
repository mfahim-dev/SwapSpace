import type { RequestHandler } from "express";
import type { TokenVerifier } from "../lib/auth/tokenVerifier.js";
import { AppError } from "../utils/AppError.js";

// Builds middleware that only lets requests with a valid "Authorization: Bearer <jwt>" through.
// On success it sets req.auth = { userId, email } for the controllers after it.
// The verifier is a parameter so tests can pass one that trusts a local test key.
export function createRequireAuth(verifier: TokenVerifier | null): RequestHandler {
  return async (req, _res, next) => {
    if (!verifier) {
      throw new AppError(503, "AUTH_NOT_CONFIGURED", "Sign-in is not configured on this server");
    }

    const header = req.get("authorization");
    const match = header?.match(/^Bearer\s+(\S+)$/i);
    if (!match) {
      throw new AppError(401, "UNAUTHENTICATED", "Sign in to use this endpoint");
    }

    req.auth = await verifier(match[1]!);
    next();
  };
}
