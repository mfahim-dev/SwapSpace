import { Router, type RequestHandler } from "express";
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
  return router;
}
