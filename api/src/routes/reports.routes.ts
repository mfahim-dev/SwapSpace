import { Router, type RequestHandler } from "express";
import { postReport } from "../controllers/reports.controller.js";
import { exchangeWriteLimiter } from "../middleware/rateLimit.js";

// Reporting (M6a). Signed in; the per-user write limiter is the burst brake (a soft 24h cap
// lives in the service). Reading the queue is staff-only and arrives in M6c (/admin/reports).
export function createReportsRouter(requireAuth: RequestHandler) {
  const router = Router();
  router.use(requireAuth);
  router.post("/", exchangeWriteLimiter, postReport);
  return router;
}
