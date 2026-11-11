import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  changeAccountById,
  setAccountByEmail,
  setSuperAdminByEmail,
  transferSuperAdmin,
} from "../src/services/account.service.js";

// Fake Prisma client: what the account functions use, inside their transactions.
const { db } = vi.hoisted(() => ({
  db: {
    profile: { findUnique: vi.fn(), findUniqueOrThrow: vi.fn(), update: vi.fn(), updateMany: vi.fn() },
    moderationAction: { create: vi.fn(), createMany: vi.fn() },
    exchangeRequest: { updateManyAndReturn: vi.fn() },
    exchangeEvent: { createMany: vi.fn() },
    $queryRaw: vi.fn(),
    $transaction: vi.fn(),
  },
}));
vi.mock("../src/lib/prisma.js", () => ({ prisma: db }));

// Fictional people.
const SARA = "0b6f3a52-6a4e-4c8e-9d1e-2f6c1b9a7e11";
const SUPER = "aaaaaaaa-0000-4000-8000-000000000001"; // the super admin
const KAMAL = "aaaaaaaa-0000-4000-8000-000000000002"; // an ordinary admin
const person = (id: string, role = "member", accountStatus = "active", isSuperAdmin = false) => ({
  id,
  email: `${id.slice(0, 4)}@cuiatd.edu.pk`,
  role,
  accountStatus,
  isSuperAdmin,
});
const by = (actorId: string, reason = "appointed") => ({ actorId, reason, note: "Agreed with the department for the pilot." });
const strip = (data: object) => Object.fromEntries(Object.entries(data).filter(([, v]) => v !== undefined));
// The actor's row as read FOR SHARE.
const actorIs = (isSuperAdmin: boolean) => db.$queryRaw.mockResolvedValue([{ is_super_admin: isSuperAdmin }]);

let current = person(SARA);
beforeEach(() => {
  for (const table of Object.values(db)) {
    if (typeof table === "object") for (const fn of Object.values(table)) (fn as ReturnType<typeof vi.fn>).mockReset();
  }
  db.$queryRaw.mockReset();
  db.$transaction.mockReset().mockImplementation((fn: (tx: unknown) => Promise<unknown>) => fn(db));
  db.exchangeRequest.updateManyAndReturn.mockResolvedValue([]);
  db.profile.findUnique.mockImplementation(async () => current);
  db.profile.update.mockImplementation(async ({ data }: { data: object }) => ({ ...current, ...strip(data) }));
});

describe("changeAccountById: who may change whom", () => {
  it("an admin makes a member a moderator, with one audit row (who, why, before/after)", async () => {
    current = person(SARA);
    const result = await changeAccountById(SARA, { role: "moderator" }, by(KAMAL));

    expect(result.after).toMatchObject({ role: "moderator", accountStatus: "active" });
    expect(db.$queryRaw).not.toHaveBeenCalled(); // no admin involved: any admin may
    expect(db.moderationAction.createMany).toHaveBeenCalledWith({
      data: [expect.objectContaining({ actorId: KAMAL, action: "change_role", targetType: "user", targetId: SARA, details: { role: ["member", "moderator"] } })],
    });
  });

  it("an ordinary admin can't make an admin, nor demote or suspend one: 403 SUPER_ADMIN_ONLY", async () => {
    actorIs(false);
    current = person(SARA);
    await expect(changeAccountById(SARA, { role: "admin" }, by(KAMAL))).rejects.toMatchObject({ statusCode: 403, code: "SUPER_ADMIN_ONLY" });
    current = person(SARA, "admin");
    await expect(changeAccountById(SARA, { role: "member" }, by(KAMAL, "stepped_down"))).rejects.toMatchObject({ code: "SUPER_ADMIN_ONLY" });
    await expect(changeAccountById(SARA, { accountStatus: "suspended" }, by(KAMAL, "harassment"))).rejects.toMatchObject({ code: "SUPER_ADMIN_ONLY" });
    expect(db.profile.update).not.toHaveBeenCalled();
    // The actor is read FOR SHARE, so a handover can't slip in between check and change.
    expect(String(db.$queryRaw.mock.calls[0]![0].join("?"))).toMatch(/FOR SHARE/);
  });

  it("the super admin makes and removes admins", async () => {
    actorIs(true);
    current = person(SARA);
    await expect(changeAccountById(SARA, { role: "admin" }, by(SUPER))).resolves.toMatchObject({ after: { role: "admin" } });
    current = person(SARA, "admin");
    await expect(changeAccountById(SARA, { role: "moderator" }, by(SUPER, "stepped_down"))).resolves.toMatchObject({ after: { role: "moderator" } });
  });

  it("nobody can demote or suspend the super admin: 409 SUPER_ADMIN_PROTECTED (command line too)", async () => {
    current = person(SUPER, "admin", "active", true);
    actorIs(true);
    await expect(changeAccountById(SUPER, { role: "member" }, by(SUPER, "stepped_down"))).rejects.toMatchObject({ statusCode: 409, code: "SUPER_ADMIN_PROTECTED" });
    await expect(changeAccountById(SUPER, { accountStatus: "suspended" })).rejects.toMatchObject({ code: "SUPER_ADMIN_PROTECTED" });
    expect(db.profile.update).not.toHaveBeenCalled();
  });

  it("suspending cancels the person's pending requests and is audited as suspend_account", async () => {
    current = person(SARA);
    db.exchangeRequest.updateManyAndReturn.mockResolvedValue([{ id: "ex-1" }]);
    await changeAccountById(SARA, { accountStatus: "suspended" }, by(KAMAL, "harassment"));
    expect(db.exchangeRequest.updateManyAndReturn.mock.calls[0]![0].where).toEqual({ status: "pending", OR: [{ requesterId: SARA }, { ownerId: SARA }] });
    expect(db.moderationAction.createMany.mock.calls[0]![0].data[0]).toMatchObject({ action: "suspend_account", details: { accountStatus: ["active", "suspended"] } });
  });

  it("reinstating is audited as reinstate_account and cancels nothing", async () => {
    current = person(SARA, "member", "suspended");
    await changeAccountById(SARA, { accountStatus: "active" }, by(KAMAL, "appeal_accepted"));
    expect(db.exchangeRequest.updateManyAndReturn).not.toHaveBeenCalled();
    expect(db.moderationAction.createMany.mock.calls[0]![0].data[0].action).toBe("reinstate_account");
  });

  it("404 PROFILE_NOT_FOUND for someone who never signed in", async () => {
    db.profile.findUnique.mockResolvedValue(null);
    await expect(changeAccountById(SARA, { role: "admin" })).rejects.toMatchObject({ statusCode: 404, code: "PROFILE_NOT_FOUND" });
  });
});

