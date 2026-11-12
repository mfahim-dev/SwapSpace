import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SignedInUser } from "../src/lib/auth/types.js";
import { createAppeal, decideAppeal, listAppeals } from "../src/services/appeal.service.js";
import { AppError } from "../src/utils/AppError.js";

// Fake Prisma client with only what the service uses; $transaction runs the callback on the same fake.
const { db } = vi.hoisted(() => ({
  db: {
    moderationAction: { findUnique: vi.fn(), create: vi.fn() },
    listing: { findUnique: vi.fn(), findMany: vi.fn(), update: vi.fn() },
    need: { findUnique: vi.fn(), findMany: vi.fn(), update: vi.fn() },
    appeal: { findUnique: vi.fn(), findUniqueOrThrow: vi.fn(), findMany: vi.fn(), count: vi.fn(), create: vi.fn(), update: vi.fn() },
    report: { findMany: vi.fn() },
    profile: { count: vi.fn() },
    $transaction: vi.fn(async (arg: unknown) => (typeof arg === "function" ? arg(db) : Promise.all(arg as Promise<unknown>[]))),
  },
}));
vi.mock("../src/lib/prisma.js", () => ({ prisma: db }));

// Fictional people and ids.
const ALI = "bbbbbbbb-0000-4000-8000-000000000001"; // owner of the hidden post
const MOD1: SignedInUser = { userId: "aaaaaaaa-0000-4000-8000-000000000001", email: "m1@cuiatd.edu.pk", role: "moderator" };
const MOD2: SignedInUser = { userId: "aaaaaaaa-0000-4000-8000-000000000002", email: "m2@cuiatd.edu.pk", role: "moderator" };
const ADMIN: SignedInUser = { userId: "aaaaaaaa-0000-4000-8000-000000000003", email: "a@cuiatd.edu.pk", role: "admin" };
const ALI_USER: SignedInUser = { userId: ALI, email: "ali@cuiatd.edu.pk", role: "member" };
const LISTING = "cccccccc-0000-4000-8000-000000000001";
const NEED = "cccccccc-0000-4000-8000-000000000002";
const HIDE = "ffffffff-0000-4000-8000-000000000001";
const APPEAL = "99999999-0000-4000-8000-000000000001";
const DECISION = "ffffffff-0000-4000-8000-000000000002";
const note = "Read the appeal and re-checked the listing.";

const NOW = new Date("2026-11-12T10:00:00Z");
const hideAction = (over: Record<string, unknown> = {}) => ({
  id: HIDE,
  action: "hide_listing",
  targetType: "listing",
  targetId: LISTING,
  createdAt: new Date("2026-11-10T10:00:00Z"),
  ...over,
});

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
});

afterEach(() => vi.useRealTimers());

