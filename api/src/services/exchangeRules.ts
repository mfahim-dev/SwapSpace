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
  rejected: "Rejected",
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
