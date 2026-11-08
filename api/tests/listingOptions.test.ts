import request from "supertest";
import { beforeAll, describe, expect, it } from "vitest";
import { ExchangeMode, ListingType } from "../src/generated/prisma/enums.js";
import { createTestAuth } from "./helpers/testAuth.js";

let app: Awaited<ReturnType<typeof createTestAuth>>["app"];

beforeAll(async () => {
  ({ app } = await createTestAuth());
});

describe("GET /api/v1/listing-options", () => {
  it("is public and cacheable", async () => {
    const res = await request(app).get("/api/v1/listing-options");

    expect(res.status).toBe(200);
    expect(res.headers["cache-control"]).toBe("public, max-age=300");
  });

  it("lists every listing type with its rules, in display order", async () => {
    const res = await request(app).get("/api/v1/listing-options");

    expect(res.body.types.map((t: { value: string }) => t.value)).toEqual(Object.values(ListingType));
    expect(res.body.types[0]).toEqual({
      value: "physical_resource",
      label: "Physical item",
      description: expect.any(String),
      allowedExchangeModes: ["swap", "lend", "give_away"],
      requiresCondition: true,
      requiresRightsDeclaration: false,
    });
  });

  it("labels every exchange mode the database knows", async () => {
    const res = await request(app).get("/api/v1/listing-options");

    expect(res.body.exchangeModes.map((m: { value: string }) => m.value)).toEqual(Object.values(ExchangeMode));
    expect(res.body.exchangeModes).toContainEqual({
      value: "give_away",
      label: "Give away",
      description: "Free, nothing expected back",
    });
  });

  it("includes conditions, availability and text limits for form hints", async () => {
    const res = await request(app).get("/api/v1/listing-options");

    expect(res.body.conditions).toHaveLength(5);
    expect(res.body.availability).toHaveLength(4);
    expect(res.body.limits).toEqual({ titleMin: 5, titleMax: 80, descriptionMin: 20, descriptionMax: 2000 });
  });
});
