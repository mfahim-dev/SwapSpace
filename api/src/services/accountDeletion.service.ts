import { env } from "../config/env.js";
import type { Prisma } from "../generated/prisma/client.js";
import { authAdmin } from "../lib/authAdmin.js";
import type { AuthUser } from "../lib/auth/tokenVerifier.js";
import { reportError } from "../lib/errorTracking.js";
import { getMailer } from "../lib/mailer.js";
import { AppError } from "../utils/AppError.js";
import {
  accountDeletedEmail,
  anonymisedEmail,
  codeExpiresAt,
  codeMatches,
  codeStillVerified,
  codeUsable,
  DELETED_DISPLAY_NAME,
  deletionCodeEmail,
  deletionDueAt,
  deletionScheduledEmail,
  DELETION_LIMITS,
  generateCode,
  hashCode,
  nextWindow,
  passwordRecent,
  sendBlock,
  verifiedUntil,
  type CodeRow,
} from "./accountDeletionRules.js";
import { EXCHANGE_TRANSACTION_OPTIONS } from "./exchange.service.js";
import { notifyExchange, type ExchangeNotice } from "./notification.service.js";
import { removeFiles } from "./photo.service.js";
import { requireDatabase } from "./profile.service.js";

// Self-service account deletion (docs/account-deletion.md). Rules D1–D10 are numbered there.

const OPEN_EXCHANGE_STATUSES = ["accepted", "in_progress"] as const; // D2: these block

export interface OpenExchange {
  id: string;
  title: string;
  status: (typeof OPEN_EXCHANGE_STATUSES)[number];
}

export interface DeletionStatus {
  status: "none" | "scheduled";
  deletionDueAt: string | null;
  canStart: boolean; // nothing blocks, and the server can do it (D10)
  available: boolean; // D10: email + Auth admin are set up
  blockers: { staff: boolean; openExchanges: OpenExchange[] };
  code: { sentAt: string; expiresAt: string; verified: boolean; verifiedUntil: string | null } | null;
  limits: { gracePeriodDays: number; codeLength: number; codeMinutes: number; passwordMinutes: number };
}

const unavailable = () =>
  new AppError(503, "DELETION_NOT_AVAILABLE", "Deleting accounts isn't set up on this server yet. Email support instead.");
const notMember = () =>
  new AppError(
    409,
    "STAFF_ACCOUNT",
    "Staff accounts can't be deleted here. Ask an admin to make you a member first (the super admin hands over first).",
  );
const alreadyScheduled = () => new AppError(409, "DELETION_SCHEDULED", "Your account is already set to be deleted");
const openExchangesError = (exchanges: OpenExchange[]) =>
  new AppError(
    409,
    "OPEN_EXCHANGES",
    `Finish or cancel your ${exchanges.length === 1 ? "open exchange" : `${exchanges.length} open exchanges`} first`,
    { exchanges },
  );

function deletionAvailable(): boolean {
  return getMailer() !== null && authAdmin() !== null;
}

async function loadMe(userId: string) {
  const me = await requireDatabase().profile.findUnique({
    where: { id: userId },
    select: { id: true, email: true, role: true, isSuperAdmin: true, deletionDueAt: true, deletedAt: true },
  });
  if (!me || me.deletedAt) throw new AppError(404, "NOT_FOUND", "Account not found");
  return me;
}

async function openExchangesOf(db: Prisma.TransactionClient | ReturnType<typeof requireDatabase>, userId: string) {
  const rows = await db.exchangeRequest.findMany({
    where: { status: { in: [...OPEN_EXCHANGE_STATUSES] }, OR: [{ requesterId: userId }, { ownerId: userId }] },
    select: { id: true, status: true, listing: { select: { title: true } } },
    orderBy: { updatedAt: "desc" },
  });
  return rows.map((r) => ({ id: r.id, title: r.listing.title, status: r.status as OpenExchange["status"] }));
}

const isStaffRow = (me: { role: string; isSuperAdmin: boolean }) => me.role !== "member" || me.isSuperAdmin;