describe("createAppeal", () => {
  const input = { actionId: HIDE, message: "It was my own notes, please check again." };
  beforeEach(() => {
    db.moderationAction.findUnique.mockResolvedValue(hideAction());
    db.listing.findUnique.mockResolvedValue({ ownerId: ALI, hiddenByActionId: HIDE });
    db.appeal.findUnique.mockResolvedValue(null);
    db.appeal.create.mockResolvedValue({ id: APPEAL });
  });

  it("creates the appeal for the owner of the hidden post (appellant from the token)", async () => {
    expect(await createAppeal(ALI_USER, input)).toEqual({ id: APPEAL });
    expect(db.appeal.create.mock.calls[0]![0].data).toEqual({ actionId: HIDE, appellantId: ALI, message: input.message });
  });

  it("404 when the action is not a hide, doesn't exist, or the post is somebody else's", async () => {
    db.moderationAction.findUnique.mockResolvedValue(hideAction({ action: "dismiss_reports" }));
    await expect(createAppeal(ALI_USER, input)).rejects.toMatchObject({ statusCode: 404 });
    db.moderationAction.findUnique.mockResolvedValue(null);
    await expect(createAppeal(ALI_USER, input)).rejects.toMatchObject({ statusCode: 404 });
    db.moderationAction.findUnique.mockResolvedValue(hideAction());
    await expect(createAppeal({ ...ALI_USER, userId: "bbbbbbbb-0000-4000-8000-000000000009" }, input)).rejects.toMatchObject({ statusCode: 404 });
    expect(db.appeal.create).not.toHaveBeenCalled();
  });

  it("409 ALREADY_APPEALED (also when two clicks race into the unique index)", async () => {
    db.appeal.findUnique.mockResolvedValue({ id: APPEAL });
    await expect(createAppeal(ALI_USER, input)).rejects.toMatchObject({ code: "ALREADY_APPEALED" });
    db.appeal.findUnique.mockResolvedValue(null);
    db.appeal.create.mockRejectedValue(Object.assign(new Error("unique"), { code: "P2002" }));
    await expect(createAppeal(ALI_USER, input)).rejects.toMatchObject({ code: "ALREADY_APPEALED" });
  });

  it("409 NOT_HIDDEN once the post was restored, 409 APPEAL_WINDOW_CLOSED after 14 days", async () => {
    db.listing.findUnique.mockResolvedValue({ ownerId: ALI, hiddenByActionId: null });
    await expect(createAppeal(ALI_USER, input)).rejects.toMatchObject({ code: "NOT_HIDDEN" });
    db.listing.findUnique.mockResolvedValue({ ownerId: ALI, hiddenByActionId: HIDE });
    db.moderationAction.findUnique.mockResolvedValue(hideAction({ createdAt: new Date("2026-10-28T09:00:00Z") }));
    await expect(createAppeal(ALI_USER, input)).rejects.toMatchObject({ code: "APPEAL_WINDOW_CLOSED" });
  });

  it("works for a hidden need too", async () => {
    db.moderationAction.findUnique.mockResolvedValue(hideAction({ action: "hide_need", targetType: "need", targetId: NEED }));
    db.need.findUnique.mockResolvedValue({ ownerId: ALI, hiddenByActionId: HIDE });
    await expect(createAppeal(ALI_USER, input)).resolves.toEqual({ id: APPEAL });
  });
});

// One appeal row as the staff queries return it.
const person = (id: string, displayName: string) => ({ id, displayName });
function appealRow(over: Record<string, unknown> = {}) {
  return {
    id: APPEAL,
    actionId: HIDE,
    appellantId: ALI,
    appellant: person(ALI, "Ali Raza"),
    message: "It was my own notes.",
    status: "pending",
    createdAt: new Date("2026-11-11T10:00:00Z"),
    decidedAt: null,
    decidedByActionId: null,
    decidedBy: null,
    action: {
      ...hideAction(),
      actorId: MOD1.userId,
      actor: person(MOD1.userId, "Mona Mod"),
      reason: "pirated",
      note: "Looked like a scanned textbook.",
    },
    ...over,
  };
}

