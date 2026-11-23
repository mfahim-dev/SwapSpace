import type { AccountStatus, Role } from "../../generated/prisma/enums.js";
import type { AuthUser } from "./tokenVerifier.js";

// What our database says about a signed-in user.
export interface AccountInfo {
  role: Role;
  accountStatus: AccountStatus;
  // Account deletion (docs/account-deletion.md): the end of the 7 days while it's scheduled,
  // and when it was deleted. Optional so a plain { role, accountStatus } still describes a
  // normal account.
  deletionDueAt?: Date | null;
  deletedAt?: Date | null;
}

// What controllers see on req.auth: who they are (from the token) + their role (from OUR db).
export interface SignedInUser extends AuthUser {
  role: Role;
}

// Looks up (or creates on first visit) the account behind a verified token.
export type AccountLookup = (user: AuthUser) => Promise<AccountInfo>;
