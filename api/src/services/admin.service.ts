import { z } from "zod";
import type { CampusSpot, Category, Prisma, Programme } from "../generated/prisma/client.js";
import type { SignedInUser } from "../lib/auth/types.js";
import type {
  AdminUsersQuery,
  AuditQuery,
  CreateCategoryInput,
  CreateProgrammeInput,
  CreateSpotInput,
  UpdateCategoryInput,
  UpdateProgrammeInput,
  UpdateSpotInput,
  UpdateUserInput,
} from "../schemas/admin.schema.js";
import { toPage, type Page } from "../schemas/pagination.js";
import { AppError } from "../utils/AppError.js";
import { changeAccountById, transferSuperAdmin } from "./account.service.js";
import { MODERATION_ACTION_LABELS, reasonLabelFor, type ModerationActionCode } from "./moderationRules.js";
import { requireDatabase } from "./profile.service.js";
import { escapeLike, isRecordNotFound, isUniqueViolation } from "./serviceHelpers.js";

// Admin-only management (M6e, docs/moderation.md §1, §6): accounts, categories, campus spots
// and the whole audit log. Every change writes a moderation_actions row in the same
// transaction. The routes are behind requireRole("admin"); the rules that need the data
// (no self-changes, last admin) are checked here.

// ---------------------------------------------------------------------------------------
// Accounts
// ---------------------------------------------------------------------------------------

export interface AdminUserRow {
  id: string;
  email: string; // admins need it: students write to the support address from it
  displayName: string | null;
  role: string;
  isSuperAdmin: boolean;
  accountStatus: string;
  campus: string | null;
  createdAt: string;
  // What the viewer may do to this account right now. Never to their own account or to the
  // super admin; only the super admin touches other admins (or makes new ones).
  viewerCan: { changeRole: boolean; makeAdmin: boolean; suspend: boolean; reinstate: boolean; makeSuperAdmin: boolean };
}

const userSelect = {
  id: true,
  email: true,
  displayName: true,
  role: true,
  isSuperAdmin: true,
  accountStatus: true,
  createdAt: true,
  campus: { select: { name: true } },
} satisfies Prisma.ProfileSelect;

type UserRow = Prisma.ProfileGetPayload<{ select: typeof userSelect }>;

// Mirrors the rules in account.service.ts (which enforces them); this only says what to show.
function toUserRow(row: UserRow, viewer: SignedInUser, viewerIsSuperAdmin: boolean): AdminUserRow {
  const other = row.id !== viewer.userId;
  const allowed = other && !row.isSuperAdmin && (viewerIsSuperAdmin || row.role !== "admin");
  const activeAdmin = row.role === "admin" && row.accountStatus === "active";
  return {
    id: row.id,
    email: row.email,
    displayName: row.displayName,
    role: row.role,
    isSuperAdmin: row.isSuperAdmin,
    accountStatus: row.accountStatus,
    campus: row.campus?.name ?? null,
    createdAt: row.createdAt.toISOString(),
    viewerCan: {
      changeRole: allowed,
      makeAdmin: allowed && viewerIsSuperAdmin && row.role !== "admin",
      suspend: allowed && row.accountStatus === "active",
      reinstate: allowed && row.accountStatus === "suspended",
      makeSuperAdmin: viewerIsSuperAdmin && other && activeAdmin && !row.isSuperAdmin,
    },
  };
}

async function isSuperAdmin(userId: string): Promise<boolean> {
  const me = await requireDatabase().profile.findUnique({ where: { id: userId }, select: { isSuperAdmin: true } });
  return me?.isSuperAdmin ?? false;
}

// GET /admin/users: search by email (incl. registration number) or display name.
export async function listUsers(viewer: SignedInUser, query: AdminUsersQuery): Promise<Page<AdminUserRow>> {
  const db = requireDatabase();
  const pattern = query.q ? escapeLike(query.q) : undefined;
  const where: Prisma.ProfileWhereInput = {
    ...(query.role ? { role: query.role } : {}),
    ...(query.status ? { accountStatus: query.status } : {}),
    ...(pattern
      ? {
          OR: [
            { email: { contains: pattern, mode: "insensitive" } },
            { displayName: { contains: pattern, mode: "insensitive" } },
          ],
        }
      : {}),
  };
  const [rows, total, viewerIsSuperAdmin] = await Promise.all([
    db.profile.findMany({
      where,
      // The super admin, then staff, then everyone by name: the people an admin looks for most.
      orderBy: [{ isSuperAdmin: "desc" }, { role: "desc" }, { displayName: { sort: "asc", nulls: "last" } }, { email: "asc" }],
      skip: (query.page - 1) * query.limit,
      take: query.limit,
      select: userSelect,
    }),
    db.profile.count({ where }),
    isSuperAdmin(viewer.userId),
  ]);
  return toPage(
    rows.map((row) => toUserRow(row, viewer, viewerIsSuperAdmin)),
    total,
    query.page,
    query.limit,
  );
}

