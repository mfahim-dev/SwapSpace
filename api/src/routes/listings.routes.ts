import { Router, type RequestHandler } from "express";
import { postListing } from "../controllers/listings.controller.js";

// requireAuth is added per route, not to the whole router: browsing and reading a
// listing (M3c/M3d) will be public, while creating and editing need a signed-in user.
export function createListingsRouter(requireAuth: RequestHandler) {
  const router = Router();
  router.post("/", requireAuth, postListing);
  return router;
}
