import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SignedInUser } from "../src/lib/auth/types.js";
import type { CreateExchangeRequestInput } from "../src/schemas/exchange.schema.js";
import {
  createExchangeRequest,
  getExchangeRequest,
  listMyExchangeRequests,
  confirmMeeting,
  getExchangeSummary,
  performExchangeAction,
  proposeMeeting,
  purgeExpiredContactShares,
  removeContact,
  shareContact,
} from "../src/services/exchange.service.js";

const { db } = vi.hoisted(() => ({
  db: {
    listing: { findUnique: vi.fn(), findFirst: vi.fn() },
    exchangeRequest: {
      count: vi.fn(),
      findFirst: vi.fn(),
      create: vi.fn(),
      findUnique: vi.fn(),
      findMany: vi.fn(),
      update: vi.fn(),
      findUniqueOrThrow: vi.fn(),
      groupBy: vi.fn(),
    },
    exchangeEvent: { create: vi.fn() },
    campusSpot: { findFirst: vi.fn(), count: vi.fn() },
    contactShare: { deleteMany: vi.fn(), upsert: vi.fn() },
    profile: { findUnique: vi.fn(), update: vi.fn() },
    $transaction: vi.fn((queries: Promise<unknown>[], _options?: unknown) => Promise.all(queries)),
  },
}));
vi.mock("../src/lib/prisma.js", () => ({ prisma: db }));
// Emails are checked here only as "asked for, after the save"; their rules have own tests.
vi.mock("../src/services/notification.service.js", () => ({ notifyExchange: vi.fn() }));
import { notifyExchange } from "../src/services/notification.service.js";
const notifyMock = vi.mocked(notifyExchange);

// Fictional people. Ali asks for Sara's textbook; Bilal is not part of it.
const ali: SignedInUser = { userId: "1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d", email: "ali.test@cuiatd.edu.pk", role: "member" };
const sara: SignedInUser = { userId: "0b6f3a52-6a4e-4c8e-9d1e-2f6c1b9a7e11", email: "sara.test@cuiatd.edu.pk", role: "member" };
const bilal: SignedInUser = { userId: "5c2e8f1a-3b4d-4a6e-8f9a-1b2c3d4e5f60", email: "bilal.test@cuiatd.edu.pk", role: "member" };
const admin: SignedInUser = { userId: "9d8c7b6a-5f4e-4d3c-8b2a-0f1e2d3c4b5a", email: "admin.test@cuiatd.edu.pk", role: "admin" };
const LISTING_ID = "3f2a1b4c-5d6e-4f70-8a9b-0c1d2e3f4a5b";
const ALIS_LISTING_ID = "8e7d6c5b-4a39-4281-9f0e-1d2c3b4a5968";
const EXCHANGE_ID = "6b5a4c3d-2e1f-4a0b-9c8d-7e6f5a4b3c2d";
const SPOT_ID = "2b3c4d5e-6f70-4812-9a3b-4c5d6e7f8091";

const listing = (overrides: Record<string, unknown> = {}) => ({
  id: LISTING_ID,
  ownerId: sara.userId,
  status: "active",
  exchangeModes: ["swap", "lend"],
  owner: { accountStatus: "active" },
  ...overrides,
});

function exchangeRow(overrides: Record<string, unknown> = {}) {
  return {
    id: EXCHANGE_ID,
    listingId: LISTING_ID,
    requesterId: ali.userId,
    ownerId: sara.userId,
    mode: "lend",
    note: "Need it for the DB quiz on Thursday.",
    offeredListingId: null,
    returnDueOn: new Date("2026-12-01T00:00:00Z"),
    status: "pending",
    acceptedAt: null,
    requesterConfirmedAt: null,
    ownerConfirmedAt: null,
    endedAt: null,
    createdAt: new Date("2026-11-08T10:00:00Z"),
    updatedAt: new Date("2026-11-08T10:00:00Z"),
    listing: { id: LISTING_ID, title: "Database Systems textbook", type: "physical_resource", status: "active" },
    offeredListing: null,
    requester: { id: ali.userId, displayName: "Ali R." },
    owner: { id: sara.userId, displayName: "Sara K." },
    contactShares: [],
    ...overrides,
  };
}

const lendInput: CreateExchangeRequestInput = {
  listingId: LISTING_ID,
  mode: "lend",
  note: "Need it for the DB quiz on Thursday.",
  returnDueOn: "2026-12-01",
};

beforeEach(() => {
  db.profile.findUnique.mockReset().mockResolvedValue({ displayName: "Ali R.", campusId: "3e1f6a2b-7c4d-4e8f-9a0b-1c2d3e4f5a6b" });
  db.listing.findUnique.mockReset().mockResolvedValue(listing());
  db.listing.findFirst.mockReset().mockResolvedValue({ type: "physical_resource" });
  db.exchangeRequest.count.mockReset().mockResolvedValue(0);
  db.exchangeRequest.findFirst.mockReset().mockResolvedValue(null);
  db.exchangeRequest.create.mockReset().mockResolvedValue(exchangeRow());
  db.exchangeRequest.findUnique.mockReset().mockResolvedValue({ ...exchangeRow(), events: [] });
  db.exchangeRequest.findMany.mockReset().mockResolvedValue([exchangeRow()]);
  // The update returns the stored row as it would be after the change.
  current = exchangeRow();
  // Like a database: an update changes the stored row; reads return the stored row.
  db.exchangeRequest.update.mockReset().mockImplementation(async ({ data }: { data: Record<string, unknown> }) => {
    current = { ...current, ...Object.fromEntries(Object.entries(data).filter(([, v]) => v !== undefined)) };
    return { id: current.id };
  });
  db.exchangeEvent.create.mockReset().mockResolvedValue({});
  db.campusSpot.findFirst.mockReset().mockResolvedValue({ id: SPOT_ID });
  db.campusSpot.count.mockReset().mockResolvedValue(1);
  db.contactShare.deleteMany.mockReset().mockResolvedValue({ count: 0 });
  db.contactShare.upsert.mockReset().mockResolvedValue({});
  db.profile.update.mockReset().mockResolvedValue({});
  // After a share/remove, the API re-reads the exchange: return what the test set up.
  db.exchangeRequest.findUniqueOrThrow.mockReset().mockImplementation(async () => ({ ...current, events: [] }));
});