// PATCH /admin/users/:id: one change (role OR status) with a reason and a note.
export async function updateUser(viewer: SignedInUser, id: string, input: UpdateUserInput): Promise<AdminUserRow> {
  if (!z.uuid().safeParse(id).success) throw new AppError(404, "NOT_FOUND", "Account not found");
  // Nobody changes their own role or status: an admin can't lock themselves out (or in).
  if (id === viewer.userId) {
    throw new AppError(403, "OWN_ACCOUNT", "You can't change your own role or account status. Ask another admin.");
  }
  try {
    await changeAccountById(
      id,
      { role: input.role, accountStatus: input.accountStatus },
      { actorId: viewer.userId, reason: input.reason, note: input.note },
    );
  } catch (err) {
    if (err instanceof AppError && err.code === "PROFILE_NOT_FOUND") throw new AppError(404, "NOT_FOUND", "Account not found");
    throw err;
  }
  const [row, viewerIsSuperAdmin] = await Promise.all([
    requireDatabase().profile.findUniqueOrThrow({ where: { id }, select: userSelect }),
    isSuperAdmin(viewer.userId),
  ]);
  return toUserRow(row, viewer, viewerIsSuperAdmin);
}

// POST /admin/super-admin/transfer: the super admin hands the role to another active admin.
// Returns the new super admin's row (as the former super admin now sees it).
export async function handOverSuperAdmin(
  viewer: SignedInUser,
  input: { userId: string; reason: string; note: string },
): Promise<AdminUserRow> {
  await transferSuperAdmin(viewer.userId, input.userId, { reason: input.reason, note: input.note });
  const row = await requireDatabase().profile.findUniqueOrThrow({ where: { id: input.userId }, select: userSelect });
  return toUserRow(row, viewer, false);
}

// ---------------------------------------------------------------------------------------
// Categories and campus spots: reference data, hidden with isActive, never deleted
// ---------------------------------------------------------------------------------------

export interface AdminCategory {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  isActive: boolean;
  sortOrder: number;
  listingCount: number; // how many posts use it (why it can only be hidden, never deleted)
  needCount: number;
}

function toAdminCategory(row: Category & { _count: { listings: number; needs: number } }): AdminCategory {
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    description: row.description,
    isActive: row.isActive,
    sortOrder: row.sortOrder,
    listingCount: row._count.listings,
    needCount: row._count.needs,
  };
}

const categoryCounts = { _count: { select: { listings: true, needs: true } } } as const;

export async function listAllCategories(): Promise<{ items: AdminCategory[] }> {
  const rows = await requireDatabase().category.findMany({
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    include: categoryCounts,
  });
  return { items: rows.map(toAdminCategory) };
}

function categoryExists(): AppError {
  return new AppError(409, "CATEGORY_EXISTS", "A category with this name or slug already exists");
}

export async function createCategory(viewer: SignedInUser, input: CreateCategoryInput): Promise<AdminCategory> {
  const db = requireDatabase();
  // Case-insensitive, so "databases" can't be added next to "Databases".
  const clash = await db.category.findFirst({
    where: { OR: [{ slug: input.slug }, { name: { equals: input.name, mode: "insensitive" } }] },
    select: { id: true },
  });
  if (clash) throw categoryExists();
  try {
    return await db.$transaction(async (tx) => {
      const row = await tx.category.create({
        data: { slug: input.slug, name: input.name, description: input.description, sortOrder: input.sortOrder },
        include: categoryCounts,
      });
      await tx.moderationAction.create({
        data: {
          actorId: viewer.userId,
          action: "category_add",
          targetType: "category",
          targetId: row.id,
          note: input.note ?? null,
          details: { slug: row.slug, name: row.name },
        },
      });
      return toAdminCategory(row);
    });
  } catch (err) {
    if (isUniqueViolation(err)) throw categoryExists(); // added at the same moment
    throw err;
  }
}

