import { Router, type RequestHandler } from "express";
import { getProfile, getProfileOptions } from "../controllers/profiles.controller.js";

// Public reference data for the profile form.
export function createProfileOptionsRouter() {
  const router = Router();
  router.get("/", getProfileOptions);
  return router;
}

// Other students' profiles: signed in only (names and study details aren't for the open
// internet), each detail filtered by its owner's choice in the service.
export function createProfilesRouter(requireAuth: RequestHandler) {
  const router = Router();
  router.use(requireAuth);
  router.get("/:id", getProfile);
  return router;
}
