import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createExchangeRequestSchema, myExchangeRequestsQuerySchema } from "../src/schemas/exchange.schema.js";

const LISTING_ID = "3f2a1b4c-5d6e-4f70-8a9b-0c1d2e3f4a5b";
const MY_LISTING_ID = "8e7d6c5b-4a39-4281-9f0e-1d2c3b4a5968";
const base = { listingId: LISTING_ID, mode: "give_away", note: "I'd love this for my OS course." };

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-11-08T10:00:00Z"));
});
afterEach(() => vi.useRealTimers());

const issues = (input: unknown) => {
  const result = createExchangeRequestSchema.safeParse(input);
  return result.success ? [] : result.error.issues.map((i) => i.path.join("."));
};

describe("createExchangeRequestSchema", () => {
  it("accepts a valid give-away request and tidies the note", () => {
    const result = createExchangeRequestSchema.parse({ ...base, note: "  I'd love this\r\nfor my OS course.  " });
    expect(result.note).toBe("I'd love this\nfor my OS course.");
  });

  it("rejects fields the client must never set (requester, owner, status)", () => {
    const result = createExchangeRequestSchema.safeParse({ ...base, requesterId: MY_LISTING_ID, status: "accepted" });
    expect(result.error?.issues).toEqual([expect.objectContaining({ code: "unrecognized_keys", keys: ["requesterId", "status"] })]);
  });

  it("reports a short note and a missing return date together", () => {
    expect(issues({ ...base, mode: "lend", note: "pls" })).toEqual(["note", "returnDueOn"]);
  });

  it("needs a real note", () => {
    expect(issues({ ...base, note: "pls" })).toEqual(["note"]);
    expect(issues({ ...base, note: "x".repeat(501) })).toEqual(["note"]);
  });

  it("applies the mode rules: swap needs an offered listing, lend a valid return date", () => {
    expect(issues({ ...base, mode: "swap" })).toEqual(["offeredListingId"]);
    expect(issues({ ...base, mode: "swap", offeredListingId: MY_LISTING_ID })).toEqual([]);
    expect(issues({ ...base, mode: "lend", returnDueOn: "2026-11-08" })).toEqual(["returnDueOn"]);
    expect(issues({ ...base, mode: "lend", returnDueOn: "1 Dec" })).toEqual(["returnDueOn"]);
    expect(issues({ ...base, mode: "lend", returnDueOn: "2026-12-01" })).toEqual([]);
  });
});

describe("myExchangeRequestsQuerySchema", () => {
  it("parses role, a status list and pagination", () => {
    expect(myExchangeRequestsQuerySchema.parse({ role: "received", status: "accepted,pending" })).toEqual({
      role: "received",
      status: ["pending", "accepted"],
      page: 1,
      limit: 20,
    });
  });

  it("rejects unknown roles and statuses", () => {
    expect(myExchangeRequestsQuerySchema.safeParse({ role: "all" }).success).toBe(false);
    expect(myExchangeRequestsQuerySchema.safeParse({ status: "disputed" }).success).toBe(false);
  });
});
