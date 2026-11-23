import { randomUUID } from "node:crypto";
import { z } from "zod";
import type { ProfilePhoto } from "../generated/prisma/client.js";
import type { AuthUser } from "../lib/auth/tokenVerifier.js";
import type { SignedInUser } from "../lib/auth/types.js";
import { photoStorage, requirePhotoStorage } from "../lib/storage.js";
import { toPage, type Page } from "../schemas/pagination.js";
import type { AdminPhotosQuery, PhotoDecisionInput, UploadPhotoQuery } from "../schemas/photo.schema.js";
import { AppError } from "../utils/AppError.js";
import { partnerIdsAmong } from "./people.service.js";
import { normalisePhoto } from "./photoImage.js";
import { PHOTO_LIMITS, PHOTO_STATUS_LABELS, photoPath, photoReasonLabel, photoReviewRequired } from "./photoRules.js";
import { requireDatabase } from "./profile.service.js";
import { canSee, relationOf, type VisibilityCode } from "./profileRules.js";
import { isRecordNotFound, isStaff } from "./serviceHelpers.js";

// Profile photos (docs/profile-photo.md §1): upload -> pending (only the owner sees it) ->
// a moderator approves or rejects -> the approved photo replaces the initials for the people
// the owner chose. Files are deleted from storage AFTER the database change commits, so a
// failed transaction never leaves a row pointing to a missing file.

export async function removeFiles(paths: (string | null | undefined)[]) {
  const list = paths.filter((p): p is string => Boolean(p));
  if (list.length === 0) return;
  try {
    await photoStorage()?.remove(list);
  } catch (err) {
    // The database is already right; a leftover file is only wasted space. Log, don't fail.
    console.error("Couldn't delete photo files", list, err);
  }
}

async function signOne(path: string | null): Promise<string | null> {
  if (!path) return null;
  const storage = photoStorage();
  if (!storage) return null;
  return (await storage.signedUrls([path], PHOTO_LIMITS.signedUrlSeconds)).get(path) ?? null;
}

// ---------------------------------------------------------------------------------------
// The owner: GET /me's photo, POST /me/photo, DELETE /me/photo
// ---------------------------------------------------------------------------------------

export interface MyPhoto {
  url: string | null; // the approved photo (what others may see)
  visibility: Exclude<VisibilityCode, "only_me">;
  pending: { url: string | null; submittedAt: string } | null; // only you see it
  // The last "no" (shown until the next upload): "Not approved: Your face isn't clearly visible".
  decision: { status: "rejected" | "removed"; statusLabel: string; reasonLabel: string | null; at: string } | null;
  configured: boolean; // false = uploads aren't set up on this server (the page says so)
}

export async function getMyPhoto(userId: string, knownVisibility?: VisibilityCode): Promise<MyPhoto> {
  const db = requireDatabase();
  // Without storage there can't be any photo files: skip the queries.
  if (!photoStorage()) {
    return { url: null, visibility: knownVisibility === "everyone" ? "everyone" : "partners", pending: null, decision: null, configured: false };
  }
  const [profile, rows] = await Promise.all([
    knownVisibility
      ? Promise.resolve({ photoVisibility: knownVisibility })
      : db.profile.findUnique({ where: { id: userId }, select: { photoVisibility: true } }),
    db.profilePhoto.findMany({ where: { userId }, orderBy: { createdAt: "desc" } }),
  ]);
  const approved = rows.find((r) => r.status === "approved") ?? null;
  const pending = rows.find((r) => r.status === "pending") ?? null;
  const lastNo = rows.find((r) => r.status === "rejected" || r.status === "removed") ?? null;
  // A "no" older than the live photo is history, not news.
  const showDecision = lastNo && !pending && (!approved || lastNo.createdAt > approved.createdAt);
  const [url, pendingUrl] = await Promise.all([signOne(approved?.storagePath ?? null), signOne(pending?.storagePath ?? null)]);
  return {
    url,
    visibility: (profile?.photoVisibility === "everyone" ? "everyone" : "partners"),
    pending: pending ? { url: pendingUrl, submittedAt: pending.createdAt.toISOString() } : null,
    decision:
      showDecision && lastNo
        ? {
            status: lastNo.status as "rejected" | "removed",
            statusLabel: PHOTO_STATUS_LABELS[lastNo.status],
            reasonLabel: photoReasonLabel(lastNo.reason),
            at: (lastNo.decidedAt ?? lastNo.createdAt).toISOString(),
          }
        : null,
    configured: photoStorage() !== null,
  };
}