// The fields that changed, as { field: [before, after] } for the audit row.
function diff<T extends object>(before: T, changes: Partial<T>): Record<string, [unknown, unknown]> {
  const out: Record<string, [unknown, unknown]> = {};
  for (const [key, value] of Object.entries(changes)) {
    const old = (before as Record<string, unknown>)[key];
    if (value !== undefined && value !== old) out[key] = [old, value];
  }
  return out;
}

export async function updateCategory(viewer: SignedInUser, id: string, input: UpdateCategoryInput): Promise<AdminCategory> {
  const db = requireDatabase();
  if (!z.uuid().safeParse(id).success) throw new AppError(404, "NOT_FOUND", "Category not found");
  const current = await db.category.findUnique({ where: { id } });
  if (!current) throw new AppError(404, "NOT_FOUND", "Category not found");
  if (input.name !== undefined && input.name.toLowerCase() !== current.name.toLowerCase()) {
    const clash = await db.category.findFirst({
      where: { id: { not: id }, name: { equals: input.name, mode: "insensitive" } },
      select: { id: true },
    });
    if (clash) throw categoryExists();
  }

  const { isActive, note, ...fields } = input;
  const edits = diff(current, fields);
  try {
    return await db.$transaction(async (tx) => {
      const row = await tx.category.update({ where: { id }, data: { ...fields, isActive }, include: categoryCounts });
      const audit = (action: ModerationActionCode, details: Prisma.InputJsonValue) => ({
        actorId: viewer.userId,
        action,
        targetType: "category",
        targetId: id,
        note: note ?? null,
        details,
      });
      const rows = [];
      if (Object.keys(edits).length > 0) rows.push(audit("category_edit", edits as Prisma.InputJsonValue));
      if (isActive !== undefined && isActive !== current.isActive) {
        rows.push(audit(isActive ? "category_show" : "category_hide", { isActive: [current.isActive, isActive] }));
      }
      if (rows.length > 0) await tx.moderationAction.createMany({ data: rows });
      return toAdminCategory(row);
    });
  } catch (err) {
    if (isUniqueViolation(err)) throw categoryExists();
    throw err;
  }
}

export interface AdminSpot {
  id: string;
  name: string;
  description: string | null;
  isActive: boolean;
  sortOrder: number;
  meetingCount: number; // how many exchanges planned a meeting there
}

function toAdminSpot(row: CampusSpot & { _count: { meetings: number } }): AdminSpot {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    isActive: row.isActive,
    sortOrder: row.sortOrder,
    meetingCount: row._count.meetings,
  };
}

const spotCounts = { _count: { select: { meetings: true } } } as const;

export async function listAllSpotsForAdmin(): Promise<{ items: AdminSpot[] }> {
  const rows = await requireDatabase().campusSpot.findMany({
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    include: spotCounts,
  });
  return { items: rows.map(toAdminSpot) };
}

function spotExists(name: string): AppError {
  return new AppError(409, "SPOT_EXISTS", `A spot called "${name}" already exists`);
}

export async function createSpot(viewer: SignedInUser, input: CreateSpotInput): Promise<AdminSpot> {
  const db = requireDatabase();
  // Same rule as the `npm run spots` command: names are unique, ignoring case.
  const clash = await db.campusSpot.findFirst({ where: { name: { equals: input.name, mode: "insensitive" } } });
  if (clash) throw spotExists(clash.name);
  try {
    return await db.$transaction(async (tx) => {
      const row = await tx.campusSpot.create({
        data: { name: input.name, description: input.description, sortOrder: input.sortOrder },
        include: spotCounts,
      });
      await tx.moderationAction.create({
        data: {
          actorId: viewer.userId,
          action: "spot_add",
          targetType: "campus_spot",
          targetId: row.id,
          note: input.note ?? null,
          details: { name: row.name },
        },
      });
      return toAdminSpot(row);
    });
  } catch (err) {
    if (isUniqueViolation(err)) throw spotExists(input.name);
    throw err;
  }
}

