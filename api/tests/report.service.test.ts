import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SignedInUser } from "../src/lib/auth/types.js";
import type { CreateReportInput } from "../src/schemas/report.schema.js";
import { getListing } from "../src/services/listing.service.js";
import { getNeed } from "../src/services/need.service.js";
import { createReport } from "../src/services/report.service.js";
import { AppError } from "../src/utils/AppError.js";

// Fake Prisma client: only the methods the service uses.
const { db } = vi.hoisted(() => ({
  db: {
    profile: { findUnique: vi.fn() },
    exchangeRequest: { findUnique: vi.fn() },
    report: { count: vi.fn(), create: vi.fn() },
  },
}));
vi.mock("../src/lib/prisma.js", () => ({ prisma: db }));

// Visibility of listings and needs is already tested in their own services; here we only
// need "visible, owned by X" or "throws 404".
vi.mock("../src/services/listing.service.js", () => ({ getListing: vi.fn() }));
vi.mock("../src/services/need.service.js", () => ({ getNeed: vi.fn() }));
const getListingMock = vi.mocked(getListing);
const getNeedMock = vi.mocked(getNeed);

// Fictional people.
const SARA = "0b6f3a52-6a4e-4c8e-9d1e-2f6c1b9a7e11";
const ALI = "1c7a4b63-7b5f-4d9f-8e2f-3a7d2c0b8f22";
const BILAL = "2d8b5c74-8c6a-4eaf-9f3a-4b8e3d1c9a33";
const sara: SignedInUser = { userId: SARA, email: "sara.test@cuiatd.edu.pk", role: "member" };

const LISTING_ID = "3f9a1c7e-5b2d-4e8f-9a6c-0d1e2f3a4b5c";
const NEED_ID = "4a5b6c7d-8e9f-4a0b-9c1d-2e3f4a5b6c7d";
const EXCHANGE_ID = "5c6d7e8f-9a0b-4c1d-8e2f-3a4b5c6d7e8f";
const REPORT_ID = "6d7e8f9a-0b1c-4d2e-9f3a-4b5c6d7e8f9a";

function listingOwnedBy(ownerId: string) {
  return { owner: { id: ownerId, displayName: "Someone" } } as Awaited<ReturnType<typeof getListing>>;
}
function needOwnedBy(ownerId: string) {
  return { owner: { id: ownerId, displayName: "Someone" } } as Awaited<ReturnType<typeof getNeed>>;
}

async function expectAppError(promise: Promise<unknown>, status: number, code: string) {
  const err = await promise.then(
    () => null,
    (e: unknown) => e,
  );
  expect(err).toBeInstanceOf(AppError);
  expect(err).toMatchObject({ statusCode: status, code });
  return err as AppError;
}

beforeEach(() => {
  db.report.count.mockResolvedValue(0);
  db.report.create.mockResolvedValue({ id: REPORT_ID });
});

describe("createReport: what it stores", () => {
  it("reports Ali's listing: listing_id set, reporter from the token, returns only the id", async () => {
    getListingMock.mockResolvedValue(listingOwnedBy(ALI));
    const input: CreateReportInput = { targetType: "listing", targetId: LISTING_ID, reason: "money" };

    const result = await createReport(sara, input);

    expect(result).toEqual({ id: REPORT_ID }); // nothing about the reporter comes back
    expect(getListingMock).toHaveBeenCalledWith(sara, LISTING_ID); // same visibility as the page
    expect(db.report.create).toHaveBeenCalledWith({
      data: {
        reporterId: SARA,
        targetType: "listing",
        listingId: LISTING_ID,
        needId: null,
        userId: null,
        exchangeId: null,
        reason: "money",
        details: null,
      },
      select: { id: true },
    });
  });

  it("reports a need: need_id set", async () => {
    getNeedMock.mockResolvedValue(needOwnedBy(ALI));
    await createReport(sara, { targetType: "need", targetId: NEED_ID, reason: "other", details: "Asks for answers to a take-home exam" });

    expect(db.report.create.mock.calls[0]![0].data).toMatchObject({
      targetType: "need",
      listingId: null,
      needId: NEED_ID,
      userId: null,
      details: "Asks for answers to a take-home exam",
    });
  });

  it("reports a person from a shared exchange: user_id and exchange_id set", async () => {
    db.profile.findUnique.mockResolvedValue({ id: ALI });
    db.exchangeRequest.findUnique.mockResolvedValue({ requesterId: SARA, ownerId: ALI });

    await createReport(sara, { targetType: "user", targetId: ALI, reason: "harassment", exchangeId: EXCHANGE_ID });

    expect(db.report.create.mock.calls[0]![0].data).toMatchObject({
      targetType: "user",
      listingId: null,
      needId: null,
      userId: ALI,
      exchangeId: EXCHANGE_ID,
    });
  });
});