// Makes the stored exchange look like this before the action.
let current = exchangeRow();
function stored(overrides: Record<string, unknown>) {
  current = exchangeRow(overrides);
  db.exchangeRequest.findUnique.mockResolvedValue({ ...current, events: [] });
}
const raceLost = () => Object.assign(new Error("Record not found"), { code: "P2025" });

describe("createExchangeRequest", () => {
  it("saves the request with its first timeline event; requester from the token, owner from the listing", async () => {
    const view = await createExchangeRequest(ali, lendInput);

    expect(db.exchangeRequest.create).toHaveBeenCalledWith({
      data: {
        listingId: LISTING_ID,
        requesterId: ali.userId,
        ownerId: sara.userId,
        mode: "lend",
        note: lendInput.note,
        offeredListingId: null,
        returnDueOn: new Date("2026-12-01T00:00:00Z"),
        events: { create: { actorId: ali.userId, type: "requested", toStatus: "pending" } },
      },
      include: expect.any(Object),
    });
    expect(view).toMatchObject({
      status: "pending",
      returnDueOn: "2026-12-01",
      viewerRole: "requester",
      viewerCan: { withdraw: true, accept: false },
    });
  });

  it("refuses your own listing (409) and hides archived or suspended owners' listings (404)", async () => {
    db.listing.findUnique.mockResolvedValueOnce(listing({ ownerId: ali.userId }));
    await expect(createExchangeRequest(ali, lendInput)).rejects.toMatchObject({ statusCode: 409, code: "OWN_LISTING" });

    db.listing.findUnique.mockResolvedValueOnce(listing({ status: "archived" }));
    await expect(createExchangeRequest(ali, lendInput)).rejects.toMatchObject({ statusCode: 404 });

    db.listing.findUnique.mockResolvedValueOnce(listing({ owner: { accountStatus: "suspended" } }));
    await expect(createExchangeRequest(ali, lendInput)).rejects.toMatchObject({ statusCode: 404 });

    db.listing.findUnique.mockResolvedValueOnce(null);
    await expect(createExchangeRequest(ali, lendInput)).rejects.toMatchObject({ statusCode: 404 });
    expect(db.exchangeRequest.create).not.toHaveBeenCalled();
  });

  it("requires a display name and a campus (409 PROFILE_INCOMPLETE, says which is missing)", async () => {
    db.profile.findUnique.mockResolvedValueOnce({ displayName: null, campusId: "3e1f6a2b-7c4d-4e8f-9a0b-1c2d3e4f5a6b" });
    await expect(createExchangeRequest(ali, lendInput)).rejects.toMatchObject({
      statusCode: 409,
      code: "PROFILE_INCOMPLETE",
      message: "Add a display name to your profile before requesting an exchange",
      details: { missing: ["displayName"] },
    });

    db.profile.findUnique.mockResolvedValueOnce({ displayName: "Ali R.", campusId: null });
    await expect(createExchangeRequest(ali, lendInput)).rejects.toMatchObject({
      message: "Add your campus to your profile before requesting an exchange",
      details: { missing: ["campusId"] },
    });

    db.profile.findUnique.mockResolvedValueOnce({ displayName: null, campusId: null });
    await expect(createExchangeRequest(ali, lendInput)).rejects.toMatchObject({
      message: "Add a display name and your campus to your profile before requesting an exchange",
      details: { missing: ["displayName", "campusId"] },
    });
    expect(db.exchangeRequest.create).not.toHaveBeenCalled();
  });

  it("only allows a mode the listing offers", async () => {
    await expect(
      createExchangeRequest(ali, { listingId: LISTING_ID, mode: "give_away", note: lendInput.note }),
    ).rejects.toMatchObject({ statusCode: 400, details: { issues: [{ field: "mode" }] } });
  });

  it("checks a swap's offered listing is the requester's own active item", async () => {
    const swap = { listingId: LISTING_ID, mode: "swap" as const, note: lendInput.note, offeredListingId: ALIS_LISTING_ID };

    await createExchangeRequest(ali, swap);
    expect(db.listing.findFirst).toHaveBeenCalledWith({
      where: { id: ALIS_LISTING_ID, ownerId: ali.userId, status: "active" },
      select: { type: true },
    });

    db.listing.findFirst.mockResolvedValueOnce(null); // someone else's, or archived
    await expect(createExchangeRequest(ali, swap)).rejects.toMatchObject({ details: { issues: [{ field: "offeredListingId" }] } });

    db.listing.findFirst.mockResolvedValueOnce({ type: "skill" }); // help isn't an item
    await expect(createExchangeRequest(ali, swap)).rejects.toMatchObject({ details: { issues: [{ field: "offeredListingId" }] } });
  });

  it("allows one open request per listing (409), also when two arrive at the same moment", async () => {
    db.exchangeRequest.findFirst.mockResolvedValueOnce({ id: EXCHANGE_ID });
    await expect(createExchangeRequest(ali, lendInput)).rejects.toMatchObject({
      statusCode: 409,
      code: "REQUEST_ALREADY_OPEN",
      details: { exchangeRequestId: EXCHANGE_ID },
    });

    // The check passed, but the database's unique index refused the second insert.
    db.exchangeRequest.create.mockRejectedValueOnce(Object.assign(new Error("unique"), { code: "P2002" }));
    await expect(createExchangeRequest(ali, lendInput)).rejects.toMatchObject({ statusCode: 409, code: "REQUEST_ALREADY_OPEN" });
  });

  it("stops at 20 pending requests sent", async () => {
    db.exchangeRequest.count.mockResolvedValueOnce(20);
    await expect(createExchangeRequest(ali, lendInput)).rejects.toMatchObject({ statusCode: 409, code: "TOO_MANY_PENDING" });
  });
});

