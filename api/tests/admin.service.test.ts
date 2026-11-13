import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SignedInUser } from "../src/lib/auth/types.js";
import { changeAccountById, transferSuperAdmin } from "../src/services/account.service.js";
import {
  createCategory,
  createSpot,
  handOverSuperAdmin,
  listAudit,
  listUsers,
  createProgramme,
  updateCategory,
  updateProgramme,
  updateSpot,
  updateUser,
} from "../src/services/admin.service.js";
import { AppError } from "../src/utils/AppError.js";

const { db } = vi.hoisted(() => ({
  db: {
    profile: { findMany: vi.fn(), count: vi.fn(), findUnique: vi.fn(), findUniqueOrThrow: vi.fn() },
    category: { findFirst: vi.fn(), findUnique: vi.fn(), create: vi.fn(), update: vi.fn(), findMany: vi.fn() },
    campusSpot: { findFirst: vi.fn(), findUnique: vi.fn(), create: vi.fn(), update: vi.fn(), findMany: vi.fn() },
    programme: { findFirst: vi.fn(), findUnique: vi.fn(), create: vi.fn(), update: vi.fn(), findMany: vi.fn() },
    profilePhoto: { findMany: vi.fn() },
    moderationAction: { create: vi.fn(), createMany: vi.fn(), findMany: vi.fn(), count: vi.fn() },
    listing: { findMany: vi.fn() },
    need: { findMany: vi.fn() },
    exchangeRequest: { findMany: vi.fn() },
    $transaction: vi.fn(),
  },
}));
vi.mock("../src/lib/prisma.js", () => ({ prisma: db }));
// The account change itself (last admin, suspension effects) is tested in account.service.test.ts.
vi.mock("../src/services/account.service.js", () => ({ changeAccountById: vi.fn(), transferSuperAdmin: vi.fn() }));

const ADMIN: SignedInUser = { userId: "aaaaaaaa-0000-4000-8000-000000000001", email: "admin@cuiatd.edu.pk", role: "admin" };
const SARA = "bbbbbbbb-0000-4000-8000-000000000001";
const CAT = "cccccccc-0000-4000-8000-000000000001";
const SPOT = "dddddddd-0000-4000-8000-000000000001";
const userRow = (id: string, over: object = {}) => ({
  id,
  email: "fa23-bcs-084@cuiatd.edu.pk",
  displayName: "Sara Khan",
  role: "member",
  isSuperAdmin: false,
  accountStatus: "active",
  createdAt: new Date("2026-11-07T10:00:00Z"),
  campus: { name: "Dhamtour" },
  ...over,
});
const category = (over: object = {}) => ({
  id: CAT,
  slug: "databases",
  name: "Databases",
  description: "SQL, ERDs",
  isActive: true,
  sortOrder: 3,
  createdAt: new Date(),
  updatedAt: new Date(),
  _count: { listings: 4, needs: 1 },
  ...over,
});

beforeEach(() => {
  for (const table of Object.values(db)) {
    if (typeof table === "object") for (const fn of Object.values(table)) (fn as ReturnType<typeof vi.fn>).mockReset();
  }
  db.$transaction.mockReset().mockImplementation((arg: unknown) =>
    typeof arg === "function" ? (arg as (tx: unknown) => Promise<unknown>)(db) : Promise.all(arg as Promise<unknown>[]),
  );
  vi.mocked(changeAccountById).mockReset();
  vi.mocked(transferSuperAdmin).mockReset();
  db.profile.findUnique.mockResolvedValue({ isSuperAdmin: false }); // the viewer: an ordinary admin
});

