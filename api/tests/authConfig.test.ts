import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";

describe("GET /api/v1/auth/config", () => {
  it("is public and returns the allowed email domains", async () => {
    const app = createApp({
      tokenVerifier: null,
      allowedEmailDomains: ["cuiatd.edu.pk"],
      supportEmail: null,
      lookupAccount: async () => ({ role: "member", accountStatus: "active" }),
    });

    const res = await request(app).get("/api/v1/auth/config");

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ allowedEmailDomains: ["cuiatd.edu.pk"], supportEmail: null });
  });
});
