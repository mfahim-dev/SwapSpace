import type { RequestHandler } from "express";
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
};

// GET /api/v1/report-options (public)
// Everything a client needs to build the Report dialog and show labels.
export const getReportOptions: RequestHandler = (_req, res) => {
  res.set("Cache-Control", "public, max-age=300");
  res.status(200).json(reportOptions);
};
