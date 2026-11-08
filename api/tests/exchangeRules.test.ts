import { describe, expect, it } from "vitest";
import {
  actionBlock,
  addDays,
  campusToday,
  confirmOutcome,
  requestRuleIssues,
  viewerCanFor,
  type ExchangeState,
} from "../src/services/exchangeRules.js";

const state = (overrides: Partial<ExchangeState> = {}): ExchangeState => ({
  status: "pending",
  mode: "lend",
  requesterConfirmedAt: null,
  ownerConfirmedAt: null,
  ...overrides,
});
const yesterday = new Date("2026-11-07T10:00:00Z");

describe("the state machine (who may do what, when)", () => {
  it("lets only the owner accept or reject, and only the requester withdraw, while pending", () => {
    expect(viewerCanFor(state(), "owner")).toEqual({
      accept: true,
      reject: true,
      withdraw: false,
      cancel: false,
      start: false,
      confirm: false,
    });
    expect(viewerCanFor(state(), "requester")).toEqual({
      accept: false,
      reject: false,
      withdraw: true,
      cancel: false,
      start: false,
      confirm: false,
    });
  });

  it("tells a wrong person (403) apart from a wrong moment (409)", () => {
    // CLAUDE.md worked example: the requester (Ali) tries to accept -> wrong person.
    expect(actionBlock(state(), "requester", "accept")).toBe("not_allowed_for_party");
    // The owner tries to confirm completion before it's in progress -> wrong moment.
    expect(actionBlock(state({ status: "accepted" }), "owner", "confirm")).toBe("wrong_status");
    expect(actionBlock(state({ status: "accepted" }), "owner", "start")).toBeNull();
  });

  it("lets either side cancel or start once accepted, but nobody cancel once in progress", () => {
    for (const party of ["requester", "owner"] as const) {
      expect(viewerCanFor(state({ status: "accepted" }), party)).toMatchObject({ cancel: true, start: true, confirm: false });
      expect(viewerCanFor(state({ status: "in_progress" }), party)).toMatchObject({ cancel: false, confirm: true });
    }
  });

  it("allows nothing at all on finished exchanges", () => {
    for (const status of ["completed", "rejected", "cancelled"] as const) {
      for (const party of ["requester", "owner"] as const) {
        expect(Object.values(viewerCanFor(state({ status }), party)).some(Boolean)).toBe(false);
      }
    }
  });

  it("lets each side confirm only once", () => {
    const halfDone = state({ status: "in_progress", ownerConfirmedAt: yesterday });
    expect(actionBlock(halfDone, "owner", "confirm")).toBe("already_confirmed");
    expect(actionBlock(halfDone, "requester", "confirm")).toBeNull();
  });
});

describe("confirmOutcome", () => {
  it("needs both sides for a loan, swap or skill exchange", () => {
    const started = state({ status: "in_progress" });
    expect(confirmOutcome(started, "owner")).toBe("waiting");
    expect(confirmOutcome({ ...started, ownerConfirmedAt: yesterday }, "requester")).toBe("completed");
  });

  it("completes a give-away on the receiver's confirmation alone", () => {
    const started = state({ status: "in_progress", mode: "give_away" });
    expect(confirmOutcome(started, "requester")).toBe("completed");
    expect(confirmOutcome(started, "owner")).toBe("waiting");
  });
});

describe("campus dates", () => {
  it("uses Pakistan's date, not the server's (21:00 UTC is already tomorrow on campus)", () => {
    expect(campusToday(new Date("2026-11-08T18:59:00Z"))).toBe("2026-11-08");
    expect(campusToday(new Date("2026-11-08T19:00:00Z"))).toBe("2026-11-09");
  });

  it("adds days across month ends", () => {
    expect(addDays("2026-11-30", 2)).toBe("2026-12-02");
  });
});

describe("requestRuleIssues", () => {
  const now = new Date("2026-11-08T10:00:00Z"); // campus date 2026-11-08
  const fields = (issues: { field: string }[]) => issues.map((i) => i.field);

  it("requires an offered listing for a swap, and allows one only for swap/skill exchange", () => {
    expect(fields(requestRuleIssues({ mode: "swap" }, now))).toEqual(["offeredListingId"]);
    expect(requestRuleIssues({ mode: "skill_exchange" }, now)).toEqual([]);
    expect(requestRuleIssues({ mode: "skill_exchange", offeredListingId: "x" }, now)).toEqual([]);
    expect(fields(requestRuleIssues({ mode: "free_help", offeredListingId: "x" }, now))).toEqual(["offeredListingId"]);
  });

  it("requires a return date from tomorrow to 120 days ahead, only for a loan", () => {
    expect(fields(requestRuleIssues({ mode: "lend" }, now))).toEqual(["returnDueOn"]);
    expect(fields(requestRuleIssues({ mode: "lend", returnDueOn: "2026-11-08" }, now))).toEqual(["returnDueOn"]);
    expect(requestRuleIssues({ mode: "lend", returnDueOn: "2026-11-09" }, now)).toEqual([]);
    expect(requestRuleIssues({ mode: "lend", returnDueOn: addDays("2026-11-08", 120) }, now)).toEqual([]);
    expect(fields(requestRuleIssues({ mode: "lend", returnDueOn: addDays("2026-11-08", 121) }, now))).toEqual(["returnDueOn"]);
    expect(fields(requestRuleIssues({ mode: "give_away", returnDueOn: "2026-11-20" }, now))).toEqual(["returnDueOn"]);
  });
});
