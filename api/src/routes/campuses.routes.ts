import { Router } from "express";
import { getCampuses } from "../controllers/campuses.controller.js";

// Public reference data: the campuses a student can pick on their profile.
export function createCampusesRouter() {
  const router = Router();
  router.get("/", getCampuses);
  return router;
}