describe("listAppeals", () => {
  beforeEach(() => {
    db.appeal.findMany.mockResolvedValue([appealRow()]);
    db.appeal.count.mockResolvedValue(1);
    db.listing.findMany.mockResolvedValue([{ id: LISTING, title: "SQL notes" }]);
    db.need.findMany.mockResolvedValue([]);
    db.report.findMany.mockResolvedValue([{ id: "dddddddd-0000-4000-8000-000000000001", closedByActionId: HIDE }]);
    db.profile.count.mockResolvedValue(3);
  });

  it("leaves out the viewer's own appeals and shows the pending ones waiting longest first", async () => {
    await listAppeals(MOD2, { status: "pending", page: 1, limit: 20 });
    const args = db.appeal.findMany.mock.calls[0]![0];
    expect(args.where).toEqual({ appellantId: { not: MOD2.userId }, status: "pending" });
    expect(args.orderBy).toEqual([{ createdAt: "asc" }, { id: "asc" }]);
  });

  it("gives staff the hide's reason label and internal note, the case link, and who may decide", async () => {
    const page = await listAppeals(MOD2, { status: "pending", page: 1, limit: 20 });
    expect(page.total).toBe(1);
    expect(page.items[0]).toMatchObject({
      id: APPEAL,
      target: { type: "listing", id: LISTING, title: "SQL notes" },
      owner: { displayName: "Ali Raza" },
      hide: { reasonLabel: "Pirated or copyrighted material", note: "Looked like a scanned textbook.", by: { displayName: "Mona Mod" } },
      reportId: "dddddddd-0000-4000-8000-000000000001",
      appealableUntil: "2026-11-24T10:00:00.000Z",
      viewerCan: { decide: true },
      decideBlockedReason: null,
    });
    // The reporter is never selected.
    expect(db.report.findMany.mock.calls[0]![0].select).not.toHaveProperty("reporterId");
  });

  it("says why the staff member who hid it can't decide", async () => {
    const page = await listAppeals(MOD1, { status: "pending", page: 1, limit: 20 });
    expect(page.items[0]).toMatchObject({ viewerCan: { decide: false }, decideBlockedReason: "own_decision" });
  });

  it("decided appeals: newest decision first, with the reason label", async () => {
    db.appeal.findMany.mockResolvedValue([
      appealRow({
        status: "upheld",
        decidedAt: new Date("2026-11-12T08:00:00Z"),
        decidedBy: { action: "uphold_appeal", reason: "rule_broken", actor: person(MOD2.userId, "Omar Mod") },
      }),
    ]);
    const page = await listAppeals(MOD2, { status: "decided", page: 1, limit: 20 });
    expect(db.appeal.findMany.mock.calls[0]![0].where.status).toEqual({ not: "pending" });
    expect(page.items[0]).toMatchObject({
      status: "upheld",
      decidedReasonLabel: "The rule was broken",
      decidedBy: { displayName: "Omar Mod" },
      viewerCan: { decide: false },
    });
  });
});

