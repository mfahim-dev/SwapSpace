import { Router, type RequestHandler } from "express";
import {
  getAppeals,
  getReportCaseById,
  getReportCases,
  postDecideAppeal,
  postResolveReport,
  postRestoreListing,
  postRestoreNeed,
} from "../controllers/moderation.controller.js";
import {
  getAdminCategories,
  getAdminProgrammes,
  getAdminSpots,
  getAudit,
  getPhotos,
  getUsers,
  patchCategory,
  patchProgramme,
  patchSpot,
  patchUser,
  postCategory,
  postPhotoDecision,
  postProgramme,
  postSpot,
  postTransferSuperAdmin,
} from "../controllers/admin.controller.js";
import { exchangeWriteLimiter } from "../middleware/rateLimit.js";
import { requireRole } from "../middleware/requireRole.js";
import { requireStaff } from "../middleware/requireStaff.js";

// The staff area (M6, docs/moderation.md §6). One guard for every route: not signed in -> 401,
// suspended -> 403 (requireAuth), member -> 404 as if it didn't exist (requireStaff).
// Admin-only routes add requireRole("admin") -> 403 for moderators. Suspending, which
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
  // Appeals of hidden posts (M6g): decided by a different staff member (checked by the service).
  router.get("/appeals", getAppeals);
  router.post("/appeals/:id/decide", exchangeWriteLimiter, postDecideAppeal);
  // Profile photos (docs/profile-photo.md): nobody sees a new photo until staff approve it.
  router.get("/photos", getPhotos);
  router.post("/photos/:id/approve", exchangeWriteLimiter, postPhotoDecision("approve"));
  router.post("/photos/:id/reject", exchangeWriteLimiter, postPhotoDecision("reject"));
  router.post("/photos/:id/remove", exchangeWriteLimiter, postPhotoDecision("remove"));

  // Admins only (M6e). Moderators know the area exists, so they get 403 here, not 404.
  const adminOnly = requireRole("admin");
  router.get("/users", adminOnly, getUsers);
  router.patch("/users/:id", adminOnly, exchangeWriteLimiter, patchUser);
  // Only the super admin succeeds (403 SUPER_ADMIN_ONLY for other admins, from the service).
  router.post("/super-admin/transfer", adminOnly, exchangeWriteLimiter, postTransferSuperAdmin);
  router.get("/categories", adminOnly, getAdminCategories);
  router.post("/categories", adminOnly, exchangeWriteLimiter, postCategory);
  router.patch("/categories/:id", adminOnly, exchangeWriteLimiter, patchCategory);
  router.get("/campus-spots", adminOnly, getAdminSpots);
  router.post("/campus-spots", adminOnly, exchangeWriteLimiter, postSpot);
  router.patch("/campus-spots/:id", adminOnly, exchangeWriteLimiter, patchSpot);
  router.get("/programmes", adminOnly, getAdminProgrammes);
  router.post("/programmes", adminOnly, exchangeWriteLimiter, postProgramme);
  router.patch("/programmes/:id", adminOnly, exchangeWriteLimiter, patchProgramme);
  router.get("/audit", adminOnly, getAudit);
  return router;
}