describe("transferSuperAdmin", () => {
  const lockRows = (rows: object[]) => db.$queryRaw.mockResolvedValue(rows);
  const audit = { reason: "leaving", note: "Graduating in June; Kamal takes over." };

  it("moves the flag (old one first, for the unique index) and audits it; both rows locked", async () => {
    lockRows([
      { id: SUPER, role: "admin", account_status: "active", is_super_admin: true },
      { id: KAMAL, role: "admin", account_status: "active", is_super_admin: false },
    ]);
    await transferSuperAdmin(SUPER, KAMAL, audit);

    expect(String(db.$queryRaw.mock.calls[0]![0].join("?"))).toMatch(/FOR UPDATE/);
    expect(db.profile.update.mock.calls.map((c) => c[0])).toEqual([
      { where: { id: SUPER }, data: { isSuperAdmin: false } },
      { where: { id: KAMAL }, data: { isSuperAdmin: true } },
    ]);
    expect(db.moderationAction.create.mock.calls[0]![0].data).toMatchObject({
      actorId: SUPER,
      action: "transfer_super_admin",
      targetId: KAMAL,
      reason: "leaving",
      details: { superAdmin: [SUPER, KAMAL] },
    });
  });

  it("only the super admin can hand it over", async () => {
    lockRows([
      { id: KAMAL, role: "admin", account_status: "active", is_super_admin: false },
      { id: SARA, role: "admin", account_status: "active", is_super_admin: false },
    ]);
    await expect(transferSuperAdmin(KAMAL, SARA, audit)).rejects.toMatchObject({ statusCode: 403, code: "SUPER_ADMIN_ONLY" });
  });

  it("only to an active admin (409 NOT_AN_ADMIN), never to yourself (400)", async () => {
    lockRows([
      { id: SUPER, role: "admin", account_status: "active", is_super_admin: true },
      { id: SARA, role: "moderator", account_status: "active", is_super_admin: false },
    ]);
    await expect(transferSuperAdmin(SUPER, SARA, audit)).rejects.toMatchObject({ statusCode: 409, code: "NOT_AN_ADMIN" });
    await expect(transferSuperAdmin(SUPER, SUPER, audit)).rejects.toMatchObject({ statusCode: 400 });
    expect(db.profile.update).not.toHaveBeenCalled();
  });
});

describe("the account:set command", () => {
  it("finds the user by normalised email and changes only what was asked, without an audit row", async () => {
    current = person(SARA);
    db.profile.findUnique.mockResolvedValueOnce({ id: SARA });

    const result = await setAccountByEmail({ email: "  SARA.TEST@cuiatd.edu.pk ", role: "moderator" });

    expect(db.profile.findUnique.mock.calls[0]![0]).toEqual({ where: { email: "sara.test@cuiatd.edu.pk" }, select: { id: true } });
    expect(db.profile.update).toHaveBeenCalledWith({ where: { id: SARA }, data: { role: "moderator", accountStatus: undefined } });
    expect(result.after).toMatchObject({ role: "moderator", accountStatus: "active" });
    expect(db.moderationAction.createMany).not.toHaveBeenCalled();
  });

  it("--super-admin: takes the flag from whoever had it, makes the account an active admin", async () => {
    db.profile.findUnique.mockResolvedValueOnce({ id: SARA });
    db.profile.findUniqueOrThrow.mockResolvedValue(person(SARA));
    db.profile.update.mockResolvedValue(person(SARA, "admin", "active", true));

    const result = await setSuperAdminByEmail("sara.test@cuiatd.edu.pk");

    expect(db.profile.updateMany).toHaveBeenCalledWith({ where: { isSuperAdmin: true, id: { not: SARA } }, data: { isSuperAdmin: false } });
    expect(db.profile.update).toHaveBeenCalledWith({ where: { id: SARA }, data: { role: "admin", accountStatus: "active", isSuperAdmin: true } });
    expect(result.after).toEqual({ role: "admin", accountStatus: "active", isSuperAdmin: true });
  });

  it("returns 404 PROFILE_NOT_FOUND if the user never signed in", async () => {
    db.profile.findUnique.mockResolvedValue(null);
    await expect(setAccountByEmail({ email: "nobody@cuiatd.edu.pk", role: "admin" })).rejects.toMatchObject({ statusCode: 404, code: "PROFILE_NOT_FOUND" });
  });
});
