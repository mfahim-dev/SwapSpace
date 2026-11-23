import { z } from "zod";
import type { SignedInUser } from "../lib/auth/types.js";
import { AppError } from "../utils/AppError.js";
import { toPublicCampus, type PublicCampus } from "./campus.service.js";
import { photoUrlsFor } from "./photo.service.js";
import { requireDatabase } from "./profile.service.js";
import {
  canSee,
  GENDERS,
  LANGUAGES,
  PARTNER_STATUSES,
  relationOf,
  SEMESTERS,
  type DetailField,
  type GenderCode,
  type LanguageCode,
  type SemesterCode,
  type ViewerRelation,
  type VisibilityCode,
} from "./profileRules.js";
import { isStaff } from "./serviceHelpers.js";

// Other students as the viewer may see them (docs/profile-photo.md). Every rule about WHO
// sees a detail is decided here; clients only show what arrives.

// ---------------------------------------------------------------------------------------
// Exchange partners
// ---------------------------------------------------------------------------------------

// Which of `otherIds` share an accepted (or in progress / completed) exchange with the
// viewer, in either direction. One query for a whole page of people.
export async function partnerIdsAmong(viewerId: string, otherIds: readonly string[]): Promise<Set<string>> {
  const others = [...new Set(otherIds)].filter((id) => id !== viewerId);
  if (others.length === 0) return new Set();
  const rows = await requireDatabase().exchangeRequest.findMany({
    where: {
      status: { in: [...PARTNER_STATUSES] },
      OR: [
        { requesterId: viewerId, ownerId: { in: others } },
        { ownerId: viewerId, requesterId: { in: others } },
      ],
    },
    select: { requesterId: true, ownerId: true },
  });
  return new Set(rows.map((r) => (r.requesterId === viewerId ? r.ownerId : r.requesterId)));
}

export async function relationTo(viewer: SignedInUser, personId: string): Promise<ViewerRelation> {
  if (personId === viewer.userId) return "self";
  const partners = await partnerIdsAmong(viewer.userId, [personId]);
  return relationOf({ isSelf: false, isPartner: partners.has(personId), isStaff: isStaff(viewer) });
}

// ---------------------------------------------------------------------------------------
// GET /api/v1/profiles/:id
// ---------------------------------------------------------------------------------------

interface Labelled<T extends string> {
  value: T;
  label: string;
}

export interface PublicProfile {
  id: string;
  displayName: string | null;
  headline: string | null;
  bio: string | null;
  campus: PublicCampus | null;
  photoUrl: string | null; // the approved photo, if its owner lets this viewer see it
  // A detail the viewer may not see is null, exactly like one that was never filled in,
  // so nobody can tell "hidden from you" from "not given".
  details: {
    programme: string | null;
    semester: Labelled<SemesterCode> | null;
    languages: Labelled<LanguageCode>[]; // [] when hidden or none
    gender: Labelled<GenderCode> | null;
  };
  // Only for the owner: who sees each detail (the profile page says "Only you see this").
  visibility: Record<DetailField, VisibilityCode> | null;
  youExchanged: boolean; // you share an accepted exchange (shown as "You've exchanged before")
  memberSince: string;
  activeListings: number;
  openNeeds: number;
  viewerCan: { report: boolean; edit: boolean };
}

function notFound(): AppError {
  return new AppError(404, "NOT_FOUND", "Profile not found");
}

export async function getPublicProfile(viewer: SignedInUser, id: string): Promise<PublicProfile> {
  if (!z.uuid().safeParse(id).success) throw notFound();
  const db = requireDatabase();
  const row = await db.profile.findUnique({ where: { id }, include: { campus: true } });
  // Suspended and leaving students disappear for other students (like their posts); staff
  // still see them. A deleted account has nothing left to show, to anyone. A profile without
  // a display name was never set up: there is nothing to show yet.
  const isSelf = row?.id === viewer.userId;
  const hidden = row ? row.accountStatus !== "active" || Boolean(row.deletionDueAt) : true;
  if (!row || row.deletedAt || (!isSelf && (!row.displayName || (hidden && !isStaff(viewer))))) {
    throw notFound();
  }

  const [relation, activeListings, openNeeds, photos] = await Promise.all([
    relationTo(viewer, row.id),
    db.listing.count({ where: { ownerId: row.id, status: "active" } }),
    db.need.count({ where: { ownerId: row.id, status: "open" } }),
    photoUrlsFor(viewer, [row.id]),
  ]);
  const show = (visibility: VisibilityCode) => canSee(visibility, relation);
  const semester = row.semester as SemesterCode | null;
  const gender = row.gender as GenderCode | null;
  const languages = (row.languages ?? []) as LanguageCode[];

  return {
    id: row.id,
    displayName: row.displayName,
    headline: row.headline,
    bio: row.bio,
    campus: row.campus ? toPublicCampus(row.campus) : null,
    photoUrl: photos.get(row.id) ?? null,
    details: {
      programme: row.programme && show(row.programmeVisibility) ? row.programme : null,
      semester: semester && show(row.semesterVisibility) ? { value: semester, label: SEMESTERS[semester] } : null,
      languages: show(row.languagesVisibility) ? languages.map((value) => ({ value, label: LANGUAGES[value] })) : [],
      gender: gender && show(row.genderVisibility) ? { value: gender, label: GENDERS[gender] } : null,
    },
    visibility: isSelf
      ? {
          programme: row.programmeVisibility,
          semester: row.semesterVisibility,
          languages: row.languagesVisibility,
          gender: row.genderVisibility,
        }
      : null,
    youExchanged: relation === "partner",
    memberSince: row.createdAt.toISOString(),
    activeListings,
    openNeeds,
    viewerCan: { report: !isSelf, edit: isSelf },
  };
}
