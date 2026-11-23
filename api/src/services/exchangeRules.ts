import type { ExchangeEventType, ExchangeMode, ExchangeStatus, MeetingFormat } from "../generated/prisma/enums.js";

// The exchange rules in ONE place (spec: docs/exchange-flow.md §8). Used by the schema
// (what a request must contain), the service (who may do what, when) and every response's
// viewerCan, so clients never re-implement the state machine.
// The migration's CHECK constraints mirror these rules; change both together.

export const EXCHANGE_LIMITS = {
  noteMin: 10,
  noteMax: 500,
  lendMaxDays: 120, // longest loan you can ask for (about one semester)
  maxPendingSent: 20, // open "asks" per student at once: a cheap spam brake
} as const;

// Calendar dates (like a lend's return date) are campus dates. Pakistan has no daylight
// saving, but using the zone name keeps that knowledge out of our code.
export const CAMPUS_TIME_ZONE = "Asia/Karachi";

export type ExchangeParty = "requester" | "owner";

export type ExchangeAction = "accept" | "reject" | "withdraw" | "cancel" | "start" | "confirm";

interface ActionRule {
  from: ExchangeStatus; // the only status this action works from
  who: readonly ExchangeParty[]; // who may do it
  to: ExchangeStatus; // status afterwards ("confirm" may stay in_progress, see confirmOutcome)
  event: ExchangeEventType; // what the timeline records
}

// The state machine as a table. Every row is one arrow in the diagram:
//   pending --accept--> accepted --start--> in_progress --both confirm--> completed
//   pending --reject--> rejected;  pending --withdraw--> cancelled;  accepted --cancel--> cancelled
export const EXCHANGE_ACTIONS: Record<ExchangeAction, ActionRule> = {
  accept: { from: "pending", who: ["owner"], to: "accepted", event: "accepted" },
  reject: { from: "pending", who: ["owner"], to: "rejected", event: "rejected" },
  withdraw: { from: "pending", who: ["requester"], to: "cancelled", event: "withdrawn" },
  cancel: { from: "accepted", who: ["requester", "owner"], to: "cancelled", event: "cancelled" },
  start: { from: "accepted", who: ["requester", "owner"], to: "in_progress", event: "started" },
  confirm: { from: "in_progress", who: ["requester", "owner"], to: "completed", event: "completed" },
};

// Status names shown to people (same words everywhere: HCI consistency). Used in API
// messages now; clients will get them from the API too (never hard-coded in a client).
export const EXCHANGE_STATUS_LABELS: Record<ExchangeStatus, string> = {
  pending: "Pending",
  accepted: "Accepted",
  in_progress: "In progress",
  completed: "Completed",
  rejected: "Declined", // DESIGN.md: friendlier word, same status
  cancelled: "Cancelled",
};

// "This request is Accepted, so it can't be withdrawn": the verb for each action.
export const EXCHANGE_ACTION_VERBS: Record<ExchangeAction, string> = {
  accept: "accepted",
  reject: "rejected",
  withdraw: "withdrawn",
  cancel: "cancelled",
  start: "marked as started",
  confirm: "confirmed as completed",
};

// ---------------------------------------------------------------------------------------
// Reasons (M4h): fixed codes with labels, never free text (nothing to moderate or leak).
// Cancelling an accepted exchange REQUIRES one; declining MAY have one.
// ---------------------------------------------------------------------------------------

export const DECLINE_REASONS = {
  not_available: "It's no longer available",
  timing: "The timing doesn't work for me",
  chose_another: "I've agreed with someone else",
  other: "Another reason",
} as const;

export const CANCEL_REASONS = {
  cant_agree_time: "We couldn't agree a time",
  not_needed: "I no longer need it",
  not_available: "It's no longer available",
  no_reply: "The other person stopped replying",
  other: "Another reason",
} as const;

export type DeclineReason = keyof typeof DECLINE_REASONS;
export type CancelReason = keyof typeof CANCEL_REASONS;

// The label of a stored reason code for an event type (null if none / unknown).
export function reasonLabel(type: ExchangeEventType, code: string | null): string | null {
  if (!code) return null;
  const list: Record<string, string> = type === "rejected" ? DECLINE_REASONS : type === "cancelled" ? CANCEL_REASONS : {};
  return list[code] ?? null;
}

