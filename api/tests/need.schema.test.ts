import { describe, expect, it } from "vitest";
import { createNeedSchema, updateNeedSchema } from "../src/schemas/need.schema.js";
import { needRuleIssues } from "../src/services/listingRules.js";
import { AppError } from "../src/utils/AppError.js";
import { parseInput } from "../src/utils/validation.js";

// All content fictional.
const need = {
  categoryId: "7d1c2a9e-0f3b-4c6d-8e2a-1b3c5d7e9f02",
  title: "Need help with SQL joins",
  description: "Quiz on Thursday; I keep mixing up LEFT and INNER joins.",
  desiredTypes: ["skill"],
  acceptableModes: ["free_help", "skill_exchange"],
};

function issuesFor(schema: typeof createNeedSchema | typeof updateNeedSchema, body: unknown) {
  try {
    parseInput(schema, body);
  } catch (err) {
    expect(err).toBeInstanceOf(AppError);
    return (err as AppError & { details: { issues: { field: string; message: string }[] } }).details.issues;
  }
  throw new Error("Expected the body to be rejected");
}

describe("needRuleIssues", () => {
  it("accepts modes that fit at least one desired type", () => {
    expect(needRuleIssues({ desiredTypes: ["physical_resource", "digital_resource"], acceptableModes: ["lend", "swap"] })).toEqual([]);
  });

  it("rejects borrowing a skill, and lists what fits", () => {
    expect(needRuleIssues({ desiredTypes: ["skill"], acceptableModes: ["lend"] })).toEqual([
      { field: "acceptableModes", message: "For skill or help, choose from: Skill exchange, Free help" },
    ]);
  });

  it("rejects lending when only digital notes are wanted", () => {
    expect(needRuleIssues({ desiredTypes: ["digital_resource"], acceptableModes: ["lend"] })[0]!.message).toBe(
      "For digital notes, choose from: Swap, Give away",
    );
  });
});

describe("createNeedSchema", () => {
  it("accepts a valid need, tidies lists and defaults availability to flexible", () => {
    const result = parseInput(createNeedSchema, { ...need, acceptableModes: ["free_help", "skill_exchange", "free_help"] });
    expect(result).toMatchObject({ acceptableModes: ["skill_exchange", "free_help"], availability: [] });
  });

  it("needs at least one desired type and one mode", () => {
    expect(issuesFor(createNeedSchema, { ...need, desiredTypes: [], acceptableModes: [] })).toEqual([
      { field: "desiredTypes", message: "Choose at least one kind of offer that would help" },
      { field: "acceptableModes", message: "Choose at least one way to exchange" },
    ]);
  });

  it("applies the type/mode rule with a message on acceptableModes", () => {
    expect(issuesFor(createNeedSchema, { ...need, acceptableModes: ["lend"] })).toEqual([
      { field: "acceptableModes", message: "For skill or help, choose from: Skill exchange, Free help" },
    ]);
  });

  it("uses the same text rules as listings", () => {
    expect(issuesFor(createNeedSchema, { ...need, title: "SQL" })).toEqual([
      { field: "title", message: "Title must be at least 5 characters" },
    ]);
  });

  it("rejects fields nobody may set (ownerId, status, closedAt)", () => {
    expect(issuesFor(createNeedSchema, { ...need, ownerId: "x", status: "closed", closedAt: null }).map((i) => i.field)).toEqual([
      "ownerId",
      "status",
      "closedAt",
    ]);
  });
});

describe("updateNeedSchema", () => {
  it("accepts a partial change", () => {
    expect(parseInput(updateNeedSchema, { title: "Need help with SQL subqueries" })).toEqual({
      title: "Need help with SQL subqueries",
    });
  });

  it("rejects an empty body, and gives one message for a body of only a protected field", () => {
    expect(issuesFor(updateNeedSchema, {})[0]!.message).toMatch(/^Send at least one field to change/);
    expect(issuesFor(updateNeedSchema, { status: "closed" })).toEqual([{ field: "status", message: "This field can't be set here" }]);
  });
});