describe("getExchangeRequest (only the two participants)", () => {
  it("shows the owner their side, with accept/reject allowed", async () => {
    const view = await getExchangeRequest(sara, EXCHANGE_ID);
    expect(view).toMatchObject({ viewerRole: "owner", viewerCan: { accept: true, reject: true, withdraw: false }, events: [] });
  });

  it("returns 404 to anyone else, even an admin, and for malformed ids", async () => {
    await expect(getExchangeRequest(bilal, EXCHANGE_ID)).rejects.toMatchObject({ statusCode: 404 });
    await expect(getExchangeRequest(admin, EXCHANGE_ID)).rejects.toMatchObject({ statusCode: 404 });
    await expect(getExchangeRequest(ali, "nope")).rejects.toMatchObject({ statusCode: 404 });
  });
});

describe("listMyExchangeRequests", () => {
  it("filters by side and status, newest change first", async () => {
    await listMyExchangeRequests(sara, { role: "received", status: ["pending"], page: 2, limit: 10 });

    expect(db.exchangeRequest.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { ownerId: sara.userId, status: { in: ["pending"] } },
        orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
        skip: 10,
        take: 10,
      }),
    );
  });

  it("without a role lists both sides, each item saying which side I'm on", async () => {
    const page = await listMyExchangeRequests(ali, { page: 1, limit: 20 });

    expect(db.exchangeRequest.findMany.mock.calls[0]![0].where).toEqual({
      OR: [{ requesterId: ali.userId }, { ownerId: ali.userId }],
    });
    expect(page).toMatchObject({ total: 0, items: [{ viewerRole: "requester" }] });
  });
});

describe("performExchangeAction: the CLAUDE.md worked example", () => {
  it("Ali (requester) can't accept: 403; Sara (owner) can: accepted, with an event, in one transaction", async () => {
    await expect(performExchangeAction(ali, EXCHANGE_ID, "accept")).rejects.toMatchObject({ statusCode: 403, code: "FORBIDDEN" });
    expect(db.$transaction).not.toHaveBeenCalled();

    vi.useFakeTimers({ now: new Date("2026-11-09T09:00:00Z") });
    const view = await performExchangeAction(sara, EXCHANGE_ID, "accept");
    vi.useRealTimers();

    expect(db.exchangeEvent.create).toHaveBeenCalledWith({
      data: { exchangeId: EXCHANGE_ID, actorId: sara.userId, type: "accepted", fromStatus: "pending", toStatus: "accepted", reason: null },
    });
    expect(db.exchangeRequest.update).toHaveBeenCalledWith({
      where: { id: EXCHANGE_ID, status: "pending" }, // only if still pending
      data: { status: "accepted", acceptedAt: new Date("2026-11-09T09:00:00Z") },
      select: { id: true },
    });
    expect(db.$transaction).toHaveBeenCalledTimes(1);
    expect(view).toMatchObject({ status: "accepted", viewerCan: { start: true, cancel: true, accept: false } });
  });

  it("Sara can't confirm completion before it's in progress: 409 with the current status", async () => {
    stored({ status: "accepted", acceptedAt: new Date() });
    await expect(performExchangeAction(sara, EXCHANGE_ID, "confirm")).rejects.toMatchObject({
      statusCode: 409,
      code: "INVALID_TRANSITION",
      message: "This request is Accepted, so it can't be confirmed as completed.",
      details: { status: "accepted" },
    });
  });
});

describe("performExchangeAction: who and when", () => {
  it("returns 404 to non-participants and for malformed ids", async () => {
    await expect(performExchangeAction(bilal, EXCHANGE_ID, "accept")).rejects.toMatchObject({ statusCode: 404 });
    await expect(performExchangeAction(admin, EXCHANGE_ID, "reject")).rejects.toMatchObject({ statusCode: 404 });
    await expect(performExchangeAction(ali, "nope", "withdraw")).rejects.toMatchObject({ statusCode: 404 });
  });

  it("lets only the requester withdraw, and only while pending", async () => {
    await expect(performExchangeAction(sara, EXCHANGE_ID, "withdraw")).rejects.toMatchObject({ statusCode: 403 });

    const view = await performExchangeAction(ali, EXCHANGE_ID, "withdraw");
    expect(db.exchangeEvent.create.mock.calls[0]![0].data).toMatchObject({ type: "withdrawn", toStatus: "cancelled" });
    expect(db.exchangeRequest.update.mock.calls[0]![0].data).toMatchObject({ status: "cancelled", endedAt: expect.any(Date) });
    expect(Object.values(view.viewerCan).some(Boolean)).toBe(false); // finished: nothing possible
  });

  it("points a requester who tries to cancel a pending request to withdraw", async () => {
    await expect(performExchangeAction(ali, EXCHANGE_ID, "cancel")).rejects.toMatchObject({
      statusCode: 409,
      message: expect.stringContaining("Withdraw it instead"),
    });
  });

  it("rejecting ends it; nothing more is possible afterwards", async () => {
    await performExchangeAction(sara, EXCHANGE_ID, "reject");
    expect(db.exchangeRequest.update.mock.calls[0]![0].data).toMatchObject({ status: "rejected", endedAt: expect.any(Date) });

    stored({ status: "rejected", endedAt: new Date() });
    await expect(performExchangeAction(sara, EXCHANGE_ID, "accept")).rejects.toMatchObject({ statusCode: 409 });
  });

  it("either side can start or cancel an accepted exchange, but not cancel once in progress", async () => {
    stored({ status: "accepted", acceptedAt: new Date() });
    await performExchangeAction(ali, EXCHANGE_ID, "start");
    expect(db.exchangeRequest.update.mock.calls[0]![0]).toMatchObject({
      where: { id: EXCHANGE_ID, status: "accepted" },
      data: { status: "in_progress" },
    });
    await performExchangeAction(sara, EXCHANGE_ID, "cancel");
    expect(db.exchangeEvent.create.mock.calls[1]![0].data).toMatchObject({ type: "cancelled", actorId: sara.userId });

    stored({ status: "in_progress", acceptedAt: new Date() });
    await expect(performExchangeAction(ali, EXCHANGE_ID, "cancel")).rejects.toMatchObject({ statusCode: 409 });
  });
});

