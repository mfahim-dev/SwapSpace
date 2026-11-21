import express from "express";
import { rateLimit } from "express-rate-limit";
import request from "supertest";
import { beforeAll, describe, expect, it } from "vitest";
import type { CryptoKey } from "jose";
import type { TokenVerifier } from "../src/lib/auth/tokenVerifier.js";
import { createGlobalLimiter, tooMany } from "../src/middleware/rateLimit.js";
import { createTestAuth, type TokenOverrides } from "./helpers/testAuth.js";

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

// The global limit counts per signed-in student (genuine token) and per IP otherwise, so a
// whole campus behind one Wi-Fi IP doesn't share one bucket. All requests below come from the
// same IP (supertest's 127.0.0.1), like students on campus Wi-Fi.
describe("global limit: per student, not per campus IP", () => {
  const ALI_ID = "5d1c2b7e-3f4a-4b6c-8d9e-0a1b2c3d4e5f"; // fictional
  let verifier: TokenVerifier;
  let makeToken: (overrides?: TokenOverrides) => Promise<string>;
  let otherPrivateKey: CryptoKey;

  beforeAll(async () => {
    ({ verifier, makeToken, otherPrivateKey } = await createTestAuth());
  });

  // A fresh app (fresh counters) with a limit of 2 per minute.
  function limitedApp() {
    const app = express();
    app.use(createGlobalLimiter({ verifier, limit: 2, enabled: true }));
    app.get("/ping", (_req, res) => res.status(200).json({ ok: true }));
    return request(app);
  }

  async function statuses(agent: ReturnType<typeof limitedApp>, authorization: string | null, times: number) {
    const result: number[] = [];
    for (let i = 0; i < times; i++) {
      const req = agent.get("/ping");
      if (authorization) req.set("Authorization", authorization);
      result.push((await req).status);
    }
    return result;
  }

  it("gives each signed-in student their own allowance on the same IP", async () => {
    const agent = limitedApp();
    const sara = `Bearer ${await makeToken()}`;
    const ali = `Bearer ${await makeToken({ subject: ALI_ID, claims: { email: "ali.test@cuiatd.edu.pk" } })}`;

    expect(await statuses(agent, sara, 3)).toEqual([200, 200, 429]);
    expect(await statuses(agent, ali, 2)).toEqual([200, 200]); // Sara's limit doesn't block Ali
    expect(await statuses(agent, null, 2)).toEqual([200, 200]); // nor a signed-out visitor
  });

  it("counts signed-out requests per IP", async () => {
    const agent = limitedApp();
    expect(await statuses(agent, null, 3)).toEqual([200, 200, 429]);
    // A signed-in student on the same Wi-Fi still gets through.
    expect(await statuses(agent, `Bearer ${await makeToken()}`, 1)).toEqual([200]);
  });

  it("puts fake tokens in the IP bucket, so inventing user ids doesn't give fresh allowances", async () => {
    const agent = limitedApp();
    // Signed with an attacker's own key, each claiming a different user id.
    const forged = async (n: number) =>
      `Bearer ${await makeToken({ key: otherPrivateKey, subject: `00000000-0000-4000-8000-00000000000${n}` })}`;
    expect(await statuses(agent, await forged(1), 1)).toEqual([200]);
    expect(await statuses(agent, await forged(2), 1)).toEqual([200]);
    expect(await statuses(agent, await forged(3), 1)).toEqual([429]);
    expect(await statuses(agent, "Bearer not-a-jwt", 1)).toEqual([429]); // same IP bucket
  });

  it("counts an expired token by IP too", async () => {
    const agent = limitedApp();
    const expired = `Bearer ${await makeToken({ expiresIn: Math.floor(Date.now() / 1000) - 60 })}`;
    expect(await statuses(agent, expired, 2)).toEqual([200, 200]);
    expect(await statuses(agent, null, 1)).toEqual([429]);
  });
});
