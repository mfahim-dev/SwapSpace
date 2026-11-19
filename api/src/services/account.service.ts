import type { AccountInfo } from "../lib/auth/types.js";
import { AppError } from "../utils/AppError.js";
import { cancelPendingRequestsForSuspendedUser, EXCHANGE_TRANSACTION_OPTIONS } from "./exchange.service.js";
import { notifyExchange, type ExchangeNotice } from "./notification.service.js";
import { requireDatabase } from "./profile.service.js";

// Account changes: roles, suspension, and the one SUPER ADMIN (docs/moderation.md §1).
//
//   - Admins manage members and moderators.
//   - Only the super admin makes someone an admin, or demotes / suspends / reinstates an admin.
//   - Nobody can demote or suspend the super admin, so there is always exactly one. The role
//     can only be handed over to another active admin (transferSuperAdmin).
//   - Recovery (e.g. the super admin's account is lost): whoever holds the database
//     credentials moves it with `npm run account:set -- --email ... --super-admin`.
// The database backs this up: at most one super admin (unique index), always an active
// admin (CHECK profiles_super_admin_is_active_admin).

export interface AccountChange {
  email: string;
  role?: AccountInfo["role"];
  accountStatus?: AccountInfo["accountStatus"];
}

export interface AccountState extends AccountInfo {
  isSuperAdmin: boolean;
}

export interface AccountChangeResult {
  id: string;
  email: string;
  before: AccountState;
  after: AccountState;
}

// Who made the change and why, for the audit log. Absent only for the `account:set` command,
// which is run by someone with database access (e.g. to set up the first super admin).
export interface AccountAudit {
  actorId: string;
  reason: string;
  note: string;
}

const stateOf = (p: { role: AccountInfo["role"]; accountStatus: AccountInfo["accountStatus"]; isSuperAdmin: boolean }) => ({
  role: p.role,
  accountStatus: p.accountStatus,
  isSuperAdmin: p.isSuperAdmin,
});

function superAdminOnly(): AppError {
  return new AppError(403, "SUPER_ADMIN_ONLY", "Only the super admin can make, change or suspend admins");
}

function superAdminProtected(): AppError {
  return new AppError(
    409,
    "SUPER_ADMIN_PROTECTED",
    "The super admin can't be demoted or suspended. Hand the super admin role to another admin first.",
  );
}

