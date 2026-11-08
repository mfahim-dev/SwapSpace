import { describe, expect, it } from "vitest";
import {
  actionBlock,
  addDays,
  campusClock,
  campusToday,
  confirmOutcome,
  meetingBeforeReturnIssue,
  meetingBlock,
  meetingRuleIssues,
  nextStepFor,
  reasonLabel,
  EXCHANGE_STATUS_LABELS,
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
      proposeMeeting: false,
      confirmMeeting: false,
      shareContact: false,
      removeContact: false,
    });
    expect(viewerCanFor(state(), "requester")).toEqual({
      accept: false,
      reject: false,
      withdraw: true,
      cancel: false,
      start: false,
      confirm: false,
      proposeMeeting: false,
      confirmMeeting: false,
      shareContact: false,
      removeContact: false,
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

describe("meeting plan rules", () => {
  const accepted = state({ status: "accepted" });

  it("lets either side propose, but only while accepted", () => {
    expect(meetingBlock(accepted, "requester", "proposeMeeting")).toBeNull();
    expect(meetingBlock(accepted, "owner", "proposeMeeting")).toBeNull();
    for (const status of ["pending", "in_progress", "completed", "rejected", "cancelled"] as const) {
      expect(meetingBlock(state({ status }), "owner", "proposeMeeting")).toBe("wrong_status");
    }
  });

  it("lets only the OTHER side confirm an unconfirmed proposal", () => {
    const proposedBySara = state({ status: "accepted", meeting: { proposedBy: "owner", confirmed: false } });
    expect(meetingBlock(proposedBySara, "owner", "confirmMeeting")).toBe("own_proposal");
    expect(meetingBlock(proposedBySara, "requester", "confirmMeeting")).toBeNull();
    expect(meetingBlock(accepted, "requester", "confirmMeeting")).toBe("nothing_to_confirm");
    expect(meetingBlock({ ...proposedBySara, meeting: { proposedBy: "owner", confirmed: true } }, "requester", "confirmMeeting")).toBe(
      "nothing_to_confirm",
    );
    expect(viewerCanFor(proposedBySara, "requester")).toMatchObject({ proposeMeeting: true, confirmMeeting: true });
    expect(viewerCanFor(proposedBySara, "owner")).toMatchObject({ proposeMeeting: true, confirmMeeting: false });
  });
});

describe("meetingRuleIssues", () => {
  const now = new Date("2026-11-08T05:00:00Z"); // 10:00 on campus
  const SPOT = "2b3c4d5e-6f70-4812-9a3b-4c5d6e7f8091";
  const fields = (issues: { field: string }[]) => issues.map((i) => i.field);

  it("accepts an in-person plan at a spot during campus hours", () => {
    expect(meetingRuleIssues({ format: "in_person", spotId: SPOT, startsAt: "2026-11-10T14:30:00+05:00" }, now)).toEqual([]);
  });

  it("needs a spot and a time in person; no spot online (time optional online)", () => {
    expect(fields(meetingRuleIssues({ format: "in_person" }, now))).toEqual(["spotId", "startsAt"]);
    expect(meetingRuleIssues({ format: "online_arranged" }, now)).toEqual([]);
    expect(fields(meetingRuleIssues({ format: "online_arranged", spotId: SPOT }, now))).toEqual(["spotId"]);
  });

  it("only allows future times, up to 60 days ahead, on the quarter hour", () => {
    const at = (startsAt: string) => fields(meetingRuleIssues({ format: "online_arranged", startsAt }, now));
    expect(at("2026-11-08T09:45:00+05:00")).toEqual(["startsAt"]); // earlier today
    expect(at("2027-01-08T10:00:00+05:00")).toEqual(["startsAt"]); // 61 days
    expect(at("2026-11-10T14:10:00+05:00")).toEqual(["startsAt"]); // not a quarter hour
    expect(at("2026-11-10T22:15:00+05:00")).toEqual([]); // online: late is fine
  });

  it("keeps in-person meetings within 08:00-20:45 campus time, whatever zone the client sends", () => {
    const inPerson = (startsAt: string) => fields(meetingRuleIssues({ format: "in_person", spotId: SPOT, startsAt }, now));
    expect(inPerson("2026-11-10T08:00:00+05:00")).toEqual([]);
    expect(inPerson("2026-11-10T20:45:00+05:00")).toEqual([]);
    expect(inPerson("2026-11-10T07:45:00+05:00")).toEqual(["startsAt"]);
    expect(inPerson("2026-11-10T21:00:00+05:00")).toEqual(["startsAt"]);
    expect(inPerson("2026-11-10T16:00:00Z")).toEqual(["startsAt"]); // = 21:00 on campus
    expect(campusClock(new Date("2026-11-10T03:00:00Z"))).toBe("08:00");
  });

  it("puts a loan's handover before its return date (campus date)", () => {
    expect(meetingBeforeReturnIssue(new Date("2026-11-30T10:00:00+05:00"), "2026-12-01")).toBeNull();
    expect(meetingBeforeReturnIssue(new Date("2026-12-01T10:00:00+05:00"), "2026-12-01")).toMatchObject({ field: "startsAt" });
    // 20:00 UTC on 30 Nov is already 1 Dec on campus:
    expect(meetingBeforeReturnIssue(new Date("2026-11-30T20:00:00Z"), "2026-12-01")).toMatchObject({ field: "startsAt" });
  });
});

describe("contact sharing rules", () => {
  it("allows sharing only once accepted and while open; removing only what I shared", () => {
    const accepted = state({ status: "accepted", contactShared: { requester: true, owner: false } });
    expect(viewerCanFor(accepted, "requester")).toMatchObject({ shareContact: true, removeContact: true });
    expect(viewerCanFor(accepted, "owner")).toMatchObject({ shareContact: true, removeContact: false });
    expect(viewerCanFor(state({ status: "in_progress" }), "owner").shareContact).toBe(true);
    for (const status of ["pending", "completed", "rejected", "cancelled"] as const) {
      expect(viewerCanFor(state({ status, contactShared: { requester: true, owner: true } }), "requester")).toMatchObject({
        shareContact: false,
        removeContact: false,
      });
    }
  });
});

describe("nextStepFor (who has to act now)", () => {
  const who = (st: ExchangeState) => [nextStepFor(st, "requester"), nextStepFor(st, "owner")].map((n) => `${n.who}:${n.code}`);
  const meeting = (proposedBy: "requester" | "owner", confirmed: boolean) => ({ proposedBy, confirmed });

  it("pending: the owner answers, the requester waits", () => {
    expect(who(state())).toEqual(["them:awaiting_answer", "you:answer"]);
  });

  it("accepted: both plan; then the OTHER side confirms; then both meet and hand over", () => {
    expect(who(state({ status: "accepted" }))).toEqual(["you:plan_meeting", "you:plan_meeting"]);
    expect(who(state({ status: "accepted", meeting: meeting("requester", false) }))).toEqual([
      "them:awaiting_meeting_confirmation",
      "you:confirm_meeting",
    ]);
    expect(who(state({ status: "accepted", meeting: meeting("requester", true) }))).toEqual(["you:hand_over", "you:hand_over"]);
  });

  it("in progress: whoever still has to confirm; a give-away only needs the receiver", () => {
    expect(who(state({ status: "in_progress" }))).toEqual(["you:confirm_done", "you:confirm_done"]);
    expect(who(state({ status: "in_progress", ownerConfirmedAt: yesterday }))).toEqual(["you:confirm_done", "them:awaiting_confirmation"]);
    expect(who(state({ status: "in_progress", mode: "give_away" }))).toEqual(["you:confirm_done", "them:awaiting_confirmation"]);
  });

  it("finished: nobody", () => {
    expect(who(state({ status: "completed" }))).toEqual(["nobody:done", "nobody:done"]);
    expect(who(state({ status: "rejected" }))).toEqual(["nobody:ended", "nobody:ended"]);
    expect(who(state({ status: "cancelled" }))).toEqual(["nobody:ended", "nobody:ended"]);
  });

  it("always comes with a readable label", () => {
    expect(nextStepFor(state(), "owner").label).toBe("Accept or decline this request");
  });
});

describe("reasons and labels", () => {
  it("labels a decline or cancel reason only for its own event type", () => {
    expect(reasonLabel("rejected", "timing")).toBe("The timing doesn't work for me");
    expect(reasonLabel("cancelled", "no_reply")).toBe("The other person stopped replying");
    expect(reasonLabel("cancelled", "timing")).toBeNull(); // a decline code on a cancel
    expect(reasonLabel("accepted", "other")).toBeNull();
    expect(reasonLabel("rejected", null)).toBeNull();
  });

  it("calls a rejected request Declined (DESIGN.md)", () => {
    expect(EXCHANGE_STATUS_LABELS.rejected).toBe("Declined");
  });
});
