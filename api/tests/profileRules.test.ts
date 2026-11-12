import { describe, expect, it } from "vitest";
import { canSee, relationOf, suggestFromEmail, type ViewerRelation } from "../src/services/profileRules.js";

// Noon in Pakistan on the given day, so the campus date is unambiguous.
const on = (date: string) => new Date(`${date}T07:00:00Z`);

describe("suggestFromEmail", () => {
  it("reads programme and semester from a registration number (SP24 is in semester 6 in Nov 2026)", () => {
    expect(suggestFromEmail("sp24-bcs-084@cuiatd.edu.pk", on("2026-11-13"))).toEqual({
      programmeCode: "BCS",
      semester: "6",
    });
  });

  it("counts fall intakes too, ignoring letter case", () => {
    expect(suggestFromEmail("FA23-BSE-012@cuiatd.edu.pk", on("2026-11-13"))).toEqual({
      programmeCode: "BSE",
      semester: "7",
    });
  });

  it("treats January as the end of the fall term and February as the next spring", () => {
    expect(suggestFromEmail("fa25-bcs-001@cuiatd.edu.pk", on("2026-01-20")).semester).toBe("1");
    expect(suggestFromEmail("fa25-bcs-001@cuiatd.edu.pk", on("2026-02-10")).semester).toBe("2");
  });

  it("suggests no semester for an intake that hasn't started or ended long ago", () => {
    expect(suggestFromEmail("fa27-bcs-001@cuiatd.edu.pk", on("2026-11-13")).semester).toBeNull();
    expect(suggestFromEmail("sp15-bcs-001@cuiatd.edu.pk", on("2026-11-13")).semester).toBeNull();
  });

  it("suggests nothing for emails that aren't registration numbers", () => {
    expect(suggestFromEmail("sara.test@cuiatd.edu.pk")).toEqual({ programmeCode: null, semester: null });
  });
});

describe("canSee", () => {
  const cases: [string, ViewerRelation, boolean][] = [
    ["everyone", "other", true],
    ["partners", "other", false],
    ["partners", "partner", true],
    ["partners", "staff", true],
    ["only_me", "staff", false],
    ["only_me", "partner", false],
    ["only_me", "self", true],
  ];
  it.each(cases)("%s seen by %s -> %s", (visibility, relation, expected) => {
    expect(canSee(visibility as "everyone", relation)).toBe(expected);
  });

  it("a partner who is also staff counts as a partner", () => {
    expect(relationOf({ isSelf: false, isPartner: true, isStaff: true })).toBe("partner");
  });
});
