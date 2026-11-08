import { z } from "zod";
import type { Prisma } from "../generated/prisma/client.js";
import type { SignedInUser } from "../lib/auth/types.js";
import type { CreateExchangeRequestInput, MyExchangeRequestsQuery } from "../schemas/exchange.schema.js";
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
  OPEN_STATUSES,
  viewerCanFor,
  type ExchangeAction,
  type ExchangeParty,
  type ExchangeViewerCan,
} from "./exchangeRules.js";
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
  viewerCan: ExchangeViewerCan;
  createdAt: string;
  updatedAt: string;
  events?: ExchangeEventView[]; // only on GET /exchange-requests/:id
}

function partyOf(row: { requesterId: string; ownerId: string }, viewer: SignedInUser): ExchangeParty | null {
  if (row.requesterId === viewer.userId) return "requester";
  if (row.ownerId === viewer.userId) return "owner";
  return null;
}

const iso = (date: Date | null) => date?.toISOString() ?? null;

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
    viewerCan: viewerCanFor(row, party),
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
  if (!z.uuid().safeParse(id).success) throw exchangeNotFound();
  const row = await requireDatabase().exchangeRequest.findUnique({ where: { id }, include: exchangeDetailInclude });
  const party = row ? partyOf(row, viewer) : null;
  if (!row || !party) throw exchangeNotFound();
  return toExchangeView(row, party);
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
  if (!z.uuid().safeParse(id).success) throw exchangeNotFound();
  const row = await db.exchangeRequest.findUnique({ where: { id }, include: exchangeDetailInclude });
  const party = row ? partyOf(row, viewer) : null;
  if (!row || !party) throw exchangeNotFound();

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
