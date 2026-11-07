import { Router } from "express";

// All versioned endpoints live under /api/v1.
// Feature routers (me, listings, needs, ...) get mounted here in later milestones.
export const apiV1Router = Router();