describe("performExchangeAction: accept re-checks the listing", () => {
  it("409 when the listing was archived or no longer offers the mode", async () => {
    db.listing.findUnique.mockResolvedValueOnce(listing({ status: "archived" }));
    await expect(performExchangeAction(sara, EXCHANGE_ID, "accept")).rejects.toMatchObject({ code: "LISTING_UNAVAILABLE" });

    db.listing.findUnique.mockResolvedValueOnce(listing({ exchangeModes: ["swap"] })); // lend removed
    await expect(performExchangeAction(sara, EXCHANGE_ID, "accept")).rejects.toMatchObject({
      statusCode: 409,
      message: 'This listing is no longer offered as "Lend"',
    });
    expect(db.$transaction).not.toHaveBeenCalled();
  });

  it("409 when a swap's offered item is no longer available", async () => {
    stored({ mode: "swap", returnDueOn: null, offeredListingId: ALIS_LISTING_ID });
    db.listing.findUnique
      .mockResolvedValueOnce(listing()) // Sara's listing: fine
      .mockResolvedValueOnce({ status: "archived" }); // Ali's calculator: archived meanwhile

    await expect(performExchangeAction(sara, EXCHANGE_ID, "accept")).rejects.toMatchObject({ code: "OFFERED_LISTING_UNAVAILABLE" });
  });
});

describe("performExchangeAction: confirming completion", () => {
  const started = { status: "in_progress", acceptedAt: new Date("2026-11-09T09:00:00Z") };

  it("the first confirmation keeps it in progress; the WHERE pins both confirmations as seen", async () => {
    stored(started);

    const view = await performExchangeAction(sara, EXCHANGE_ID, "confirm");

    expect(db.exchangeEvent.create.mock.calls[0]![0].data).toMatchObject({ type: "confirmed", fromStatus: "in_progress", toStatus: "in_progress" });
    expect(db.exchangeRequest.update.mock.calls[0]![0]).toMatchObject({
      where: { id: EXCHANGE_ID, status: "in_progress", requesterConfirmedAt: null, ownerConfirmedAt: null },
      data: { status: "in_progress", ownerConfirmedAt: expect.any(Date) },
    });
    expect(view.viewerCan.confirm).toBe(false); // already confirmed
  });

  it("the second confirmation completes it", async () => {
    const saraConfirmed = new Date("2026-11-10T09:00:00Z");
    stored({ ...started, ownerConfirmedAt: saraConfirmed });

    const view = await performExchangeAction(ali, EXCHANGE_ID, "confirm");

    expect(db.exchangeEvent.create.mock.calls[0]![0].data).toMatchObject({ type: "completed", toStatus: "completed" });
    expect(db.exchangeRequest.update.mock.calls[0]![0].where).toMatchObject({ ownerConfirmedAt: saraConfirmed, requesterConfirmedAt: null });
    expect(view).toMatchObject({ status: "completed", endedAt: expect.any(String) });
  });

  it("a give-away completes on the receiver's confirmation alone", async () => {
    stored({ ...started, mode: "give_away", returnDueOn: null });
    await performExchangeAction(ali, EXCHANGE_ID, "confirm");
    expect(db.exchangeRequest.update.mock.calls[0]![0].data).toMatchObject({ status: "completed" });
  });

  it("confirming twice is 409 ALREADY_CONFIRMED", async () => {
    stored({ ...started, ownerConfirmedAt: new Date() });
    await expect(performExchangeAction(sara, EXCHANGE_ID, "confirm")).rejects.toMatchObject({ statusCode: 409, code: "ALREADY_CONFIRMED" });
  });

  it("both confirming at the same moment still completes (the loser decides again from the fresh row)", async () => {
    // Sara saw "nobody confirmed yet", but Ali's confirmation landed first, so her UPDATE
    // matched no row. Re-reading shows Ali's confirmation -> her click completes it.
    db.exchangeRequest.findUnique
      .mockResolvedValueOnce({ ...exchangeRow(started), events: [] })
      .mockResolvedValueOnce({ ...exchangeRow({ ...started, requesterConfirmedAt: new Date() }), events: [] });
    db.exchangeRequest.update.mockRejectedValueOnce(raceLost());

    const view = await performExchangeAction(sara, EXCHANGE_ID, "confirm");

    expect(view.status).toBe("completed");
    expect(db.exchangeRequest.update).toHaveBeenCalledTimes(2);
  });
});