describe("accounts", () => {
  it("searches email (incl. registration number) and name, with LIKE wildcards escaped", async () => {
    db.profile.findMany.mockResolvedValue([userRow(SARA), userRow(ADMIN.userId, { role: "admin" })]);
    db.profile.count.mockResolvedValue(2);

    const page = await listUsers(ADMIN, { q: "fa23_bcs", page: 1, limit: 20 });

    expect(db.profile.findMany.mock.calls[0]![0].where.OR).toEqual([
      { email: { contains: "fa23\\_bcs", mode: "insensitive" } },
      { displayName: { contains: "fa23\\_bcs", mode: "insensitive" } },
    ]);
    expect(page.items[0]).toMatchObject({
      email: "fa23-bcs-084@cuiatd.edu.pk",
      campus: "Dhamtour",
      viewerCan: { changeRole: true, makeAdmin: false, suspend: true, reinstate: false, makeSuperAdmin: false },
    });
    // Your own row: nothing to do.
    expect(Object.values(page.items[1]!.viewerCan).some(Boolean)).toBe(false);
    expect(db.profile.findMany.mock.calls[0]![0].orderBy[0]).toEqual({ isSuperAdmin: "desc" }); // the super admin first
  });

  it("an ordinary admin can't touch other admins or the super admin; the super admin can", async () => {
    const KAMAL = "aaaaaaaa-0000-4000-8000-000000000009";
    const SUPER = "aaaaaaaa-0000-4000-8000-000000000008";
    const rows = [userRow(SUPER, { role: "admin", isSuperAdmin: true }), userRow(KAMAL, { role: "admin" }), userRow(SARA)];
    db.profile.findMany.mockResolvedValue(rows);
    db.profile.count.mockResolvedValue(3);

    const asAdmin = await listUsers(ADMIN, { page: 1, limit: 20 });
    expect(asAdmin.items.map((r) => r.viewerCan)).toEqual([
      { changeRole: false, makeAdmin: false, suspend: false, reinstate: false, makeSuperAdmin: false }, // the super admin
      { changeRole: false, makeAdmin: false, suspend: false, reinstate: false, makeSuperAdmin: false }, // another admin
      { changeRole: true, makeAdmin: false, suspend: true, reinstate: false, makeSuperAdmin: false }, // a member
    ]);

    db.profile.findUnique.mockResolvedValue({ isSuperAdmin: true }); // now the viewer is the super admin
    const asSuper = await listUsers(ADMIN, { page: 1, limit: 20 });
    expect(asSuper.items.map((r) => r.viewerCan)).toEqual([
      { changeRole: false, makeAdmin: false, suspend: false, reinstate: false, makeSuperAdmin: false }, // still protected
      { changeRole: true, makeAdmin: false, suspend: true, reinstate: false, makeSuperAdmin: true },
      { changeRole: true, makeAdmin: true, suspend: true, reinstate: false, makeSuperAdmin: false },
    ]);
  });

  it("hands the super admin role over through the shared function", async () => {
    db.profile.findUniqueOrThrow.mockResolvedValue(userRow(SARA, { role: "admin", isSuperAdmin: true }));
    const row = await handOverSuperAdmin(ADMIN, { userId: SARA, reason: "leaving", note: "Graduating in June." });
    expect(transferSuperAdmin).toHaveBeenCalledWith(ADMIN.userId, SARA, { reason: "leaving", note: "Graduating in June." });
    expect(row.isSuperAdmin).toBe(true);
  });

  it("changes an account through the shared function, with the audit details", async () => {
    db.profile.findUniqueOrThrow.mockResolvedValue(userRow(SARA, { role: "moderator" }));
    const note = "Agreed with the department for the pilot.";

    const row = await updateUser(ADMIN, SARA, { role: "moderator", reason: "appointed", note });

    expect(changeAccountById).toHaveBeenCalledWith(SARA, { role: "moderator", accountStatus: undefined }, { actorId: ADMIN.userId, reason: "appointed", note });
    expect(row.role).toBe("moderator");
  });

  it("403 OWN_ACCOUNT: an admin can't change their own role or status", async () => {
    const err = await updateUser(ADMIN, ADMIN.userId, { accountStatus: "suspended", reason: "spam_scam", note: "Testing myself out." }).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(AppError);
    expect(err).toMatchObject({ statusCode: 403, code: "OWN_ACCOUNT" });
    expect(changeAccountById).not.toHaveBeenCalled();
  });

  it("404 for unknown accounts; the shared function's rules pass through", async () => {
    vi.mocked(changeAccountById).mockRejectedValueOnce(new AppError(404, "PROFILE_NOT_FOUND", "x"));
    await expect(updateUser(ADMIN, SARA, { role: "admin", reason: "appointed", note: "Second admin." })).rejects.toMatchObject({ statusCode: 404, code: "NOT_FOUND" });
    vi.mocked(changeAccountById).mockRejectedValueOnce(new AppError(403, "SUPER_ADMIN_ONLY", "x"));
    await expect(updateUser(ADMIN, SARA, { role: "member", reason: "stepped_down", note: "Leaving the pilot." })).rejects.toMatchObject({ code: "SUPER_ADMIN_ONLY" });
  });
});

