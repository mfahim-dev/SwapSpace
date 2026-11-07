import type { AccountInfo } from "../lib/auth/types.js";
import { AppError } from "../utils/AppError.js";
import { requireDatabase } from "./profile.service.js";

export interface AccountChange {
  email: string;
  role?: AccountInfo["role"];
  accountStatus?: AccountInfo["accountStatus"];
}

export interface AccountChangeResult {
  email: string;
  before: AccountInfo;
  after: AccountInfo;
}

// Changes a user's role and/or account status, found by email.
// Today only the `account:set` command (run by someone with database access) calls this.
// In M6 the admin API will reuse it, behind requireRole("admin") and an audit log.
export async function setAccountByEmail(change: AccountChange): Promise<AccountChangeResult> {
  const db = requireDatabase();
  const email = change.email.trim().toLowerCase();

  const existing = await db.profile.findUnique({ where: { email } });
  if (!existing) {
    throw new AppError(
      404,
      "PROFILE_NOT_FOUND",
      `No profile for ${email}. The user must sign in to SwapSpace once first.`,
    );
  }

  const updated = await db.profile.update({
    where: { id: existing.id },
    data: { role: change.role, accountStatus: change.accountStatus }, // undefined = unchanged
  });

  return {
    email,
    before: { role: existing.role, accountStatus: existing.accountStatus },
    after: { role: updated.role, accountStatus: updated.accountStatus },
  };
}