describe("performExchangeAction: other races", () => {
  it("accept vs withdraw at the same moment: the loser gets an honest 409", async () => {
    db.exchangeRequest.findUnique
      .mockResolvedValueOnce({ ...exchangeRow(), events: [] })
      .mockResolvedValueOnce({ ...exchangeRow({ status: "cancelled", endedAt: new Date() }), events: [] });
    db.exchangeRequest.update.mockRejectedValueOnce(raceLost());

    await expect(performExchangeAction(sara, EXCHANGE_ID, "accept")).rejects.toMatchObject({
      statusCode: 409,
      message: "This request is Cancelled, so it can't be accepted.",
    });
  });

  it("gives up after three lost races instead of looping", async () => {
    db.exchangeRequest.update.mockRejectedValue(raceLost());
    await expect(performExchangeAction(sara, EXCHANGE_ID, "accept")).rejects.toMatchObject({ statusCode: 409 });
    expect(db.exchangeRequest.update).toHaveBeenCalledTimes(3);
  });

  it("doesn't hide unexpected database errors as 409", async () => {
    db.exchangeRequest.update.mockRejectedValueOnce(new Error("connection lost"));
    await expect(performExchangeAction(sara, EXCHANGE_ID, "accept")).rejects.toThrow("connection lost");
  });
});

describe("exchange emails (docs/notifications.md)", () => {
  it("a new request asks for the owner's email, after the request is saved", async () => {
    db.exchangeRequest.create.mockImplementationOnce(async () => {
      expect(notifyMock).not.toHaveBeenCalled(); // not before the save
      return exchangeRow();
    });
    await createExchangeRequest(ali, lendInput);
    expect(notifyMock).toHaveBeenCalledWith([{ exchangeId: EXCHANGE_ID, type: "requested", actorId: ali.userId, reason: null }]);
  });

  it("every transition hands its event (with the reason) to the email step; a refused one sends nothing", async () => {
    await expect(performExchangeAction(ali, EXCHANGE_ID, "accept")).rejects.toMatchObject({ statusCode: 403 });
    expect(notifyMock).not.toHaveBeenCalled();

    await performExchangeAction(sara, EXCHANGE_ID, "reject", "not_available");
    expect(notifyMock).toHaveBeenCalledWith([
      { exchangeId: EXCHANGE_ID, type: "rejected", actorId: sara.userId, reason: "not_available" },
    ]);
  });

  it("a failed save sends nothing", async () => {
    db.$transaction.mockRejectedValueOnce(new Error("connection lost"));
    await expect(performExchangeAction(sara, EXCHANGE_ID, "accept")).rejects.toThrow("connection lost");
    expect(notifyMock).not.toHaveBeenCalled();
  });

  it("a proposed meeting asks for the other side's email", async () => {
    stored({ status: "accepted", acceptedAt: new Date("2026-11-08T09:00:00Z") });
    await proposeMeeting(ali, EXCHANGE_ID, { format: "online_arranged" });
    expect(notifyMock).toHaveBeenCalledWith([
      { exchangeId: EXCHANGE_ID, type: "meeting_proposed", actorId: ali.userId, reason: null },
    ]);
  });
});

describe("proposeMeeting", () => {
  const accepted = { status: "accepted", acceptedAt: new Date("2026-11-08T09:00:00Z") };
  const inPerson = { format: "in_person" as const, spotId: SPOT_ID, startsAt: "2026-11-20T14:30:00+05:00" };

  it("either side proposes while accepted: plan saved (unconfirmed) with an event, in one transaction", async () => {
    stored(accepted);

    const view = await proposeMeeting(ali, EXCHANGE_ID, inPerson);

    expect(db.exchangeEvent.create).toHaveBeenCalledWith({
      data: { exchangeId: EXCHANGE_ID, actorId: ali.userId, type: "meeting_proposed", fromStatus: "accepted", toStatus: "accepted" },
    });
    expect(db.exchangeRequest.update.mock.calls[0]![0]).toMatchObject({
      where: { id: EXCHANGE_ID, status: "accepted" },
      data: {
        meetingFormat: "in_person",
        meetingSpotId: SPOT_ID,
        meetingAt: new Date("2026-11-20T09:30:00Z"),
        meetingProposedById: ali.userId,
        meetingProposedAt: expect.any(Date),
        meetingConfirmedAt: null, // a new plan must be agreed again
      },
    });
    expect(view.meeting).toMatchObject({ format: "in_person", proposedBy: "requester", confirmedAt: null });
  });

  it("only while accepted (409), only participants (404)", async () => {
    await expect(proposeMeeting(ali, EXCHANGE_ID, inPerson)).rejects.toMatchObject({ statusCode: 409, code: "INVALID_TRANSITION" });
    stored(accepted);
    await expect(proposeMeeting(bilal, EXCHANGE_ID, inPerson)).rejects.toMatchObject({ statusCode: 404 });
  });

  it("needs an active spot, and says so plainly when there are none yet", async () => {
    stored(accepted);
    db.campusSpot.findFirst.mockResolvedValue(null);
    await expect(proposeMeeting(ali, EXCHANGE_ID, inPerson)).rejects.toMatchObject({
      details: { issues: [{ field: "spotId", message: "Choose one of the campus meeting places" }] },
    });

    db.campusSpot.count.mockResolvedValue(0);
    await expect(proposeMeeting(ali, EXCHANGE_ID, inPerson)).rejects.toMatchObject({
      details: { issues: [{ field: "spotId", message: "There are no campus meeting places yet; choose online for now" }] },
    });
  });

  it("online needs no spot; a loan's handover must be before the return date", async () => {
    stored(accepted); // a loan due 2026-12-01
    await proposeMeeting(sara, EXCHANGE_ID, { format: "online_arranged" });
    expect(db.exchangeRequest.update.mock.calls[0]![0].data).toMatchObject({ meetingSpotId: null, meetingAt: null });

    await expect(
      proposeMeeting(sara, EXCHANGE_ID, { ...inPerson, startsAt: "2026-12-01T10:00:00+05:00" }),
    ).rejects.toMatchObject({ details: { issues: [{ field: "startsAt", message: "Meet before the return date (2026-12-01)" }] } });
  });
});

