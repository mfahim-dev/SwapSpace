import { z } from "zod";
import type { Prisma } from "../generated/prisma/client.js";
import type { SignedInUser } from "../lib/auth/types.js";
import type {
  ConfirmMeetingInput,
  CreateExchangeRequestInput,
  MyExchangeRequestsQuery,
  ProposeMeetingInput,
} from "../schemas/exchange.schema.js";
import { toPage, type Page } from "../schemas/pagination.js";
import { AppError } from "../utils/AppError.js";
import { fieldError } from "../utils/validation.js";
import {
  actionBlock,
  confirmOutcome,
  EXCHANGE_ACTION_VERBS,
  EXCHANGE_ACTIONS,
  EXCHANGE_LIMITS,
  EXCHANGE_STATUS_LABELS,
  meetingBeforeReturnIssue,
  meetingBlock,
  OPEN_STATUSES,
  viewerCanFor,
  type ExchangeAction,
  type ExchangeParty,
  type ExchangeViewerCan,
} from "./exchangeRules.js";
import { toPublicSpot, type PublicCampusSpot } from "./campusSpot.service.js";
import { EXCHANGE_MODE_LABELS } from "./listingRules.js";
import { requireDatabase } from "./profile.service.js";
import { isRecordNotFound, isUniqueViolation } from "./serviceHelpers.js";

// Exchange requests (M4, spec: docs/exchange-flow.md). Only the two participants ever see
// one; everyone else gets the same 404 as for an id that doesn't exist.

const listingSummary = { select: { id: true, title: true, type: true, status: true } } as const;
const personSummary = { select: { id: true, displayName: true } } as const; // public fields only

const exchangeInclude = {
  listing: listingSummary,
  offeredListing: listingSummary,
  requester: personSummary,
  owner: personSummary,
  meetingSpot: { select: { id: true, name: true, description: true } },
} satisfies Prisma.ExchangeRequestInclude;

const exchangeDetailInclude = {
  ...exchangeInclude,
  events: {
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    select: { id: true, type: true, fromStatus: true, toStatus: true, createdAt: true, actor: personSummary },
  },
} satisfies Prisma.ExchangeRequestInclude;

type ExchangeRow = Prisma.ExchangeRequestGetPayload<{ include: typeof exchangeInclude }>;
type ExchangeDetailRow = Prisma.ExchangeRequestGetPayload<{ include: typeof exchangeDetailInclude }>;

type ListingSummary = ExchangeRow["listing"];
type PersonSummary = ExchangeRow["requester"];

export interface ExchangeEventView {
  id: string;
  type: ExchangeDetailRow["events"][number]["type"];
  fromStatus: ExchangeRow["status"] | null;
  toStatus: ExchangeRow["status"];
  actor: PersonSummary;
  createdAt: string;
}

export interface ExchangeRequestView {
  id: string;
  status: ExchangeRow["status"];
  mode: ExchangeRow["mode"];
  note: string;
  listing: ListingSummary;
  offeredListing: ListingSummary | null;
  returnDueOn: string | null; // "YYYY-MM-DD"
  requester: PersonSummary;
  owner: PersonSummary;
  viewerRole: ExchangeParty; // which side the caller is on
  confirmations: { requester: string | null; owner: string | null };
  acceptedAt: string | null;
  endedAt: string | null;
  meeting: MeetingView | null;
  viewerCan: ExchangeViewerCan;
  createdAt: string;
  updatedAt: string;
  events?: ExchangeEventView[]; // only on GET /exchange-requests/:id
}

const iso = (date: Date | null) => date?.toISOString() ?? null;

export interface MeetingView {
  format: NonNullable<ExchangeRow["meetingFormat"]>;
  spot: PublicCampusSpot | null; // in person only (shown even if the spot was hidden since)
  startsAt: string | null; // optional for "online, arranged between you"
  proposedBy: ExchangeParty;
  proposedAt: string; // send this back to confirm exactly this plan
  confirmedAt: string | null; // null = waiting for the other side
}

