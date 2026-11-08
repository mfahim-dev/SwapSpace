import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SignedInUser } from "../src/lib/auth/types.js";
import type { CreateExchangeRequestInput } from "../src/schemas/exchange.schema.js";
import { createExchangeRequest, getExchangeRequest, listMyExchangeRequests } from "../src/services/exchange.service.js";

const { db } = vi.hoisted(() => ({
  db: {
    profile: { findUnique: vi.fn() },
    listing: { findUnique: vi.fn(), findFirst: vi.fn() },
    exchangeRequest: { count: vi.fn(), findFirst: vi.fn(), create: vi.fn(), findUnique: vi.fn(), findMany: vi.fn() },
    $transaction: vi.fn((queries: Promise<unknown>[]) => Promise.all(queries)),
  },
}));
vi.mock("../src/lib/prisma.js", () => ({ prisma: db }));

// Fictional people. Ali asks for Sara's textbook; Bilal is not part of it.
const ali: SignedInUser = { userId: "1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d", email: "ali.test@cuiatd.edu.pk", role: "member" };
const sara: SignedInUser = { userId: "0b6f3a52-6a4e-4c8e-9d1e-2f6c1b9a7e11", email: "sara.test@cuiatd.edu.pk", role: "member" };
const bilal: SignedInUser = { userId: "5c2e8f1a-3b4d-4a6e-8f9a-1b2c3d4e5f60", email: "bilal.test@cuiatd.edu.pk", role: "member" };
const admin: SignedInUser = { userId: "9d8c7b6a-5f4e-4d3c-8b2a-0f1e2d3c4b5a", email: "admin.test@cuiatd.edu.pk", role: "admin" };
const LISTING_ID = "3f2a1b4c-5d6e-4f70-8a9b-0c1d2e3f4a5b";
const ALIS_LISTING_ID = "8e7d6c5b-4a39-4281-9f0e-1d2c3b4a5968";
const EXCHANGE_ID = "6b5a4c3d-2e1f-4a0b-9c8d-7e6f5a4b3c2d";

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
  db.profile.findUnique.mockReset().mockResolvedValue({ displayName: "Ali R." });
  db.listing.findUnique.mockReset().mockResolvedValue(listing());
  db.listing.findFirst.mockReset().mockResolvedValue({ type: "physical_resource" });
  db.exchangeRequest.count.mockReset().mockResolvedValue(0);
  db.exchangeRequest.findFirst.mockReset().mockResolvedValue(null);
  db.exchangeRequest.create.mockReset().mockResolvedValue(exchangeRow());
  db.exchangeRequest.findUnique.mockReset().mockResolvedValue({ ...exchangeRow(), events: [] });
  db.exchangeRequest.findMany.mockReset().mockResolvedValue([exchangeRow()]);
});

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

  it("requires a display name", async () => {
    db.profile.findUnique.mockResolvedValueOnce({ displayName: null });
    await expect(createExchangeRequest(ali, lendInput)).rejects.toMatchObject({ statusCode: 409, code: "PROFILE_INCOMPLETE" });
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
