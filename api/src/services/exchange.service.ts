import { z } from "zod";
import type { Prisma } from "../generated/prisma/client.js";
import type { SignedInUser } from "../lib/auth/types.js";
import type {
  ConfirmMeetingInput,
  CreateExchangeRequestInput,
  MyExchangeRequestsQuery,
  ProposeMeetingInput,
} from "../schemas/exchange.schema.js";
import type { ShareContactInput } from "../schemas/contact.schema.js";
import { toPage, type Page } from "../schemas/pagination.js";
import { AppError } from "../utils/AppError.js";
import { fieldError } from "../utils/validation.js";
import {
  actionBlock,
  confirmOutcome,
  contactBlock,
  nextStepFor,
  reasonLabel,
  type NextStep,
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
import { notifyExchange, type ExchangeNotice } from "./notification.service.js";
import {
  CONTACT_SHARING_STATUSES,
  CONTACT_VISIBLE_DAYS_AFTER_COMPLETION,
  contactWindow,
  emailContact,
  instagramContact,
  whatsappContact,
  type EmailContact,
  type InstagramContact,
  type WhatsappContact,
} from "./contactRules.js";
import { EXCHANGE_MODE_LABELS } from "./listingRules.js";
import { attachPhotos } from "./photo.service.js";
import { requireCompleteProfile, requireDatabase } from "./profile.service.js";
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
  contactShares: { select: { userId: true } }, // who has shared (for viewerCan); values only on the detail
} satisfies Prisma.ExchangeRequestInclude;

const exchangeDetailInclude = {
  ...exchangeInclude,
  contactShares: {
    select: {
      userId: true,
      whatsappE164: true,
      instagramHandle: true,
      shareUniEmail: true,
      sharedAt: true,
      updatedAt: true,
      user: { select: { email: true } }, // used ONLY when the uni email is revealed
    },
  },
  events: {
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    select: { id: true, type: true, fromStatus: true, toStatus: true, reason: true, createdAt: true, actor: personSummary },
  },
} satisfies Prisma.ExchangeRequestInclude;

type ExchangeRow = Prisma.ExchangeRequestGetPayload<{ include: typeof exchangeInclude }>;
type ExchangeDetailRow = Prisma.ExchangeRequestGetPayload<{ include: typeof exchangeDetailInclude }>;

type ListingSummary = ExchangeRow["listing"];
// The two people, with their photo when the viewer may see it (filled by withPhotos).
type PersonSummary = ExchangeRow["requester"] & { photoUrl?: string | null };

export interface ExchangeEventView {
  id: string;
  type: ExchangeDetailRow["events"][number]["type"];
  fromStatus: ExchangeRow["status"] | null;
  toStatus: ExchangeRow["status"];
  reason: { code: string; label: string } | null; // declined (optional) or cancelled (required)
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
  contacts?: ContactsView; // only on the detail (GET /:id and every change)
  nextStep: NextStep; // who acts now and what (drives "What's next" and "Needs your action")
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
  const sharedBy = new Set(row.contactShares.map((share) => share.userId));
  return {
    ...row,
    meeting: meeting && { proposedBy: meeting.proposedBy, confirmed: meeting.confirmedAt !== null },
    contactShared: { requester: sharedBy.has(row.requesterId), owner: sharedBy.has(row.ownerId) },
  };
}

export interface SharedContacts {
  whatsapp: WhatsappContact | null;
  instagram: InstagramContact | null;
  email: EmailContact | null;
  sharedAt: string;
  updatedAt: string;
}

export interface ContactsView {
  mine: SharedContacts | null; // what I shared (always visible to me while the window is open)
  theirs: SharedContacts | null; // ONLY when both have shared (mutual reveal)
  theirsShared: boolean; // "Sara shared a contact. Share yours to see it."
  visibleUntil: string | null; // completed: when contacts disappear; null while open
}

type ShareRow = ExchangeDetailRow["contactShares"][number];

function sharedContacts(share: ShareRow): SharedContacts {
  return {
    whatsapp: share.whatsappE164 ? whatsappContact(share.whatsappE164) : null,
    instagram: share.instagramHandle ? instagramContact(share.instagramHandle) : null,
    email: share.shareUniEmail ? emailContact(share.user.email) : null,
    sharedAt: share.sharedAt.toISOString(),
    updatedAt: share.updatedAt.toISOString(),
  };
}

