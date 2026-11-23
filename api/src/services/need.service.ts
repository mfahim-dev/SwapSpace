import { z } from "zod";
import type { Prisma } from "../generated/prisma/client.js";
import type { AuthUser } from "../lib/auth/tokenVerifier.js";
import type { SignedInUser } from "../lib/auth/types.js";
import type { BrowseListingsQuery } from "../schemas/listing.schema.js";
import type { CreateNeedInput, MyNeedsQuery, UpdateNeedInput } from "../schemas/need.schema.js";
import { toPage, type Page } from "../schemas/pagination.js";
import { AppError } from "../utils/AppError.js";
import { fieldError } from "../utils/validation.js";
import { canAppeal, hiddenNoticeFor, type HiddenNotice } from "./hiddenNotice.js";
import { needRuleIssues } from "./listingRules.js";
import { attachPhotos } from "./photo.service.js";
import { requireCompleteProfile, requireDatabase } from "./profile.service.js";
import { browseOrder, isRecordNotFound, isStaff, searchWordConditions } from "./serviceHelpers.js";

// Needs follow the same patterns as listings (see listing.service.ts): owner from the token,
// public view only, viewerCan, 404 for things you may not see, race-safe updates.

const needInclude = {
  owner: { select: { id: true, displayName: true } }, // public fields only
  category: { select: { id: true, slug: true, name: true } },
} satisfies Prisma.NeedInclude;

export type NeedRow = Prisma.NeedGetPayload<{ include: typeof needInclude }>;

export interface NeedView {
  id: string;
  title: string;
  description: string;
  category: { id: string; slug: string; name: string };
  desiredTypes: NeedRow["desiredTypes"];
  acceptableModes: NeedRow["acceptableModes"];
  availability: NeedRow["availability"];
  status: NeedRow["status"];
  closedAt: string | null;
  owner: { id: string; displayName: string | null; photoUrl?: string | null }; // photo: when the viewer may see it
  viewerCan: { edit: boolean; close: boolean; report: boolean; appeal: boolean };
  // Only on GET /needs/:id, for the owner and staff: why a moderator hid it (null if not hidden).
  moderation?: HiddenNotice | null;
  createdAt: string;
  updatedAt: string;
}