// Timeline wording, viewer-aware (DESIGN.md §5 Timeline): "you" when the viewer did it,
// "other" with {name} replaced by the other person's display name by the client.
export const EXCHANGE_EVENT_TEXT: Record<ExchangeEventType, { you: string; other: string }> = {
  requested: { you: "You sent a request", other: "{name} sent a request" },
  accepted: { you: "You accepted", other: "{name} accepted" },
  rejected: { you: "You declined", other: "{name} declined" },
  withdrawn: { you: "You withdrew the request", other: "{name} withdrew the request" },
  cancelled: { you: "You cancelled the exchange", other: "{name} cancelled the exchange" },
  started: { you: "You marked it as handed over", other: "{name} marked it as handed over" },
  confirmed: { you: "You confirmed it's done", other: "{name} confirmed it's done" },
  completed: { you: "You confirmed, so it's completed", other: "{name} confirmed, so it's completed" },
  listing_archived: {
    you: "You archived the listing, so this request was cancelled",
    other: "{name} archived the listing, so this request was cancelled",
  },
  meeting_proposed: { you: "You suggested a meeting", other: "{name} suggested a meeting" },
  meeting_confirmed: { you: "You confirmed the meeting", other: "{name} confirmed the meeting" },
  contact_shared: { you: "You shared contact details", other: "{name} shared contact details" },
  contact_removed: { you: "You stopped sharing contact details", other: "{name} stopped sharing contact details" },
  // M6c: staff actions that ended a pending request. The actor is the post's owner / the
  // suspended person (never the staff member, whose identity stays in the audit log).
  listing_hidden: {
    you: "A moderator hid your listing, so this request was cancelled",
    other: "A moderator hid this listing, so this request was cancelled",
  },
  account_suspended: {
    you: "Your account was suspended, so this request was cancelled",
    other: "{name}'s account was suspended, so this request was cancelled",
  },
  // The student asked to delete their account (docs/account-deletion.md D5).
  account_closing: {
    you: "You chose to delete your account, so this request was cancelled",
    other: "{name} is leaving SwapSpace, so this request was cancelled",
  },
};

export const TERMINAL_STATUSES: readonly ExchangeStatus[] = ["completed", "rejected", "cancelled"];
export const OPEN_STATUSES: readonly ExchangeStatus[] = ["pending", "accepted", "in_progress"];

export interface ExchangeState {
  status: ExchangeStatus;
  mode: ExchangeMode;
  requesterConfirmedAt: Date | null;
  ownerConfirmedAt: Date | null;
  meeting?: MeetingState | null; // null/absent = no plan proposed yet
  contactShared?: { requester: boolean; owner: boolean }; // who has shared a contact (M4f)
}

export interface MeetingState {
  proposedBy: ExchangeParty;
  confirmed: boolean;
}

// Give-away: nothing comes back, so the receiver (requester) saying "got it" is enough.
// Every other mode needs both sides (CLAUDE.md: completed requires both confirmations).
function confirmationsNeeded(mode: ExchangeMode): readonly ExchangeParty[] {
  return mode === "give_away" ? ["requester"] : ["requester", "owner"];
}

function hasConfirmed(state: ExchangeState, party: ExchangeParty): boolean {
  return (party === "requester" ? state.requesterConfirmedAt : state.ownerConfirmedAt) !== null;
}

// After `party` confirms: does the exchange complete, or wait for the other side?
export function confirmOutcome(state: ExchangeState, party: ExchangeParty): "completed" | "waiting" {
  const confirmed = (p: ExchangeParty) => p === party || hasConfirmed(state, p);
  return confirmationsNeeded(state.mode).every(confirmed) ? "completed" : "waiting";
}

// Why an action isn't possible right now, or null if it is. The service turns the answer
// into 403 (wrong person) or 409 (right person, wrong moment).
export type ActionBlock = "not_allowed_for_party" | "wrong_status" | "already_confirmed";

export function actionBlock(state: ExchangeState, party: ExchangeParty, action: ExchangeAction): ActionBlock | null {
  const rule = EXCHANGE_ACTIONS[action];
  if (!rule.who.includes(party)) return "not_allowed_for_party";
  if (state.status !== rule.from) return "wrong_status";
  if (action === "confirm" && hasConfirmed(state, party)) return "already_confirmed";
  return null;
}

export type ExchangeViewerCan = Record<ExchangeAction | MeetingAction | ContactAction, boolean>;

// What the viewer can do right now: clients show exactly these buttons.
export function viewerCanFor(state: ExchangeState, party: ExchangeParty): ExchangeViewerCan {
  const actions = Object.keys(EXCHANGE_ACTIONS) as ExchangeAction[];
  return {
    ...(Object.fromEntries(actions.map((a) => [a, actionBlock(state, party, a) === null])) as Record<ExchangeAction, boolean>),
    proposeMeeting: meetingBlock(state, party, "proposeMeeting") === null,
    confirmMeeting: meetingBlock(state, party, "confirmMeeting") === null,
    shareContact: contactBlock(state, party, "shareContact") === null,
    removeContact: contactBlock(state, party, "removeContact") === null,
  };
}

