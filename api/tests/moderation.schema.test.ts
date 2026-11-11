import { describe, expect, it } from "vitest";
import { adminReportsQuerySchema, resolveReportSchema, restorePostSchema } from "../src/schemas/moderation.schema.js";

const note = "Checked the listing: it asks for Rs 500.";
const fieldsOf = (result: { success: boolean; error?: { issues: { path: PropertyKey[] }[] } }) =>
  result.success ? [] : result.error!.issues.map((i) => i.path.join("."));

describe("resolveReportSchema", () => {
  it("accepts each action with a reason from its own list", () => {
    expect(resolveReportSchema.safeParse({ action: "dismiss_reports", reason: "no_rule_broken", note }).success).toBe(true);
    expect(resolveReportSchema.safeParse({ action: "hide_target", reason: "money", note }).success).toBe(true);
    expect(resolveReportSchema.safeParse({ action: "suspend_owner", reason: "harassment", note }).success).toBe(true);
  });

  it("rejects a reason from the wrong list", () => {
    expect(fieldsOf(resolveReportSchema.safeParse({ action: "dismiss_reports", reason: "spam_scam", note }))).toEqual(["reason"]);
    expect(fieldsOf(resolveReportSchema.safeParse({ action: "hide_target", reason: "no_rule_broken", note }))).toEqual(["reason"]);
  });

  it("requires an internal note of 10–500 characters, trimmed", () => {
    expect(fieldsOf(resolveReportSchema.safeParse({ action: "hide_target", reason: "money", note: "  spam  " }))).toEqual(["note"]);
    expect(fieldsOf(resolveReportSchema.safeParse({ action: "hide_target", reason: "money" }))).toEqual(["note"]);
    expect(fieldsOf(resolveReportSchema.safeParse({ action: "hide_target", reason: "money", note: "x".repeat(501) }))).toEqual(["note"]);
    expect(resolveReportSchema.parse({ action: "hide_target", reason: "money", note: `  ${note}  ` }).note).toBe(note);
  });

  it("rejects unknown actions and extra fields (actorId)", () => {
    expect(fieldsOf(resolveReportSchema.safeParse({ action: "delete", reason: "money", note }))).toContain("action");
    expect(resolveReportSchema.safeParse({ action: "hide_target", reason: "money", note, actorId: "x" }).success).toBe(false);
  });
});

describe("restorePostSchema and the queue query", () => {
  it("takes a restore reason and a note", () => {
    expect(restorePostSchema.safeParse({ reason: "hidden_by_mistake", note }).success).toBe(true);
    expect(fieldsOf(restorePostSchema.safeParse({ reason: "spam_scam", note }))).toEqual(["reason"]);
  });

  it("defaults the queue to open cases, page 1", () => {
    expect(adminReportsQuerySchema.parse({})).toEqual({ status: "open", page: 1, limit: 20 });
    expect(adminReportsQuerySchema.safeParse({ status: "pending" }).success).toBe(false);
  });
});
