import type { Prisma, Profile } from "../generated/prisma/client.js";
import type { AuthUser } from "../lib/auth/tokenVerifier.js";
import type { AccountInfo } from "../lib/auth/types.js";
import { prisma } from "../lib/prisma.js";
import type { UpdateMyProfileInput } from "../schemas/profile.schema.js";
import { AppError } from "../utils/AppError.js";
import { fieldError } from "../utils/validation.js";
import { toPublicCampus, type PublicCampus } from "./campus.service.js";
import { instagramContact, whatsappContact, type InstagramContact, type WhatsappContact } from "./contactRules.js";
import { getMyPhoto, type MyPhoto } from "./photo.service.js";
import {
  suggestFromEmail,
  type DetailField,
  type GenderCode,
  type LanguageCode,
  type SemesterCode,
  type VisibilityCode,
} from "./profileRules.js";

// What GET /me returns. Fields are listed explicitly so a column added to the
// table later is never leaked by accident.
export interface MyProfile {
  id: string;
  email: string;
  displayName: string | null;
  bio: string | null;
  // Private: only the owner sees these; they only prefill the share form on an exchange.
  savedContacts: { whatsapp: WhatsappContact | null; instagram: InstagramContact | null };
  // Optional. Gives "You're both at Dhamtour" in suggestions.
  campus: PublicCampus | null;
  // Optional details (docs/profile-photo.md §2): codes here; labels come from /profile-options.
  headline: string | null;
  programme: string | null;
  semester: SemesterCode | null;
  languages: LanguageCode[];
  gender: GenderCode | null;
  visibility: Record<DetailField, VisibilityCode>;
  // Read from a registration-number email (sp24-bcs-084@...): the student confirms them.
  // Only filled while the field is still empty. The programme is what classmates with the
  // same code (BCS) typed, once at least two of them show it to everyone.
  suggested: { programme: string | null; semester: SemesterCode | null };
  // The profile photo: the live one, one waiting for approval, or the last "no".
  photo: MyPhoto;
  // Exchange emails ("you have a new request"...) on or off.
  emailNotifications: boolean;
  role: Profile["role"];
  accountStatus: Profile["accountStatus"];
  // Which staff areas the website shows (account menu links). The routes check again.
  viewerCan: { moderate: boolean; administer: boolean; manageAdmins: boolean };
  isSuperAdmin: boolean;
  // Set while the account is waiting to be deleted (docs/account-deletion.md D6).
  deletion: { requestedAt: string; dueAt: string } | null;
  createdAt: string;
  updatedAt: string;
}

// Every profile read loads its campus with it.
const profileInclude = { campus: true } satisfies Prisma.ProfileInclude;
type ProfileRow = Prisma.ProfileGetPayload<{ include: typeof profileInclude }>;

function toMyProfile(profile: ProfileRow, suggested: MyProfile["suggested"], photo: MyPhoto): MyProfile {
  return {
    id: profile.id,
    email: profile.email,
    displayName: profile.displayName,
    bio: profile.bio,
    savedContacts: {
      whatsapp: profile.whatsappE164 ? whatsappContact(profile.whatsappE164) : null,
      instagram: profile.instagramHandle ? instagramContact(profile.instagramHandle) : null,
    },
    campus: profile.campus ? toPublicCampus(profile.campus) : null,
    headline: profile.headline,
    programme: profile.programme,
    semester: profile.semester as SemesterCode | null,
    languages: (profile.languages ?? []) as LanguageCode[],
    gender: profile.gender as GenderCode | null,
    visibility: {
      programme: profile.programmeVisibility,
      semester: profile.semesterVisibility,
      languages: profile.languagesVisibility,
      gender: profile.genderVisibility,
    },
    suggested,
    photo,
    emailNotifications: profile.emailNotifications,
    role: profile.role,
    accountStatus: profile.accountStatus,
    viewerCan: {
      moderate: profile.role === "moderator" || profile.role === "admin", // /moderation
      administer: profile.role === "admin", // /admin/* (M6f)
      manageAdmins: profile.isSuperAdmin, // make / change / suspend admins, hand over the role
    },
    isSuperAdmin: profile.isSuperAdmin,
    deletion:
      profile.deletionRequestedAt && profile.deletionDueAt
        ? { requestedAt: profile.deletionRequestedAt.toISOString(), dueAt: profile.deletionDueAt.toISOString() }
        : null,
    createdAt: profile.createdAt.toISOString(),
    updatedAt: profile.updatedAt.toISOString(),
  };
}

function isUniqueViolation(err: unknown): boolean {
  // P2002 = Prisma's code for "unique constraint failed" (MySQL's "Duplicate entry").
  return typeof err === "object" && err !== null && "code" in err && err.code === "P2002";
}

export function requireDatabase() {
  if (!prisma) {
    throw new AppError(503, "DATABASE_NOT_CONFIGURED", "Database is not configured");
  }
  return prisma;
}

// Finds the caller's row, creating it on their first request after sign-up.
// "upsert" = insert if missing, otherwise leave as is.
async function findOrCreateProfileRow(auth: AuthUser): Promise<ProfileRow> {
  const db = requireDatabase();

  try {
    return await db.profile.upsert({
      where: { id: auth.userId },
      create: { id: auth.userId, email: auth.email }, // role and status use safe defaults
      update: {},
      include: profileInclude,
    });
  } catch (err) {
    if (!isUniqueViolation(err)) throw err;

    // Two first requests at the same moment (e.g. the website loading two things at once):
    // both saw "no row" and tried to insert; the other one won. The row exists now, so use it.
    const existing = await db.profile.findUnique({ where: { id: auth.userId }, include: profileInclude });
    if (existing) return existing;

    // Otherwise the email belongs to a different user id (e.g. an account deleted in
    // Supabase and re-created). An admin has to sort that out.
    throw new AppError(409, "EMAIL_IN_USE", "This email is linked to another profile");
  }
}