// ---------------------------------------------------------------------------------------
// Contact sharing (M4f): after acceptance, while the exchange is open
// ---------------------------------------------------------------------------------------

export type ContactAction = "shareContact" | "removeContact";

export function contactBlock(
  state: ExchangeState,
  party: ExchangeParty,
  action: ContactAction,
): "wrong_status" | "nothing_shared" | null {
  if (state.status !== "accepted" && state.status !== "in_progress") return "wrong_status";
  if (action === "removeContact" && !state.contactShared?.[party]) return "nothing_shared";
  return null;
}

// ---------------------------------------------------------------------------------------
// Meeting plan (M4d): either side proposes, the other confirms, only while accepted
// ---------------------------------------------------------------------------------------

export type MeetingAction = "proposeMeeting" | "confirmMeeting";

export type MeetingBlock = "wrong_status" | "nothing_to_confirm" | "own_proposal";

export function meetingBlock(state: ExchangeState, party: ExchangeParty, action: MeetingAction): MeetingBlock | null {
  if (state.status !== "accepted") return "wrong_status";
  if (action === "confirmMeeting") {
    if (!state.meeting || state.meeting.confirmed) return "nothing_to_confirm";
    if (state.meeting.proposedBy === party) return "own_proposal"; // the OTHER side confirms
  }
  return null;
}

export const MEETING_LIMITS = {
  maxDaysAhead: 60,
  stepMinutes: 15, // times on a quarter hour, like the picker offers
  // In person: campus hours, matching the availability grid (morning 8:00 ... evening ends 21:00).
  earliestStart: "08:00",
  latestStart: "20:45",
} as const;

// "HH:MM" on campus for a moment in time ("en-GB" + h23 gives "08:05", never "8:05 am").
export function campusClock(moment: Date): string {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: CAMPUS_TIME_ZONE,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(moment);
}

export interface MeetingShape {
  format: MeetingFormat;
  spotId?: string | undefined;
  startsAt?: string | undefined; // ISO date-time with offset
}

// Rules that need no database. (The lend rule "before the return date" needs the exchange,
// so the service checks it: meetingBeforeReturnIssue.)
export function meetingRuleIssues(meeting: MeetingShape, now: Date = new Date()): RuleIssue[] {
  const issues: RuleIssue[] = [];
  const { format, spotId, startsAt } = meeting;

  if (format === "in_person") {
    if (!spotId) issues.push({ field: "spotId", message: "Choose a campus meeting place" });
    if (!startsAt) issues.push({ field: "startsAt", message: "Choose a date and time to meet" });
  } else if (spotId) {
    issues.push({ field: "spotId", message: "An online session has no meeting place" });
  }

  if (startsAt) {
    const moment = new Date(startsAt);
    const latest = new Date(now.getTime() + MEETING_LIMITS.maxDaysAhead * 24 * 60 * 60 * 1000);
    if (moment.getTime() <= now.getTime()) {
      issues.push({ field: "startsAt", message: "Choose a time in the future" });
    } else if (moment > latest) {
      issues.push({ field: "startsAt", message: `Plan at most ${MEETING_LIMITS.maxDaysAhead} days ahead` });
    } else if (moment.getUTCSeconds() !== 0 || moment.getUTCMilliseconds() !== 0 || moment.getUTCMinutes() % MEETING_LIMITS.stepMinutes !== 0) {
      // Pakistan's offset is whole hours, so UTC minutes = campus minutes.
      issues.push({ field: "startsAt", message: "Choose a time on the quarter hour (e.g. 14:00, 14:15)" });
    } else if (format === "in_person") {
      const clock = campusClock(moment); // "HH:MM" compares correctly as text
      if (clock < MEETING_LIMITS.earliestStart || clock > MEETING_LIMITS.latestStart) {
        issues.push({
          field: "startsAt",
          message: `Meet on campus between ${MEETING_LIMITS.earliestStart} and ${MEETING_LIMITS.latestStart} (campus time)`,
        });
      }
    }
  }
  return issues;
}

// Lend: the item is handed over BEFORE it's due back.
export function meetingBeforeReturnIssue(startsAt: Date, returnDueOn: string): RuleIssue | null {
  return campusDate(startsAt) < returnDueOn
    ? null
    : { field: "startsAt", message: `Meet before the return date (${returnDueOn})` };
}

