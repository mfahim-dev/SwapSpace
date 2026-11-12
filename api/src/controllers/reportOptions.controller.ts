import type { RequestHandler } from "express";
import { APPEAL_LIMITS, APPEAL_STATUS_LABELS, OVERTURN_REASONS, UPHOLD_REASONS } from "../services/appealRules.js";
import {
  DISMISS_REASONS,
  MODERATION_ACTION_LABELS,
  MODERATION_LIMITS,
  REINSTATE_REASONS,
  RESOLVE_RULES,
  RESTORE_REASONS,
  ROLE_LABELS,
  ROLE_REASONS,
  SUPER_ADMIN_LABEL,
  TRANSFER_REASONS,
} from "../services/moderationRules.js";
import {
  REPORT_LIMITS,
  REPORT_STATUS_LABELS,
  REPORT_TARGET_TYPES,
  reasonsForTarget,
} from "../services/reportRules.js";

// Built once: the rules are constants, so the response never changes while running.
const reportOptions = {
  targetTypes: REPORT_TARGET_TYPES,
  // The reasons a client should offer, already filtered to each target type (a listing can't
  // be "harassment", a person can't be "pirated"), so the website never hard-codes them.
  reasons: Object.fromEntries(REPORT_TARGET_TYPES.map((type) => [type, reasonsForTarget(type)])),
  statuses: Object.entries(REPORT_STATUS_LABELS).map(([value, label]) => ({ value, label })),
  limits: REPORT_LIMITS,
  // For the staff screens: labels and choices (who may use them is decided per case, in viewerCan).
  moderation: {
    resolveActions: Object.entries(RESOLVE_RULES).map(([value, rule]) => ({ value, targets: rule.targets, roles: rule.who })),
    actionLabels: MODERATION_ACTION_LABELS,
    dismissReasons: Object.entries(DISMISS_REASONS).map(([code, label]) => ({ code, label })),
    restoreReasons: Object.entries(RESTORE_REASONS).map(([code, label]) => ({ code, label })),
    // Admin account screens: suspending names the rule broken (the report reasons above).
    reinstateReasons: Object.entries(REINSTATE_REASONS).map(([code, label]) => ({ code, label })),
    roleReasons: Object.entries(ROLE_REASONS).map(([code, label]) => ({ code, label })),
    roles: Object.entries(ROLE_LABELS).map(([value, label]) => ({ value, label })),
    superAdminLabel: SUPER_ADMIN_LABEL,
    transferReasons: Object.entries(TRANSFER_REASONS).map(([code, label]) => ({ code, label })),
    // Appeals of hidden posts (docs/moderation.md §4a): limits, statuses, and a reason list per outcome.
    appeals: {
      limits: APPEAL_LIMITS,
      statuses: Object.entries(APPEAL_STATUS_LABELS).map(([value, label]) => ({ value, label })),
      overturnReasons: Object.entries(OVERTURN_REASONS).map(([code, label]) => ({ code, label })),
      upholdReasons: Object.entries(UPHOLD_REASONS).map(([code, label]) => ({ code, label })),
    },
    // Hiding / suspending name the rule broken: the report reasons for that target type (above).
    limits: MODERATION_LIMITS,
  },
};

// GET /api/v1/report-options (public)
// Everything a client needs to build the Report dialog and show labels.
export const getReportOptions: RequestHandler = (_req, res) => {
  res.set("Cache-Control", "public, max-age=300");
  res.status(200).json(reportOptions);
};
