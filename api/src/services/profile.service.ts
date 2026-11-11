import type { Prisma, Profile } from "../generated/prisma/client.js";
import type { AuthUser } from "../lib/auth/tokenVerifier.js";
import type { AccountInfo } from "../lib/auth/types.js";
import { prisma } from "../lib/prisma.js";
import type { UpdateMyProfileInput } from "../schemas/profile.schema.js";
import { AppError } from "../utils/AppError.js";
import { fieldError } from "../utils/validation.js";
import { toPublicCampus, type PublicCampus } from "./campus.service.js";
import { instagramContact, whatsappContact, type InstagramContact, type WhatsappContact } from "./contactRules.js";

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
  role: Profile["role"];
  accountStatus: Profile["accountStatus"];
  // Which staff areas the website shows (account menu links). The routes check again.
  viewerCan: { moderate: boolean; administer: boolean; manageAdmins: boolean };
  isSuperAdmin: boolean;
  createdAt: string;
  updatedAt: string;
}

// Every profile read loads its campus with it.
const profileInclude = { campus: true } satisfies Prisma.ProfileInclude;
type ProfileRow = Prisma.ProfileGetPayload<{ include: typeof profileInclude }>;

function toMyProfile(profile: ProfileRow): MyProfile {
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
    role: profile.role,
    accountStatus: profile.accountStatus,
    viewerCan: {
      moderate: profile.role === "moderator" || profile.role === "admin", // /moderation
      administer: profile.role === "admin", // /admin/* (M6f)
      manageAdmins: profile.isSuperAdmin, // make / change / suspend admins, hand over the role
    },
    isSuperAdmin: profile.isSuperAdmin,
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
  const { role, accountStatus } = await findOrCreateProfileRow(auth);
  return { role, accountStatus };
}

// GET /me
export async function getOrCreateMyProfile(auth: AuthUser): Promise<MyProfile> {
  return toMyProfile(await findOrCreateProfileRow(auth));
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
    },
    include: profileInclude,
  });
  return toMyProfile(profile);
}
