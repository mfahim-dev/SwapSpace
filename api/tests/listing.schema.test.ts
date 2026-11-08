import { describe, expect, it } from "vitest";
import { createListingSchema } from "../src/schemas/listing.schema.js";
import { AppError } from "../src/utils/AppError.js";
import { parseInput } from "../src/utils/validation.js";

// Pure validation tests: no HTTP, no database. All content is fictional.
const CATEGORY_ID = "7d1c2a9e-0f3b-4c6d-8e2a-1b3c5d7e9f02";

const physical = {
  type: "physical_resource",
  categoryId: CATEGORY_ID,
  title: "Database System Concepts, 7th ed.",
  description: "Silberschatz textbook, a few highlighted pages. Pick up near the library.",
  exchangeModes: ["lend", "swap"],
  condition: "good",
};
const digital = {
  type: "digital_resource",
  categoryId: CATEGORY_ID,
  title: "My DBMS midterm notes",
  description: "Handwritten notes on normalisation and ER diagrams, scanned to PDF.",
  exchangeModes: ["give_away"],
  rightsDeclaration: true,
};
const skill = {
  type: "skill",
  categoryId: CATEGORY_ID,
  title: "SQL help for beginners",
  description: "I can explain joins, GROUP BY and subqueries with practice queries.",
  exchangeModes: ["skill_exchange", "free_help"],
  availability: ["tue_evening", "sat_morning"],
};

// Returns the { field, message } list from a 400, or fails the test if it was valid.
function issuesFor(body: unknown) {
  try {
    parseInput(createListingSchema, body);
  } catch (err) {
    expect(err).toBeInstanceOf(AppError);
    return (err as AppError & { details: { issues: { field: string; message: string }[] } }).details.issues;
  }
  throw new Error("Expected the body to be rejected");
}

describe("createListingSchema: valid listings", () => {
  it("accepts a physical item with a condition", () => {
    const result = parseInput(createListingSchema, physical);
    expect(result).toMatchObject({ type: "physical_resource", condition: "good", availability: [] });
  });

  it("accepts digital notes with the rights declaration", () => {
    expect(parseInput(createListingSchema, digital).rightsDeclaration).toBe(true);
  });

  it("accepts a skill with availability", () => {
    expect(parseInput(createListingSchema, skill).availability).toEqual(["tue_evening", "sat_morning"]);
  });

  it("tidies text: trims, collapses spaces in the title, normalises line endings", () => {
    const result = parseInput(createListingSchema, {
      ...skill,
      title: "  SQL    help  ",
      description: "  Line one is long enough\r\nLine two  ",
    });
    expect(result.title).toBe("SQL help");
    expect(result.description).toBe("Line one is long enough\nLine two");
  });

  it("accepts every weekly slot at once (all 21) and rejects old-style values", () => {
    const all = [
      ...["mon", "tue", "wed", "thu", "fri", "sat", "sun"].flatMap((d) => [`${d}_morning`, `${d}_afternoon`, `${d}_evening`]),
    ];
    expect(parseInput(createListingSchema, { ...skill, availability: all }).availability).toHaveLength(21);
    expect(issuesFor({ ...skill, availability: ["weekends"] })[0]!.field).toBe("availability.0");
  });

  it("returns modes and times in one fixed order, whatever order the client sent", () => {
    const result = parseInput(createListingSchema, {
      ...physical,
      exchangeModes: ["give_away", "swap", "lend"],
      availability: ["sun_evening", "mon_morning", "sun_evening"],
    });
    expect(result.exchangeModes).toEqual(["swap", "lend", "give_away"]);
    expect(result.availability).toEqual(["mon_morning", "sun_evening"]);
  });

  it("removes repeated modes instead of failing", () => {
    expect(parseInput(createListingSchema, { ...physical, exchangeModes: ["lend", "lend"] }).exchangeModes)
      .toEqual(["lend"]);
  });

  it("treats condition: null on a skill as 'no condition'", () => {
    expect(parseInput(createListingSchema, { ...skill, condition: null }).condition).toBeNull();
  });
});

