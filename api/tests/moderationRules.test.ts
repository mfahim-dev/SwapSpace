import { describe, expect, it } from "vitest";
import { reasonLabelFor, resolveBlock } from "../src/services/moderationRules.js";

const MOD = { userId: "mod", role: "moderator" as const };
const ADMIN = { userId: "admin", role: "admin" as const };
const MEMBER = { userId: "member", role: "member" as const };
const aliListing = { targetType: "listing" as const, ownerId: "ali" };
const aliPerson = { targetType: "user" as const, ownerId: "ali" };

describe("resolveBlock (who may do what to which case)", () => {
  it("lets moderators and admins dismiss and hide, but only admins suspend", () => {
    expect(resolveBlock(MOD, aliListing, "dismiss_reports")).toBeNull();
    expect(resolveBlock(MOD, aliListing, "hide_target")).toBeNull();
    expect(resolveBlock(MOD, aliListing, "suspend_owner")).toBe("not_allowed_for_role");
    expect(resolveBlock(ADMIN, aliListing, "suspend_owner")).toBeNull();
    expect(resolveBlock(MEMBER, aliListing, "dismiss_reports")).toBe("not_allowed_for_role");
  });

  it("never lets staff judge a case about themselves or their own post (checked first)", () => {
    expect(resolveBlock(MOD, { targetType: "listing", ownerId: "mod" }, "dismiss_reports")).toBe("own_case");
    expect(resolveBlock(MOD, { targetType: "user", ownerId: "mod" }, "suspend_owner")).toBe("own_case");
    expect(resolveBlock(ADMIN, { targetType: "user", ownerId: "admin" }, "suspend_owner")).toBe("own_case");
  });

  it("can't hide a person (suspend instead)", () => {
    expect(resolveBlock(ADMIN, aliPerson, "hide_target")).toBe("wrong_target");
    expect(resolveBlock(ADMIN, aliPerson, "suspend_owner")).toBeNull();
  });

  it("checks the reason fits: dismiss reasons for dismiss, a rule that fits the target for hide", () => {
    expect(resolveBlock(MOD, aliListing, "dismiss_reports", "no_rule_broken")).toBeNull();
    expect(resolveBlock(MOD, aliListing, "dismiss_reports", "spam_scam")).toBe("reason_doesnt_fit");
    expect(resolveBlock(MOD, aliListing, "hide_target", "pirated")).toBeNull();
    expect(resolveBlock(MOD, aliListing, "hide_target", "harassment")).toBe("reason_doesnt_fit"); // person-only rule
    expect(resolveBlock(ADMIN, aliListing, "suspend_owner", "harassment")).toBeNull(); // any rule broken
  });
});

describe("reasonLabelFor", () => {
  it("labels each action's reason from the right list", () => {
    expect(reasonLabelFor("hide_listing", "spam_scam")).toBe("Spam or scam");
    expect(reasonLabelFor("dismiss_reports", "no_rule_broken")).toBe("No rule was broken");
    expect(reasonLabelFor("restore_need", "hidden_by_mistake")).toBe("Hidden by mistake");
    expect(reasonLabelFor("view_exchange", null)).toBeNull();
    expect(reasonLabelFor("hide_listing", "unknown_code")).toBeNull();
  });
});
