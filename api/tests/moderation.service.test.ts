import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SignedInUser } from "../src/lib/auth/types.js";
import { getListing } from "../src/services/listing.service.js";
import {
  getReportCase,
  listReportCases,
  resolveReportCase,
  restoreListing,
  restoreNeed,
} from "../src/services/moderation.service.js";
import { getNeed } from "../src/services/need.service.js";
import { AppError } from "../src/utils/AppError.js";

// Fake Prisma client: only what the service uses. $transaction runs the callback with the
// same fake, so we can see every write that would happen inside it.
const { db } = vi.hoisted(() => ({
  db: {
    report: { findUnique: vi.fn(), findMany: vi.fn(), groupBy: vi.fn(), updateMany: vi.fn() },
    listing: { findMany: vi.fn(), findUnique: vi.fn(), update: vi.fn() },
    need: { findMany: vi.fn(), findUnique: vi.fn(), update: vi.fn() },
    profile: { findMany: vi.fn(), update: vi.fn() },
    exchangeRequest: { findMany: vi.fn(), updateManyAndReturn: vi.fn() },
    exchangeEvent: { createMany: vi.fn() },
    moderationAction: { create: vi.fn(), createMany: vi.fn(), findMany: vi.fn() },
    appeal: { updateMany: vi.fn() },
    $transaction: vi.fn((fn: (tx: unknown) => Promise<unknown>) => fn(db)),
  },
}));
vi.mock("../src/lib/prisma.js", () => ({ prisma: db }));
// After a restore the service returns the post as GET /:id would; that has its own tests.
vi.mock("../src/services/listing.service.js", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../src/services/listing.service.js")>()),
  getListing: vi.fn(),
}));
vi.mock("../src/services/need.service.js", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../src/services/need.service.js")>()),
  getNeed: vi.fn(),
}));

// Fictional people and ids.
const MOD: SignedInUser = { userId: "aaaaaaaa-0000-4000-8000-000000000001", email: "mod@cuiatd.edu.pk", role: "moderator" };
const ADMIN: SignedInUser = { userId: "aaaaaaaa-0000-4000-8000-000000000002", email: "admin@cuiatd.edu.pk", role: "admin" };
const ALI = "bbbbbbbb-0000-4000-8000-000000000001";
const SARA = "bbbbbbbb-0000-4000-8000-000000000002";
const LISTING = "cccccccc-0000-4000-8000-000000000001";
const NEED = "cccccccc-0000-4000-8000-000000000002";
const R1 = "dddddddd-0000-4000-8000-000000000001";
const R2 = "dddddddd-0000-4000-8000-000000000002";
const EXCHANGE = "eeeeeeee-0000-4000-8000-000000000001";
const ACTION = "ffffffff-0000-4000-8000-000000000001";
const day = (d: number) => new Date(`2026-11-${String(d).padStart(2, "0")}T10:00:00.000Z`);

const owner = (id = ALI, accountStatus = "active") => ({ id, displayName: "Ali Raza", accountStatus });
function listingRow(over: Record<string, unknown> = {}) {
  return {
    id: LISTING,
    title: "SQL notes",
    description: "Pay Rs 500 for my notes",
    type: "digital_resource",
    status: "active",
    hiddenByActionId: null,
    owner: owner(),
    category: { name: "Databases" },
    createdAt: day(1),
    ...over,
  };
}
const listingReport = { id: R1, targetType: "listing", listingId: LISTING, needId: null, userId: null };
function caseReports(over: Record<string, unknown> = {}) {
  return [
    { id: R1, reason: "money", details: "Asked me for Rs 500", status: "open", exchangeId: null, createdAt: day(2), closedAt: null, closedByActionId: null, ...over },
    { id: R2, reason: "spam_scam", details: null, status: "open", exchangeId: null, createdAt: day(3), closedAt: null, closedByActionId: null, ...over },
  ];
}

// A listing case by default: report R1 about Ali's listing.
function arrangeListingCase(listing = listingRow(), reports = caseReports()) {
  db.report.findUnique.mockResolvedValue(listingReport);
  db.listing.findMany.mockResolvedValue([listing]);
  db.need.findMany.mockResolvedValue([]);
  db.profile.findMany.mockResolvedValue([]);
  db.report.findMany.mockResolvedValue(reports);
}

async function errorOf(promise: Promise<unknown>) {
  return promise.then(
    () => null,
    (e: unknown) => e,
  );
}