export async function updateSpot(viewer: SignedInUser, id: string, input: UpdateSpotInput): Promise<AdminSpot> {
  const db = requireDatabase();
  if (!z.uuid().safeParse(id).success) throw new AppError(404, "NOT_FOUND", "Campus spot not found");
  const current = await db.campusSpot.findUnique({ where: { id } });
  if (!current) throw new AppError(404, "NOT_FOUND", "Campus spot not found");
  if (input.name !== undefined && input.name.toLowerCase() !== current.name.toLowerCase()) {
    const clash = await db.campusSpot.findFirst({
      where: { id: { not: id }, name: { equals: input.name, mode: "insensitive" } },
    });
    if (clash) throw spotExists(clash.name);
  }

  const { isActive, note, ...fields } = input;
  const edits = diff(current, fields);
  try {
    return await db.$transaction(async (tx) => {
      const row = await tx.campusSpot.update({ where: { id }, data: { ...fields, isActive }, include: spotCounts });
      const audit = (action: ModerationActionCode, details: Prisma.InputJsonValue) => ({
        actorId: viewer.userId,
        action,
        targetType: "campus_spot",
        targetId: id,
        note: note ?? null,
        details,
      });
      const rows = [];
      if (Object.keys(edits).length > 0) rows.push(audit("spot_edit", edits as Prisma.InputJsonValue));
      if (isActive !== undefined && isActive !== current.isActive) {
        rows.push(audit(isActive ? "spot_show" : "spot_hide", { isActive: [current.isActive, isActive] }));
      }
      if (rows.length > 0) await tx.moderationAction.createMany({ data: rows });
      return toAdminSpot(row);
    });
  } catch (err) {
    if (isRecordNotFound(err)) throw new AppError(404, "NOT_FOUND", "Campus spot not found");
    if (isUniqueViolation(err)) throw spotExists(input.name ?? current.name);
    throw err;
  }
}

export interface AdminProgramme {
  id: string;
  code: string;
  name: string;
  isActive: boolean;
  sortOrder: number;
  profileCount: number; // how many students chose it (why it can only be hidden)
}

function toAdminProgramme(row: Programme & { _count: { profiles: number } }): AdminProgramme {
  return {
    id: row.id,
    code: row.code,
    name: row.name,
    isActive: row.isActive,
    sortOrder: row.sortOrder,
    profileCount: row._count.profiles,
  };
}

const programmeCounts = { _count: { select: { profiles: true } } } as const;

export async function listAllProgrammes(): Promise<{ items: AdminProgramme[] }> {
  const rows = await requireDatabase().programme.findMany({
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    include: programmeCounts,
  });
  return { items: rows.map(toAdminProgramme) };
}

function programmeExists(): AppError {
  return new AppError(409, "PROGRAMME_EXISTS", "A programme with this code or name already exists");
}

export async function createProgramme(viewer: SignedInUser, input: CreateProgrammeInput): Promise<AdminProgramme> {
  const db = requireDatabase();
  const clash = await db.programme.findFirst({
    where: { OR: [{ code: input.code }, { name: { equals: input.name, mode: "insensitive" } }] },
    select: { id: true },
  });
  if (clash) throw programmeExists();
  try {
    return await db.$transaction(async (tx) => {
      const row = await tx.programme.create({
        data: { code: input.code, name: input.name, sortOrder: input.sortOrder },
        include: programmeCounts,
      });
      await tx.moderationAction.create({
        data: {
          actorId: viewer.userId,
          action: "programme_add",
          targetType: "programme",
          targetId: row.id,
          note: input.note ?? null,
          details: { code: row.code, name: row.name },
        },
      });
      return toAdminProgramme(row);
    });
  } catch (err) {
    if (isUniqueViolation(err)) throw programmeExists();
    throw err;
  }
}

export async function updateProgramme(
  viewer: SignedInUser,
  id: string,
  input: UpdateProgrammeInput,
): Promise<AdminProgramme> {
  const db = requireDatabase();
  if (!z.uuid().safeParse(id).success) throw new AppError(404, "NOT_FOUND", "Programme not found");
  const current = await db.programme.findUnique({ where: { id } });
  if (!current) throw new AppError(404, "NOT_FOUND", "Programme not found");
  if (input.name !== undefined && input.name.toLowerCase() !== current.name.toLowerCase()) {
    const clash = await db.programme.findFirst({
      where: { id: { not: id }, name: { equals: input.name, mode: "insensitive" } },
      select: { id: true },
    });
    if (clash) throw programmeExists();
  }

  const { isActive, note, ...fields } = input;
  const edits = diff(current, fields);
  try {
    return await db.$transaction(async (tx) => {
      const row = await tx.programme.update({ where: { id }, data: { ...fields, isActive }, include: programmeCounts });
      const audit = (action: ModerationActionCode, details: Prisma.InputJsonValue) => ({
        actorId: viewer.userId,
        action,
        targetType: "programme",
        targetId: id,
        note: note ?? null,
        details,
      });
      const rows = [];
      if (Object.keys(edits).length > 0) rows.push(audit("programme_edit", edits as Prisma.InputJsonValue));
      if (isActive !== undefined && isActive !== current.isActive) {
        rows.push(audit(isActive ? "programme_show" : "programme_hide", { isActive: [current.isActive, isActive] }));
      }
      if (rows.length > 0) await tx.moderationAction.createMany({ data: rows });
      return toAdminProgramme(row);
    });
  } catch (err) {
    if (isRecordNotFound(err)) throw new AppError(404, "NOT_FOUND", "Programme not found");
    if (isUniqueViolation(err)) throw programmeExists();
    throw err;
  }
}