describe("categories", () => {
  it("adds one with an audit row; a name that differs only in case is refused", async () => {
    db.category.findFirst.mockResolvedValueOnce(null);
    db.category.create.mockResolvedValue(category({ id: CAT, slug: "data-structures", name: "Data structures", _count: { listings: 0, needs: 0 } }));

    const created = await createCategory(ADMIN, { slug: "data-structures", name: "Data structures", description: null, sortOrder: 4 });
    expect(created).toMatchObject({ slug: "data-structures", listingCount: 0 });
    expect(db.moderationAction.create.mock.calls[0]![0].data).toMatchObject({
      action: "category_add",
      targetType: "category",
      targetId: CAT,
      note: null,
      details: { slug: "data-structures", name: "Data structures" },
    });

    db.category.findFirst.mockResolvedValueOnce({ id: "other" });
    await expect(createCategory(ADMIN, { slug: "dbs", name: "DATABASES", description: null, sortOrder: 0 })).rejects.toMatchObject({
      statusCode: 409,
      code: "CATEGORY_EXISTS",
    });
  });

  it("an edit and a hide in one request are two audit rows, with before/after values", async () => {
    db.category.findUnique.mockResolvedValue(category());
    db.category.update.mockResolvedValue(category({ name: "Databases & SQL", isActive: false }));

    await updateCategory(ADMIN, CAT, { name: "Databases & SQL", sortOrder: 3, isActive: false, note: "Merged into Programming." });

    expect(db.moderationAction.createMany.mock.calls[0]![0].data).toEqual([
      expect.objectContaining({ action: "category_edit", details: { name: ["Databases", "Databases & SQL"] } }), // sortOrder unchanged
      expect.objectContaining({ action: "category_hide", details: { isActive: [true, false] }, note: "Merged into Programming." }),
    ]);
  });

  it("writes no audit row when nothing actually changed", async () => {
    db.category.findUnique.mockResolvedValue(category());
    db.category.update.mockResolvedValue(category());
    await updateCategory(ADMIN, CAT, { isActive: true });
    expect(db.moderationAction.createMany).not.toHaveBeenCalled();
  });
});

describe("campus spots", () => {
  const spot = (over: object = {}) => ({ id: SPOT, name: "Library entrance", description: null, isActive: true, sortOrder: 0, createdAt: new Date(), updatedAt: new Date(), _count: { meetings: 7 }, ...over });

  it("adds a spot (audited); a duplicate name, ignoring case, is 409", async () => {
    db.campusSpot.findFirst.mockResolvedValueOnce(null);
    db.campusSpot.create.mockResolvedValue(spot({ _count: { meetings: 0 } }));
    await createSpot(ADMIN, { name: "Library entrance", description: null, sortOrder: 0 });
    expect(db.moderationAction.create.mock.calls[0]![0].data).toMatchObject({ action: "spot_add", targetType: "campus_spot" });

    db.campusSpot.findFirst.mockResolvedValueOnce(spot());
    await expect(createSpot(ADMIN, { name: "LIBRARY ENTRANCE", description: null, sortOrder: 0 })).rejects.toMatchObject({ code: "SPOT_EXISTS" });
  });

  it("hiding keeps the row (exchanges point to it)", async () => {
    db.campusSpot.findUnique.mockResolvedValue(spot());
    db.campusSpot.update.mockResolvedValue(spot({ isActive: false }));
    const row = await updateSpot(ADMIN, SPOT, { isActive: false });
    expect(row).toMatchObject({ isActive: false, meetingCount: 7 });
    expect(db.moderationAction.createMany.mock.calls[0]![0].data[0].action).toBe("spot_hide");
  });

  it("404 for an unknown id", async () => {
    await expect(updateSpot(ADMIN, "nope", { isActive: false })).rejects.toMatchObject({ statusCode: 404 });
  });
});