beforeEach(() => {
  for (const table of Object.values(db)) {
    if (typeof table === "object") for (const fn of Object.values(table)) (fn as ReturnType<typeof vi.fn>).mockReset();
  }
  db.$transaction.mockImplementation((fn: (tx: unknown) => Promise<unknown>) => fn(db));
  db.moderationAction.findMany.mockResolvedValue([]);
  db.moderationAction.create.mockResolvedValue({ id: ACTION });
  db.exchangeRequest.findMany.mockResolvedValue([]);
  db.exchangeRequest.updateManyAndReturn.mockResolvedValue([]);
  db.report.updateMany.mockResolvedValue({ count: 2 });
});

// ---------------------------------------------------------------------------------------

describe("getReportCase", () => {
  it("shows the case with every report, but never who reported", async () => {
    arrangeListingCase();
    const view = await getReportCase(MOD, R1);

    expect(view.target).toMatchObject({ type: "listing", title: "SQL notes", owner: { id: ALI } });
    expect(view.reports.map((r) => r.reasonLabel)).toEqual(["Asking for money", "Spam or scam"]);
    expect(view.openReportCount).toBe(2);
    expect(view.status).toBe("open");
    // The query itself never asks for the reporter, and nothing in the answer mentions one.
    expect(db.report.findMany.mock.calls[0]![0].select).not.toHaveProperty("reporterId");
    expect(JSON.stringify(view)).not.toMatch(/reporter/i);
  });

  it("gives a moderator dismiss and hide, an admin also suspend", async () => {
    arrangeListingCase();
    expect((await getReportCase(MOD, R1)).viewerCan).toEqual({ dismiss: true, hide: true, suspend: false, restore: false });
    expect((await getReportCase(ADMIN, R1)).viewerCan).toEqual({ dismiss: true, hide: true, suspend: true, restore: false });
  });

  it("offers only Restore once the case is closed and the post was hidden", async () => {
    arrangeListingCase(
      listingRow({ status: "archived", hiddenByActionId: ACTION }),
      caseReports({ status: "resolved", closedAt: day(4), closedByActionId: ACTION }),
    );
    const view = await getReportCase(ADMIN, R1);
    expect(view.status).toBe("closed");
    expect(view.viewerCan).toEqual({ dismiss: false, hide: false, suspend: false, restore: true });
  });

  it("404 for a malformed or unknown report id", async () => {
    expect(await errorOf(getReportCase(MOD, "not-a-uuid"))).toMatchObject({ statusCode: 404 });
    db.report.findUnique.mockResolvedValue(null);
    expect(await errorOf(getReportCase(MOD, R1))).toMatchObject({ statusCode: 404 });
  });

  it("403 OWN_CASE when the case is about the staff member's own post", async () => {
    arrangeListingCase(listingRow({ owner: owner(MOD.userId) }));
    const err = await errorOf(getReportCase(MOD, R1));
    expect(err).toBeInstanceOf(AppError);
    expect(err).toMatchObject({ statusCode: 403, code: "OWN_CASE" });
    expect(db.report.findMany).not.toHaveBeenCalled(); // nothing about the reports is read
  });

  it("shows a linked exchange (no contacts) and logs the FIRST view only", async () => {
    db.report.findUnique.mockResolvedValue({ id: R1, targetType: "user", listingId: null, needId: null, userId: ALI });
    db.listing.findMany.mockResolvedValue([]);
    db.need.findMany.mockResolvedValue([]);
    db.profile.findMany.mockResolvedValue([{ id: ALI, displayName: "Ali Raza", accountStatus: "active", createdAt: day(1) }]);
    db.report.findMany.mockResolvedValue(caseReports({ exchangeId: EXCHANGE }).slice(0, 1));
    db.exchangeRequest.findMany.mockResolvedValue([
      {
        id: EXCHANGE,
        status: "accepted",
        mode: "lend",
        note: "Can I borrow it for the quiz?",
        createdAt: day(1),
        listing: { id: LISTING, title: "Casio fx-991" },
        requester: { id: SARA, displayName: "Sara Khan" },
        owner: { id: ALI, displayName: "Ali Raza" },
        events: [{ id: "ev1", type: "accepted", reason: null, createdAt: day(2), actor: { id: ALI, displayName: "Ali Raza" } }],
      },
    ]);

    const view = await getReportCase(MOD, R1);
    expect(view.exchanges[0]).toMatchObject({ id: EXCHANGE, statusLabel: "Accepted", note: "Can I borrow it for the quiz?" });
    expect(JSON.stringify(view.exchanges)).not.toMatch(/whatsapp|instagram|email|meeting/i);
    expect(db.moderationAction.createMany).toHaveBeenCalledWith({
      data: [{ actorId: MOD.userId, action: "view_exchange", targetType: "exchange", targetId: EXCHANGE }],
    });

    // Second visit: already logged for this staff member.
    db.moderationAction.createMany.mockClear();
    db.moderationAction.findMany.mockImplementation(async (args: { where: { action?: string } }) =>
      args.where.action === "view_exchange" ? [{ targetId: EXCHANGE }] : [],
    );
    await getReportCase(MOD, R1);
    expect(db.moderationAction.createMany).not.toHaveBeenCalled();
  });
});

