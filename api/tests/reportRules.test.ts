import { describe, expect, it } from "vitest";
import {
  REPORT_REASON_CODES,
  REPORT_REASONS,
  reasonFitsTarget,
  reasonsForTarget,
} from "../src/services/reportRules.js";

describe("report reasons", () => {
  it("has the seven agreed codes, each with a label; only Other requires details", () => {
    expect(REPORT_REASON_CODES).toEqual([
      "spam_scam",
      "inappropriate",
      "pirated",
      "fake_misleading",
      "money",
      "harassment",
      "other",
    ]);
    for (const code of REPORT_REASON_CODES) expect(REPORT_REASONS[code].label).toBeTruthy();
    expect(REPORT_REASON_CODES.filter((code) => REPORT_REASONS[code].detailsRequired)).toEqual(["other"]);
  });

  it("only lets 'pirated' be about content and 'harassment' be about a person", () => {
    expect(reasonFitsTarget("pirated", "listing")).toBe(true);
    expect(reasonFitsTarget("pirated", "need")).toBe(true);
    expect(reasonFitsTarget("pirated", "user")).toBe(false);

    expect(reasonFitsTarget("harassment", "user")).toBe(true);
    expect(reasonFitsTarget("harassment", "listing")).toBe(false);
    expect(reasonFitsTarget("harassment", "need")).toBe(false);
  });

  it("lets the general reasons apply to every target", () => {
    for (const code of ["spam_scam", "inappropriate", "fake_misleading", "money", "other"] as const) {
      for (const target of ["listing", "need", "user"] as const) {
        expect(reasonFitsTarget(code, target)).toBe(true);
      }
    }
  });

  it("offers each target only the reasons that fit it, in display order", () => {
    expect(reasonsForTarget("listing").map((r) => r.code)).toEqual([
      "spam_scam",
      "inappropriate",
      "pirated",
      "fake_misleading",
      "money",
      "other",
    ]);
    expect(reasonsForTarget("user").map((r) => r.code)).toEqual([
      "spam_scam",
      "inappropriate",
      "fake_misleading",
      "money",
      "harassment",
      "other",
    ]);
    expect(reasonsForTarget("user")[0]).toEqual({ code: "spam_scam", label: "Spam or scam", detailsRequired: false });
    expect(reasonsForTarget("need").find((r) => r.code === "other")?.detailsRequired).toBe(true);
  });
});
