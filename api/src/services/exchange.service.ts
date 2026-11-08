import { z } from "zod";
import type { Prisma } from "../generated/prisma/client.js";
import type { SignedInUser } from "../lib/auth/types.js";
import type { CreateExchangeRequestInput, MyExchangeRequestsQuery } from "../schemas/exchange.schema.js";
import { toPage, type Page } from "../schemas/pagination.js";
import { AppError } from "../utils/AppError.js";
import { fieldError } from "../utils/validation.js";
import { EXCHANGE_LIMITS, OPEN_STATUSES, viewerCanFor, type ExchangeParty, type ExchangeViewerCan } from "./exchangeRules.js";
import { EXCHANGE_MODE_LABELS } from "./listingRules.js";
import { requireDatabase } from "./profile.service.js";
import { isUniqueViolation } from "./serviceHelpers.js";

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