// ---------------------------------------------------------------------------------------

describe("listReportCases (the queue)", () => {
  it("one row per target, oldest waiting first, reasons counted, own cases excluded", async () => {
    db.report.groupBy.mockResolvedValue([
      { targetType: "need", listingId: null, needId: NEED, userId: null, _count: { _all: 1 }, _min: { createdAt: day(5) }, _max: { createdAt: day(5) } },
      { targetType: "listing", listingId: LISTING, needId: null, userId: null, _count: { _all: 2 }, _min: { createdAt: day(2) }, _max: { createdAt: day(3) } },
    ]);
    db.report.findMany.mockResolvedValue([
      { id: "r-n", reason: "other", createdAt: day(5), targetType: "need", listingId: null, needId: NEED, userId: null },
      { id: R2, reason: "money", createdAt: day(3), targetType: "listing", listingId: LISTING, needId: null, userId: null },
      { id: R1, reason: "money", createdAt: day(2), targetType: "listing", listingId: LISTING, needId: null, userId: null },
    ]);
    db.listing.findMany.mockResolvedValue([listingRow()]);
    db.need.findMany.mockResolvedValue([
      { id: NEED, title: "Need answers", description: "x", status: "open", hiddenByActionId: null, owner: owner(SARA), category: { name: "Maths" }, createdAt: day(1) },
    ]);
    db.profile.findMany.mockResolvedValue([]);

    const page = await listReportCases(MOD, { status: "open", page: 1, limit: 20 });

    expect(page.total).toBe(2);
    expect(page.items.map((i) => i.target.id)).toEqual([LISTING, NEED]); // waiting since day 2 first
    expect(page.items[0]).toMatchObject({ reportId: R2, reportCount: 2, reasons: [{ code: "money", label: "Asking for money", count: 2 }] });
    // The staff member's own posts and account are filtered out in the query itself.
    expect(db.report.groupBy.mock.calls[0]![0].where.OR).toEqual([
      { targetType: "listing", listing: { is: { ownerId: { not: MOD.userId } } } },
      { targetType: "need", need: { is: { ownerId: { not: MOD.userId } } } },
      { targetType: "user", userId: { not: MOD.userId } },
    ]);
    expect(JSON.stringify(page)).not.toMatch(/reporter/i);
  });

  it("empty queue", async () => {
    db.report.groupBy.mockResolvedValue([]);
    expect(await listReportCases(MOD, { status: "open", page: 1, limit: 20 })).toEqual({
      items: [],
      page: 1,
      limit: 20,
      total: 0,
      totalPages: 1,
    });
  });
});

// ---------------------------------------------------------------------------------------