// POST /me/photo. Two ways, chosen by the server (PHOTO_REVIEW, docs/profile-photo.md §5):
// - review OFF (the pilot, user decision 2026-11-13): the photo is live at once and replaces
//   the old one; moderators can still remove it later (e.g. after a report).
// - review ON: it waits for a moderator; the old approved photo stays visible until then, and
//   a newer upload replaces one still waiting.
export async function uploadMyPhoto(auth: AuthUser, body: Buffer, query: UploadPhotoQuery): Promise<MyPhoto> {
  const review = photoReviewRequired();
  const storage = requirePhotoStorage();
  const db = requireDatabase();
  const image = await normalisePhoto(body);
  const id = randomUUID();
  const path = photoPath(auth.userId, id);
  await storage.upload(path, image, "image/webp");

  let replaced: (string | null)[] = [];
  try {
    replaced = await db.$transaction(async (tx) => {
      // What it replaces: a photo still waiting, old "no" notices (the audit log keeps the
      // history) and, when photos go live at once, the current live photo too.
      const old = await tx.profilePhoto.findMany({
        where: {
          userId: auth.userId,
          status: { in: review ? ["pending", "rejected", "removed"] : ["pending", "approved", "rejected", "removed"] },
        },
        select: { id: true, storagePath: true },
      });
      if (old.length > 0) await tx.profilePhoto.deleteMany({ where: { id: { in: old.map((o) => o.id) } } });
      await tx.profilePhoto.create({
        data: review
          ? { id, userId: auth.userId, storagePath: path }
          : // Live at once: "approved" with no staff decision behind it (decided_by stays null).
            { id, userId: auth.userId, storagePath: path, status: "approved", decidedAt: new Date() },
      });
      await tx.profile.update({ where: { id: auth.userId }, data: { photoVisibility: query.visibility } });
      return old.map((o) => o.storagePath);
    });
  } catch (err) {
    await removeFiles([path]); // nothing points to it
    throw err;
  }
  await removeFiles(replaced);
  return getMyPhoto(auth.userId);
}

// DELETE /me/photo: removes the live AND the waiting photo at once (files too).
export async function deleteMyPhoto(auth: AuthUser): Promise<MyPhoto> {
  const db = requireDatabase();
  const rows = await db.profilePhoto.findMany({ where: { userId: auth.userId }, select: { id: true, storagePath: true } });
  if (rows.length > 0) await db.profilePhoto.deleteMany({ where: { id: { in: rows.map((r) => r.id) } } });
  await removeFiles(rows.map((r) => r.storagePath));
  return getMyPhoto(auth.userId);
}

// ---------------------------------------------------------------------------------------
// Everyone else: which photos may this viewer see?
// ---------------------------------------------------------------------------------------

// userId -> signed URL of their APPROVED photo, for the people this viewer may see it for:
// "everyone" photos for any signed-in student; "partners" photos for exchange partners and
// staff; your own always. One query for photos, one for partners, one storage call.
export async function photoUrlsFor(viewer: SignedInUser, userIds: readonly string[]): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  const ids = [...new Set(userIds)];
  const storage = photoStorage();
  if (ids.length === 0 || !storage) return out;

  const rows = await requireDatabase().profilePhoto.findMany({
    where: { userId: { in: ids }, status: "approved" },
    select: { userId: true, storagePath: true, user: { select: { photoVisibility: true } } },
  });
  if (rows.length === 0) return out;
  const needPartners = rows.some((r) => r.user.photoVisibility !== "everyone" && r.userId !== viewer.userId);
  const partners = needPartners && !isStaff(viewer) ? await partnerIdsAmong(viewer.userId, rows.map((r) => r.userId)) : new Set<string>();

  const visible = rows.filter((r) =>
    canSee(
      r.user.photoVisibility,
      relationOf({ isSelf: r.userId === viewer.userId, isPartner: partners.has(r.userId), isStaff: isStaff(viewer) }),
    ),
  );
  const paths = visible.map((r) => r.storagePath).filter((p): p is string => Boolean(p));
  try {
    const signed = await storage.signedUrls(paths, PHOTO_LIMITS.signedUrlSeconds);
    for (const r of visible) {
      const url = r.storagePath ? signed.get(r.storagePath) : undefined;
      if (url) out.set(r.userId, url);
    }
  } catch (err) {
    // Photos are decoration: if storage is down, pages still load with initials.
    console.error("Couldn't sign photo links", err);
  }
  return out;
}

// Fills `photoUrl` on every person object in a response ({ id, ... }), in place.
export async function attachPhotos<T extends { id: string; photoUrl?: string | null }>(
  viewer: SignedInUser,
  people: T[],
): Promise<void> {
  const urls = await photoUrlsFor(
    viewer,
    people.map((p) => p.id),
  );
  for (const person of people) person.photoUrl = urls.get(person.id) ?? null;
}

// ---------------------------------------------------------------------------------------
// Staff: GET /admin/photos, POST /admin/photos/:id/approve | reject | remove
// ---------------------------------------------------------------------------------------

export interface AdminPhotoRow {
  id: string;
  status: ProfilePhoto["status"];
  statusLabel: string;
  url: string | null;
  person: { id: string; displayName: string | null; email: string };
  visibility: string;
  submittedAt: string;
  decidedAt: string | null;
  reasonLabel: string | null;
  // Nobody decides about their own photo.
  viewerCan: { approve: boolean; reject: boolean; remove: boolean };
  blockedBecause: string | null;
}

const rowInclude = { user: { select: { id: true, displayName: true, email: true, photoVisibility: true } } } as const;

