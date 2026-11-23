import { createHash, randomInt, timingSafeEqual } from "node:crypto";
import { escapeHtml, type RenderedEmail } from "./notificationRules.js";
import { CAMPUS_TIME_ZONE } from "./exchangeRules.js";

// Self-service account deletion: the numbers and pure helpers (docs/account-deletion.md).
// No database here, so every rule is unit-tested on its own.

export const DELETION_LIMITS = {
  gracePeriodDays: 7, // D5: time to change your mind
  codeLength: 6,
  codeMinutes: 15, // D3: an emailed code works this long
  verifiedMinutes: 15, // a verified code stays good this long (enough for the password step)
  maxAttempts: 5, // wrong tries before the code is used up
  resendSeconds: 60, // one new code per minute
  codesPerDay: 5, // and 5 per 24 hours
  passwordMinutes: 10, // D4: the password must have been entered this recently
} as const;

const MINUTE = 60 * 1000;
const DAY = 24 * 60 * MINUTE;

// The domain no real inbox can have (RFC 2606), so a deleted profile's email can never clash.
export const DELETED_EMAIL_DOMAIN = "deleted.invalid";
export const DELETED_DISPLAY_NAME = "Deleted student";
export const anonymisedEmail = (userId: string) => `deleted-${userId}@${DELETED_EMAIL_DOMAIN}`;

export function generateCode(): string {
  return String(randomInt(0, 10 ** DELETION_LIMITS.codeLength)).padStart(DELETION_LIMITS.codeLength, "0");
}

// Only a hash is stored. The user id is mixed in, so the same code for two people never has
// the same hash.
export function hashCode(userId: string, code: string): string {
  return createHash("sha256").update(`${userId}:${code}`).digest("hex");
}

export function codeMatches(userId: string, code: string, storedHash: string): boolean {
  const given = Buffer.from(hashCode(userId, code), "hex");
  const stored = Buffer.from(storedHash, "hex");
  return given.length === stored.length && timingSafeEqual(given, stored); // no timing hints
}

export const codeExpiresAt = (now: Date) => new Date(now.getTime() + DELETION_LIMITS.codeMinutes * MINUTE);
export const deletionDueAt = (now: Date) => new Date(now.getTime() + DELETION_LIMITS.gracePeriodDays * DAY);

export interface CodeRow {
  sentAt: Date;
  expiresAt: Date;
  attempts: number;
  verifiedAt: Date | null;
  windowStartedAt: Date;
  sentInWindow: number;
}

// May a new code be sent now? (D3) Returns the reason it may not, or null.
export function sendBlock(row: CodeRow | null, now: Date): "CODE_RECENTLY_SENT" | "TOO_MANY_CODES" | null {
  if (!row) return null;
  if (now.getTime() - row.sentAt.getTime() < DELETION_LIMITS.resendSeconds * 1000) return "CODE_RECENTLY_SENT";
  const windowOpen = now.getTime() - row.windowStartedAt.getTime() < DAY;
  if (windowOpen && row.sentInWindow >= DELETION_LIMITS.codesPerDay) return "TOO_MANY_CODES";
  return null;
}

// The send counters after sending one more code.
export function nextWindow(row: CodeRow | null, now: Date): { windowStartedAt: Date; sentInWindow: number } {
  if (row && now.getTime() - row.windowStartedAt.getTime() < DAY) {
    return { windowStartedAt: row.windowStartedAt, sentInWindow: row.sentInWindow + 1 };
  }
  return { windowStartedAt: now, sentInWindow: 1 };
}

// Can this code still be tried? (expired, or no tries left = "used up")
export const codeUsable = (row: CodeRow, now: Date) =>
  row.expiresAt.getTime() > now.getTime() && row.attempts < DELETION_LIMITS.maxAttempts;

// Is the code verified recently enough to schedule the deletion?
export function verifiedUntil(row: CodeRow | null): Date | null {
  return row?.verifiedAt ? new Date(row.verifiedAt.getTime() + DELETION_LIMITS.verifiedMinutes * MINUTE) : null;
}
export function codeStillVerified(row: CodeRow | null, now: Date): boolean {
  const until = verifiedUntil(row);
  return until !== null && until.getTime() > now.getTime();
}

// D4: did the student type their password in the last few minutes? `passwordAt` comes from
// the verified token's amr claim (seconds since 1970), never from the request body.
export function passwordRecent(passwordAt: number | null | undefined, now: Date): boolean {
  if (!passwordAt) return false;
  const age = now.getTime() - passwordAt * 1000;
  return age >= -MINUTE && age <= DELETION_LIMITS.passwordMinutes * MINUTE; // a minute of clock skew
}

// "Monday, 30 November 2026", in campus time.
export function formatDay(date: Date): string {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: CAMPUS_TIME_ZONE,
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(date);
}

// ---------------------------------------------------------------------------------------
// Emails (same look as the exchange emails: plain text + simple HTML, no images or pixels)
// ---------------------------------------------------------------------------------------

function renderAccountEmail(subject: string, lines: string[], action?: { label: string; url: string }): RenderedEmail {
  const text = [...lines, ...(action ? ["", `${action.label}: ${action.url}`] : [])].join("\n");
  const paragraphs = lines
    .map((line) => `<p style="margin:0 0 14px;font-size:16px;line-height:1.5;color:#14161c">${escapeHtml(line)}</p>`)
    .join("");
  const button = action
    ? `<p style="margin:22px 0 6px"><a href="${escapeHtml(action.url)}" style="display:inline-block;background:#1f35ff;color:#ffffff;text-decoration:none;font-weight:600;font-size:15px;padding:12px 22px;border-radius:999px">${escapeHtml(action.label)}</a></p>`
    : "";
  const html = `<!doctype html>
<html lang="en"><body style="margin:0;padding:24px;background:#f4f5f8;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif">
<div style="max-width:520px;margin:0 auto;background:#ffffff;border-radius:20px;padding:28px">
<p style="margin:0 0 20px;font-size:15px;font-weight:600;color:#1f35ff">SwapSpace</p>
${paragraphs}${button}
</div>
</body></html>`;
  return { subject, text, html };
}

export function deletionCodeEmail(code: string): RenderedEmail {
  return renderAccountEmail(`${code} is your code to delete your SwapSpace account`, [
    `Your code is ${code}.`,
    `Enter it on SwapSpace to confirm that you want to delete your account. It works for ${DELETION_LIMITS.codeMinutes} minutes.`,
    "If you didn't ask for this, you can ignore this email: nothing changes without the code and your password. Then change your password to be safe.",
  ]);
}

export function deletionScheduledEmail(dueAt: Date, loginUrl: string): RenderedEmail {
  const day = formatDay(dueAt);
  return renderAccountEmail("Your SwapSpace account will be deleted", [
    `Your SwapSpace account will be deleted on ${day}. Until then your posts are hidden from other students.`,
    "Changed your mind? Log in before then and press Keep my account.",
    "If you didn't ask for this, log in now, keep your account and change your password.",
  ], { label: "Log in", url: loginUrl });
}

export function accountDeletedEmail(): RenderedEmail {
  return renderAccountEmail("Your SwapSpace account has been deleted", [
    "Your SwapSpace account and your personal details have been deleted, as you asked.",
    "Exchanges you were part of stay in the other student's history, shown as “Deleted student”.",
    "You're welcome back any time: sign up again with your university email.",
  ]);
}
