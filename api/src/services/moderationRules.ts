import type { ReportTargetType, Role } from "../generated/prisma/enums.js";
import { photoReasonLabel } from "./photoRules.js";
import { REPORT_REASONS, reasonFitsTarget, type ReportReasonCode } from "./reportRules.js";

// Moderation rules in ONE place (spec: docs/moderation.md §1, §3, §4). Used by the schemas,
// the service (who may do what, to which case) and /report-options, so clients never
// re-implement them. The migration's CHECKs mirror the action codes; change both together.

// Every code the audit log may contain (M6e adds the admin actions).
export const MODERATION_ACTION_LABELS = {
  dismiss_reports: "Dismissed the reports",
  hide_listing: "Hid the listing",
  hide_need: "Hid the need",
  restore_listing: "Restored the listing",
  restore_need: "Restored the need",
  uphold_appeal: "Upheld the hide after an appeal",
  suspend_account: "Suspended the account",
  view_exchange: "Opened the linked exchange",
  // M6e: admins
  reinstate_account: "Reinstated the account",
  change_role: "Changed the role",
  transfer_super_admin: "Handed over the super admin role",
  category_add: "Added a category",
  category_edit: "Edited a category",
  category_hide: "Hid a category",
  category_show: "Showed a category again",
  spot_add: "Added a campus spot",
  spot_edit: "Edited a campus spot",
  spot_hide: "Hid a campus spot",
  spot_show: "Showed a campus spot again",
  programme_add: "Added a programme",
  programme_edit: "Edited a programme",
  programme_hide: "Hid a programme",
  programme_show: "Showed a programme again",
  approve_photo: "Approved a profile photo",
  reject_photo: "Didn't approve a profile photo",
  remove_photo: "Removed a profile photo",
} as const;

export type ModerationActionCode = keyof typeof MODERATION_ACTION_LABELS;

// What a staff member can choose on a case. One case = all reports on one target.
export const RESOLVE_ACTIONS = ["dismiss_reports", "hide_target", "suspend_owner"] as const;
export type ResolveAction = (typeof RESOLVE_ACTIONS)[number];

interface ResolveRule {
  who: readonly Role[];
  targets: readonly ReportTargetType[]; // what kind of case it works on
  reportStatus: "dismissed" | "resolved"; // what the case's open reports become
}

// The table the service follows (like EXCHANGE_ACTIONS): who may do it, on which kind of case.
export const RESOLVE_RULES: Record<ResolveAction, ResolveRule> = {
  dismiss_reports: { who: ["moderator", "admin"], targets: ["listing", "need", "user"], reportStatus: "dismissed" },
  // A person can't be "hidden"; their account is suspended instead.
  hide_target: { who: ["moderator", "admin"], targets: ["listing", "need"], reportStatus: "resolved" },
  // Suspending locks someone out of the whole app, so it's an admin decision.
  suspend_owner: { who: ["admin"], targets: ["listing", "need", "user"], reportStatus: "resolved" },
};

// Why a report was dismissed (default lists, docs/moderation.md §4).
export const DISMISS_REASONS = {
  no_rule_broken: "No rule was broken",
  not_enough_info: "Not enough information to act",
  already_removed: "Already removed by its owner",
  other: "Another reason",
} as const;

// Why a hidden post was put back.
export const RESTORE_REASONS = {
  hidden_by_mistake: "Hidden by mistake",
  new_information: "New information came to light",
  other: "Another reason",
} as const;

// Why a hide stood after the owner's appeal (the owner sees the label).
export const UPHOLD_REASONS = {
  rule_broken: "The rule was broken",
  nothing_new: "Nothing new in your message",
  other: "Another reason",
} as const;

// Why an admin reinstated a suspended account (e.g. after an emailed appeal, §4a).
export const REINSTATE_REASONS = {
  suspended_by_mistake: "Suspended by mistake",
  appeal_accepted: "Appeal accepted",
  suspension_served: "Suspension served",
  other: "Another reason",
} as const;

// Why an admin changed someone's role.
export const ROLE_REASONS = {
  appointed: "Appointed for the pilot",
  stepped_down: "Stepped down",
  access_removed: "Access removed",
  other: "Another reason",
} as const;

export const ROLE_LABELS = { member: "Member", moderator: "Moderator", admin: "Admin" } as const;

// The one admin above the others (not a role: an admin with the super admin flag).
export const SUPER_ADMIN_LABEL = "Super admin";

// Why the super admin handed the role to another admin.
export const TRANSFER_REASONS = {
  leaving: "Leaving the university",
  planned_handover: "Planned handover",
  other: "Another reason",
} as const;

export type DismissReason = keyof typeof DISMISS_REASONS;
export type RestoreReason = keyof typeof RESTORE_REASONS;

export const MODERATION_LIMITS = { noteMin: 10, noteMax: 500 } as const;

// Hiding and suspending name the RULE that was broken: one of the report reasons (so the
// owner of a hidden post sees e.g. "Hidden by a moderator: Spam or scam").
export function reasonLabelFor(action: string, reason: string | null): string | null {
  if (!reason) return null;
  if (action === "dismiss_reports") return DISMISS_REASONS[reason as DismissReason] ?? null;
  if (action === "restore_listing" || action === "restore_need") return RESTORE_REASONS[reason as RestoreReason] ?? null;
  if (action === "uphold_appeal") return UPHOLD_REASONS[reason as keyof typeof UPHOLD_REASONS] ?? null;
  if (action === "reinstate_account") return REINSTATE_REASONS[reason as keyof typeof REINSTATE_REASONS] ?? null;
  if (action === "change_role") return ROLE_REASONS[reason as keyof typeof ROLE_REASONS] ?? null;
  if (action === "transfer_super_admin") return TRANSFER_REASONS[reason as keyof typeof TRANSFER_REASONS] ?? null;
  if (action === "reject_photo" || action === "remove_photo") return photoReasonLabel(reason);
  return REPORT_REASONS[reason as ReportReasonCode]?.label ?? null;
}

// Why an action can't be taken on this case, or null if it can. The service turns the answer
// into 403 (wrong role / own case), 400 (wrong kind of target / reason) or 409 (state).
export type ResolveBlock = "not_allowed_for_role" | "own_case" | "wrong_target" | "reason_doesnt_fit";

export interface CaseFacts {
  targetType: ReportTargetType;
  ownerId: string; // the listing's / need's owner, or the reported person
}

export function resolveBlock(
  viewer: { userId: string; role: Role },
  facts: CaseFacts,
  action: ResolveAction,
  reason?: string,
): ResolveBlock | null {
  const rule = RESOLVE_RULES[action];
  // Nobody judges a case about themselves or their own post (checked before the role, so a
  // moderator looking at their own case learns why, not "admins only").
  if (facts.ownerId === viewer.userId) return "own_case";
  if (!rule.who.includes(viewer.role)) return "not_allowed_for_role";
  if (!rule.targets.includes(facts.targetType)) return "wrong_target";
  if (reason !== undefined && !reasonFits(action, facts.targetType, reason)) return "reason_doesnt_fit";
  return null;
}

function reasonFits(action: ResolveAction, targetType: ReportTargetType, reason: string): boolean {
  if (action === "dismiss_reports") return reason in DISMISS_REASONS;
  if (!(reason in REPORT_REASONS)) return false;
  // A hidden listing shows its reason to the owner, so it must make sense for a listing.
  return action === "hide_target" ? reasonFitsTarget(reason as ReportReasonCode, targetType) : true;
}
