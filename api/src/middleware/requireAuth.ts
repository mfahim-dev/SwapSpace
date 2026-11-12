import type { RequestHandler } from "express";
import { isAllowedEmail } from "../lib/auth/emailDomain.js";
import type { TokenVerifier } from "../lib/auth/tokenVerifier.js";
import type { AccountLookup } from "../lib/auth/types.js";
import { AppError } from "../utils/AppError.js";


// The message a suspended student sees. With a support address (SUPPORT_EMAIL) it says where to write.
export function suspendedMessage(supportEmail?: string | null): string {
  return supportEmail
    ? `Your account is suspended. If you think this is a mistake, email ${supportEmail}.`
    : "Your account is suspended. Contact a SwapSpace admin if you think this is a mistake.";
}

interface RequireAuthOptions {
  verifier: TokenVerifier | null;
  allowedEmailDomains: readonly string[];
  lookupAccount: AccountLookup;
  supportEmail?: string | null; // shown to suspended students (SUPPORT_EMAIL)
}

// Builds the middleware every signed-in route goes through. In order:
//   1. a Bearer token must be present              -> else 401 UNAUTHENTICATED
//   2. the token must be genuine (signature etc.)  -> else 401 INVALID_TOKEN / TOKEN_EXPIRED
//   3. the email must be from our campus           -> else 403 EMAIL_DOMAIN_NOT_ALLOWED
//   4. the account must not be suspended           -> else 403 ACCOUNT_SUSPENDED
// On success: req.auth = { userId, email, role } for the controllers after it.
// All settings are parameters so tests can pass their own.
export function createRequireAuth({
  verifier,
  allowedEmailDomains,
  lookupAccount,
  supportEmail,
}: RequireAuthOptions): RequestHandler {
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

    // Role and status come from OUR database on every request, never from the token or
    // the request. So a suspension or role change takes effect on the very next request.
    const account = await lookupAccount(user);
    if (account.accountStatus === "suspended") {
      throw new AppError(
        403,
        "ACCOUNT_SUSPENDED",
        suspendedMessage(supportEmail),
      );
    }

    req.auth = { ...user, role: account.role };
    next();
  };
}