describe("confirmMeeting", () => {
  const proposedAt = new Date("2026-11-09T08:00:00Z");
  const proposedByAli = {
    status: "accepted",
    acceptedAt: new Date("2026-11-08T09:00:00Z"),
    meetingFormat: "in_person",
    meetingSpotId: SPOT_ID,
    meetingSpot: { id: SPOT_ID, name: "Library entrance", description: null },
    meetingAt: new Date("2026-11-20T09:30:00Z"),
    meetingProposedById: ali.userId,
    meetingProposedAt: proposedAt,
    meetingConfirmedAt: null,
  };
  const confirmBody = { proposedAt: proposedAt.toISOString() };

  beforeEach(() => {
    vi.useFakeTimers({ now: new Date("2026-11-10T08:00:00Z"), toFake: ["Date"] });
    stored(proposedByAli);
  });
  afterEach(() => vi.useRealTimers());

  it("the other side confirms exactly the plan they saw", async () => {
    const view = await confirmMeeting(sara, EXCHANGE_ID, confirmBody);

    expect(db.exchangeEvent.create.mock.calls[0]![0].data).toMatchObject({ type: "meeting_confirmed", actorId: sara.userId });
    expect(db.exchangeRequest.update.mock.calls[0]![0]).toMatchObject({
      where: { id: EXCHANGE_ID, status: "accepted", meetingProposedAt: proposedAt, meetingConfirmedAt: null },
      data: { meetingConfirmedAt: expect.any(Date) },
    });
    expect(view.meeting).toMatchObject({ spot: { name: "Library entrance" }, confirmedAt: expect.any(String) });
  });

  it("the proposer can't confirm their own plan (403)", async () => {
    await expect(confirmMeeting(ali, EXCHANGE_ID, confirmBody)).rejects.toMatchObject({ statusCode: 403 });
  });

  it("409 MEETING_CHANGED when the plan was replaced after the person looked at it", async () => {
    await expect(confirmMeeting(sara, EXCHANGE_ID, { proposedAt: "2026-11-09T07:00:00.000Z" })).rejects.toMatchObject({
      statusCode: 409,
      code: "MEETING_CHANGED",
      details: { proposedAt: proposedAt.toISOString() },
    });
    expect(db.$transaction).not.toHaveBeenCalled();
  });

  it("409 when there's nothing to confirm, or the time has passed", async () => {
    stored({ ...proposedByAli, meetingConfirmedAt: new Date("2026-11-09T09:00:00Z") });
    await expect(confirmMeeting(sara, EXCHANGE_ID, confirmBody)).rejects.toMatchObject({ code: "NO_MEETING_TO_CONFIRM" });

    stored({ ...proposedByAli, meetingAt: new Date("2026-11-10T07:45:00Z") });
    await expect(confirmMeeting(sara, EXCHANGE_ID, confirmBody)).rejects.toMatchObject({ code: "MEETING_IN_PAST" });
  });

  it("re-proposed at the same moment: the fresh row says MEETING_CHANGED", async () => {
    db.exchangeRequest.findUnique
      .mockResolvedValueOnce({ ...exchangeRow(proposedByAli), events: [] })
      .mockResolvedValueOnce({ ...exchangeRow({ ...proposedByAli, meetingProposedAt: new Date("2026-11-10T07:59:00Z") }), events: [] });
    db.exchangeRequest.update.mockRejectedValueOnce(raceLost());

    await expect(confirmMeeting(sara, EXCHANGE_ID, confirmBody)).rejects.toMatchObject({ code: "MEETING_CHANGED" });
  });
});

describe("contacts: mutual reveal and the visibility window", () => {
  const aliShare = {
    userId: ali.userId,
    whatsappE164: "+923001112223",
    instagramHandle: null,
    shareUniEmail: true,
    sharedAt: new Date("2026-11-09T08:00:00Z"),
    updatedAt: new Date("2026-11-09T08:00:00Z"),
    user: { email: "fa22-bcs-117@cuiatd.edu.pk" },
  };
  const saraShare = {
    ...aliShare,
    userId: sara.userId,
    whatsappE164: null,
    instagramHandle: "sara.k",
    shareUniEmail: false,
    user: { email: "fa23-bcs-084@cuiatd.edu.pk" },
  };
  const accepted = { status: "accepted", acceptedAt: new Date("2026-11-08T09:00:00Z") };

  it("before the other side shares: I see mine, and only THAT they shared, never what", async () => {
    stored({ ...accepted, contactShares: [saraShare] });

    const view = await getExchangeRequest(ali, EXCHANGE_ID);

    expect(view.contacts).toEqual({ mine: null, theirs: null, theirsShared: true, visibleUntil: null });
    expect(JSON.stringify(view)).not.toContain("sara.k"); // not anywhere in the response
  });

  it("once both shared: each sees the other's contact, with ready-made links (uni email only if chosen)", async () => {
    stored({ ...accepted, contactShares: [aliShare, saraShare] });

    const sarasView = await getExchangeRequest(sara, EXCHANGE_ID);
    expect(sarasView.contacts?.theirs).toMatchObject({
      whatsapp: { display: "+92 300 1112223", url: "https://wa.me/923001112223" },
      instagram: null,
      email: { address: "fa22-bcs-117@cuiatd.edu.pk", url: "mailto:fa22-bcs-117@cuiatd.edu.pk" },
    });
    const alisView = await getExchangeRequest(ali, EXCHANGE_ID);
    expect(alisView.contacts?.theirs).toMatchObject({ instagram: { url: "https://instagram.com/sara.k" }, email: null });
    expect(JSON.stringify(alisView)).not.toContain("fa23-bcs-084"); // Sara didn't share her email
  });

  it("completed: still visible for 7 days (with the date), then gone; cancelled: never", async () => {
    vi.useFakeTimers({ now: new Date("2026-11-12T12:00:00Z"), toFake: ["Date"] });
    const completed = { ...accepted, status: "completed", endedAt: new Date("2026-11-10T12:00:00Z"), contactShares: [aliShare, saraShare] };
    stored(completed);
    expect((await getExchangeRequest(ali, EXCHANGE_ID)).contacts).toMatchObject({
      theirs: { instagram: { handle: "sara.k" } },
      visibleUntil: "2026-11-17T12:00:00.000Z",
    });

    vi.setSystemTime(new Date("2026-11-18T12:00:00Z"));
    expect((await getExchangeRequest(ali, EXCHANGE_ID)).contacts).toMatchObject({ mine: null, theirs: null, theirsShared: false });

    stored({ ...completed, status: "cancelled" });
    expect((await getExchangeRequest(ali, EXCHANGE_ID)).contacts?.theirs).toBeNull();
    vi.useRealTimers();
  });

  it("the list view never carries contacts", async () => {
    db.exchangeRequest.findMany.mockResolvedValue([exchangeRow({ ...accepted, contactShares: [{ userId: sara.userId }] })]);
    const page = await listMyExchangeRequests(ali, { page: 1, limit: 20 });
    expect(page.items[0]).not.toHaveProperty("contacts");
    expect(page.items[0]!.viewerCan).toMatchObject({ shareContact: true, removeContact: false });
  });
});

