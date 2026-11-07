import type { Profile } from "../generated/prisma/client.js";
import type { AuthUser } from "../lib/auth/tokenVerifier.js";
import { prisma } from "../lib/prisma.js";
import { AppError } from "../utils/AppError.js";

// What GET /me returns. Fields are listed explicitly so a column added to the
// table later is never leaked by accident.
export interface MyProfile {
  id: string;
  email: string;
  displayName: string | null;
  bio: string | null;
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

// Returns the caller's profile, creating it on their first request after sign-up.
// "upsert" = insert if missing, otherwise leave as is.
export async function getOrCreateMyProfile(auth: AuthUser): Promise<MyProfile> {
  if (!prisma) {
    throw new AppError(503, "DATABASE_NOT_CONFIGURED", "Database is not configured");
  }

  try {
    const profile = await prisma.profile.upsert({
      where: { id: auth.userId },
      create: { id: auth.userId, email: auth.email }, // role and status use safe defaults
      update: {},
    });
    return toMyProfile(profile);
  } catch (err) {
    if (!isUniqueViolation(err)) throw err;

    // Two first requests at the same moment (e.g. the website loading two things at once):
    // both saw "no row" and tried to insert; the other one won. The row exists now, so use it.
    const existing = await prisma.profile.findUnique({ where: { id: auth.userId } });
    if (existing) return toMyProfile(existing);

    // Otherwise the email belongs to a different user id (e.g. an account deleted in
    // Supabase and re-created). An admin has to sort that out.
    throw new AppError(409, "EMAIL_IN_USE", "This email is linked to another profile");
  }
}