// Mutual reveal, decided here and nowhere else: the other side's contact leaves the API
// only to the other participant, only when BOTH have shared, only inside the window.
function contactsOf(row: ExchangeDetailRow, viewer: ExchangeParty): ContactsView {
  const shown = contactWindow(row.status, row.endedAt);
  const visibleUntil = shown.visibleUntil?.toISOString() ?? null;
  if (!shown.visible) return { mine: null, theirs: null, theirsShared: false, visibleUntil };

  const myId = viewer === "requester" ? row.requesterId : row.ownerId;
  const mine = row.contactShares.find((share) => share.userId === myId);
  const theirs = row.contactShares.find((share) => share.userId !== myId);
  return {
    mine: mine ? sharedContacts(mine) : null,
    theirs: mine && theirs ? sharedContacts(theirs) : null,
    theirsShared: theirs !== undefined,
    visibleUntil,
  };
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
    nextStep: nextStepFor(stateOf(row), party),
    viewerCan: viewerCanFor(stateOf(row), party),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
  if ("events" in row) {
    view.events = row.events.map(({ reason, ...event }) => {
      const label = reasonLabel(event.type, reason);
      return { ...event, reason: reason && label ? { code: reason, label } : null, createdAt: event.createdAt.toISOString() };
    });
    view.contacts = contactsOf(row, party);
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

  // The owner decides based on who is asking: a name and a campus are required (as for posting).
  await requireCompleteProfile(viewer.userId, "requesting an exchange");

  const listing = await db.listing.findUnique({
    where: { id: input.listingId },
    select: { id: true, ownerId: true, status: true, exchangeModes: true, owner: { select: { accountStatus: true, deletionDueAt: true } } },
  });
  if (!listing) throw listingNotFound();
  if (listing.ownerId === viewer.userId) {
    throw new AppError(409, "OWN_LISTING", "You can't request an exchange on your own listing");
  }
  // Archived listings and suspended owners' listings are invisible to other students.
  if (listing.status !== "active" || listing.owner.accountStatus !== "active" || listing.owner.deletionDueAt) throw listingNotFound();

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
    notifyExchange([{ exchangeId: created.id, type: "requested", actorId: viewer.userId, reason: null }]);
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

// Single-exchange answers carry both people's photos (the exchange page's person card). The
// other person is a partner once accepted, so "partners" photos appear from then on.
async function withPhotos(viewer: SignedInUser, view: ExchangeRequestView): Promise<ExchangeRequestView> {
  await attachPhotos(viewer, [view.requester, view.owner]);
  return view;
}

// GET /exchange-requests/:id: one exchange with its timeline, for its two participants only.
export async function getExchangeRequest(viewer: SignedInUser, id: string): Promise<ExchangeRequestView> {
  const { row, party } = await loadAsParticipant(viewer, id);
  return withPhotos(viewer, toExchangeView(row, party));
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

// Every change to an exchange is ONE transaction, always in this order:
//   1. the guarded UPDATE of the exchange row: it LOCKS the row, and matches nothing (P2025)
//      if the row is no longer in the state the decision was based on
//   2. the timeline event and any related rows (contact shares...)
//   3. read the result back
// Locking the exchange row FIRST, in every change, makes two changes to the same exchange
// queue up instead of deadlocking. (Found on the real database: "share contact" locked
// the exchange then the share row, while "cancel" locked them the other way round.)
type Db = ReturnType<typeof requireDatabase>;

// Waiting in line for the row lock counts towards Prisma's transaction timeout (default
// 5 s). With the dev database ~330 ms away, one change takes ~2 s, so a second change
// queued behind it timed out. 15 s leaves room for that; normal changes take far less.
export const EXCHANGE_TRANSACTION_OPTIONS = { maxWait: 5_000, timeout: 15_000 } as const;

interface ExchangeChange {
  where: Prisma.ExchangeRequestWhereUniqueInput; // id + the state we expect
  data: Prisma.ExchangeRequestUncheckedUpdateInput; // plain columns (meetingSpotId...)
  event: Omit<Prisma.ExchangeEventUncheckedCreateInput, "exchangeId">;
  also?: Prisma.PrismaPromise<unknown>[];
}

async function changeExchange(db: Db, exchangeId: string, change: ExchangeChange): Promise<ExchangeDetailRow> {
  const results = await db.$transaction(
    [
      db.exchangeRequest.update({ where: change.where, data: change.data, select: { id: true } }),
      db.exchangeEvent.create({ data: { exchangeId, ...change.event } }),
      ...(change.also ?? []),
      db.exchangeRequest.findUniqueOrThrow({ where: { id: exchangeId }, include: exchangeDetailInclude }),
    ],
    EXCHANGE_TRANSACTION_OPTIONS,
  );
  return results[results.length - 1] as ExchangeDetailRow;
}

// One function for every transition, driven by the EXCHANGE_ACTIONS table:
//   404 not a participant -> 403 wrong person -> 409 wrong moment -> (accept) still available?
//   -> ONE transaction (changeExchange): the status change + the timeline event.
// The UPDATE repeats the state we based our decision on (status, and for "confirm" both
// confirmations). If the row changed in between (the other person clicked at the same
// moment), nothing is written and we decide again from the fresh row: either it now works
// (e.g. both confirmed -> completed) or the caller gets an honest 409.
export async function performExchangeAction(
  viewer: SignedInUser,
  id: string,
  action: ExchangeAction,
  reason: string | null = null, // decline (optional) / cancel (required); validated by the schema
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
  const data: Prisma.ExchangeRequestUncheckedUpdateInput = {};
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
    const updated = await changeExchange(db, row.id, {
      where,
      data,
      event: { actorId: viewer.userId, type: eventType, fromStatus: row.status, toStatus, reason },
      // Cancelling hides shared contacts at once by DELETING them (E6), in the same
      // transaction: if the cancel fails, the contacts stay.
      also: toStatus === "cancelled" ? [db.contactShare.deleteMany({ where: { exchangeId: row.id } })] : [],
    });
    // After the save: "your move" emails (only some event types send one; notificationRules.ts).
    notifyExchange([{ exchangeId: row.id, type: eventType, actorId: viewer.userId, reason }]);
    return withPhotos(viewer, toExchangeView(updated, party));
  } catch (err) {
    if (isRecordNotFound(err) && attempt < 3) return performExchangeAction(viewer, id, action, reason, attempt + 1);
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
    const updated = await changeExchange(db, row.id, {
      where: { id: row.id, status: "accepted" }, // only while still accepted
      data: {
        meetingFormat: input.format,
        meetingSpotId: input.spotId ?? null,
        meetingAt: startsAt,
        meetingProposedById: viewer.userId,
        meetingProposedAt: new Date(),
        meetingConfirmedAt: null,
      },
      event: { actorId: viewer.userId, type: "meeting_proposed", fromStatus: "accepted", toStatus: "accepted" },
    });
    notifyExchange([{ exchangeId: row.id, type: "meeting_proposed", actorId: viewer.userId, reason: null }]);
    return withPhotos(viewer, toExchangeView(updated, party));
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
    const updated = await changeExchange(db, row.id, {
      // Exactly the plan we checked, still unconfirmed, still accepted.
      where: { id: row.id, status: "accepted", meetingProposedAt: proposedAt, meetingConfirmedAt: null },
      data: { meetingConfirmedAt: new Date() },
      event: { actorId: viewer.userId, type: "meeting_confirmed", fromStatus: "accepted", toStatus: "accepted" },
    });
    return withPhotos(viewer, toExchangeView(updated, party));
  } catch (err) {
    // Re-proposed or cancelled at the same moment: the fresh row gives the honest answer
    // (MEETING_CHANGED, INVALID_TRANSITION...).
    if (isRecordNotFound(err) && attempt < 3) return confirmMeeting(viewer, id, input, attempt + 1);
    if (isRecordNotFound(err)) throw new AppError(409, "MEETING_CHANGED", "The meeting plan just changed. Reload it and try again.");
    throw err;
  }
}

// ---------------------------------------------------------------------------------------
// Contact sharing (M4f)
// ---------------------------------------------------------------------------------------

function contactWrongStatus(status: ExchangeRow["status"]): AppError {
  return new AppError(
    409,
    "INVALID_TRANSITION",
    `Contacts can be shared once a request is accepted, while the exchange is open; this one is ${EXCHANGE_STATUS_LABELS[status]}.`,
    { status },
  );
}

// Contact changes require the exchange to still be open: the guarded UPDATE fails (P2025) if
// it was cancelled/completed in the meantime, so a share can never be left behind on an
// ended exchange. Bumping updatedAt also moves the exchange to the top of both lists.
const OPEN_FOR_CONTACTS = { in: [...CONTACT_SHARING_STATUSES] };

// PUT /exchange-requests/:id/contact: share (or replace) MY contact for this exchange.
export async function shareContact(
  viewer: SignedInUser,
  id: string,
  input: ShareContactInput,
  attempt = 1,
): Promise<ExchangeRequestView> {
  const db = requireDatabase();
  const { row, party } = await loadAsParticipant(viewer, id);
  if (contactBlock(stateOf(row), party, "shareContact")) throw contactWrongStatus(row.status);

  // PUT: whatever isn't sent is not shared.
  const values = {
    whatsappE164: input.whatsapp ?? null,
    instagramHandle: input.instagram ?? null,
    shareUniEmail: input.uniEmail ?? false,
  };

  try {
    const updated = await changeExchange(db, row.id, {
      where: { id: row.id, status: OPEN_FOR_CONTACTS },
      data: { updatedAt: new Date() },
      // Records THAT a contact was shared, never the number or handle.
      event: { actorId: viewer.userId, type: "contact_shared", fromStatus: row.status, toStatus: row.status },
      also: [
        db.contactShare.upsert({
          where: { exchangeId_userId: { exchangeId: row.id, userId: viewer.userId } },
          create: { exchangeId: row.id, userId: viewer.userId, ...values },
          update: { ...values, sharedAt: new Date() },
        }),
        // Optional: remember on my private profile to prefill next time (only what I sent).
        ...(input.saveToProfile
          ? [
              db.profile.update({
                where: { id: viewer.userId },
                data: { whatsappE164: input.whatsapp, instagramHandle: input.instagram },
                select: { id: true },
              }),
            ]
          : []),
      ],
    });
    return withPhotos(viewer, toExchangeView(updated, party));
  } catch (err) {
    // Cancelled/completed at the same moment: decide again from the fresh row (-> 409).
    if (isRecordNotFound(err) && attempt < 2) return shareContact(viewer, id, input, attempt + 1);
    throw err;
  }
}

// DELETE /exchange-requests/:id/contact: stop sharing. Nothing shared = nothing to do.
export async function removeContact(viewer: SignedInUser, id: string, attempt = 1): Promise<ExchangeRequestView> {
  const db = requireDatabase();
  const { row, party } = await loadAsParticipant(viewer, id);
  const block = contactBlock(stateOf(row), party, "removeContact");
  if (block === "wrong_status") throw contactWrongStatus(row.status);
  if (block === "nothing_shared") return withPhotos(viewer, toExchangeView(row, party)); // already not shared

  try {
    const updated = await changeExchange(db, row.id, {
      where: { id: row.id, status: OPEN_FOR_CONTACTS },
      data: { updatedAt: new Date() },
      event: { actorId: viewer.userId, type: "contact_removed", fromStatus: row.status, toStatus: row.status },
      also: [db.contactShare.deleteMany({ where: { exchangeId: row.id, userId: viewer.userId } })],
    });
    return withPhotos(viewer, toExchangeView(updated, party));
  } catch (err) {
    if (isRecordNotFound(err) && attempt < 2) return removeContact(viewer, id, attempt + 1);
    throw err;
  }
}

// Deletes shares that may no longer be shown: cancelled/rejected exchanges (normally already
// gone) and exchanges completed more than 7 days ago. Run by `npm run contacts:purge`
// (a scheduled job later). The API already hides these; this removes the data itself.
export async function purgeExpiredContactShares(now: Date = new Date()): Promise<number> {
  const cutoff = new Date(now.getTime() - CONTACT_VISIBLE_DAYS_AFTER_COMPLETION * 24 * 60 * 60 * 1000);
  const { count } = await requireDatabase().contactShare.deleteMany({
    where: {
      exchange: {
        OR: [{ status: { in: ["cancelled", "rejected"] } }, { status: "completed", endedAt: { lt: cutoff } }],
      },
    },
  });
  return count;
}

// ---------------------------------------------------------------------------------------
// Summary (M4h): the header badge, Home's "Needs your action" and "Your activity", tab counts
// ---------------------------------------------------------------------------------------

type StatusCounts = Record<ExchangeRow["status"], number>;

export interface ExchangeSummary {
  needsAction: { total: number; received: number; sent: number };
  items: ExchangeRequestView[]; // the 5 most recently changed exchanges waiting for me
  counts: { received: StatusCounts; sent: StatusCounts };
}

const NEEDS_ACTION_ITEMS = 5;
const ALL_STATUSES: ExchangeRow["status"][] = ["pending", "accepted", "in_progress", "completed", "rejected", "cancelled"];

function countsFrom(groups: { status: ExchangeRow["status"]; _count: { _all: number } }[]): StatusCounts {
  const counts = Object.fromEntries(ALL_STATUSES.map((status) => [status, 0])) as StatusCounts;
  for (const group of groups) counts[group.status] = group._count._all;
  return counts;
}

// GET /exchange-requests/summary. "Needs my action" uses the same nextStepFor as every
// exchange page, so the badge and the pages can never disagree. Only OPEN exchanges can
// need action, and a student has few at a time (at most 20 pending sent), so they're
// loaded and checked here rather than in SQL.
export async function getExchangeSummary(viewer: SignedInUser): Promise<ExchangeSummary> {
  const db = requireDatabase();
  const [open, receivedGroups, sentGroups] = await db.$transaction([
    db.exchangeRequest.findMany({
      where: {
        status: { in: [...OPEN_STATUSES] },
        OR: [{ requesterId: viewer.userId }, { ownerId: viewer.userId }],
      },
      orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
      take: 200, // safety cap; far above what one student can have open
      include: exchangeInclude,
    }),
    db.exchangeRequest.groupBy({ by: ["status"], where: { ownerId: viewer.userId }, orderBy: { status: "asc" }, _count: { _all: true } }),
    db.exchangeRequest.groupBy({ by: ["status"], where: { requesterId: viewer.userId }, orderBy: { status: "asc" }, _count: { _all: true } }),
  ]);

  const waiting = open
    .map((row) => toExchangeView(row, partyOf(row, viewer)!))
    .filter((view) => view.nextStep.who === "you");
  return {
    needsAction: {
      total: waiting.length,
      received: waiting.filter((view) => view.viewerRole === "owner").length,
      sent: waiting.filter((view) => view.viewerRole === "requester").length,
    },
    items: waiting.slice(0, NEEDS_ACTION_ITEMS),
    counts: {
      received: countsFrom(receivedGroups as { status: ExchangeRow["status"]; _count: { _all: number } }[]),
      sent: countsFrom(sentGroups as { status: ExchangeRow["status"]; _count: { _all: number } }[]),
    },
  };
}

// Archiving (owner) or hiding (moderator) a listing cancels its PENDING requests, inside the
// same transaction; accepted and in-progress exchanges carry on. Returns one notice per
// cancelled request: the CALLER passes them to notifyExchange once its transaction has committed.
export async function cancelPendingRequestsForListing(
  tx: Prisma.TransactionClient,
  listingId: string,
  actorId: string,
  now: Date,
  eventType: "listing_archived" | "listing_hidden" = "listing_archived",
): Promise<ExchangeNotice[]> {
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
        type: eventType,
        fromStatus: "pending" as const,
        toStatus: "cancelled" as const,
      })),
    });
  }
  return cancelled.map(({ id }) => ({ exchangeId: id, type: eventType, actorId, reason: null }));
}

// Suspending an account cancels every PENDING request the person sent or received, so nobody
// waits for an answer that can't come (docs/moderation.md §4). Accepted / in-progress
// exchanges stay; the other side can cancel those as usual. Inside the suspension's transaction;
// returns notices for the caller to send after commit (like cancelPendingRequestsForListing).
export async function cancelPendingRequestsForSuspendedUser(
  tx: Prisma.TransactionClient,
  userId: string,
  now: Date,
): Promise<ExchangeNotice[]> {
  const cancelled = await tx.exchangeRequest.updateManyAndReturn({
    where: { status: "pending", OR: [{ requesterId: userId }, { ownerId: userId }] },
    data: { status: "cancelled", endedAt: now },
    select: { id: true },
  });
  if (cancelled.length > 0) {
    await tx.exchangeEvent.createMany({
      data: cancelled.map(({ id }) => ({
        exchangeId: id,
        actorId: userId, // "{name}'s account was suspended": the event is about them
        type: "account_suspended" as const,
        fromStatus: "pending" as const,
        toStatus: "cancelled" as const,
      })),
    });
  }
  return cancelled.map(({ id }) => ({ exchangeId: id, type: "account_suspended" as const, actorId: userId, reason: null }));
}
