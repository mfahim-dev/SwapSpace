import { Router, type RequestHandler } from "express";
import {
  getReportCaseById,
  getReportCases,
  postResolveReport,
  postRestoreListing,
  postRestoreNeed,
} from "../controllers/moderation.controller.js";
import { exchangeWriteLimiter } from "../middleware/rateLimit.js";
import { requireStaff } from "../middleware/requireStaff.js";

// The staff area (M6, docs/moderation.md §6). One guard for every route: not signed in -> 401,
// suspended -> 403 (requireAuth), member -> 404 as if it didn't exist (requireStaff).
// Admin-only routes (M6e) add requireRole("admin") -> 403 for moderators. Suspending, which
// shares the resolve route, is checked by the service (moderationRules.RESOLVE_RULES).
// Writes join the per-user write limiter.
export function createAdminRouter(requireAuth: RequestHandler) {
  const router = Router();
  router.use(requireAuth, requireStaff);
  router.get("/reports", getReportCases);
  router.get("/reports/:id", getReportCaseById);
  router.post("/reports/:id/resolve", exchangeWriteLimiter, postResolveReport);
  router.post("/listings/:id/restore", exchangeWriteLimiter, postRestoreListing);
  router.post("/needs/:id/restore", exchangeWriteLimiter, postRestoreNeed);
  return router;
}
