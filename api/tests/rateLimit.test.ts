import express from "express";
import { rateLimit } from "express-rate-limit";
import request from "supertest";
import { describe, expect, it } from "vitest";
import { tooMany } from "../src/middleware/rateLimit.js";

// The real limiters are skipped under NODE_ENV=test (so the suite's many fast requests don't
// trip them). This test builds a tiny app with the SAME 429 response shape and a low limit,
// to prove the behaviour and pin the error contract clients rely on ({ error: { code, ... } }).

describe("rate limiting", () => {
  it("returns 429 with the RATE_LIMITED error shape once the limit is exceeded", async () => {
    const app = express();
    app.use(
      rateLimit({
        windowMs: 60_000,
        limit: 2,
        standardHeaders: "draft-7",
        legacyHeaders: false,
        skip: () => false, // force it on for the test
        handler: (_req, res) => res.status(429).json(tooMany("slow down")),
      }),
    );
    app.get("/ping", (_req, res) => res.status(200).json({ ok: true }));

    const agent = request(app);
    expect((await agent.get("/ping")).status).toBe(200);
    expect((await agent.get("/ping")).status).toBe(200);

    const blocked = await agent.get("/ping");
    expect(blocked.status).toBe(429);
    expect(blocked.body).toEqual({ error: { code: "RATE_LIMITED", message: "slow down", details: null } });
    // Standard rate-limit headers are present, so clients can back off politely.
    expect(blocked.headers).toHaveProperty("ratelimit");
  });

  it("tooMany() matches the API's error envelope", () => {
    expect(tooMany("x")).toEqual({ error: { code: "RATE_LIMITED", message: "x", details: null } });
  });
});
