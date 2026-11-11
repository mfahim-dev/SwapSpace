import type { ReportStatus, ReportTargetType } from "../generated/prisma/enums.js";

// The reporting rules in ONE place (spec: docs/moderation.md §2–§3). Used by the schema
// (what a report may contain), the service (visibility and ownership checks) and the public
// /report-options response, so clients never hard-code reasons or labels.
// The migration's CHECK constraints mirror these; change both together.

export const REPORT_TARGET_TYPES: readonly ReportTargetType[] = ["listing", "need", "user"];

// Each reason: the label clients show, and which target types it applies to. A student can
// only pick a reason that fits what they're reporting (a listing can't be "harassment", a
// person can't be "pirated"). The DB mirrors this in reports_reason_fits_target.
export interface ReportReason {
  label: string;
  targets: readonly ReportTargetType[];
  // True when the reason alone gives a moderator nothing to go on, so details are required.
  // Sent to clients, which mark the details box as required (never hard-coded there).
  detailsRequired: boolean;
}

export const REPORT_REASONS = {
  spam_scam: { label: "Spam or scam", targets: ["listing", "need", "user"], detailsRequired: false },
  inappropriate: { label: "Inappropriate or offensive", targets: ["listing", "need", "user"], detailsRequired: false },
  pirated: { label: "Pirated or copyrighted material", targets: ["listing", "need"], detailsRequired: false },
  fake_misleading: { label: "Fake or misleading", targets: ["listing", "need", "user"], detailsRequired: false },
  // SwapSpace is no-money by design, so asking for payment is a clear rule break.
  money: { label: "Asking for money", targets: ["listing", "need", "user"], detailsRequired: false },
  harassment: { label: "Harassment or misuse of contact details", targets: ["user"], detailsRequired: false },
  other: { label: "Other", targets: ["listing", "need", "user"], detailsRequired: true },
} as const satisfies Record<string, ReportReason>;

export type ReportReasonCode = keyof typeof REPORT_REASONS;

export const REPORT_REASON_CODES = Object.keys(REPORT_REASONS) as [ReportReasonCode, ...ReportReasonCode[]];

// Status names shown to staff (HCI consistency: the same words everywhere).
export const REPORT_STATUS_LABELS: Record<ReportStatus, string> = {
  open: "Open",
  dismissed: "Dismissed",
  resolved: "Resolved",
};

export const REPORT_LIMITS = {
  detailsMin: 10,
  detailsMax: 500,
  perUserPer24h: 10, // stops one angry student flooding the queue (429 past this)
} as const;

// Can this reason be used for this kind of target? (The schema reports a friendly 400 using
// this; the DB enforces it as a backstop.)
export function reasonFitsTarget(reason: ReportReasonCode, targetType: ReportTargetType): boolean {
  // `as` widens the narrow literal tuple (`satisfies` keeps per-reason literals like
  // ["listing", "need"]), so we can test any target type against it.
  return (REPORT_REASONS[reason].targets as readonly ReportTargetType[]).includes(targetType);
}

// Which reasons a client should offer for a given target type, in display order.
export function reasonsForTarget(
  targetType: ReportTargetType,
): { code: ReportReasonCode; label: string; detailsRequired: boolean }[] {
  return REPORT_REASON_CODES.filter((code) => reasonFitsTarget(code, targetType)).map((code) => ({
    code,
    label: REPORT_REASONS[code].label,
    detailsRequired: REPORT_REASONS[code].detailsRequired,
  }));
}