describe("listAudit", () => {
  it("newest first, with labels for the action, reason and target", async () => {
    db.moderationAction.findMany.mockResolvedValue([
      { id: "a2", action: "category_hide", reason: null, note: null, details: { isActive: [true, false] }, targetType: "category", targetId: CAT, createdAt: new Date("2026-11-12T10:00:00Z"), actor: { id: ADMIN.userId, displayName: "Admin" } },
      { id: "a1", action: "suspend_account", reason: "harassment", note: "Two reports, checked messages.", details: null, targetType: "user", targetId: SARA, createdAt: new Date("2026-11-11T10:00:00Z"), actor: { id: ADMIN.userId, displayName: "Admin" } },
    ]);
    db.moderationAction.count.mockResolvedValue(2);
    db.listing.findMany.mockResolvedValue([]);
    db.need.findMany.mockResolvedValue([]);
    db.profile.findMany.mockResolvedValue([{ id: SARA, displayName: "Sara Khan", email: "x@cuiatd.edu.pk" }]);
    db.exchangeRequest.findMany.mockResolvedValue([]);
    db.category.findMany.mockResolvedValue([{ id: CAT, name: "Databases" }]);
    db.campusSpot.findMany.mockResolvedValue([]);
    db.programme.findMany.mockResolvedValue([]);
    db.profilePhoto.findMany.mockResolvedValue([]);

    const page = await listAudit({ page: 1, limit: 20 });

    expect(db.moderationAction.findMany.mock.calls[0]![0].orderBy).toEqual([{ createdAt: "desc" }, { id: "desc" }]);
    expect(page.items.map((i) => [i.actionLabel, i.reasonLabel, i.target.label])).toEqual([
      ["Hid a category", null, "Databases"],
      ["Suspended the account", "Harassment or misuse of contact details", "Sara Khan"],
    ]);
  });
});

describe("programmes (admin-managed, never seeded)", () => {
  const PROG = "eeeeeeee-0000-4000-8000-000000000001";
  const programme = (over: object = {}) => ({
    id: PROG,
    code: "BCS",
    name: "BS Computer Science",
    isActive: true,
    sortOrder: 0,
    createdAt: new Date(),
    updatedAt: new Date(),
    _count: { profiles: 3 },
    ...over,
  });

  it("adds a programme and writes a programme_add audit row in the same transaction", async () => {
    db.programme.findFirst.mockResolvedValue(null);
    db.programme.create.mockResolvedValue(programme({ _count: { profiles: 0 } }));

    const result = await createProgramme(ADMIN, { code: "BCS", name: "BS Computer Science", sortOrder: 0 });

    expect(result).toEqual({ id: PROG, code: "BCS", name: "BS Computer Science", isActive: true, sortOrder: 0, profileCount: 0 });
    expect(db.moderationAction.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ action: "programme_add", targetType: "programme", targetId: PROG }),
    });
  });

  it("refuses a code or name that already exists (409 PROGRAMME_EXISTS)", async () => {
    db.programme.findFirst.mockResolvedValue({ id: PROG });

    await expect(createProgramme(ADMIN, { code: "BCS", name: "bs computer science", sortOrder: 0 })).rejects.toMatchObject({
      statusCode: 409,
      code: "PROGRAMME_EXISTS",
    });
    expect(db.programme.create).not.toHaveBeenCalled();
  });

  it("hiding writes programme_hide with before/after", async () => {
    db.programme.findUnique.mockResolvedValue(programme());
    db.programme.update.mockResolvedValue(programme({ isActive: false }));

    await updateProgramme(ADMIN, PROG, { isActive: false });

    expect(db.moderationAction.createMany).toHaveBeenCalledWith({
      data: [expect.objectContaining({ action: "programme_hide", details: { isActive: [true, false] } })],
    });
  });
});
