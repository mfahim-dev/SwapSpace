import { Router, type RequestHandler } from "express";
import { deleteDismissal, putDismissal } from "../controllers/matches.controller.js";
import { getNeedById, getNeeds, patchNeed, postCloseNeed, postNeed } from "../controllers/needs.controller.js";

// Needs ("I'm looking for..."). Every route needs a signed-in campus user, like listings.
export function createNeedsRouter(requireAuth: RequestHandler) {
  const router = Router();
  router.use(requireAuth);
  router.get("/", getNeeds);
  router.post("/", postNeed);
  router.get("/:id", getNeedById);
  router.patch("/:id", patchNeed);
  router.post("/:id/close", postCloseNeed);
  // "Not useful" on a suggestion for this need, and Undo (owner only, open need; idempotent)
  router.put("/:id/dismissed-listings/:listingId", putDismissal);
  router.delete("/:id/dismissed-listings/:listingId", deleteDismissal);
  return router;
}