// Changes a user's role and/or account status, by id. Shared by the admin API
// (PATCH /admin/users/:id, with an audit row) and the `account:set` command (by email).
// One transaction: permission (when an actor is given), the super admin's protection, the
// change, suspension effects (pending requests cancelled) and the audit rows.
export async function changeAccountById(
  id: string,
  change: Omit<AccountChange, "email">,
  audit?: AccountAudit,
): Promise<AccountChangeResult> {
  const db = requireDatabase();
  let notices: ExchangeNotice[] = []; // emails for cancelled requests, sent after the commit
  const result = await db.$transaction(async (tx) => {
    const existing = await tx.profile.findUnique({ where: { id } });
    if (!existing) {
      throw new AppError(404, "PROFILE_NOT_FOUND", "No such account. The user must sign in to SwapSpace once first.");
    }

    // Making, changing or suspending an ADMIN is the super admin's job. The actor's row is
    // read FOR SHARE, so a handover can't slip in between this check and the change.
    if (audit && (existing.role === "admin" || change.role === "admin")) {
      const [actor] = await tx.$queryRaw<{ is_super_admin: boolean }[]>`
        SELECT is_super_admin FROM profiles WHERE id = ${audit.actorId}::uuid FOR SHARE`;
      if (!actor?.is_super_admin) throw superAdminOnly();
    }

    const losesAdmin = change.role !== undefined && change.role !== "admin";
    if (existing.isSuperAdmin && (losesAdmin || change.accountStatus === "suspended")) throw superAdminProtected();

    const updated = await tx.profile.update({
      where: { id },
      data: { role: change.role, accountStatus: change.accountStatus }, // undefined = unchanged
    });

    const now = new Date();
    if (existing.accountStatus === "active" && updated.accountStatus === "suspended") {
      notices = await cancelPendingRequestsForSuspendedUser(tx, id, now);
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

    return { id, email: existing.email, before: stateOf(existing), after: stateOf(updated) };
  }, EXCHANGE_TRANSACTION_OPTIONS);
  notifyExchange(notices);
  return result;
}

// POST /admin/super-admin/transfer: the super admin hands the role to another ACTIVE ADMIN.
// They stay an admin themselves. Both rows are locked first, so two handovers (or a handover
// and a change to either person) can't interleave.
export async function transferSuperAdmin(actorId: string, toId: string, audit: Omit<AccountAudit, "actorId">): Promise<void> {
  if (toId === actorId) throw new AppError(400, "VALIDATION_ERROR", "Some fields are invalid", {
    issues: [{ field: "userId", message: "Choose another admin" }],
  });
  const db = requireDatabase();
  await db.$transaction(async (tx) => {
    const rows = await tx.$queryRaw<{ id: string; role: string; account_status: string; is_super_admin: boolean }[]>`
      SELECT id, role::text, account_status::text, is_super_admin FROM profiles
      WHERE id IN (${actorId}::uuid, ${toId}::uuid) ORDER BY id FOR UPDATE`;
    const actor = rows.find((r) => r.id === actorId);
    const target = rows.find((r) => r.id === toId);
    if (!actor?.is_super_admin) throw new AppError(403, "SUPER_ADMIN_ONLY", "Only the super admin can hand over the role");
    if (!target) throw new AppError(404, "NOT_FOUND", "Account not found");
    if (target.role !== "admin" || target.account_status !== "active") {
      throw new AppError(409, "NOT_AN_ADMIN", "The super admin role can only go to an active admin. Make them an admin first.");
    }
    // Old one first: the unique index allows only one flag at a time.
    await tx.profile.update({ where: { id: actorId }, data: { isSuperAdmin: false } });
    await tx.profile.update({ where: { id: toId }, data: { isSuperAdmin: true } });
    await tx.moderationAction.create({
      data: {
        actorId,
        action: "transfer_super_admin",
        targetType: "user",
        targetId: toId,
        reason: audit.reason,
        note: audit.note,
        details: { superAdmin: [actorId, toId] },
      },
    });
  }, EXCHANGE_TRANSACTION_OPTIONS);
}

async function idForEmail(rawEmail: string): Promise<{ id: string; email: string }> {
  const email = rawEmail.trim().toLowerCase();
  const existing = await requireDatabase().profile.findUnique({ where: { email }, select: { id: true } });
  if (!existing) {
    throw new AppError(404, "PROFILE_NOT_FOUND", `No profile for ${email}. The user must sign in to SwapSpace once first.`);
  }
  return { id: existing.id, email };
}

// The `account:set` command: the same change, found by email, without an audit row (the
// person running it already has full database access; see scripts/set-account.ts).
export async function setAccountByEmail(change: AccountChange): Promise<AccountChangeResult> {
  const { id } = await idForEmail(change.email);
  return changeAccountById(id, { role: change.role, accountStatus: change.accountStatus });
}

// `account:set -- --super-admin`: make this account the super admin (an active admin with the
// flag), taking the flag from whoever had it. Setup and recovery only; in the app the super
// admin hands the role over themselves.
export async function setSuperAdminByEmail(rawEmail: string): Promise<AccountChangeResult> {
  const { id } = await idForEmail(rawEmail);
  const db = requireDatabase();
  return db.$transaction(async (tx) => {
    const existing = await tx.profile.findUniqueOrThrow({ where: { id } });
    await tx.profile.updateMany({ where: { isSuperAdmin: true, id: { not: id } }, data: { isSuperAdmin: false } });
    const updated = await tx.profile.update({
      where: { id },
      data: { role: "admin", accountStatus: "active", isSuperAdmin: true },
    });
    return { id, email: existing.email, before: stateOf(existing), after: stateOf(updated) };
  });
}
