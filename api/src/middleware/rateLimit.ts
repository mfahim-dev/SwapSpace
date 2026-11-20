import { ipKeyGenerator, rateLimit, type RateLimitRequestHandler } from "express-rate-limit";
import type { Request } from "express";
import { env } from "../config/env.js";
import type { TokenVerifier } from "../lib/auth/tokenVerifier.js";

// Rate limiting (security: abuse and DoS/DDoS protection). Two buckets:
//   - a generous GLOBAL limit on everything, as a flood brake;
//   - a tighter per-USER limit on the exchange WRITE routes, where repeated actions
//     (propose/withdraw/share/remove loops) would otherwise spam the other participant.
//
// Keys: the global limit is per signed-in user when the request carries a GENUINE token, and
// per client IP otherwise (needs the real IP — see TRUST_PROXY in env.ts). Per user because a
// whole campus Wi-Fi reaches us from one IP: 300/min per IP would block everyone at ~30–50
// active students. The exchange-write limit is always per user id, so changing IP doesn't
// help and one noisy account can't drag everyone else down.
//
// Store: in-memory (per process). Fine for a single-instance pilot. If the API is ever run
// as several instances, move to a shared store (e.g. Redis) so the limit is global.
//
// Skipped entirely under NODE_ENV=test, so the test suite's many fast requests don't trip it.

const skip = () => env.NODE_ENV === "test";

// One JSON shape for a 429, matching the API's error format.
export const tooMany = (message: string) => ({
  error: { code: "RATE_LIMITED", message, details: null },
});

const WINDOW_MS = 60_000; // one minute

// The bucket a request counts against: "user:<id>" when its Bearer token is genuine, else
// "ip:<address>". The token is VERIFIED here (signature, issuer, expiry), never just decoded:
// otherwise anyone could invent a new user id per request and get a fresh bucket each time.
// Fake, expired or missing tokens all share their IP's bucket. (requireAuth verifies again
// later; with the cached public keys that's a fraction of a millisecond.)
export async function rateLimitKey(req: Request, verifier: TokenVerifier | null): Promise<string> {
  const token = req.get("authorization")?.match(/^Bearer\s+(\S+)$/i)?.[1];
  if (token && verifier) {
    try {
      return `user:${(await verifier(token)).userId}`;
    } catch {
      // Not a genuine token: counted by IP below. requireAuth gives the real 401 later.
    }
  }
  return `ip:${ipKeyGenerator(req.ip ?? "unknown")}`;
}

interface GlobalLimiterOptions {
  verifier: TokenVerifier | null;
  limit?: number; // per minute, per bucket
  enabled?: boolean; // off under NODE_ENV=test by default; tests turn it on to check it
}

// All /api/v1 traffic. High enough that normal browsing never notices.
export function createGlobalLimiter({
  verifier,
  limit = 300, // ~5 requests/second sustained, per student (or per IP when signed out)
  enabled = env.NODE_ENV !== "test",
}: GlobalLimiterOptions): RateLimitRequestHandler {
  return rateLimit({
    windowMs: WINDOW_MS,
    limit,
    standardHeaders: "draft-7",
    legacyHeaders: false,
    skip: () => !enabled,
    keyGenerator: (req) => rateLimitKey(req, verifier),
    handler: (_req, res) => {
      res.status(429).json(tooMany("Too many requests. Please slow down and try again in a minute."));
    },
  });
}

// Changes to exchanges (create/accept/reject/withdraw/status/meeting/contact), per user.
// Read requests (GET) are not limited here — only the writes that affect someone else.
export const exchangeWriteLimiter: RateLimitRequestHandler = rateLimit({
  windowMs: WINDOW_MS,
  limit: 40, // generous for real use; blocks scripted loops
  standardHeaders: "draft-7",
  legacyHeaders: false,
  skip,
  // Per signed-in user (requireAuth runs first, so req.auth is set); fall back to IP.
  keyGenerator: (req: Request) => req.auth?.userId ?? req.ip ?? "unknown",
  handler: (_req, res) => {
    res
      .status(429)
      .json(tooMany("You're doing that too fast. Wait a moment before changing more exchanges."));
  },
  // We key by user id, not IP, so the IPv6/trust-proxy IP checks don't apply.
  validate: { keyGeneratorIpFallback: false },
});