async function toRows(
  viewer: SignedInUser,
  rows: (ProfilePhoto & { user: { id: string; displayName: string | null; email: string; photoVisibility: string } })[],
): Promise<AdminPhotoRow[]> {
  const storage = photoStorage();
  const paths = rows.map((r) => r.storagePath).filter((p): p is string => Boolean(p));
  const signed = storage && paths.length > 0 ? await storage.signedUrls(paths, PHOTO_LIMITS.signedUrlSeconds) : new Map();
  return rows.map((r) => {
    const own = r.userId === viewer.userId;
    return {
      id: r.id,
      status: r.status,
      statusLabel: PHOTO_STATUS_LABELS[r.status],
      url: r.storagePath ? (signed.get(r.storagePath) ?? null) : null,
      // Staff see the email so they can tell students apart (same as /admin/users).
      person: { id: r.user.id, displayName: r.user.displayName, email: r.user.email },
      visibility: r.user.photoVisibility,
      submittedAt: r.createdAt.toISOString(),
      decidedAt: r.decidedAt?.toISOString() ?? null,
      reasonLabel: photoReasonLabel(r.reason),
      viewerCan: { approve: !own && r.status === "pending", reject: !own && r.status === "pending", remove: !own && r.status === "approved" },
      blockedBecause: own ? "This is your own photo, so another staff member decides." : null,
    };
  });
}

export async function listPhotosForReview(viewer: SignedInUser, query: AdminPhotosQuery): Promise<Page<AdminPhotoRow>> {
  const db = requireDatabase();
  const where = { status: query.status, ...(query.userId ? { userId: query.userId } : {}) };
  const [rows, total] = await db.$transaction([
    db.profilePhoto.findMany({
      where,
      // Waiting: oldest first (fair queue). Approved: newest first.
      orderBy: [{ createdAt: query.status === "pending" ? "asc" : "desc" }, { id: "asc" }],
      skip: (query.page - 1) * query.limit,
      take: query.limit,
      include: rowInclude,
    }),
    db.profilePhoto.count({ where }),
  ]);
  return toPage(await toRows(viewer, rows), total, query.page, query.limit);
}

function photoNotFound(): AppError {
  return new AppError(404, "NOT_FOUND", "Photo not found");
}

function alreadyDecided(): AppError {
  return new AppError(409, "PHOTO_DECIDED", "This photo was already handled (or replaced). Reload to see the latest.");
}

async function loadForDecision(viewer: SignedInUser, id: string) {
  if (!z.uuid().safeParse(id).success) throw photoNotFound();
  const row = await requireDatabase().profilePhoto.findUnique({ where: { id }, include: rowInclude });
  if (!row) throw photoNotFound();
  if (row.userId === viewer.userId) {
    throw new AppError(403, "OWN_CASE", "This is your own photo, so another staff member has to decide");
  }
  return row;
}

async function oneRow(viewer: SignedInUser, id: string): Promise<AdminPhotoRow> {
  const row = await requireDatabase().profilePhoto.findUniqueOrThrow({ where: { id }, include: rowInclude });
  return (await toRows(viewer, [row]))[0]!;
}

export type PhotoDecision = "approve" | "reject" | "remove";

export async function decidePhoto(
  viewer: SignedInUser,
  id: string,
  decision: PhotoDecision,
  input: PhotoDecisionInput,
): Promise<AdminPhotoRow> {
  const db = requireDatabase();
  const row = await loadForDecision(viewer, id);
  const expected = decision === "remove" ? "approved" : "pending";
  if (row.status !== expected) throw alreadyDecided();

  const filesToDelete: (string | null)[] = [];
  try {
    await db.$transaction(async (tx) => {
      const now = new Date();
      const audit = await tx.moderationAction.create({
        data: {
          actorId: viewer.userId,
          action: `${decision}_photo`,
          targetType: "profile_photo",
          targetId: row.id,
          reason: decision === "approve" ? null : (input.reason ?? null),
          note: input.note ?? null,
          details: { person: row.userId, status: [row.status, decision === "approve" ? "approved" : decision === "reject" ? "rejected" : "removed"] },
        },
        select: { id: true },
      });
      if (decision === "approve") {
        // The new photo replaces the live one (at most one approved per student).
        const previous = await tx.profilePhoto.findFirst({
          where: { userId: row.userId, status: "approved" },
          select: { id: true, storagePath: true },
        });
        if (previous) {
          await tx.profilePhoto.delete({ where: { id: previous.id } });
          filesToDelete.push(previous.storagePath);
        }
        await tx.profilePhoto.update({
          where: { id: row.id, status: "pending" }, // race-safe: still waiting?
          data: { status: "approved", decidedAt: now, decidedByActionId: audit.id },
        });
      } else {
        await tx.profilePhoto.update({
          where: { id: row.id, status: expected },
          data: {
            status: decision === "reject" ? "rejected" : "removed",
            storagePath: null,
            reason: input.reason ?? null,
            decidedAt: now,
            decidedByActionId: audit.id,
          },
        });
        filesToDelete.push(row.storagePath);
      }
    });
  } catch (err) {
    if (isRecordNotFound(err)) throw alreadyDecided(); // another moderator (or a new upload) was faster
    throw err;
  }
  await removeFiles(filesToDelete);
  return oneRow(viewer, row.id);
}
