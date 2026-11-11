import type { AccountInfo } from "../lib/auth/types.js";
import { AppError } from "../utils/AppError.js";
import { cancelPendingRequestsForSuspendedUser, EXCHANGE_TRANSACTION_OPTIONS } from "./exchange.service.js";
import { requireDatabase } from "./profile.service.js";

export interface AccountChange {
  email: string;
  role?: AccountInfo["role"];
  accountStatus?: AccountInfo["accountStatus"];
}

export interface AccountChangeResult {
  id: string;
  email: string;
  before: AccountInfo;
  after: AccountInfo;
}

// Who made the change and why, for the audit log. Absent only for the `account:set` command,
// which is run by someone with database access (e.g. to create the first admin).
export interface AccountAudit {
  actorId: string;
  reason: string;
  note: string;
}

// Changes a user's role and/or account status, by id. Shared by the admin API
// (PATCH /admin/users/:id, with an audit row) and the `account:set` command (by email).
// One transaction:
//   - LAST ADMIN: if this would leave no active admin, 409 LAST_ADMIN. The active admins'
//     rows are locked first (SELECT ... FOR UPDATE), so two admins demoting each other at the
//     same moment can't both succeed: the second waits, re-counts, and is refused.
//   - Suspending cancels the person's pending requests (sent and received), like suspending
//     from a report (docs/moderation.md §4).
//   - The audit rows, when an actor is given.
export async function changeAccountById(
  id: string,
  change: Omit<AccountChange, "email">,
  audit?: AccountAudit,
): Promise<AccountChangeResult> {
  const db = requireDatabase();
  return db.$transaction(async (tx) => {
    const existing = await tx.profile.findUnique({ where: { id } });
    if (!existing) {
      throw new AppError(404, "PROFILE_NOT_FOUND", "No such account. The user must sign in to SwapSpace once first.");
    }

    const wasActiveAdmin = existing.role === "admin" && existing.accountStatus === "active";
    const staysActiveAdmin =
      (change.role ?? existing.role) === "admin" && (change.accountStatus ?? existing.accountStatus) === "active";
    if (wasActiveAdmin && !staysActiveAdmin) {
      const admins = await tx.$queryRaw<{ id: string }[]>`
        SELECT id FROM profiles WHERE role = 'admin' AND account_status = 'active' FOR UPDATE`;
      if (!admins.some((admin) => admin.id !== id)) {
        throw new AppError(409, "LAST_ADMIN", "This is the last active admin. Make someone else an admin first.");
      }
    }

    const updated = await tx.profile.update({
      where: { id },
      data: { role: change.role, accountStatus: change.accountStatus }, // undefined = unchanged
    });

    const now = new Date();
    if (existing.accountStatus === "active" && updated.accountStatus === "suspended") {
      await cancelPendingRequestsForSuspendedUser(tx, id, now);
    }

    if (audit) {
      const rows = [];
      if (existing.role !== updated.role) {
        rows.push({ action: "change_role", details: { role: [existing.role, updated.role] } });
      }
      if (existing.accountStatus !== updated.accountStatus) {
        rows.push({
          action: updated.accountStatus === "suspended" ? "suspend_account" : "reinstate_account",
          details: { accountStatus: [existing.accountStatus, updated.accountStatus] },
        });
      }
      if (rows.length > 0) {
        await tx.moderationAction.createMany({
          data: rows.map((row) => ({
            actorId: audit.actorId,
            action: row.action,
            targetType: "user",
            targetId: id,
            reason: audit.reason,
            note: audit.note,
            details: row.details,
            createdAt: now,
          })),
        });
      }
    }

    return {
      id,
      email: existing.email,
      before: { role: existing.role, accountStatus: existing.accountStatus },
      after: { role: updated.role, accountStatus: updated.accountStatus },
    };
  }, EXCHANGE_TRANSACTION_OPTIONS);
}

// The `account:set` command: the same change, found by email, without an audit row (the
// person running it already has full database access; see scripts/set-account.ts).
export async function setAccountByEmail(change: AccountChange): Promise<AccountChangeResult> {
  const db = requireDatabase();
  const email = change.email.trim().toLowerCase();

  const existing = await db.profile.findUnique({ where: { email }, select: { id: true } });
  if (!existing) {
    throw new AppError(404, "PROFILE_NOT_FOUND", `No profile for ${email}. The user must sign in to SwapSpace once first.`);
  }
  return changeAccountById(existing.id, { role: change.role, accountStatus: change.accountStatus });
}
