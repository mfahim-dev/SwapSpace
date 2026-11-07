import type { RequestHandler } from "express";
import type { TokenVerifier } from "../lib/auth/tokenVerifier.js";
import { isAllowedEmail } from "../lib/auth/emailDomain.js";
import { AppError } from "../utils/AppError.js";

// Builds middleware that only lets requests with a valid "Authorization: Bearer <jwt>" through.
// It also enforces the campus rule: only emails from allowedEmailDomains get in.
// On success it sets req.auth = { userId, email } for the controllers after it.
// Both settings are parameters so tests can pass their own.
export function createRequireAuth(
  verifier: TokenVerifier | null,
  allowedEmailDomains: readonly string[],
): RequestHandler {
  return async (req, _res, next) => {
    if (!verifier) {
      throw new AppError(503, "AUTH_NOT_CONFIGURED", "Sign-in is not configured on this server");
    }

    const header = req.get("authorization");
    const match = header?.match(/^Bearer\s+(\S+)$/i);
    if (!match) {
      throw new AppError(401, "UNAUTHENTICATED", "Sign in to use this endpoint");
    }

    const user = await verifier(match[1]!);

    // The token is genuine (we know who they are), but they aren't from our campus:
    // that's 403 "forbidden", not 401 "who are you?".
    if (!isAllowedEmail(user.email, allowedEmailDomains)) {
      throw new AppError(
        403,
        "EMAIL_DOMAIN_NOT_ALLOWED",
        "SwapSpace is only open to university email addresses",
        { allowedDomains: allowedEmailDomains },
      );
    }

    req.auth = user;
    next();
  };
}
