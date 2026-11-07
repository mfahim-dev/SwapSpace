import { Router, type RequestHandler } from "express";
import { createMeRouter } from "./me.routes.js";

interface ApiV1Deps {
  requireAuth: RequestHandler;
}

// All versioned endpoints live under /api/v1.
// Feature routers (listings, needs, ...) get mounted here in later milestones.
export function createApiV1Router({ requireAuth }: ApiV1Deps) {
  const router = Router();
  router.use("/me", createMeRouter(requireAuth));
  return router;
}
