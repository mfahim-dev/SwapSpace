import { describe, expect, it } from "vitest";
import { browseListingsQuerySchema } from "../src/schemas/listing.schema.js";
import { AppError } from "../src/utils/AppError.js";
import { parseInput } from "../src/utils/validation.js";

// How query strings are understood. Express gives strings, or arrays for repeated params.
const parse = (query: Record<string, unknown>) => parseInput(browseListingsQuerySchema, query);

function issuesFor(query: Record<string, unknown>) {
  try {
    parse(query);
  } catch (err) {
    expect(err).toBeInstanceOf(AppError);
    return (err as AppError & { details: { issues: { field: string; message: string }[] } }).details.issues;
  }
  throw new Error("Expected the query to be rejected");
}

describe("browseListingsQuerySchema", () => {
  it("has sensible defaults: newest first, page 1, 20 per page, no filters", () => {
    expect(parse({})).toEqual({ sort: "newest", page: 1, limit: 20 });
  });

  it("tidies the search text and treats an empty search as none", () => {
    expect(parse({ q: "  sql    joins " }).q).toBe("sql joins");
    expect(parse({ q: "   " }).q).toBeUndefined();
  });

  it("reads lists written with commas or as repeated parameters, in a fixed order", () => {
    expect(parse({ mode: "lend,swap" }).mode).toEqual(["swap", "lend"]);
    expect(parse({ mode: ["lend", "swap"] }).mode).toEqual(["swap", "lend"]);
    expect(parse({ availability: "sat_evening, tue_morning,," }).availability).toEqual(["tue_morning", "sat_evening"]);
    expect(parse({ type: "skill" }).type).toEqual(["skill"]);
  });

  it("ignores an empty list (?mode=)", () => {
    expect(parse({ mode: "" }).mode).toBeUndefined();
  });

  it.each([
    [{ type: "need" }, "type.0", "Unknown listing type"],
    [{ mode: "swap,sell" }, "mode.1", "Unknown exchange mode"],
    [{ availability: "weekends" }, "availability.0", "Unknown availability time"],
    [{ category: "Data Bases" }, "category", "category must be a category slug, e.g. databases"],
    [{ sort: "popular" }, "sort", "sort must be newest, oldest or title"],
    [{ q: "x".repeat(101) }, "q", "Search can be at most 100 characters"],
    [{ q: ["sql", "joins"] }, "q", "Search must be text"],
  ])("rejects %j", (query, field, message) => {
    expect(issuesFor(query)).toEqual([{ field, message }]);
  });

  it("ignores unknown parameters (e.g. a cache-buster)", () => {
    expect(parse({ _: "123", utm_source: "x" })).toEqual({ sort: "newest", page: 1, limit: 20 });
  });
});