function meetingOf(row: ExchangeRow): MeetingView | null {
  if (!row.meetingFormat || !row.meetingProposedById || !row.meetingProposedAt) return null;
  return {
    format: row.meetingFormat,
    spot: row.meetingSpot ? toPublicSpot(row.meetingSpot) : null,
    startsAt: iso(row.meetingAt),
    proposedBy: row.meetingProposedById === row.requesterId ? "requester" : "owner",
    proposedAt: row.meetingProposedAt.toISOString(),
    confirmedAt: iso(row.meetingConfirmedAt),
  };
}

// The state the rules need, from a database row.
function stateOf(row: ExchangeRow) {
  const meeting = meetingOf(row);
  return { ...row, meeting: meeting && { proposedBy: meeting.proposedBy, confirmed: meeting.confirmedAt !== null } };
}

function partyOf(row: { requesterId: string; ownerId: string }, viewer: SignedInUser): ExchangeParty | null {
  if (row.requesterId === viewer.userId) return "requester";
  if (row.ownerId === viewer.userId) return "owner";
  return null;
}

function toExchangeView(row: ExchangeRow | ExchangeDetailRow, party: ExchangeParty): ExchangeRequestView {
  const view: ExchangeRequestView = {
    id: row.id,
    status: row.status,
    mode: row.mode,
    note: row.note,
    listing: row.listing,
    offeredListing: row.offeredListing,
    returnDueOn: row.returnDueOn?.toISOString().slice(0, 10) ?? null,
    requester: row.requester,
    owner: row.owner,
    viewerRole: party,
    confirmations: { requester: iso(row.requesterConfirmedAt), owner: iso(row.ownerConfirmedAt) },
    acceptedAt: iso(row.acceptedAt),
    endedAt: iso(row.endedAt),
    meeting: meetingOf(row),
    viewerCan: viewerCanFor(stateOf(row), party),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
  if ("events" in row) {
    view.events = row.events.map((event) => ({ ...event, createdAt: event.createdAt.toISOString() }));
  }
  return view;
}

function exchangeNotFound(): AppError {
  return new AppError(404, "NOT_FOUND", "Exchange request not found");
}

// Same 404 as GET /listings/:id gives, so this endpoint can't be used to probe listings.
function listingNotFound(): AppError {
  return new AppError(404, "NOT_FOUND", "Listing not found");
}

// POST /exchange-requests
export async function createExchangeRequest(
  viewer: SignedInUser,
  input: CreateExchangeRequestInput,
): Promise<ExchangeRequestView> {
  const db = requireDatabase();

  const me = await db.profile.findUnique({ where: { id: viewer.userId }, select: { displayName: true } });
  // The owner decides based on who is asking, so a name is required (as for posting).
  if (!me?.displayName) {
    throw new AppError(409, "PROFILE_INCOMPLETE", "Add a display name to your profile before requesting an exchange");
  }

  const listing = await db.listing.findUnique({
    where: { id: input.listingId },
    select: { id: true, ownerId: true, status: true, exchangeModes: true, owner: { select: { accountStatus: true } } },
  });
  if (!listing) throw listingNotFound();
  if (listing.ownerId === viewer.userId) {
    throw new AppError(409, "OWN_LISTING", "You can't request an exchange on your own listing");
  }
  // Archived listings and suspended owners' listings are invisible to other students.
  if (listing.status !== "active" || listing.owner.accountStatus !== "active") throw listingNotFound();

  if (!listing.exchangeModes.includes(input.mode)) {
    throw fieldError("mode", `This listing isn't offered as "${EXCHANGE_MODE_LABELS[input.mode].label}"`);
  }

  if (input.offeredListingId) {
    const offered = await db.listing.findFirst({
      where: { id: input.offeredListingId, ownerId: viewer.userId, status: "active" },
      select: { type: true },
    });
    if (!offered) throw fieldError("offeredListingId", "Choose one of your own active listings");
    // A swap trades items. Offering help in return is what a skill exchange is for.
    if (input.mode === "swap" && offered.type === "skill") {
      throw fieldError("offeredListingId", "A swap needs an item or notes in return; offer help through a skill exchange");
    }
  }

  const pendingSent = await db.exchangeRequest.count({ where: { requesterId: viewer.userId, status: "pending" } });
  if (pendingSent >= EXCHANGE_LIMITS.maxPendingSent) {
    throw new AppError(
      409,
      "TOO_MANY_PENDING",
      `You have ${EXCHANGE_LIMITS.maxPendingSent} requests waiting for an answer. Withdraw one or wait for replies first.`,
    );
  }

  const alreadyOpen = await db.exchangeRequest.findFirst({
    where: { listingId: listing.id, requesterId: viewer.userId, status: { in: [...OPEN_STATUSES] } },
    select: { id: true },
  });
  if (alreadyOpen) throw requestAlreadyOpen(alreadyOpen.id);

  try {
    // A nested create runs as ONE database transaction: the request and its first timeline
    // event are saved together or not at all.
    const created = await db.exchangeRequest.create({
      data: {
        listingId: listing.id,
        requesterId: viewer.userId, // from the token
        ownerId: listing.ownerId, // from the listing
        mode: input.mode,
        note: input.note,
        offeredListingId: input.offeredListingId ?? null,
        returnDueOn: input.returnDueOn ? new Date(`${input.returnDueOn}T00:00:00Z`) : null,
        events: { create: { actorId: viewer.userId, type: "requested", toStatus: "pending" } },
      },
      include: exchangeInclude,
    });
    return toExchangeView(created, "requester");
  } catch (err) {
    // Two clicks at the same moment: the partial unique index lets only one through.
    if (isUniqueViolation(err)) throw requestAlreadyOpen(null);
    throw err;
  }
}

function requestAlreadyOpen(existingId: string | null): AppError {
  return new AppError(409, "REQUEST_ALREADY_OPEN", "You already have an open request for this listing", {
    exchangeRequestId: existingId,
  });
}

// GET /exchange-requests/:id: one exchange with its timeline, for its two participants only.
export async function getExchangeRequest(viewer: SignedInUser, id: string): Promise<ExchangeRequestView> {
  const { row, party } = await loadAsParticipant(viewer, id);
  return toExchangeView(row, party);
}

// The exchange with its timeline, and which side the viewer is on; 404 for everyone else.
async function loadAsParticipant(viewer: SignedInUser, id: string): Promise<{ row: ExchangeDetailRow; party: ExchangeParty }> {
  if (!z.uuid().safeParse(id).success) throw exchangeNotFound();
  const row = await requireDatabase().exchangeRequest.findUnique({ where: { id }, include: exchangeDetailInclude });
  const party = row ? partyOf(row, viewer) : null;
  if (!row || !party) throw exchangeNotFound();
  return { row, party };
}

// GET /exchange-requests: requests I sent, received, or both. Most recently changed first,
// so whatever just happened is on top.
export async function listMyExchangeRequests(
  viewer: SignedInUser,
  query: MyExchangeRequestsQuery,
): Promise<Page<ExchangeRequestView>> {
  const db = requireDatabase();
  const mine: Prisma.ExchangeRequestWhereInput =
    query.role === "sent"
      ? { requesterId: viewer.userId }
      : query.role === "received"
        ? { ownerId: viewer.userId }
        : { OR: [{ requesterId: viewer.userId }, { ownerId: viewer.userId }] };
  const where: Prisma.ExchangeRequestWhereInput = { ...mine, ...(query.status ? { status: { in: query.status } } : {}) };

  const [rows, total] = await db.$transaction([
    db.exchangeRequest.findMany({
      where,
      orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
      skip: (query.page - 1) * query.limit,
      take: query.limit,
      include: exchangeInclude,
    }),
    db.exchangeRequest.count({ where }),
  ]);
  return toPage(
    rows.map((row) => toExchangeView(row, partyOf(row, viewer)!)), // every row is mine by the WHERE
    total,
    query.page,
    query.limit,
  );
}

// ---------------------------------------------------------------------------------------
// Transitions: accept, reject, withdraw, cancel, start, confirm (M4b)
// ---------------------------------------------------------------------------------------

const FORBIDDEN_MESSAGES: Partial<Record<ExchangeAction, string>> = {
  accept: "Only the listing's owner can accept this request",
  reject: "Only the listing's owner can reject this request",
  withdraw: "Only the student who sent this request can withdraw it",
};

// Accepting promises the listing, so it must still be on offer in the requested way, and a
// swap's offered item must still be available. (Archiving cancels pending requests, but a
// listing can be edited, or archived at the very same moment.)
async function checkStillAvailable(row: ExchangeDetailRow): Promise<void> {
  const db = requireDatabase();
  const listing = await db.listing.findUnique({
    where: { id: row.listingId },
    select: { status: true, exchangeModes: true },
  });
  if (!listing || listing.status !== "active") {
    throw new AppError(409, "LISTING_UNAVAILABLE", "This listing is archived, so the request can't be accepted");
  }
  if (!listing.exchangeModes.includes(row.mode)) {
    throw new AppError(
      409,
      "LISTING_UNAVAILABLE",
      `This listing is no longer offered as "${EXCHANGE_MODE_LABELS[row.mode].label}"`,
    );
  }
  if (row.offeredListingId) {
    const offered = await db.listing.findUnique({ where: { id: row.offeredListingId }, select: { status: true } });
    if (!offered || offered.status !== "active") {
      throw new AppError(409, "OFFERED_LISTING_UNAVAILABLE", "The item offered in return is no longer available");
    }
  }
}

// One function for every transition, driven by the EXCHANGE_ACTIONS table:
//   404 not a participant -> 403 wrong person -> 409 wrong moment -> (accept) still available?
//   -> ONE transaction: the timeline event + the status change.
// The UPDATE repeats the state we based our decision on (status, and for "confirm" both
// confirmations). If the row changed in between (the other person clicked at the same
// moment), nothing is written and we decide again from the fresh row: either it now works
// (e.g. both confirmed -> completed) or the caller gets an honest 409.
export async function performExchangeAction(
  viewer: SignedInUser,
  id: string,
  action: ExchangeAction,
  attempt = 1,
): Promise<ExchangeRequestView> {
  const db = requireDatabase();
  const { row, party } = await loadAsParticipant(viewer, id);

  const block = actionBlock(row, party, action);
  if (block === "not_allowed_for_party") {
    throw new AppError(403, "FORBIDDEN", FORBIDDEN_MESSAGES[action] ?? "You can't do that on this exchange");
  }
  if (block === "already_confirmed") {
    throw new AppError(409, "ALREADY_CONFIRMED", "You've already confirmed; waiting for the other person", {
      status: row.status,
    });
  }
  if (block === "wrong_status") {
    const hint = action === "cancel" && row.status === "pending" && party === "requester" ? " Withdraw it instead." : "";
    throw new AppError(
      409,
      "INVALID_TRANSITION",
      `This request is ${EXCHANGE_STATUS_LABELS[row.status]}, so it can't be ${EXCHANGE_ACTION_VERBS[action]}.${hint}`,
      { status: row.status },
    );
  }
  if (action === "accept") await checkStillAvailable(row);

  const now = new Date();
  const rule = EXCHANGE_ACTIONS[action];
  let toStatus = rule.to;
  let eventType = rule.event;
  const data: Prisma.ExchangeRequestUpdateInput = {};
  const where: Prisma.ExchangeRequestWhereUniqueInput = { id: row.id, status: rule.from };

  if (action === "confirm") {
    // Each side's confirmation is its own column; the WHERE pins both as we saw them.
    where.requesterConfirmedAt = row.requesterConfirmedAt;
    where.ownerConfirmedAt = row.ownerConfirmedAt;
    data[party === "requester" ? "requesterConfirmedAt" : "ownerConfirmedAt"] = now;
    if (confirmOutcome(row, party) === "waiting") {
      toStatus = "in_progress";
      eventType = "confirmed";
    }
  }
  data.status = toStatus;
  if (toStatus === "accepted") data.acceptedAt = now;
  if (toStatus === "completed" || toStatus === "rejected" || toStatus === "cancelled") data.endedAt = now;

  try {
    // Array form = one database transaction: the event is only kept if the update succeeds.
    const [, updated] = await db.$transaction([
      db.exchangeEvent.create({
        data: { exchangeId: row.id, actorId: viewer.userId, type: eventType, fromStatus: row.status, toStatus },
      }),
      db.exchangeRequest.update({ where, data, include: exchangeDetailInclude }),
    ]);
    return toExchangeView(updated, party);
  } catch (err) {
    if (isRecordNotFound(err) && attempt < 3) return performExchangeAction(viewer, id, action, attempt + 1);
    if (isRecordNotFound(err)) {
      throw new AppError(409, "INVALID_TRANSITION", "This request just changed. Reload it and try again.");
    }
    throw err;
  }
}

// ---------------------------------------------------------------------------------------
// Meeting plan (M4d)
// ---------------------------------------------------------------------------------------

function meetingWrongStatus(status: ExchangeRow["status"]): AppError {
  return new AppError(
    409,
    "INVALID_TRANSITION",
    `Meetings are planned while a request is Accepted; this one is ${EXCHANGE_STATUS_LABELS[status]}.`,
    { status },
  );
}

// PUT /exchange-requests/:id/meeting: propose a plan, or replace the current one (a
// counter-proposal). Either participant, only while accepted. Any earlier confirmation is
// cleared: a changed plan has to be agreed again.
export async function proposeMeeting(
  viewer: SignedInUser,
  id: string,
  input: ProposeMeetingInput,
  attempt = 1,
): Promise<ExchangeRequestView> {
  const db = requireDatabase();
  const { row, party } = await loadAsParticipant(viewer, id);
  if (meetingBlock(stateOf(row), party, "proposeMeeting")) throw meetingWrongStatus(row.status);

  if (input.spotId) {
    const spot = await db.campusSpot.findFirst({ where: { id: input.spotId, isActive: true }, select: { id: true } });
    if (!spot) {
      const anySpot = await db.campusSpot.count({ where: { isActive: true } });
      throw fieldError(
        "spotId",
        anySpot > 0 ? "Choose one of the campus meeting places" : "There are no campus meeting places yet; choose online for now",
      );
    }
  }

  const startsAt = input.startsAt ? new Date(input.startsAt) : null;
  if (startsAt && row.returnDueOn) {
    const issue = meetingBeforeReturnIssue(startsAt, row.returnDueOn.toISOString().slice(0, 10));
    if (issue) throw fieldError(issue.field, issue.message);
  }

  try {
    const [, updated] = await db.$transaction([
      db.exchangeEvent.create({
        data: { exchangeId: row.id, actorId: viewer.userId, type: "meeting_proposed", fromStatus: "accepted", toStatus: "accepted" },
      }),
      db.exchangeRequest.update({
        where: { id: row.id, status: "accepted" }, // only while still accepted
        data: {
          meetingFormat: input.format,
          meetingSpotId: input.spotId ?? null,
          meetingAt: startsAt,
          meetingProposedById: viewer.userId,
          meetingProposedAt: new Date(),
          meetingConfirmedAt: null,
        },
        include: exchangeDetailInclude,
      }),
    ]);
    return toExchangeView(updated, party);
  } catch (err) {
    // The status changed meanwhile (e.g. cancelled): decide again from the fresh row.
    if (isRecordNotFound(err) && attempt < 2) return proposeMeeting(viewer, id, input, attempt + 1);
    throw err;
  }
}

// POST /exchange-requests/:id/meeting/confirm: the OTHER participant agrees to the plan
// they saw (identified by its proposedAt).
export async function confirmMeeting(
  viewer: SignedInUser,
  id: string,
  input: ConfirmMeetingInput,
  attempt = 1,
): Promise<ExchangeRequestView> {
  const db = requireDatabase();
  const { row, party } = await loadAsParticipant(viewer, id);

  const block = meetingBlock(stateOf(row), party, "confirmMeeting");
  if (block === "wrong_status") throw meetingWrongStatus(row.status);
  if (block === "nothing_to_confirm") {
    throw new AppError(409, "NO_MEETING_TO_CONFIRM", "There's no proposed meeting waiting to be confirmed");
  }
  if (block === "own_proposal") {
    throw new AppError(403, "FORBIDDEN", "You proposed this plan; the other person confirms it");
  }

  const proposedAt = row.meetingProposedAt!; // a plan exists (checked above)
  if (new Date(input.proposedAt).getTime() !== proposedAt.getTime()) {
    throw new AppError(409, "MEETING_CHANGED", "The meeting plan was changed. Check the new plan before confirming.", {
      proposedAt: proposedAt.toISOString(),
    });
  }
  if (row.meetingAt && row.meetingAt.getTime() <= Date.now()) {
    throw new AppError(409, "MEETING_IN_PAST", "This meeting time has passed. Propose a new time instead.");
  }

  try {
    const [, updated] = await db.$transaction([
      db.exchangeEvent.create({
        data: { exchangeId: row.id, actorId: viewer.userId, type: "meeting_confirmed", fromStatus: "accepted", toStatus: "accepted" },
      }),
      db.exchangeRequest.update({
        // Exactly the plan we checked, still unconfirmed, still accepted.
        where: { id: row.id, status: "accepted", meetingProposedAt: proposedAt, meetingConfirmedAt: null },
        data: { meetingConfirmedAt: new Date() },
        include: exchangeDetailInclude,
      }),
    ]);
    return toExchangeView(updated, party);
  } catch (err) {
    // Re-proposed or cancelled at the same moment: the fresh row gives the honest answer
    // (MEETING_CHANGED, INVALID_TRANSITION...).
    if (isRecordNotFound(err) && attempt < 3) return confirmMeeting(viewer, id, input, attempt + 1);
    if (isRecordNotFound(err)) throw new AppError(409, "MEETING_CHANGED", "The meeting plan just changed. Reload it and try again.");
    throw err;
  }
}

// Archiving a listing cancels its PENDING requests (inside the archive's transaction);
// accepted and in-progress exchanges carry on. Returns how many were cancelled.
export async function cancelPendingRequestsForListing(
  tx: Prisma.TransactionClient,
  listingId: string,
  actorId: string,
  now: Date,
): Promise<number> {
  // updateManyAndReturn tells us exactly which rows changed, so each gets its event even if
  // one was accepted a moment earlier (that one simply isn't pending any more).
  const cancelled = await tx.exchangeRequest.updateManyAndReturn({
    where: { listingId, status: "pending" },
    data: { status: "cancelled", endedAt: now },
    select: { id: true },
  });
  if (cancelled.length > 0) {
    await tx.exchangeEvent.createMany({
      data: cancelled.map(({ id }) => ({
        exchangeId: id,
        actorId,
        type: "listing_archived" as const,
        fromStatus: "pending" as const,
        toStatus: "cancelled" as const,
      })),
    });
  }
  return cancelled.length;
}