function toNeedView(row: NeedRow, viewer: AuthUser): NeedView {
  const ownerOpen = row.ownerId === viewer.userId && row.status === "open";
  const isOwn = row.ownerId === viewer.userId;
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    category: row.category,
    desiredTypes: row.desiredTypes,
    acceptableModes: row.acceptableModes,
    availability: row.availability,
    status: row.status,
    closedAt: row.closedAt?.toISOString() ?? null,
    owner: row.owner,
    // You can report anyone's need but your own (the server re-checks on submit).
    viewerCan: { edit: ownerOpen, close: ownerOpen, report: !isOwn, appeal: false },
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function needNotFound(): AppError {
  return new AppError(404, "NOT_FOUND", "Need not found");
}

function needClosed(): AppError {
  return new AppError(409, "NEED_CLOSED", "This need is closed and can't be changed");
}

async function requireActiveCategory(categoryId: string): Promise<void> {
  const category = await requireDatabase().category.findFirst({
    where: { id: categoryId, isActive: true },
    select: { id: true },
  });
  if (!category) throw fieldError("categoryId", "Choose one of the available categories");
}

// POST /needs
export async function createNeed(auth: AuthUser, input: CreateNeedInput): Promise<NeedView> {
  const db = requireDatabase();
  // Same rule as listings: a display name and a campus.
  await requireCompleteProfile(auth.userId, "posting a need");
  await requireActiveCategory(input.categoryId);

  const need = await db.need.create({
    // Every column by name; owner from the token; status and timestamps from the database.
    data: {
      ownerId: auth.userId,
      categoryId: input.categoryId,
      title: input.title,
      description: input.description,
      desiredTypes: input.desiredTypes,
      acceptableModes: input.acceptableModes,
      availability: input.availability,
    },
    include: needInclude,
  });
  return toNeedView(need, auth);
}

// Open needs: every signed-in student. Closed: only the owner and moderators/admins.
async function findVisibleNeed(id: string, viewer: SignedInUser): Promise<NeedRow> {
  if (!z.uuid().safeParse(id).success) throw needNotFound();
  const row = await requireDatabase().need.findUnique({ where: { id }, include: needInclude });
  if (!row) throw needNotFound();
  if (row.status !== "open" && row.ownerId !== viewer.userId && !isStaff(viewer)) throw needNotFound();
  return row;
}

// 404 (can't see) -> 403 (not yours) -> 409 (yours, but closed).
export async function findOwnOpenNeed(id: string, viewer: SignedInUser): Promise<NeedRow> {
  const row = await findVisibleNeed(id, viewer);
  if (row.ownerId !== viewer.userId) throw new AppError(403, "FORBIDDEN", "Only the owner can change this need");
  if (row.status !== "open") throw needClosed();
  return row;
}

// GET /needs/:id
export async function getNeed(viewer: SignedInUser, id: string): Promise<NeedView> {
  const row = await findVisibleNeed(id, viewer);
  const mayKnow = row.ownerId === viewer.userId || isStaff(viewer);
  const moderation = mayKnow ? await hiddenNoticeFor(row.hiddenByActionId) : null;
  const view = toNeedView(row, viewer);
  const appeal = row.ownerId === viewer.userId && canAppeal(moderation);
  await attachPhotos(viewer, [view.owner]);
  return { ...view, moderation, viewerCan: { ...view.viewerCan, appeal } };
}

// PATCH /needs/:id
export async function updateNeed(viewer: SignedInUser, id: string, input: UpdateNeedInput): Promise<NeedView> {
  const db = requireDatabase();
  const current = await findOwnOpenNeed(id, viewer);

  // The rule between types and modes, checked on the need as it WOULD be after the edit.
  const issues = needRuleIssues({
    desiredTypes: input.desiredTypes ?? current.desiredTypes,
    acceptableModes: input.acceptableModes ?? current.acceptableModes,
  });
  if (issues.length > 0) throw new AppError(400, "VALIDATION_ERROR", "Some fields are invalid", { issues });

  if (input.categoryId !== undefined && input.categoryId !== current.categoryId) {
    await requireActiveCategory(input.categoryId);
  }

  try {
    const updated = await db.need.update({
      where: { id: current.id, ownerId: viewer.userId, status: "open" }, // race-safe
      data: {
        categoryId: input.categoryId,
        title: input.title,
        description: input.description,
        desiredTypes: input.desiredTypes,
        acceptableModes: input.acceptableModes,
        availability: input.availability,
      },
      include: needInclude,
    });
    return toNeedView(updated, viewer);
  } catch (err) {
    if (isRecordNotFound(err)) throw needClosed();
    throw err;
  }
}

// POST /needs/:id/close: "found it" or "no longer needed". Kept, never deleted.
export async function closeNeed(viewer: SignedInUser, id: string): Promise<NeedView> {
  const db = requireDatabase();
  const current = await findOwnOpenNeed(id, viewer);
  try {
    const closed = await db.need.update({
      where: { id: current.id, ownerId: viewer.userId, status: "open" }, // two clicks: one wins
      data: { status: "closed", closedAt: new Date() },
      include: needInclude,
    });
    return toNeedView(closed, viewer);
  } catch (err) {
    if (isRecordNotFound(err)) throw needClosed();
    throw err;
  }
}

async function pageOfNeeds(
  viewer: SignedInUser,
  where: Prisma.NeedWhereInput,
  orderBy: Prisma.NeedOrderByWithRelationInput[],
  page: number,
  limit: number,
): Promise<Page<NeedView>> {
  const db = requireDatabase();
  const [rows, total] = await db.$transaction([
    db.need.findMany({ where, orderBy, skip: (page - 1) * limit, take: limit, include: needInclude }),
    db.need.count({ where }),
  ]);
  const views = rows.map((row) => toNeedView(row, viewer));
  await attachPhotos(
    viewer,
    views.map((v) => v.owner),
  );
  return toPage(views, total, page, limit);
}

// GET /me/needs
export async function listMyNeeds(viewer: SignedInUser, query: MyNeedsQuery): Promise<Page<NeedView>> {
  const where = { ownerId: viewer.userId, ...(query.status ? { status: query.status } : {}) };
  return pageOfNeeds(viewer, where, [{ createdAt: "desc" }, { id: "desc" }], query.page, query.limit);
}

// GET /needs: same filters as browsing listings. `type` matches needs that want ANY of the
// given types; `mode` needs that accept ANY of the given modes.
export async function browseNeeds(viewer: SignedInUser, query: BrowseListingsQuery): Promise<Page<NeedView>> {
  let categoryId: string | undefined;
  if (query.category) {
    const category = await requireDatabase().category.findFirst({
      where: { slug: query.category, isActive: true },
      select: { id: true },
    });
    if (!category) throw fieldError("category", "Unknown category");
    categoryId = category.id;
  }

  const where: Prisma.NeedWhereInput = {
    status: "open",
    owner: { accountStatus: "active", deletionDueAt: null }, // suspended or leaving students' needs disappear at once
    ...(categoryId ? { categoryId } : {}),
    ...(query.type ? { desiredTypes: { hasSome: query.type } } : {}),
    ...(query.mode ? { acceptableModes: { hasSome: query.mode } } : {}),
    ...(query.availability ? { availability: { hasSome: query.availability } } : {}),
    AND: searchWordConditions(query.q),
  };
  return pageOfNeeds(viewer, where, browseOrder(query.sort), query.page, query.limit);
}
