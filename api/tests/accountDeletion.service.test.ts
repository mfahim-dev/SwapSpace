import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  cancelDeletion,
  finishDueDeletions,
  getDeletionStatus,
  scheduleDeletion,
  sendDeletionCode,
  verifyDeletionCode,
} from "../src/services/accountDeletion.service.js";
import { hashCode } from "../src/services/accountDeletionRules.js";

// Fake Prisma client + fake mailer / Auth admin; the rules and order of steps are real.
const { db, mailer, admin, notify, removeFiles } = vi.hoisted(() => ({
  db: {
    profile: { findUnique: vi.fn(), findMany: vi.fn(), updateMany: vi.fn() },
    exchangeRequest: { findMany: vi.fn(), updateManyAndReturn: vi.fn() },
    exchangeEvent: { createMany: vi.fn() },
    accountDeletionCode: { findUnique: vi.fn(), upsert: vi.fn(), update: vi.fn(), updateMany: vi.fn(), delete: vi.fn(), deleteMany: vi.fn() },
    profilePhoto: { findMany: vi.fn(), deleteMany: vi.fn() },
    contactShare: { deleteMany: vi.fn() },
    listing: { deleteMany: vi.fn(), updateMany: vi.fn() },
    need: { deleteMany: vi.fn(), updateMany: vi.fn() },
    $transaction: vi.fn(),
  },
  mailer: { send: vi.fn() },
  admin: { deleteUser: vi.fn() },
  notify: vi.fn(),
  removeFiles: vi.fn(),
}));
let mailerOn = true;
let adminOn = true;
vi.mock("../src/lib/prisma.js", () => ({ prisma: db }));
vi.mock("../src/lib/mailer.js", () => ({ getMailer: () => (mailerOn ? mailer : null) }));
vi.mock("../src/lib/authAdmin.js", () => ({ authAdmin: () => (adminOn ? admin : null) }));
vi.mock("../src/services/notification.service.js", () => ({ notifyExchange: notify }));
vi.mock("../src/services/photo.service.js", () => ({ removeFiles }));

// Fictional people.
const SARA = "0b6f3a52-6a4e-4c8e-9d1e-2f6c1b9a7e11";
const NOW = new Date("2026-11-23T10:00:00.000Z");
const MIN = 60_000;
const seconds = (date: Date) => Math.floor(date.getTime() / 1000);
const auth = (passwordAt?: number) => ({ userId: SARA, email: "sara.test@cuiatd.edu.pk", ...(passwordAt ? { passwordAt } : {}) });
const me = (over: object = {}) => ({
  id: SARA,
  email: "sara.test@cuiatd.edu.pk",
  role: "member",
  isSuperAdmin: false,
  deletionDueAt: null,
  deletedAt: null,
  ...over,
});
const codeRow = (over: object = {}) => ({
  userId: SARA,
  codeHash: hashCode(SARA, "482913"),
  sentAt: new Date(NOW.getTime() - 2 * MIN),
  expiresAt: new Date(NOW.getTime() + 13 * MIN),
  attempts: 0,
  verifiedAt: null,
  windowStartedAt: new Date(NOW.getTime() - 2 * MIN),
  sentInWindow: 1,
  ...over,
});

beforeEach(() => {
  for (const table of Object.values(db)) {
    if (typeof table === "object") for (const fn of Object.values(table)) (fn as ReturnType<typeof vi.fn>).mockReset();
  }
  db.$transaction.mockReset().mockImplementation((fn: (tx: unknown) => Promise<unknown>) => fn(db));
  for (const fn of [mailer.send, admin.deleteUser, notify, removeFiles]) fn.mockReset();
  mailer.send.mockResolvedValue(undefined);
  admin.deleteUser.mockResolvedValue(undefined);
  mailerOn = true;
  adminOn = true;
  db.profile.findUnique.mockResolvedValue(me());
  db.exchangeRequest.findMany.mockResolvedValue([]);
  db.exchangeRequest.updateManyAndReturn.mockResolvedValue([]);
  db.accountDeletionCode.findUnique.mockResolvedValue(null);
  db.profile.updateMany.mockResolvedValue({ count: 1 });
});

describe("getDeletionStatus: what blocks starting", () => {
  it("a member with nothing open can start", async () => {
    const status = await getDeletionStatus(auth(), NOW);
    expect(status).toMatchObject({ status: "none", canStart: true, available: true, blockers: { staff: false, openExchanges: [] } });
    expect(status.limits.gracePeriodDays).toBe(7);
  });

  it("lists open exchanges and staff roles as blockers (D1, D2)", async () => {
    db.profile.findUnique.mockResolvedValue(me({ role: "moderator" }));
    db.exchangeRequest.findMany.mockResolvedValue([{ id: "x1", status: "accepted", listing: { title: "Arduino Uno starter kit" } }]);
    const status = await getDeletionStatus(auth(), NOW);
    expect(status.canStart).toBe(false);
    expect(status.blockers).toEqual({ staff: true, openExchanges: [{ id: "x1", title: "Arduino Uno starter kit", status: "accepted" }] });
    expect(db.exchangeRequest.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { status: { in: ["accepted", "in_progress"] }, OR: [{ requesterId: SARA }, { ownerId: SARA }] } }),
    );
  });

  it("isn't available while email or the Auth admin key is missing (D10)", async () => {
    adminOn = false;
    expect(await getDeletionStatus(auth(), NOW)).toMatchObject({ available: false, canStart: false });
  });
});