describe("createReport: what it refuses", () => {
  it("404 when the listing can't be seen (missing or archived), before anything is stored", async () => {
    getListingMock.mockRejectedValue(new AppError(404, "NOT_FOUND", "Listing not found"));
    await expectAppError(createReport(sara, { targetType: "listing", targetId: LISTING_ID, reason: "spam_scam" }), 404, "NOT_FOUND");
    expect(db.report.create).not.toHaveBeenCalled();
  });

  it("404 when the person doesn't exist", async () => {
    db.profile.findUnique.mockResolvedValue(null);
    await expectAppError(createReport(sara, { targetType: "user", targetId: ALI, reason: "spam_scam" }), 404, "NOT_FOUND");
  });

  it.each([
    ["listing", () => getListingMock.mockResolvedValue(listingOwnedBy(SARA)), LISTING_ID],
    ["need", () => getNeedMock.mockResolvedValue(needOwnedBy(SARA)), NEED_ID],
    ["user", () => db.profile.findUnique.mockResolvedValue({ id: SARA }), SARA],
  ] as const)("409 CANNOT_REPORT_OWN for your own %s", async (targetType, arrange, targetId) => {
    arrange();
    await expectAppError(createReport(sara, { targetType, targetId, reason: "spam_scam" }), 409, "CANNOT_REPORT_OWN");
    expect(db.report.create).not.toHaveBeenCalled();
  });

  it("400 when the exchange doesn't exist", async () => {
    db.profile.findUnique.mockResolvedValue({ id: ALI });
    db.exchangeRequest.findUnique.mockResolvedValue(null);
    const err = await expectAppError(
      createReport(sara, { targetType: "user", targetId: ALI, reason: "harassment", exchangeId: EXCHANGE_ID }),
      400,
      "VALIDATION_ERROR",
    );
    expect(err.details).toEqual({ issues: [{ field: "exchangeId", message: "That exchange doesn't match this report" }] });
  });

  it("400 when the reporter isn't part of the exchange", async () => {
    db.profile.findUnique.mockResolvedValue({ id: ALI });
    db.exchangeRequest.findUnique.mockResolvedValue({ requesterId: BILAL, ownerId: ALI });
    await expectAppError(
      createReport(sara, { targetType: "user", targetId: ALI, reason: "harassment", exchangeId: EXCHANGE_ID }),
      400,
      "VALIDATION_ERROR",
    );
  });

  it("400 when the reported person isn't the other participant", async () => {
    db.profile.findUnique.mockResolvedValue({ id: BILAL });
    db.exchangeRequest.findUnique.mockResolvedValue({ requesterId: SARA, ownerId: ALI });
    await expectAppError(
      createReport(sara, { targetType: "user", targetId: BILAL, reason: "harassment", exchangeId: EXCHANGE_ID }),
      400,
      "VALIDATION_ERROR",
    );
  });

  it("429 TOO_MANY_REPORTS after 10 reports in 24 hours, counted from the database", async () => {
    getListingMock.mockResolvedValue(listingOwnedBy(ALI));
    db.report.count.mockResolvedValue(10);

    await expectAppError(createReport(sara, { targetType: "listing", targetId: LISTING_ID, reason: "spam_scam" }), 429, "TOO_MANY_REPORTS");
    const where = db.report.count.mock.calls[0]![0].where;
    expect(where.reporterId).toBe(SARA);
    // The window starts about 24 hours ago.
    const ageMs = Date.now() - (where.createdAt.gte as Date).getTime();
    expect(ageMs).toBeGreaterThanOrEqual(24 * 60 * 60 * 1000 - 1000);
    expect(ageMs).toBeLessThan(24 * 60 * 60 * 1000 + 1000);
    expect(db.report.create).not.toHaveBeenCalled();
  });

  it("still allows the 10th report (9 earlier ones)", async () => {
    getListingMock.mockResolvedValue(listingOwnedBy(ALI));
    db.report.count.mockResolvedValue(9);
    await expect(createReport(sara, { targetType: "listing", targetId: LISTING_ID, reason: "spam_scam" })).resolves.toEqual({
      id: REPORT_ID,
    });
  });

  it("409 ALREADY_REPORTED when the partial unique index refuses a second open report (incl. the race)", async () => {
    getListingMock.mockResolvedValue(listingOwnedBy(ALI));
    db.report.create.mockRejectedValue(Object.assign(new Error("Unique constraint failed"), { code: "P2002" }));

    const err = await expectAppError(
      createReport(sara, { targetType: "listing", targetId: LISTING_ID, reason: "spam_scam" }),
      409,
      "ALREADY_REPORTED",
    );
    expect(err.message).toBe("You already reported this. A moderator will look at it.");
  });

  it("passes other database errors on (500), never swallowing them", async () => {
    getListingMock.mockResolvedValue(listingOwnedBy(ALI));
    db.report.create.mockRejectedValue(new Error("connection lost"));
    await expect(createReport(sara, { targetType: "listing", targetId: LISTING_ID, reason: "spam_scam" })).rejects.toThrow(
      "connection lost",
    );
  });
});
