import type { Profile } from "../generated/prisma/client.js";
import type { AuthUser } from "../lib/auth/tokenVerifier.js";
import type { AccountInfo } from "../lib/auth/types.js";
import { prisma } from "../lib/prisma.js";
import type { UpdateMyProfileInput } from "../schemas/profile.schema.js";
import { AppError } from "../utils/AppError.js";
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
  role: Profile["role"];
  accountStatus: Profile["accountStatus"];
  createdAt: string;
  updatedAt: string;
}

function toMyProfile(profile: Profile): MyProfile {
  return {
    id: profile.id,
    email: profile.email,
    displayName: profile.displayName,
    bio: profile.bio,
    savedContacts: {
      whatsapp: profile.whatsappE164 ? whatsappContact(profile.whatsappE164) : null,
      instagram: profile.instagramHandle ? instagramContact(profile.instagramHandle) : null,
    },
    role: profile.role,
    accountStatus: profile.accountStatus,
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
async function findOrCreateProfileRow(auth: AuthUser): Promise<Profile> {
  const db = requireDatabase();

  try {
    return await db.profile.upsert({
      where: { id: auth.userId },
      create: { id: auth.userId, email: auth.email }, // role and status use safe defaults
      update: {},
    });
  } catch (err) {
    if (!isUniqueViolation(err)) throw err;

    // Two first requests at the same moment (e.g. the website loading two things at once):
    // both saw "no row" and tried to insert; the other one won. The row exists now, so use it.
    const existing = await db.profile.findUnique({ where: { id: auth.userId } });
    if (existing) return existing;

    // Otherwise the email belongs to a different user id (e.g. an account deleted in
    // Supabase and re-created). An admin has to sort that out.
    throw new AppError(409, "EMAIL_IN_USE", "This email is linked to another profile");
  }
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
    },
  });
  return toMyProfile(profile);
}