describe("sendDeletionCode (D3)", () => {
  it("stores only a hash and emails the code to the account's own address", async () => {
    const result = await sendDeletionCode(auth(), NOW);

    expect(result).toEqual({ sentTo: "sara.test@cuiatd.edu.pk", expiresAt: "2026-11-23T10:15:00.000Z" });
    const saved = db.accountDeletionCode.upsert.mock.calls[0]![0].create;
    expect(saved.codeHash).toMatch(/^[0-9a-f]{64}$/);
    const sent = mailer.send.mock.calls[0]![0];
    expect(sent.to).toEqual({ email: "sara.test@cuiatd.edu.pk" });
    const code = /Your code is ([0-9]{6})\./.exec(sent.text)![1]!;
    expect(saved.codeHash).toBe(hashCode(SARA, code));
  });

  it("refuses while an exchange is open, for staff, and without email set up", async () => {
    db.exchangeRequest.findMany.mockResolvedValueOnce([{ id: "x1", status: "in_progress", listing: { title: "Lab coat" } }]);
    await expect(sendDeletionCode(auth(), NOW)).rejects.toMatchObject({ statusCode: 409, code: "OPEN_EXCHANGES" });

    db.profile.findUnique.mockResolvedValueOnce(me({ role: "admin" }));
    await expect(sendDeletionCode(auth(), NOW)).rejects.toMatchObject({ statusCode: 409, code: "STAFF_ACCOUNT" });

    mailerOn = false;
    await expect(sendDeletionCode(auth(), NOW)).rejects.toMatchObject({ statusCode: 503, code: "DELETION_NOT_AVAILABLE" });
    expect(mailer.send).not.toHaveBeenCalled();
  });

  it("one code per minute", async () => {
    db.accountDeletionCode.findUnique.mockResolvedValue(codeRow({ sentAt: new Date(NOW.getTime() - 20_000) }));
    await expect(sendDeletionCode(auth(), NOW)).rejects.toMatchObject({ statusCode: 429, code: "CODE_RECENTLY_SENT" });
  });
});

describe("verifyDeletionCode (D3)", () => {
  it("the right code is verified for 15 minutes and can't be tried again", async () => {
    db.accountDeletionCode.findUnique.mockResolvedValue(codeRow());
    db.accountDeletionCode.update.mockImplementation(async ({ data }: { data: object }) => ({ ...codeRow(), ...data }));

    await expect(verifyDeletionCode(auth(), "482913", NOW)).resolves.toEqual({ verifiedUntil: "2026-11-23T10:15:00.000Z" });
    expect(db.accountDeletionCode.update).toHaveBeenCalledWith({ where: { userId: SARA }, data: { verifiedAt: NOW, attempts: 5 } });
  });

  it("a wrong code says how many tries are left; the fifth wrong try uses it up", async () => {
    db.accountDeletionCode.findUnique.mockResolvedValue(codeRow({ attempts: 1 }));
    await expect(verifyDeletionCode(auth(), "000000", NOW)).rejects.toMatchObject({
      statusCode: 400,
      code: "WRONG_CODE",
      details: { attemptsLeft: 3 },
    });
    db.accountDeletionCode.findUnique.mockResolvedValue(codeRow({ attempts: 4 }));
    await expect(verifyDeletionCode(auth(), "000000", NOW)).rejects.toMatchObject({ statusCode: 409, code: "CODE_EXPIRED" });
  });

  it("an expired code can't be used", async () => {
    db.accountDeletionCode.findUnique.mockResolvedValue(codeRow({ expiresAt: new Date(NOW.getTime() - 1) }));
    await expect(verifyDeletionCode(auth(), "482913", NOW)).rejects.toMatchObject({ statusCode: 409, code: "CODE_EXPIRED" });
  });
});