function codeView(row: CodeRow | null, now: Date): DeletionStatus["code"] {
  if (!row) return null;
  const verified = codeStillVerified(row, now);
  return {
    sentAt: row.sentAt.toISOString(),
    expiresAt: row.expiresAt.toISOString(),
    verified,
    verifiedUntil: verified ? verifiedUntil(row)!.toISOString() : null,
  };
}

// GET /me/deletion: where things stand, and what blocks starting (shown before any code is sent).
export async function getDeletionStatus(auth: AuthUser, now = new Date()): Promise<DeletionStatus> {
  const db = requireDatabase();
  const me = await loadMe(auth.userId);
  const [openExchanges, code] = await Promise.all([
    openExchangesOf(db, me.id),
    db.accountDeletionCode.findUnique({ where: { userId: me.id } }),
  ]);
  const staff = isStaffRow(me);
  const available = deletionAvailable();
  return {
    status: me.deletionDueAt ? "scheduled" : "none",
    deletionDueAt: me.deletionDueAt?.toISOString() ?? null,
    canStart: available && !me.deletionDueAt && !staff && openExchanges.length === 0,
    available,
    blockers: { staff, openExchanges },
    code: me.deletionDueAt ? null : codeView(code, now),
    limits: {
      gracePeriodDays: DELETION_LIMITS.gracePeriodDays,
      codeLength: DELETION_LIMITS.codeLength,
      codeMinutes: DELETION_LIMITS.codeMinutes,
      passwordMinutes: DELETION_LIMITS.passwordMinutes,
    },
  };
}

// D1, D2, D10: the checks every step repeats (state can change between steps).
async function assertMayDelete(me: Awaited<ReturnType<typeof loadMe>>) {
  if (me.deletionDueAt) throw alreadyScheduled();
  if (isStaffRow(me)) throw notMember();
  if (!deletionAvailable()) throw unavailable();
  const open = await openExchangesOf(requireDatabase(), me.id);
  if (open.length > 0) throw openExchangesError(open);
}

// POST /me/deletion/code (D3): email a new 6-digit code. Only its hash is stored.
export async function sendDeletionCode(auth: AuthUser, now = new Date()): Promise<{ sentTo: string; expiresAt: string }> {
  const db = requireDatabase();
  const me = await loadMe(auth.userId);
  await assertMayDelete(me);

  const existing = await db.accountDeletionCode.findUnique({ where: { userId: me.id } });
  const block = sendBlock(existing, now);
  if (block === "CODE_RECENTLY_SENT") {
    throw new AppError(429, block, `Wait a minute before asking for a new code`, { retryAfterSeconds: DELETION_LIMITS.resendSeconds });
  }
  if (block === "TOO_MANY_CODES") {
    throw new AppError(429, block, `That's ${DELETION_LIMITS.codesPerDay} codes today. Try again tomorrow.`);
  }

  const code = generateCode();
  const expiresAt = codeExpiresAt(now);
  const counters = nextWindow(existing, now);
  const fields = { codeHash: hashCode(me.id, code), sentAt: now, expiresAt, attempts: 0, verifiedAt: null, ...counters };
  await db.accountDeletionCode.upsert({ where: { userId: me.id }, create: { userId: me.id, ...fields }, update: fields });

  const email = deletionCodeEmail(code);
  try {
    await getMailer()!.send({ to: { email: me.email }, ...email, tag: "account-deletion-code" });
  } catch (err) {
    reportError(err, { where: "account-deletion-code" });
    throw new AppError(502, "EMAIL_FAILED", "We couldn't send the code. Try again in a minute.");
  }
  return { sentTo: me.email, expiresAt: expiresAt.toISOString() };
}