describe("resolveReportCase", () => {
  const note = "Checked: the listing asks for money.";

  it("dismiss: closes every open report on the case with the audit row, changes nothing else", async () => {
    arrangeListingCase();
    await resolveReportCase(MOD, R1, { action: "dismiss_reports", reason: "no_rule_broken", note });

    expect(db.moderationAction.create).toHaveBeenCalledWith({
      data: { actorId: MOD.userId, action: "dismiss_reports", targetType: "listing", targetId: LISTING, reason: "no_rule_broken", note },
      select: { id: true },
    });
    expect(db.report.updateMany).toHaveBeenCalledWith({
      where: { listingId: LISTING, status: "open" },
      data: { status: "dismissed", closedAt: expect.any(Date), closedByActionId: ACTION },
    });
    expect(db.listing.update).not.toHaveBeenCalled();
  });

  it("hide a listing: archived + marked as hidden, reports resolved, pending requests cancelled as listing_hidden", async () => {
    arrangeListingCase();
    db.exchangeRequest.updateManyAndReturn.mockResolvedValue([{ id: EXCHANGE }]);

    await resolveReportCase(MOD, R1, { action: "hide_target", reason: "money", note });

    expect(db.moderationAction.create.mock.calls[0]![0].data).toMatchObject({ action: "hide_listing", details: { status: ["active", "archived"] } });
    expect(db.report.updateMany.mock.calls[0]![0].data.status).toBe("resolved");
    expect(db.listing.update).toHaveBeenCalledWith({
      where: { id: LISTING, status: "active" }, // race-safe
      data: { status: "archived", archivedAt: expect.any(Date), hiddenByActionId: ACTION },
    });
    expect(db.exchangeRequest.updateManyAndReturn.mock.calls[0]![0].where).toEqual({ listingId: LISTING, status: "pending" });
    expect(db.exchangeEvent.createMany).toHaveBeenCalledWith({
      data: [{ exchangeId: EXCHANGE, actorId: ALI, type: "listing_hidden", fromStatus: "pending", toStatus: "cancelled" }],
    });
  });

  it("hide a need: closed + marked as hidden", async () => {
    db.report.findUnique.mockResolvedValue({ id: R1, targetType: "need", listingId: null, needId: NEED, userId: null });
    db.listing.findMany.mockResolvedValue([]);
    db.need.findMany.mockResolvedValue([
      { id: NEED, title: "Exam answers", description: "x", status: "open", hiddenByActionId: null, owner: owner(), category: { name: "Maths" }, createdAt: day(1) },
    ]);
    db.profile.findMany.mockResolvedValue([]);
    db.report.findMany.mockResolvedValue(caseReports());

    await resolveReportCase(MOD, R1, { action: "hide_target", reason: "other", note });
    expect(db.need.update).toHaveBeenCalledWith({
      where: { id: NEED, status: "open" },
      data: { status: "closed", closedAt: expect.any(Date), hiddenByActionId: ACTION },
    });
  });

  it("suspend: admin only; a moderator gets 403 and nothing is written", async () => {
    arrangeListingCase();
    expect(await errorOf(resolveReportCase(MOD, R1, { action: "suspend_owner", reason: "money", note }))).toMatchObject({
      statusCode: 403,
      code: "FORBIDDEN",
    });
    expect(db.moderationAction.create).not.toHaveBeenCalled();
  });

  it("suspend: the owner's account, audited on the person, pending requests both ways cancelled", async () => {
    arrangeListingCase();
    db.exchangeRequest.updateManyAndReturn.mockResolvedValue([{ id: EXCHANGE }]);

    await resolveReportCase(ADMIN, R1, { action: "suspend_owner", reason: "money", note });

    expect(db.moderationAction.create.mock.calls[0]![0].data).toMatchObject({
      action: "suspend_account",
      targetType: "user",
      targetId: ALI,
      details: { accountStatus: ["active", "suspended"], case: { type: "listing", id: LISTING } },
    });
    expect(db.profile.update).toHaveBeenCalledWith({ where: { id: ALI, accountStatus: "active" }, data: { accountStatus: "suspended" } });
    expect(db.exchangeRequest.updateManyAndReturn.mock.calls[0]![0].where).toEqual({
      status: "pending",
      OR: [{ requesterId: ALI }, { ownerId: ALI }],
    });
    expect(db.exchangeEvent.createMany.mock.calls[0]![0].data[0]).toMatchObject({ actorId: ALI, type: "account_suspended" });
  });

  it("409 REPORT_CLOSED when another staff member closed the case first (everything rolls back)", async () => {
    arrangeListingCase();
    db.report.updateMany.mockResolvedValue({ count: 0 });
    expect(await errorOf(resolveReportCase(MOD, R1, { action: "hide_target", reason: "money", note }))).toMatchObject({
      statusCode: 409,
      code: "REPORT_CLOSED",
    });
    expect(db.listing.update).not.toHaveBeenCalled();
  });

  it("409 TARGET_ALREADY_HIDDEN when the owner already archived it", async () => {
    arrangeListingCase(listingRow({ status: "archived" }));
    expect(await errorOf(resolveReportCase(MOD, R1, { action: "hide_target", reason: "money", note }))).toMatchObject({
      statusCode: 409,
      code: "TARGET_ALREADY_HIDDEN",
    });
    expect(db.moderationAction.create).not.toHaveBeenCalled();
  });

  it("409 TARGET_ALREADY_HIDDEN when the owner archives it at the same moment (guarded update)", async () => {
    arrangeListingCase();
    db.listing.update.mockRejectedValue(Object.assign(new Error("not found"), { code: "P2025" }));
    expect(await errorOf(resolveReportCase(MOD, R1, { action: "hide_target", reason: "money", note }))).toMatchObject({
      code: "TARGET_ALREADY_HIDDEN",
    });
  });

  it("400 for hiding a person, and for a rule that doesn't fit the target", async () => {
    db.report.findUnique.mockResolvedValue({ id: R1, targetType: "user", listingId: null, needId: null, userId: ALI });
    db.listing.findMany.mockResolvedValue([]);
    db.need.findMany.mockResolvedValue([]);
    db.profile.findMany.mockResolvedValue([{ id: ALI, displayName: "Ali Raza", accountStatus: "active", createdAt: day(1) }]);
    const err = (await errorOf(resolveReportCase(MOD, R1, { action: "hide_target", reason: "harassment", note }))) as AppError;
    expect(err.statusCode).toBe(400);
    expect(err.details).toEqual({ issues: [{ field: "action", message: "A person can't be hidden. Suspend the account instead." }] });

    arrangeListingCase();
    const err2 = (await errorOf(resolveReportCase(MOD, R1, { action: "hide_target", reason: "harassment", note }))) as AppError;
    expect(err2.details).toEqual({ issues: [{ field: "reason", message: "That reason doesn't apply to a listing" }] });
  });

  it("403 OWN_CASE: an admin can't suspend themselves through a report about them", async () => {
    db.report.findUnique.mockResolvedValue({ id: R1, targetType: "user", listingId: null, needId: null, userId: ADMIN.userId });
    db.listing.findMany.mockResolvedValue([]);
    db.need.findMany.mockResolvedValue([]);
    db.profile.findMany.mockResolvedValue([{ id: ADMIN.userId, displayName: "Admin", accountStatus: "active", createdAt: day(1) }]);
    expect(await errorOf(resolveReportCase(ADMIN, R1, { action: "suspend_owner", reason: "harassment", note }))).toMatchObject({
      statusCode: 403,
      code: "OWN_CASE",
    });
  });
});