describe("scheduleDeletion (D4, D5)", () => {
  const verified = () => db.accountDeletionCode.findUnique.mockResolvedValue(codeRow({ verifiedAt: new Date(NOW.getTime() - 3 * MIN) }));

  it("needs the verified code, then a fresh password", async () => {
    await expect(scheduleDeletion(auth(seconds(NOW)), NOW)).rejects.toMatchObject({ statusCode: 403, code: "CODE_NOT_VERIFIED" });
    verified();
    await expect(scheduleDeletion(auth(), NOW)).rejects.toMatchObject({ statusCode: 403, code: "PASSWORD_CHECK_REQUIRED" });
    await expect(scheduleDeletion(auth(seconds(NOW) - 11 * 60), NOW)).rejects.toMatchObject({ code: "PASSWORD_CHECK_REQUIRED" });
    expect(db.profile.updateMany).not.toHaveBeenCalled();
  });

  it("starts the 7 days, cancels pending requests with an account_closing event, and tells everyone", async () => {
    verified();
    db.exchangeRequest.updateManyAndReturn.mockResolvedValue([{ id: "x7" }]);

    await expect(scheduleDeletion(auth(seconds(NOW) - 60), NOW)).resolves.toEqual({ deletionDueAt: "2026-11-30T10:00:00.000Z" });

    expect(db.profile.updateMany).toHaveBeenCalledWith({
      where: { id: SARA, deletionDueAt: null, deletedAt: null, role: "member", isSuperAdmin: false },
      data: { deletionRequestedAt: NOW, deletionDueAt: new Date("2026-11-30T10:00:00.000Z") },
    });
    expect(db.exchangeEvent.createMany).toHaveBeenCalledWith({
      data: [{ exchangeId: "x7", actorId: SARA, type: "account_closing", fromStatus: "pending", toStatus: "cancelled" }],
    });
    expect(db.accountDeletionCode.delete).toHaveBeenCalledWith({ where: { userId: SARA } });
    expect(notify).toHaveBeenCalledWith([{ exchangeId: "x7", type: "account_closing", actorId: SARA, reason: null }]);
    expect(mailer.send).toHaveBeenCalledWith(expect.objectContaining({ tag: "account-deletion-scheduled", subject: "Your SwapSpace account will be deleted" }));
  });

  it("an accept that won the race undoes it all (checked inside the transaction, after cancelling)", async () => {
    verified();
    db.exchangeRequest.findMany
      .mockResolvedValueOnce([]) // the check before
      .mockResolvedValueOnce([{ id: "x9", status: "accepted", listing: { title: "Calculus II notes" } }]); // inside
    await expect(scheduleDeletion(auth(seconds(NOW)), NOW)).rejects.toMatchObject({ statusCode: 409, code: "OPEN_EXCHANGES" });
    expect(notify).not.toHaveBeenCalled();
    expect(mailer.send).not.toHaveBeenCalled();
  });
});

describe("cancelDeletion (D7)", () => {
  it("keeps the account while the 7 days run; afterwards it's too late", async () => {
    await expect(cancelDeletion(auth(), NOW)).resolves.toEqual({ status: "none" });
    expect(db.profile.updateMany).toHaveBeenCalledWith({
      where: { id: SARA, deletionDueAt: { gt: NOW }, deletedAt: null },
      data: { deletionRequestedAt: null, deletionDueAt: null },
    });
    db.profile.updateMany.mockResolvedValue({ count: 0 });
    await expect(cancelDeletion(auth(), NOW)).rejects.toMatchObject({ statusCode: 409, code: "NOT_SCHEDULED" });
  });
});

describe("finishDueDeletions (D8)", () => {
  beforeEach(() => {
    db.profile.findMany.mockResolvedValue([{ id: SARA, email: "sara.test@cuiatd.edu.pk" }]);
    db.profilePhoto.findMany.mockResolvedValue([{ id: "p1", storagePath: `${SARA}/p1.webp` }]);
  });

  it("deletes the sign-in first, then erases the profile and posts nothing points to, then says goodbye", async () => {
    await expect(finishDueDeletions(NOW)).resolves.toBe(1);

    expect(admin.deleteUser).toHaveBeenCalledWith(SARA);
    expect(admin.deleteUser.mock.invocationCallOrder[0]).toBeLessThan(db.$transaction.mock.invocationCallOrder[0]!);
    expect(db.listing.deleteMany).toHaveBeenCalledWith({
      where: { ownerId: SARA, exchangeRequests: { none: {} }, offeredIn: { none: {} }, reports: { none: {} }, hiddenByActionId: null },
    });
    expect(db.listing.updateMany).toHaveBeenCalledWith({ where: { ownerId: SARA, status: "active" }, data: { status: "archived", archivedAt: NOW } });
    const erased = db.profile.updateMany.mock.calls[0]![0];
    expect(erased.where).toEqual({ id: SARA, deletionDueAt: { lte: NOW }, deletedAt: null });
    expect(erased.data).toMatchObject({
      email: `deleted-${SARA}@deleted.invalid`,
      displayName: "Deleted student",
      whatsappE164: null,
      instagramHandle: null,
      deletedAt: NOW,
    });
    expect(removeFiles).toHaveBeenCalledWith([`${SARA}/p1.webp`]);
    expect(mailer.send).toHaveBeenCalledWith(expect.objectContaining({ to: { email: "sara.test@cuiatd.edu.pk" }, tag: "account-deleted" }));
  });

  it("if the sign-in can't be deleted, nothing else happens (retried next hour)", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    admin.deleteUser.mockRejectedValue(new Error("Supabase down"));
    await expect(finishDueDeletions(NOW)).resolves.toBe(0);
    expect(db.$transaction).not.toHaveBeenCalled();
    expect(mailer.send).not.toHaveBeenCalled();
  });
});
