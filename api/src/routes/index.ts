import { Router, type RequestHandler } from "express";
import { createAdminRouter } from "./admin.routes.js";
import { createAppealsRouter } from "./appeals.routes.js";
import { createAuthRouter } from "./auth.routes.js";
import { createCampusesRouter } from "./campuses.routes.js";
import { createCampusSpotsRouter } from "./campusSpots.routes.js";
import { createCategoriesRouter } from "./categories.routes.js";
import { createExchangeOptionsRouter } from "./exchangeOptions.routes.js";
import { createExchangeRequestsRouter } from "./exchangeRequests.routes.js";
import { createListingOptionsRouter } from "./listingOptions.routes.js";
import { createListingsRouter } from "./listings.routes.js";
import { createMatchesRouter } from "./matches.routes.js";
import { createMeRouter } from "./me.routes.js";
import { createMobileOtpRouter } from "./mobileOtp.routes.js";
import { createNeedsRouter } from "./needs.routes.js";
import { createProfileOptionsRouter, createProfilesRouter } from "./profiles.routes.js";
import { createReportOptionsRouter } from "./reportOptions.routes.js";
import { createReportsRouter } from "./reports.routes.js";
import type { Mailer } from "../lib/mailer.js";

interface ApiV1Deps {
  requireAuth: RequestHandler;
  allowedEmailDomains: readonly string[];
  supportEmail?: string | null;
  getMailerFn?: () => Mailer | null;
}

// All versioned endpoints live under /api/v1.
// Feature routers (listings, needs, ...) get mounted here in later milestones.
export function createApiV1Router({ requireAuth, allowedEmailDomains, supportEmail, getMailerFn }: ApiV1Deps) {
  const router = Router();
  router.use("/auth", createAuthRouter(allowedEmailDomains, supportEmail)); // public
  router.use("/mobile-otp", createMobileOtpRouter({ allowedEmailDomains, getMailerFn })); // public, rate-limited
  router.use("/categories", createCategoriesRouter()); // public
  router.use("/campuses", createCampusesRouter()); // public
  router.use("/listing-options", createListingOptionsRouter()); // public
  router.use("/exchange-options", createExchangeOptionsRouter()); // public
  router.use("/report-options", createReportOptionsRouter()); // public
  router.use("/profile-options", createProfileOptionsRouter()); // public
  router.use("/listings", createListingsRouter(requireAuth)); // signed in
  router.use("/needs", createNeedsRouter(requireAuth)); // signed in
  router.use("/matches", createMatchesRouter(requireAuth)); // signed in, own needs only
  router.use("/exchange-requests", createExchangeRequestsRouter(requireAuth)); // participants only
  router.use("/campus-spots", createCampusSpotsRouter(requireAuth)); // signed in
  router.use("/reports", createReportsRouter(requireAuth)); // signed in
  router.use("/appeals", createAppealsRouter(requireAuth)); // signed in, own hidden posts
  router.use("/profiles", createProfilesRouter(requireAuth)); // signed in
  router.use("/admin", createAdminRouter(requireAuth)); // staff only (members get 404)
  router.use("/me", createMeRouter(requireAuth));
  return router;
}
