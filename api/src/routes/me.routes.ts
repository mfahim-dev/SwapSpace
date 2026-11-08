import { Router, type RequestHandler } from "express";
import { getMe, getMyListings, getMyNeeds, updateMe } from "../controllers/me.controller.js";

export function createMeRouter(requireAuth: RequestHandler) {
  const router = Router();
  router.use(requireAuth); // every /me route needs a signed-in user
  router.get("/", getMe);
  router.patch("/", updateMe);
  router.get("/listings", getMyListings); // my own listings, including archived ones
  router.get("/needs", getMyNeeds); // my own needs, including closed ones
  return router;
}
