import request from "supertest";
import { beforeAll, describe, expect, it } from "vitest";
import { Availability, ExchangeMode, ListingType } from "../src/generated/prisma/enums.js";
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

  it("lists the browse sort orders with labels (A to Z included)", async () => {
    const res = await request(app).get("/api/v1/listing-options");
    expect(res.body.sorts).toEqual([
      { value: "newest", label: "Newest first" },
      { value: "oldest", label: "Oldest first" },
      { value: "title", label: "A to Z" },
    ]);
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

  it("describes availability as a weekly grid: 7 days x 3 parts, every slot labelled", async () => {
    const res = await request(app).get("/api/v1/listing-options");

    expect(res.body.availabilityDays.map((d: { shortLabel: string }) => d.shortLabel)).toEqual([
      "Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun",
    ]);
    expect(res.body.availabilityParts).toEqual([
      { value: "morning", label: "Morning", description: "8:00–12:00" },
      { value: "afternoon", label: "Afternoon", description: "12:00–17:00" },
      { value: "evening", label: "Evening", description: "17:00–21:00" },
    ]);
    // Exactly the database's values, in the same order (Monday morning first).
    expect(res.body.availability.map((a: { value: string }) => a.value)).toEqual(Object.values(Availability));
    expect(res.body.availability).toContainEqual({
      value: "tue_morning",
      label: "Tuesday morning",
      description: "Tue, 8:00–12:00",
      day: "tue",
      part: "morning",
    });
  });

  it("includes conditions and text limits for form hints", async () => {
    const res = await request(app).get("/api/v1/listing-options");

    expect(res.body.conditions).toHaveLength(5);
    expect(res.body.limits).toEqual({ titleMin: 5, titleMax: 80, descriptionMin: 20, descriptionMax: 2000 });
  });
});
