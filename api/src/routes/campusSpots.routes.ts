import { Router, type RequestHandler } from "express";
import { getCampusSpots } from "../controllers/campusSpots.controller.js";

// Campus meeting places. Signed in only: where students meet isn't for the open internet.
// Managing them (admin) is `npm run spots` for now, admin screens in M6.
export function createCampusSpotsRouter(requireAuth: RequestHandler) {
  const router = Router();
  router.use(requireAuth);
  router.get("/", getCampusSpots);
  return router;
}