// POST /me/deletion/code/verify (D3)
export async function verifyDeletionCode(auth: AuthUser, code: string, now = new Date()): Promise<{ verifiedUntil: string }> {
  const db = requireDatabase();
  const me = await loadMe(auth.userId);
  if (me.deletionDueAt) throw alreadyScheduled();
  const row = await db.accountDeletionCode.findUnique({ where: { userId: me.id } });
  if (!row || !codeUsable(row, now)) {
    throw new AppError(409, "CODE_EXPIRED", "This code has expired. Ask for a new one.");
  }
  if (!codeMatches(me.id, code, row.codeHash)) {
    // Count the try only if nobody else changed the row meanwhile (two tries at once).
    await db.accountDeletionCode.updateMany({ where: { userId: me.id, attempts: row.attempts }, data: { attempts: { increment: 1 } } });
    const attemptsLeft = Math.max(0, DELETION_LIMITS.maxAttempts - row.attempts - 1);
    if (attemptsLeft === 0) throw new AppError(409, "CODE_EXPIRED", "Too many wrong tries. Ask for a new code.");
    throw new AppError(400, "WRONG_CODE", "That code isn't right. Check the email and try again.", { attemptsLeft });
  }
  const updated = await db.accountDeletionCode.update({
    where: { userId: me.id },
    data: { verifiedAt: now, attempts: DELETION_LIMITS.maxAttempts }, // a verified code can't be tried again
  });
  return { verifiedUntil: verifiedUntil(updated)!.toISOString() };
}

// POST /me/deletion (D4, D5): both checks passed -> the 7 days start.
export async function scheduleDeletion(auth: AuthUser, now = new Date()): Promise<{ deletionDueAt: string }> {
  const db = requireDatabase();
  const me = await loadMe(auth.userId);
  await assertMayDelete(me);
  const code = await db.accountDeletionCode.findUnique({ where: { userId: me.id } });
  if (!codeStillVerified(code, now)) {
    throw new AppError(403, "CODE_NOT_VERIFIED", "Confirm the code we emailed you first");
  }
  if (!passwordRecent(auth.passwordAt, now)) {
    throw new AppError(403, "PASSWORD_CHECK_REQUIRED", "Enter your password again to confirm");
  }

  const dueAt = deletionDueAt(now);
  const notices = await db.$transaction(async (tx) => {
    // Lock our own row first (guarded: still a member, not already scheduled).
    const marked = await tx.profile.updateMany({
      where: { id: me.id, deletionDueAt: null, deletedAt: null, role: "member", isSuperAdmin: false },
      data: { deletionRequestedAt: now, deletionDueAt: dueAt },
    });
    if (marked.count === 0) throw alreadyScheduled();

    // D5: pending requests (sent and received) end now; nobody waits on a leaving student.
    const cancelled = await tx.exchangeRequest.updateManyAndReturn({
      where: { status: "pending", OR: [{ requesterId: me.id }, { ownerId: me.id }] },
      data: { status: "cancelled", endedAt: now },
      select: { id: true },
    });
    if (cancelled.length > 0) {
      await tx.exchangeEvent.createMany({
        data: cancelled.map(({ id }) => ({
          exchangeId: id,
          actorId: me.id,
          type: "account_closing" as const,
          fromStatus: "pending" as const,
          toStatus: "cancelled" as const,
        })),
      });
    }
    // Checked AFTER cancelling: an accept that won the race is visible now, and undoes all this.
    const open = await openExchangesOf(tx, me.id);
    if (open.length > 0) throw openExchangesError(open);

    await tx.accountDeletionCode.delete({ where: { userId: me.id } });
    return cancelled.map(({ id }): ExchangeNotice => ({ exchangeId: id, type: "account_closing", actorId: me.id, reason: null }));
  }, EXCHANGE_TRANSACTION_OPTIONS);

  notifyExchange(notices);
  sendQuietly(me.email, deletionScheduledEmail(dueAt, `${env.WEB_ORIGIN.replace(/\/$/, "")}/login`), "account-deletion-scheduled");
  return { deletionDueAt: dueAt.toISOString() };
}

// POST /me/deletion/cancel (D7): keep the account. Too late once the 7 days are over.
export async function cancelDeletion(auth: AuthUser, now = new Date()): Promise<{ status: "none" }> {
  const kept = await requireDatabase().profile.updateMany({
    where: { id: auth.userId, deletionDueAt: { gt: now }, deletedAt: null },
    data: { deletionRequestedAt: null, deletionDueAt: null },
  });
  if (kept.count === 0) throw new AppError(409, "NOT_SCHEDULED", "Your account isn't set to be deleted");
  return { status: "none" };
}

