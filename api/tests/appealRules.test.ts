import { describe, expect, it } from "vitest";
import { appealDeadline, decideBlock, withinAppealWindow } from "../src/services/appealRules.js";
import { reasonLabelFor } from "../src/services/moderationRules.js";

const hiddenAt = new Date("2026-11-01T10:00:00Z");

describe("appeal window", () => {
  it("is 14 days from the hide, inclusive", () => {
    expect(appealDeadline(hiddenAt).toISOString()).toBe("2026-11-15T10:00:00.000Z");
    expect(withinAppealWindow(hiddenAt, new Date("2026-11-15T10:00:00Z"))).toBe(true);
    expect(withinAppealWindow(hiddenAt, new Date("2026-11-15T10:00:01Z"))).toBe(false);
  });
});

describe("decideBlock (nobody reviews their own post or decision)", () => {
  const facts = { appellantId: "owner", hiddenById: "mod-1", activeStaffCount: 3 };
  it("lets a different staff member decide", () => {
    expect(decideBlock({ userId: "mod-2", role: "moderator" }, facts)).toBeNull();
  });
  it("refuses the staff member who hid it", () => {
    expect(decideBlock({ userId: "mod-1", role: "moderator" }, facts)).toBe("own_decision");
    expect(decideBlock({ userId: "mod-1", role: "admin" }, facts)).toBe("own_decision");
  });
  it("refuses the owner of the post (a staff member's own post)", () => {
    expect(decideBlock({ userId: "owner", role: "admin" }, facts)).toBe("own_post");
  });
  it("exception: the only staff member is an admin, so they decide", () => {
    const alone = { ...facts, activeStaffCount: 1 };
    expect(decideBlock({ userId: "mod-1", role: "admin" }, alone)).toBeNull();
    expect(decideBlock({ userId: "mod-1", role: "moderator" }, alone)).toBe("own_decision");
  });
});

describe("labels", () => {
  it("upholding has its own reason list", () => {
    expect(reasonLabelFor("uphold_appeal", "nothing_new")).toBe("Nothing new in your message");
  });
});