// ---------------------------------------------------------------------------------------
// GET /admin/audit: the whole log, newest first, with a readable name for each target
// ---------------------------------------------------------------------------------------

export interface AuditItem {
  id: string;
  action: string;
  actionLabel: string;
  reason: string | null;
  reasonLabel: string | null;
  note: string | null;
  details: unknown;
  actor: { id: string; displayName: string | null };
  target: { type: string; id: string; label: string | null }; // label null if it can't be found
  createdAt: string;
}

async function targetLabels(items: { targetType: string; targetId: string }[]): Promise<Map<string, string>> {
  const db = requireDatabase();
  const ids = (type: string) => [...new Set(items.filter((i) => i.targetType === type).map((i) => i.targetId))];
  const [listings, needs, people, exchanges, categories, spots, programmes, photos] = await Promise.all([
    db.listing.findMany({ where: { id: { in: ids("listing") } }, select: { id: true, title: true } }),
    db.need.findMany({ where: { id: { in: ids("need") } }, select: { id: true, title: true } }),
    db.profile.findMany({ where: { id: { in: ids("user") } }, select: { id: true, displayName: true, email: true } }),
    db.exchangeRequest.findMany({ where: { id: { in: ids("exchange") } }, select: { id: true, listing: { select: { title: true } } } }),
    db.category.findMany({ where: { id: { in: ids("category") } }, select: { id: true, name: true } }),
    db.campusSpot.findMany({ where: { id: { in: ids("campus_spot") } }, select: { id: true, name: true } }),
    db.programme.findMany({ where: { id: { in: ids("programme") } }, select: { id: true, code: true, name: true } }),
    db.profilePhoto.findMany({
      where: { id: { in: ids("profile_photo") } },
      select: { id: true, user: { select: { displayName: true, email: true } } },
    }),
  ]);
  const map = new Map<string, string>();
  for (const r of listings) map.set(`listing:${r.id}`, r.title);
  for (const r of needs) map.set(`need:${r.id}`, r.title);
  for (const r of people) map.set(`user:${r.id}`, r.displayName ?? r.email);
  for (const r of exchanges) map.set(`exchange:${r.id}`, `Exchange for “${r.listing.title}”`);
  for (const r of categories) map.set(`category:${r.id}`, r.name);
  for (const r of spots) map.set(`campus_spot:${r.id}`, r.name);
  for (const r of programmes) map.set(`programme:${r.id}`, `${r.name} (${r.code})`);
  for (const r of photos) map.set(`profile_photo:${r.id}`, `Photo of ${r.user.displayName ?? r.user.email}`);
  return map;
}

export async function listAudit(query: AuditQuery): Promise<Page<AuditItem>> {
  const db = requireDatabase();
  const where: Prisma.ModerationActionWhereInput = query.action ? { action: query.action } : {};
  const [rows, total] = await db.$transaction([
    db.moderationAction.findMany({
      where,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      skip: (query.page - 1) * query.limit,
      take: query.limit,
      include: { actor: { select: { id: true, displayName: true } } },
    }),
    db.moderationAction.count({ where }),
  ]);
  const labels = await targetLabels(rows);
  return toPage(
    rows.map((row) => ({
      id: row.id,
      action: row.action,
      actionLabel: MODERATION_ACTION_LABELS[row.action as ModerationActionCode] ?? row.action,
      reason: row.reason,
      reasonLabel: reasonLabelFor(row.action, row.reason),
      note: row.note,
      details: row.details,
      actor: row.actor,
      target: { type: row.targetType, id: row.targetId, label: labels.get(`${row.targetType}:${row.targetId}`) ?? null },
      createdAt: row.createdAt.toISOString(),
    })),
    total,
    query.page,
    query.limit,
  );
}