// ---------------------------------------------------------------------------------------
// What a new request must contain (checked before the database is asked anything)
// ---------------------------------------------------------------------------------------

export interface RequestShape {
  mode: ExchangeMode;
  offeredListingId?: string | undefined;
  returnDueOn?: string | undefined; // "YYYY-MM-DD"
}

export interface RuleIssue {
  field: string;
  message: string;
}

// The campus calendar date of a moment, "YYYY-MM-DD" ("en-CA" formats dates exactly like that).
export function campusDate(moment: Date): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: CAMPUS_TIME_ZONE }).format(moment);
}

// Today's date on campus.
export function campusToday(now: Date = new Date()): string {
  return campusDate(now);
}

// "2026-11-30" + 2 days -> "2026-12-02" (pure calendar maths, no time zones involved).
export function addDays(isoDate: string, days: number): string {
  const date = new Date(`${isoDate}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export function requestRuleIssues(request: RequestShape, now: Date = new Date()): RuleIssue[] {
  const issues: RuleIssue[] = [];
  const { mode, offeredListingId, returnDueOn } = request;

  if (mode === "swap" && !offeredListingId) {
    issues.push({ field: "offeredListingId", message: "Choose one of your listings to offer in return" });
  }
  if (offeredListingId && mode !== "swap" && mode !== "skill_exchange") {
    issues.push({ field: "offeredListingId", message: "Only a swap or skill exchange offers something in return" });
  }

  if (mode === "lend") {
    if (!returnDueOn) {
      issues.push({ field: "returnDueOn", message: "Choose the date you'll return it by" });
    } else {
      const today = campusToday(now);
      // ISO dates compare correctly as plain text: "2026-11-09" < "2026-12-01".
      if (returnDueOn <= today) {
        issues.push({ field: "returnDueOn", message: "The return date must be after today" });
      } else if (returnDueOn > addDays(today, EXCHANGE_LIMITS.lendMaxDays)) {
        issues.push({ field: "returnDueOn", message: `You can borrow for at most ${EXCHANGE_LIMITS.lendMaxDays} days` });
      }
    }
  } else if (returnDueOn) {
    issues.push({ field: "returnDueOn", message: "Only a loan has a return date" });
  }
  return issues;
}

// ---------------------------------------------------------------------------------------
// Next step (M4h): who has to act now, and what. Drives the "What's next" panel, the
// "Your move" line and "Needs your action", so no client re-derives it.
// ---------------------------------------------------------------------------------------

export type NextStepCode =
  | "answer"
  | "awaiting_answer"
  | "plan_meeting"
  | "confirm_meeting"
  | "awaiting_meeting_confirmation"
  | "hand_over"
  | "confirm_done"
  | "awaiting_confirmation"
  | "done"
  | "ended";

export interface NextStep {
  who: "you" | "them" | "nobody";
  code: NextStepCode;
  label: string;
}

const NEXT_STEP_LABELS: Record<NextStepCode, string> = {
  answer: "Accept or decline this request",
  awaiting_answer: "Waiting for a reply",
  plan_meeting: "Agree where and when to meet",
  confirm_meeting: "Confirm the suggested meeting",
  awaiting_meeting_confirmation: "Waiting for the meeting to be confirmed",
  hand_over: "Meet, then mark it as handed over",
  confirm_done: "Confirm it's done",
  awaiting_confirmation: "Waiting for the other person to confirm",
  done: "Done. Nothing more to do.",
  ended: "This exchange has ended.",
};

function step(who: NextStep["who"], code: NextStepCode): NextStep {
  return { who, code, label: NEXT_STEP_LABELS[code] };
}

export function nextStepFor(state: ExchangeState, party: ExchangeParty): NextStep {
  switch (state.status) {
    case "pending":
      return party === "owner" ? step("you", "answer") : step("them", "awaiting_answer");
    case "accepted":
      // Planning the meeting is both people's job until a plan exists; then it's the
      // other side's turn to confirm; once confirmed, they meet and mark it handed over.
      if (!state.meeting) return step("you", "plan_meeting");
      if (!state.meeting.confirmed) {
        return state.meeting.proposedBy === party ? step("them", "awaiting_meeting_confirmation") : step("you", "confirm_meeting");
      }
      return step("you", "hand_over");
    case "in_progress":
      return actionBlock(state, party, "confirm") === null && confirmationsNeeded(state.mode).includes(party)
        ? step("you", "confirm_done")
        : step("them", "awaiting_confirmation");
    case "completed":
      return step("nobody", "done");
    default:
      return step("nobody", "ended");
  }
}