describe("shareContact / removeContact", () => {
  const accepted = { status: "accepted", acceptedAt: new Date("2026-11-08T09:00:00Z") };

  it("only after acceptance, only participants", async () => {
    await expect(shareContact(ali, EXCHANGE_ID, { uniEmail: true })).rejects.toMatchObject({ statusCode: 409 }); // pending
    stored(accepted);
    await expect(shareContact(bilal, EXCHANGE_ID, { uniEmail: true })).rejects.toMatchObject({ statusCode: 404 });
  });

  it("saves my whole share (PUT: unsent = not shared) in one transaction that requires the exchange to be open", async () => {
    stored(accepted);

    await shareContact(ali, EXCHANGE_ID, { whatsapp: "+923001112223" });

    expect(db.exchangeRequest.update.mock.calls[0]![0]).toMatchObject({
      where: { id: EXCHANGE_ID, status: { in: ["accepted", "in_progress"] } },
    });
    expect(db.contactShare.upsert).toHaveBeenCalledWith({
      where: { exchangeId_userId: { exchangeId: EXCHANGE_ID, userId: ali.userId } },
      create: { exchangeId: EXCHANGE_ID, userId: ali.userId, whatsappE164: "+923001112223", instagramHandle: null, shareUniEmail: false },
      update: { whatsappE164: "+923001112223", instagramHandle: null, shareUniEmail: false, sharedAt: expect.any(Date) },
    });
    // The timeline records that it happened, never the number.
    const event = db.exchangeEvent.create.mock.calls[0]![0].data;
    expect(event).toMatchObject({ type: "contact_shared", actorId: ali.userId });
    expect(JSON.stringify(event)).not.toContain("300111");
    expect(db.profile.update).not.toHaveBeenCalled();
  });

  it("saveToProfile also remembers what I sent on my own profile", async () => {
    stored(accepted);
    await shareContact(ali, EXCHANGE_ID, { instagram: "ali.r", saveToProfile: true });
    expect(db.profile.update).toHaveBeenCalledWith({
      where: { id: ali.userId },
      data: { whatsappE164: undefined, instagramHandle: "ali.r" },
      select: { id: true },
    });
  });

  it("cancelled at the same moment: the share is refused (409), never left on an ended exchange", async () => {
    db.exchangeRequest.findUnique
      .mockResolvedValueOnce({ ...exchangeRow(accepted), events: [] })
      .mockResolvedValueOnce({ ...exchangeRow({ status: "cancelled", acceptedAt: new Date(), endedAt: new Date() }), events: [] });
    db.exchangeRequest.update.mockRejectedValueOnce(raceLost());

    await expect(shareContact(ali, EXCHANGE_ID, { uniEmail: true })).rejects.toMatchObject({ statusCode: 409 });
  });

  it("stop sharing deletes only my share; nothing shared = nothing to do", async () => {
    const share = {
      userId: ali.userId,
      whatsappE164: null,
      instagramHandle: "ali.r",
      shareUniEmail: false,
      sharedAt: new Date("2026-11-09T08:00:00Z"),
      updatedAt: new Date("2026-11-09T08:00:00Z"),
      user: { email: "fa22-bcs-117@cuiatd.edu.pk" },
    };
    stored({ ...accepted, contactShares: [share] });
    await removeContact(ali, EXCHANGE_ID);
    expect(db.contactShare.deleteMany).toHaveBeenCalledWith({ where: { exchangeId: EXCHANGE_ID, userId: ali.userId } });
    expect(db.exchangeEvent.create.mock.calls[0]![0].data).toMatchObject({ type: "contact_removed" });

    db.contactShare.deleteMany.mockClear();
    stored(accepted);
    await removeContact(sara, EXCHANGE_ID);
    expect(db.contactShare.deleteMany).not.toHaveBeenCalled();
  });

  it("locks the exchange row FIRST in every change (lock order prevents deadlocks)", async () => {
    // Prisma queries are lazy: the transaction runs them in ARRAY order. Tag each fake
    // query so we can read that order back from what $transaction received.
    type FakeQuery = (...args: unknown[]) => unknown;
    const tag = (fn: ReturnType<typeof vi.fn>, name: string) => {
      const impl = fn.getMockImplementation() as FakeQuery;
      fn.mockImplementation((...args: unknown[]) => Object.assign(Promise.resolve(impl(...args)), { tag: name }));
    };
    tag(db.exchangeRequest.update, "lock exchange");
    tag(db.exchangeEvent.create, "event");
    tag(db.contactShare.deleteMany, "delete shares");
    tag(db.contactShare.upsert, "save share");
    tag(db.exchangeRequest.findUniqueOrThrow, "read back");
    const order = (call: number) => (db.$transaction.mock.calls[call]![0] as unknown as { tag: string }[]).map((q) => q.tag);

    stored({ status: "accepted", acceptedAt: new Date() });
    await performExchangeAction(sara, EXCHANGE_ID, "cancel");
    expect(order(0)).toEqual(["lock exchange", "event", "delete shares", "read back"]);

    stored({ status: "accepted", acceptedAt: new Date() });
    await shareContact(ali, EXCHANGE_ID, { uniEmail: true });
    expect(order(1)).toEqual(["lock exchange", "event", "save share", "read back"]);
    expect(db.$transaction.mock.calls[1]![1]).toEqual({ maxWait: 5_000, timeout: 15_000 });
  });

  it("cancelling an exchange deletes both shares in the same transaction", async () => {
    stored(accepted);
    await performExchangeAction(sara, EXCHANGE_ID, "cancel");
    expect(db.contactShare.deleteMany).toHaveBeenCalledWith({ where: { exchangeId: EXCHANGE_ID } });
    expect(db.$transaction).toHaveBeenCalledTimes(1);
  });

  it("purge deletes shares of cancelled/rejected exchanges and of ones completed over 7 days ago", async () => {
    db.contactShare.deleteMany.mockResolvedValue({ count: 3 });
    expect(await purgeExpiredContactShares(new Date("2026-11-20T00:00:00Z"))).toBe(3);
    expect(db.contactShare.deleteMany).toHaveBeenCalledWith({
      where: {
        exchange: {
          OR: [
            { status: { in: ["cancelled", "rejected"] } },
            { status: "completed", endedAt: { lt: new Date("2026-11-13T00:00:00Z") } },
          ],
        },
      },
    });
  });
});

