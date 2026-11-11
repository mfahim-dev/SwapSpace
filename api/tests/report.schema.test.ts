import { describe, expect, it } from "vitest";
import { createReportSchema } from "../src/schemas/report.schema.js";

const LISTING_ID = "3f9a1c7e-5b2d-4e8f-9a6c-0d1e2f3a4b5c";
const EXCHANGE_ID = "5c6d7e8f-9a0b-4c1d-8e2f-3a4b5c6d7e8f";

function issuesOf(input: unknown) {
  const result = createReportSchema.safeParse(input);
  if (result.success) return [];
  return result.error.issues.map((issue) => ({ field: issue.path.join("."), message: issue.message }));
}

describe("createReportSchema", () => {
  it("accepts a listing report without details", () => {
    const result = createReportSchema.safeParse({ targetType: "listing", targetId: LISTING_ID, reason: "spam_scam" });
    expect(result.success).toBe(true);
  });

  it("trims details and normalises line endings", () => {
    const result = createReportSchema.parse({
      targetType: "listing",
      targetId: LISTING_ID,
      reason: "money",
      details: "  Asked me for Rs 500\r\nbefore handing it over  ",
    });
    expect(result.details).toBe("Asked me for Rs 500\nbefore handing it over");
  });

  it("requires details for 'other'", () => {
    expect(issuesOf({ targetType: "need", targetId: LISTING_ID, reason: "other" })).toEqual([
      { field: "details", message: "Tell us what's wrong (required for Other)" },
    ]);
  });

  it("rejects details shorter than 10 or longer than 500 characters", () => {
    expect(issuesOf({ targetType: "listing", targetId: LISTING_ID, reason: "spam_scam", details: "bad" })[0]?.field).toBe(
      "details",
    );
    expect(
      issuesOf({ targetType: "listing", targetId: LISTING_ID, reason: "spam_scam", details: "x".repeat(501) })[0]?.field,
    ).toBe("details");
  });

  it("rejects a reason that doesn't fit the target", () => {
    expect(issuesOf({ targetType: "listing", targetId: LISTING_ID, reason: "harassment" })).toEqual([
      { field: "reason", message: "That reason doesn't apply to what you're reporting" },
    ]);
    expect(issuesOf({ targetType: "user", targetId: LISTING_ID, reason: "pirated" })[0]?.field).toBe("reason");
  });

  it("allows exchangeId only on a person report", () => {
    expect(
      createReportSchema.safeParse({ targetType: "user", targetId: LISTING_ID, reason: "harassment", exchangeId: EXCHANGE_ID })
        .success,
    ).toBe(true);
    expect(issuesOf({ targetType: "listing", targetId: LISTING_ID, reason: "spam_scam", exchangeId: EXCHANGE_ID })).toEqual([
      { field: "exchangeId", message: "Only a person report can link an exchange" },
    ]);
  });

  it("rejects fields the client may not set (reporterId, status)", () => {
    const fields = issuesOf({
      targetType: "listing",
      targetId: LISTING_ID,
      reason: "spam_scam",
      reporterId: LISTING_ID,
      status: "resolved",
    }).map((issue) => issue.field);
    expect(fields).toEqual([""]); // one "unrecognized keys" issue on the body
  });

  it("rejects unknown target types and reasons", () => {
    expect(issuesOf({ targetType: "exchange", targetId: LISTING_ID, reason: "spam_scam" })[0]?.field).toBe("targetType");
    expect(issuesOf({ targetType: "listing", targetId: LISTING_ID, reason: "rude" })[0]?.field).toBe("reason");
    expect(issuesOf({ targetType: "listing", targetId: "not-a-uuid", reason: "spam_scam" })[0]?.field).toBe("targetId");
  });
});
