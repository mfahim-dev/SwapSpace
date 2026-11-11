import { beforeEach, describe, expect, it, vi } from "vitest";
import { changeAccountById, setAccountByEmail } from "../src/services/account.service.js";

// Fake Prisma client: what the account change uses, inside its transaction.
const { db } = vi.hoisted(() => ({
  db: {
    profile: { findUnique: vi.fn(), update: vi.fn() },
    moderationAction: { createMany: vi.fn() },
    exchangeRequest: { updateManyAndReturn: vi.fn() },
    exchangeEvent: { createMany: vi.fn() },
    $queryRaw: vi.fn(),
    $transaction: vi.fn(),
  },
}));
vi.mock("../src/lib/prisma.js", () => ({ prisma: db }));

// Fictional people.
const SARA = "0b6f3a52-6a4e-4c8e-9d1e-2f6c1b9a7e11";
const ADMIN_A = "aaaaaaaa-0000-4000-8000-000000000001";
const ADMIN_B = "aaaaaaaa-0000-4000-8000-000000000002";
const person = (id: string, role = "member", accountStatus = "active") => ({ id, email: `${id.slice(0, 4)}@cuiatd.edu.pk`, role, accountStatus });
const audit = { actorId: ADMIN_A, reason: "appointed", note: "Agreed with the department for the pilot." };

beforeEach(() => {
  for (const table of Object.values(db)) {
    if (typeof table === "object") for (const fn of Object.values(table)) (fn as ReturnType<typeof vi.fn>).mockReset();
  }
  db.$queryRaw.mockReset();
  db.$transaction.mockReset().mockImplementation((fn: (tx: unknown) => Promise<unknown>) => fn(db));
  db.exchangeRequest.updateManyAndReturn.mockResolvedValue([]);
  db.profile.update.mockImplementation(async ({ data }: { data: object }) => ({ ...person(SARA), ...strip(data) }));
});
const strip = (data: object) => Object.fromEntries(Object.entries(data).filter(([, v]) => v !== undefined));

describe("changeAccountById", () => {
  it("makes someone a moderator, with one audit row (who, why, before/after)", async () => {
    db.profile.findUnique.mockResolvedValue(person(SARA));
    const result = await changeAccountById(SARA, { role: "moderator" }, audit);

    expect(result.after).toEqual({ role: "moderator", accountStatus: "active" });
    expect(db.moderationAction.createMany).toHaveBeenCalledWith({
      data: [
        expect.objectContaining({
          actorId: ADMIN_A,
          action: "change_role",
          targetType: "user",
          targetId: SARA,
          reason: "appointed",
          note: audit.note,
          details: { role: ["member", "moderator"] },
        }),
      ],
    });
    expect(db.$queryRaw).not.toHaveBeenCalled(); // no admin is lost, so no need to count them
  });

  it("suspending cancels the person's pending requests and is audited as suspend_account", async () => {
    db.profile.findUnique.mockResolvedValue(person(SARA));
    db.exchangeRequest.updateManyAndReturn.mockResolvedValue([{ id: "ex-1" }]);

    await changeAccountById(SARA, { accountStatus: "suspended" }, { ...audit, reason: "harassment" });

    expect(db.exchangeRequest.updateManyAndReturn.mock.calls[0]![0].where).toEqual({
      status: "pending",
      OR: [{ requesterId: SARA }, { ownerId: SARA }],
    });
    expect(db.moderationAction.createMany.mock.calls[0]![0].data[0]).toMatchObject({
      action: "suspend_account",
      details: { accountStatus: ["active", "suspended"] },
    });
  });

  it("reinstating is audited as reinstate_account and cancels nothing", async () => {
    db.profile.findUnique.mockResolvedValue(person(SARA, "member", "suspended"));
    await changeAccountById(SARA, { accountStatus: "active" }, { ...audit, reason: "appeal_accepted" });
    expect(db.exchangeRequest.updateManyAndReturn).not.toHaveBeenCalled();
    expect(db.moderationAction.createMany.mock.calls[0]![0].data[0].action).toBe("reinstate_account");
  });

  it("409 LAST_ADMIN when demoting or suspending the only active admin (counted under a lock)", async () => {
    db.profile.findUnique.mockResolvedValue(person(ADMIN_B, "admin"));
    db.$queryRaw.mockResolvedValue([{ id: ADMIN_B }]); // ADMIN_B is the only one left

    await expect(changeAccountById(ADMIN_B, { role: "member" }, audit)).rejects.toMatchObject({ statusCode: 409, code: "LAST_ADMIN" });
    await expect(changeAccountById(ADMIN_B, { accountStatus: "suspended" }, audit)).rejects.toMatchObject({ code: "LAST_ADMIN" });
    expect(db.profile.update).not.toHaveBeenCalled();
    // The admins' rows are locked FOR UPDATE, so a simultaneous demotion waits and re-counts.
    expect(String(db.$queryRaw.mock.calls[0]![0].join("?"))).toMatch(/FOR UPDATE/);
  });

  it("allows demoting an admin while another active admin remains", async () => {
    db.profile.findUnique.mockResolvedValue(person(ADMIN_B, "admin"));
    db.$queryRaw.mockResolvedValue([{ id: ADMIN_A }, { id: ADMIN_B }]);
    await expect(changeAccountById(ADMIN_B, { role: "moderator" }, { ...audit, reason: "stepped_down" })).resolves.toMatchObject({
      after: { role: "moderator" },
    });
  });

  it("404 PROFILE_NOT_FOUND for someone who never signed in", async () => {
    db.profile.findUnique.mockResolvedValue(null);
    await expect(changeAccountById(SARA, { role: "admin" })).rejects.toMatchObject({ statusCode: 404, code: "PROFILE_NOT_FOUND" });
  });
});

describe("setAccountByEmail (the account:set command)", () => {
  it("finds the user by normalised email and changes only what was asked, without an audit row", async () => {
    db.profile.findUnique.mockResolvedValueOnce({ id: SARA }).mockResolvedValueOnce(person(SARA));

    const result = await setAccountByEmail({ email: "  SARA.TEST@cuiatd.edu.pk ", role: "admin" });

    expect(db.profile.findUnique.mock.calls[0]![0]).toEqual({ where: { email: "sara.test@cuiatd.edu.pk" }, select: { id: true } });
    expect(db.profile.update).toHaveBeenCalledWith({ where: { id: SARA }, data: { role: "admin", accountStatus: undefined } });
    expect(result.after).toEqual({ role: "admin", accountStatus: "active" });
    expect(db.moderationAction.createMany).not.toHaveBeenCalled();
  });

  it("returns 404 PROFILE_NOT_FOUND if the user never signed in", async () => {
    db.profile.findUnique.mockResolvedValue(null);
    await expect(setAccountByEmail({ email: "nobody@cuiatd.edu.pk", role: "admin" })).rejects.toMatchObject({
      statusCode: 404,
      code: "PROFILE_NOT_FOUND",
    });
  });

  it("also refuses to remove the last admin from the command line", async () => {
    db.profile.findUnique.mockResolvedValueOnce({ id: ADMIN_A }).mockResolvedValueOnce(person(ADMIN_A, "admin"));
    db.$queryRaw.mockResolvedValue([{ id: ADMIN_A }]);
    await expect(setAccountByEmail({ email: "a@cuiatd.edu.pk", role: "member" })).rejects.toMatchObject({ code: "LAST_ADMIN" });
  });
});