describe("createListingSchema: field rules", () => {
  it("rejects fields the client may not set (ownerId, status)", () => {
    const issues = issuesFor({ ...skill, ownerId: "someone-else", status: "archived" });
    expect(issues).toEqual([
      { field: "ownerId", message: "This field can't be set here" },
      { field: "status", message: "This field can't be set here" },
    ]);
  });

  it("rejects an unknown type", () => {
    expect(issuesFor({ ...skill, type: "need" })).toEqual([{ field: "type", message: "Choose a listing type" }]);
  });

  it("rejects a category id that isn't a UUID", () => {
    expect(issuesFor({ ...skill, categoryId: "databases" })).toEqual([
      { field: "categoryId", message: "Choose a category" },
    ]);
  });

  it.each([
    ["4 characters", "abcd", "Title must be at least 5 characters"],
    ["81 characters", "a".repeat(81), "Title can be at most 80 characters"],
    ["only spaces", "      ", "Title must be at least 5 characters"],
  ])("rejects a title of %s", (_name, title, message) => {
    expect(issuesFor({ ...skill, title })).toEqual([{ field: "title", message }]);
  });

  it("accepts titles of exactly 5 and 80 characters (boundaries)", () => {
    expect(parseInput(createListingSchema, { ...skill, title: "abcde" }).title).toHaveLength(5);
    expect(parseInput(createListingSchema, { ...skill, title: "a".repeat(80) }).title).toHaveLength(80);
  });

  it("rejects a description that is too short or too long", () => {
    expect(issuesFor({ ...skill, description: "Too short" })[0]!.field).toBe("description");
    expect(issuesFor({ ...skill, description: "a".repeat(2001) })).toEqual([
      { field: "description", message: "Description can be at most 2000 characters" },
    ]);
  });

  it("rejects control characters in the title", () => {
    expect(issuesFor({ ...skill, title: "SQL help\u0000now" })).toEqual([
      { field: "title", message: "Title contains characters that aren't allowed" },
    ]);
  });

  it("requires at least one known exchange mode", () => {
    expect(issuesFor({ ...skill, exchangeModes: [] })).toEqual([
      { field: "exchangeModes", message: "Choose at least one way to exchange" },
    ]);
    expect(issuesFor({ ...skill, exchangeModes: ["sell"] })[0]!.field).toBe("exchangeModes.0");
  });
});

describe("createListingSchema: rules between fields (type decides the rest)", () => {
  it("rejects lending a skill, and says which modes are allowed", () => {
    expect(issuesFor({ ...skill, exchangeModes: ["lend"] })).toEqual([
      { field: "exchangeModes", message: "Skill or help can be offered as: Skill exchange, Free help" },
    ]);
  });

  it("rejects lending digital notes (a copy never comes back)", () => {
    expect(issuesFor({ ...digital, exchangeModes: ["lend"] })[0]!.message).toBe(
      "Digital notes can be offered as: Swap, Give away",
    );
  });

  it("requires a condition for physical items", () => {
    const { condition: _omit, ...withoutCondition } = physical;
    expect(issuesFor(withoutCondition)).toEqual([{ field: "condition", message: "Choose the item's condition" }]);
  });

  it("rejects a condition on a skill", () => {
    expect(issuesFor({ ...skill, condition: "good" })).toEqual([
      { field: "condition", message: "Condition only applies to physical items" },
    ]);
  });

  it("requires rightsDeclaration: true for digital notes (missing or false)", () => {
    const { rightsDeclaration: _omit, ...undeclared } = digital;
    expect(issuesFor(undeclared)[0]!.field).toBe("rightsDeclaration");
    expect(issuesFor({ ...digital, rightsDeclaration: false })[0]!.field).toBe("rightsDeclaration");
  });

  it("rejects a rights declaration on a physical item", () => {
    expect(issuesFor({ ...physical, rightsDeclaration: true })).toEqual([
      { field: "rightsDeclaration", message: "The rights declaration only applies to digital notes" },
    ]);
  });

  it("reports several cross-field problems at once", () => {
    const issues = issuesFor({ ...skill, exchangeModes: ["give_away"], condition: "new" });
    expect(issues.map((issue) => issue.field)).toEqual(["exchangeModes", "condition"]);
  });
});