// D8: the hourly clean-up finishes accounts whose 7 days are over. Returns how many.
// Order: the Auth user first (so the person can't sign in to a half-deleted account), then
// one transaction for the database. Both steps are safe to repeat, so a failure is simply
// retried next hour. Nobody can cancel once the due time has passed (cancelDeletion).
export async function finishDueDeletions(now = new Date(), batch = 20): Promise<number> {
  const db = requireDatabase();
  const admin = authAdmin();
  if (!admin) return 0; // scheduling is refused without it (D10), so nothing can be due
  const due = await db.profile.findMany({
    where: { deletionDueAt: { lte: now }, deletedAt: null },
    select: { id: true, email: true },
    orderBy: { deletionDueAt: "asc" },
    take: batch,
  });

  let finished = 0;
  for (const person of due) {
    try {
      await admin.deleteUser(person.id);
      const photoPaths = await eraseAccount(person.id, now);
      await removeFiles(photoPaths); // after the commit: a failed transaction never loses a file it still needs
      sendQuietly(person.email, accountDeletedEmail(), "account-deleted");
      finished += 1;
    } catch (err) {
      console.error("Account deletion failed (retried next hour)", err instanceof Error ? err.message : err);
      reportError(err, { where: "account-deletion" });
    }
  }
  return finished;
}

// §2: delete what nothing else points to; anonymise what other people's records still need.
async function eraseAccount(userId: string, now: Date): Promise<string[]> {
  return requireDatabase().$transaction(async (tx) => {
    const photos = await tx.profilePhoto.findMany({ where: { userId }, select: { id: true, storagePath: true } });
    await tx.profilePhoto.deleteMany({ where: { userId } });
    await tx.contactShare.deleteMany({ where: { userId } });
    await tx.accountDeletionCode.deleteMany({ where: { userId } });

    // Posts: gone when nothing points to them (no exchanges, reports or moderator hide);
    // otherwise archived / closed, so the other student's history still has its title.
    await tx.listing.deleteMany({
      where: { ownerId: userId, exchangeRequests: { none: {} }, offeredIn: { none: {} }, reports: { none: {} }, hiddenByActionId: null },
    });
    await tx.listing.updateMany({ where: { ownerId: userId, status: "active" }, data: { status: "archived", archivedAt: now } });
    await tx.need.deleteMany({ where: { ownerId: userId, reports: { none: {} }, hiddenByActionId: null } });
    await tx.need.updateMany({ where: { ownerId: userId, status: "open" }, data: { status: "closed", closedAt: now } });

    const erased = await tx.profile.updateMany({
      where: { id: userId, deletionDueAt: { lte: now }, deletedAt: null }, // still due: nobody kept it
      data: {
        email: anonymisedEmail(userId),
        displayName: DELETED_DISPLAY_NAME,
        bio: null,
        whatsappE164: null,
        instagramHandle: null,
        campusId: null,
        headline: null,
        programme: null,
        semester: null,
        languages: [],
        gender: null,
        emailNotifications: false,
        deletionRequestedAt: null,
        deletionDueAt: null,
        deletedAt: now,
      },
    });
    if (erased.count === 0) throw new Error("The account was no longer due for deletion");
    return photos.map((p) => p.storagePath).filter((p): p is string => Boolean(p));
  }, EXCHANGE_TRANSACTION_OPTIONS);
}

// Data minimisation: a code nobody finished with is useless after a day (its daily limit is over too).
export async function purgeStaleDeletionCodes(now = new Date()): Promise<number> {
  const dayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000);
  const { count } = await requireDatabase().accountDeletionCode.deleteMany({ where: { sentAt: { lt: dayAgo } } });
  return count;
}

// Account emails are sent after the change is saved; a failed email never undoes it.
function sendQuietly(to: string, email: { subject: string; text: string; html: string }, tag: string) {
  const mailer = getMailer();
  if (!mailer) return;
  mailer.send({ to: { email: to }, ...email, tag }).catch((err) => {
    console.error("Account email failed:", err instanceof Error ? err.message : err);
    reportError(err, { where: tag });
  });
}