describe("decideAppeal", () => {
  beforeEach(() => {
    db.appeal.findUnique.mockResolvedValue(appealRow());
    db.appeal.findUniqueOrThrow.mockResolvedValue(appealRow());
    db.appeal.update.mockResolvedValue({});
    db.moderationAction.create.mockResolvedValue({ id: DECISION });
    db.listing.update.mockResolvedValue({});
    db.need.update.mockResolvedValue({});
    db.listing.findMany.mockResolvedValue([{ id: LISTING, title: "SQL notes" }]);
    db.need.findMany.mockResolvedValue([]);
    db.report.findMany.mockResolvedValue([]);
    db.profile.count.mockResolvedValue(3);
  });

  it("overturned: audit row (restore_listing), the appeal decided, the listing back, all in one transaction", async () => {
    await decideAppeal(MOD2, APPEAL, { outcome: "overturned", reason: "hidden_by_mistake", note });

    expect(db.$transaction).toHaveBeenCalledTimes(1);
    expect(db.moderationAction.create.mock.calls[0]![0].data).toMatchObject({
      actorId: MOD2.userId,
      action: "restore_listing",
      targetType: "listing",
      targetId: LISTING,
      reason: "hidden_by_mistake",
      note,
      details: { status: ["archived", "active"], undoes: HIDE, appeal: APPEAL },
    });
    expect(db.appeal.update).toHaveBeenCalledWith({
      where: { id: APPEAL, status: "pending" },
      data: { status: "overturned", decidedAt: NOW, decidedByActionId: DECISION },
    });
    expect(db.listing.update).toHaveBeenCalledWith({
      where: { id: LISTING, hiddenByActionId: HIDE },
      data: { status: "active", archivedAt: null, hiddenByActionId: null },
    });
  });

  it("overturned need: reopens the need", async () => {
    db.appeal.findUnique.mockResolvedValue(
      appealRow({ action: { ...appealRow().action, action: "hide_need", targetType: "need", targetId: NEED } }),
    );
    await decideAppeal(MOD2, APPEAL, { outcome: "overturned", reason: "new_information", note });
    expect(db.moderationAction.create.mock.calls[0]![0].data).toMatchObject({ action: "restore_need", targetType: "need" });
    expect(db.need.update).toHaveBeenCalledWith({
      where: { id: NEED, hiddenByActionId: HIDE },
      data: { status: "open", closedAt: null, hiddenByActionId: null },
    });
  });

  it("upheld: audit row (uphold_appeal) with a reason, the post stays hidden", async () => {
    await decideAppeal(MOD2, APPEAL, { outcome: "upheld", reason: "rule_broken", note });
    expect(db.moderationAction.create.mock.calls[0]![0].data).toMatchObject({
      action: "uphold_appeal",
      targetType: "listing",
      targetId: LISTING,
      reason: "rule_broken",
      details: { appeal: APPEAL, upholds: HIDE },
    });
    expect(db.appeal.update.mock.calls[0]![0].data).toMatchObject({ status: "upheld", decidedByActionId: DECISION });
    expect(db.listing.update).not.toHaveBeenCalled();
  });

  it("403 OWN_DECISION for the staff member who hid it, 403 OWN_CASE for the post's owner; nothing written", async () => {
    await expect(decideAppeal(MOD1, APPEAL, { outcome: "upheld", reason: "rule_broken", note })).rejects.toMatchObject({
      statusCode: 403,
      code: "OWN_DECISION",
    });
    db.appeal.findUnique.mockResolvedValue(appealRow({ appellantId: MOD2.userId }));
    await expect(decideAppeal(MOD2, APPEAL, { outcome: "upheld", reason: "rule_broken", note })).rejects.toMatchObject({
      statusCode: 403,
      code: "OWN_CASE",
    });
    expect(db.$transaction).not.toHaveBeenCalled();
  });

  it("the only staff member, an admin, may decide their own hide (otherwise nobody could)", async () => {
    db.profile.count.mockResolvedValue(1);
    db.appeal.findUnique.mockResolvedValue(appealRow({ action: { ...appealRow().action, actorId: ADMIN.userId } }));
    await expect(decideAppeal(ADMIN, APPEAL, { outcome: "overturned", reason: "hidden_by_mistake", note })).resolves.toBeDefined();
  });

  it("409 APPEAL_DECIDED when already decided, or when another staff member won the race", async () => {
    db.appeal.findUnique.mockResolvedValue(appealRow({ status: "upheld" }));
    await expect(decideAppeal(MOD2, APPEAL, { outcome: "upheld", reason: "rule_broken", note })).rejects.toMatchObject({
      code: "APPEAL_DECIDED",
    });
    db.appeal.findUnique.mockResolvedValue(appealRow());
    db.appeal.update.mockRejectedValue(Object.assign(new Error("none"), { code: "P2025" }));
    await expect(decideAppeal(MOD2, APPEAL, { outcome: "upheld", reason: "rule_broken", note })).rejects.toMatchObject({
      code: "APPEAL_DECIDED",
    });
  });

  it("409 NOT_HIDDEN when the post was restored meanwhile (the transaction rolls back)", async () => {
    db.listing.update.mockRejectedValue(Object.assign(new Error("none"), { code: "P2025" }));
    await expect(decideAppeal(MOD2, APPEAL, { outcome: "overturned", reason: "hidden_by_mistake", note })).rejects.toMatchObject({
      code: "NOT_HIDDEN",
    });
  });

  it("404 for a malformed or unknown id", async () => {
    await expect(decideAppeal(MOD2, "nope", { outcome: "upheld", reason: "rule_broken", note })).rejects.toBeInstanceOf(AppError);
    db.appeal.findUnique.mockResolvedValue(null);
    await expect(decideAppeal(MOD2, APPEAL, { outcome: "upheld", reason: "rule_broken", note })).rejects.toMatchObject({ statusCode: 404 });
  });
});