// A profile is "complete" with a display name AND a campus (campus required since
// 2026-11-11). The row itself is created empty at first sign-in, so the columns stay
// nullable; posting a listing or need and requesting an exchange check it here instead.
// 409 = the request is fine, but the profile isn't ready yet. details.missing tells clients
// which fields to ask for.
export async function requireCompleteProfile(userId: string, action: string): Promise<void> {
  const me = await requireDatabase().profile.findUnique({
    where: { id: userId },
    select: { displayName: true, campusId: true },
  });
  const missing = [...(me?.displayName ? [] : ["displayName"]), ...(me?.campusId ? [] : ["campusId"])];
  if (missing.length === 0) return;
  const what =
    missing.length === 2 ? "a display name and your campus" : missing[0] === "displayName" ? "a display name" : "your campus";
  throw new AppError(409, "PROFILE_INCOMPLETE", `Add ${what} to your profile before ${action}`, { missing });
}

// Used by requireAuth on every signed-in request: role and status from our database.
// Creates the profile on the first visit, so a brand-new user is a normal active member.
export async function getAccountForAuth(auth: AuthUser): Promise<AccountInfo> {
  const { role, accountStatus, deletionDueAt, deletedAt } = await findOrCreateProfileRow(auth);
  return { role, accountStatus, deletionDueAt, deletedAt };
}

// The programme name most often typed by active students whose registration number has the
// same code (sp24-BCS-084 -> BCS). Only names shown to everyone and used by at least two
// people, so one person's private detail or a joke entry is never suggested to others.
// Spellings that differ only in capitals count as one name (the most common spelling is
// returned). Ties go to the alphabetically first name, so the answer is stable.
export const PROGRAMME_SUGGESTION_MIN_PEOPLE = 2;

async function programmeTypedBy(code: string): Promise<string | null> {
  const pattern = `^(fa|sp)[0-9]{2}-${code.toLowerCase()}-`; // code is 2-6 letters (regex-checked)
  const rows = await requireDatabase().$queryRaw<{ programme: string }[]>`
    SELECT mode() WITHIN GROUP (ORDER BY "programme") AS "programme"
    FROM "profiles"
    WHERE "programme" IS NOT NULL
      AND "programme_visibility" = 'everyone'
      AND "account_status" = 'active'
      AND "email" ~* ${pattern}
    GROUP BY lower("programme")
    HAVING count(*) >= ${PROGRAMME_SUGGESTION_MIN_PEOPLE}
    ORDER BY count(*) DESC, lower("programme") ASC
    LIMIT 1`;
  return rows[0]?.programme ?? null;
}

// What the registration number suggests for the fields that are still empty.
async function suggestionsFor(profile: ProfileRow, today = new Date()): Promise<MyProfile["suggested"]> {
  const { programmeCode, semester } = suggestFromEmail(profile.email, today);
  const programme = !profile.programme && programmeCode ? await programmeTypedBy(programmeCode) : null;
  return {
    programme,
    semester: profile.semester ? null : semester,
  };
}

async function toMyProfileWithSuggestions(profile: ProfileRow): Promise<MyProfile> {
  const [suggested, photo] = await Promise.all([suggestionsFor(profile), getMyPhoto(profile.id, profile.photoVisibility)]);
  return toMyProfile(profile, suggested, photo);
}

// GET /me
export async function getOrCreateMyProfile(auth: AuthUser): Promise<MyProfile> {
  return toMyProfileWithSuggestions(await findOrCreateProfileRow(auth));
}

// PATCH /me: changes only the fields the user sent, and only on their OWN row.
// The row id comes from the verified token, so there is no way to target someone else.
export async function updateMyProfile(
  auth: AuthUser,
  input: UpdateMyProfileInput,
): Promise<MyProfile> {
  const db = requireDatabase();
  await findOrCreateProfileRow(auth); // PATCH may arrive before the first GET

  // Hidden and unknown campuses get the same answer: neither can be chosen.
  if (input.campusId) {
    const campus = await db.campus.findFirst({ where: { id: input.campusId, isActive: true }, select: { id: true } });
    if (!campus) throw fieldError("campusId", "Choose one of the campuses");
  }
  const visibility = input.visibility ?? {};

  const profile = await db.profile.update({
    where: { id: auth.userId },
    // Listed one by one on purpose: even if the schema changed by mistake, nothing
    // else (role, status, email) could be written from user input here.
    // Prisma skips fields that are undefined, so unsent fields stay as they were.
    data: {
      displayName: input.displayName,
      bio: input.bio,
      whatsappE164: input.whatsapp,
      instagramHandle: input.instagram,
      campusId: input.campusId,
      headline: input.headline,
      programme: input.programme,
      semester: input.semester,
      languages: input.languages,
      gender: input.gender,
      programmeVisibility: visibility.programme,
      semesterVisibility: visibility.semester,
      languagesVisibility: visibility.languages,
      genderVisibility: visibility.gender,
      photoVisibility: input.photoVisibility,
      emailNotifications: input.emailNotifications,
    },
    include: profileInclude,
  });
  return toMyProfileWithSuggestions(profile);
}