describe("reasons (decline optional, cancel required)", () => {
  it("stores the reason code on the timeline event and shows its label in History", async () => {
    await performExchangeAction(sara, EXCHANGE_ID, "reject", "timing");
    expect(db.exchangeEvent.create.mock.calls[0]![0].data).toMatchObject({ type: "rejected", reason: "timing" });

    stored({ status: "rejected", endedAt: new Date() });
    db.exchangeRequest.findUnique.mockResolvedValue({
      ...current,
      events: [
        { id: "e1", type: "rejected", fromStatus: "pending", toStatus: "rejected", reason: "timing", createdAt: new Date(), actor: { id: sara.userId, displayName: "Sara K." } },
        { id: "e2", type: "requested", fromStatus: null, toStatus: "pending", reason: null, createdAt: new Date(), actor: { id: ali.userId, displayName: "Ali R." } },
      ],
    });
    const view = await getExchangeRequest(ali, EXCHANGE_ID);
    expect(view.events?.map((e) => e.reason)).toEqual([{ code: "timing", label: "The timing doesn't work for me" }, null]);
  });

  it("passes a cancel reason through", async () => {
    stored({ status: "accepted", acceptedAt: new Date() });
    await performExchangeAction(ali, EXCHANGE_ID, "cancel", "not_needed");
    expect(db.exchangeEvent.create.mock.calls[0]![0].data).toMatchObject({ type: "cancelled", reason: "not_needed" });
  });

  it("every exchange says who acts next", async () => {
    expect((await getExchangeRequest(sara, EXCHANGE_ID)).nextStep).toEqual({ who: "you", code: "answer", label: "Accept or decline this request" });
    expect((await getExchangeRequest(ali, EXCHANGE_ID)).nextStep).toMatchObject({ who: "them", code: "awaiting_answer" });
  });
});

describe("getExchangeSummary", () => {
  it("counts what needs MY action (by side), lists the 5 latest, and counts statuses per side", async () => {
    const accepted = { status: "accepted", acceptedAt: new Date() };
    db.exchangeRequest.findMany.mockResolvedValue([
      exchangeRow({ id: "p1" }), // Ali sent it, pending: Sara answers -> not Ali's move
      exchangeRow({ id: "a1", ...accepted }), // accepted, no meeting: Ali plans -> his move
      exchangeRow({ id: "r1", requesterId: bilal.userId, ownerId: ali.userId }), // Ali received it, pending -> his move
    ]);
    db.exchangeRequest.groupBy
      .mockResolvedValueOnce([{ status: "pending", _count: { _all: 1 } }]) // received
      .mockResolvedValueOnce([{ status: "pending", _count: { _all: 1 } }, { status: "accepted", _count: { _all: 1 } }]); // sent

    const summary = await getExchangeSummary(ali);

    expect(summary.needsAction).toEqual({ total: 2, received: 1, sent: 1 });
    expect(summary.items.map((i) => i.id)).toEqual(["a1", "r1"]);
    expect(summary.counts.received).toEqual({ pending: 1, accepted: 0, in_progress: 0, completed: 0, rejected: 0, cancelled: 0 });
    expect(summary.counts.sent).toMatchObject({ pending: 1, accepted: 1 });
    // Only open exchanges are loaded for "needs action", only mine.
    expect(db.exchangeRequest.findMany.mock.calls[0]![0].where).toEqual({
      status: { in: ["pending", "accepted", "in_progress"] },
      OR: [{ requesterId: ali.userId }, { ownerId: ali.userId }],
    });
  });
});
