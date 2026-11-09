import { rateLimit, type RateLimitRequestHandler } from "express-rate-limit";
import type { Request } from "express";
import { env } from "../config/env.js";

// Rate limiting (security: abuse and DoS/DDoS protection). Two buckets:
//   - a generous GLOBAL per-IP limit on everything, as a flood brake;
//   - a tighter per-USER limit on the exchange WRITE routes, where repeated actions
//     (propose/withdraw/share/remove loops) would otherwise spam the other participant.
//
// Keys: the global limit is per client IP (so it needs the real IP — see TRUST_PROXY in
// env.ts). The exchange-write limit is per signed-in user id, so changing IP doesn't help
// and one noisy account can't drag everyone else down.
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

// All /api/v1 traffic, per IP. High enough that normal browsing never notices.
export const globalLimiter: RateLimitRequestHandler = rateLimit({
  windowMs: WINDOW_MS,
  limit: 300, // ~5 requests/second sustained, per IP
  standardHeaders: "draft-7",
  legacyHeaders: false,
  skip,
  handler: (_req, res) => {
    res.status(429).json(tooMany("Too many requests. Please slow down and try again in a minute."));
  },
});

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