// ---------------------------------------------------------------------------------------

describe("restoreListing / restoreNeed", () => {
  const input = { reason: "hidden_by_mistake" as const, note: "Owner explained these are their own notes." };

  it("puts a hidden listing back, only if still hidden by the same action, with an audit row", async () => {
    db.listing.findUnique.mockResolvedValue({ id: LISTING, ownerId: ALI, hiddenByActionId: ACTION });
    vi.mocked(getListing).mockResolvedValue({ id: LISTING } as Awaited<ReturnType<typeof getListing>>);

    await restoreListing(MOD, LISTING, input);

    expect(db.moderationAction.create.mock.calls[0]![0].data).toMatchObject({
      action: "restore_listing",
      targetId: LISTING,
      reason: "hidden_by_mistake",
      details: { status: ["archived", "active"], undoes: ACTION },
    });
    expect(db.listing.update).toHaveBeenCalledWith({
      where: { id: LISTING, hiddenByActionId: ACTION },
      data: { status: "active", archivedAt: null, hiddenByActionId: null },
    });
    expect(getListing).toHaveBeenCalledWith(MOD, LISTING);
  });

  it("a restore also answers a pending appeal of that hide (overturned, the restore is its decision)", async () => {
    db.listing.findUnique.mockResolvedValue({ id: LISTING, ownerId: ALI, hiddenByActionId: ACTION });
    vi.mocked(getListing).mockResolvedValue({ id: LISTING } as Awaited<ReturnType<typeof getListing>>);
    await restoreListing(MOD, LISTING, input);
    const call = db.appeal.updateMany.mock.calls[0]![0];
    expect(call.where).toEqual({ actionId: ACTION, status: "pending" });
    expect(call.data).toMatchObject({ status: "overturned" });
    expect(call.data.decidedByActionId).toBeTruthy();
  });

  it("409 NOT_HIDDEN for a post its owner archived (staff can't publish it)", async () => {
    db.listing.findUnique.mockResolvedValue({ id: LISTING, ownerId: ALI, hiddenByActionId: null });
    expect(await errorOf(restoreListing(MOD, LISTING, input))).toMatchObject({ statusCode: 409, code: "NOT_HIDDEN" });
    expect(db.moderationAction.create).not.toHaveBeenCalled();
  });

  it("409 NOT_HIDDEN when someone else restored it a moment earlier", async () => {
    db.need.findUnique.mockResolvedValue({ id: NEED, ownerId: ALI, hiddenByActionId: ACTION });
    db.need.update.mockRejectedValue(Object.assign(new Error("not found"), { code: "P2025" }));
    expect(await errorOf(restoreNeed(MOD, NEED, input))).toMatchObject({ code: "NOT_HIDDEN" });
    expect(getNeed).not.toHaveBeenCalled();
  });

  it("403 OWN_CASE for restoring your own post, 404 for unknown ids", async () => {
    db.listing.findUnique.mockResolvedValue({ id: LISTING, ownerId: MOD.userId, hiddenByActionId: ACTION });
    expect(await errorOf(restoreListing(MOD, LISTING, input))).toMatchObject({ code: "OWN_CASE" });
    expect(await errorOf(restoreListing(MOD, "nope", input))).toMatchObject({ statusCode: 404 });
  });
});
