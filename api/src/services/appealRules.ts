import type { Role } from "../generated/prisma/enums.js";
import { RESTORE_REASONS, UPHOLD_REASONS } from "./moderationRules.js";

export { UPHOLD_REASONS };
export type UpholdReason = keyof typeof UPHOLD_REASONS;

// Appeals of hidden posts (spec: docs/moderation.md §4a). Rules in ONE place, used by the
// schemas, the service and /report-options, so clients never re-implement them. The migration's
// CHECKs mirror the statuses; change both together.

export const APPEAL_LIMITS = { messageMin: 10, messageMax: 500, windowDays: 14 } as const;

export const APPEAL_STATUS_LABELS = {
  pending: "Waiting for a review",
  upheld: "Hide upheld",
  overturned: "Overturned",
} as const;

export const APPEAL_OUTCOMES = ["upheld", "overturned"] as const;
export type AppealOutcome = (typeof APPEAL_OUTCOMES)[number];

// Overturning restores the post, so it uses the restore reasons (and writes a restore row).
export const OVERTURN_REASONS = RESTORE_REASONS;

// The reason lists per outcome, as /report-options sends them.
export const APPEAL_DECISION_REASONS = { upheld: UPHOLD_REASONS, overturned: OVERTURN_REASONS } as const;

// Appeals are open for 14 days after the hide (default).
export function appealDeadline(hiddenAt: Date): Date {
  return new Date(hiddenAt.getTime() + APPEAL_LIMITS.windowDays * 24 * 60 * 60 * 1000);
}

export function withinAppealWindow(hiddenAt: Date, now: Date): boolean {
  return now.getTime() <= appealDeadline(hiddenAt).getTime();
}

export type DecideBlock = "own_post" | "own_decision";

// Nobody reviews their own post or their own decision. Exception (default): when the hider is
// the ONLY active staff member, an admin may decide, otherwise the appeal could never be decided.
export function decideBlock(
  viewer: { userId: string; role: Role },
  facts: { appellantId: string; hiddenById: string; activeStaffCount: number },
): DecideBlock | null {
  if (facts.appellantId === viewer.userId) return "own_post";
  if (facts.hiddenById === viewer.userId) {
    const soleAdmin = viewer.role === "admin" && facts.activeStaffCount <= 1;
    return soleAdmin ? null : "own_decision";
  }
  return null;
}
