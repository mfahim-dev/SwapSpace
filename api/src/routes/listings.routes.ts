import { Router, type RequestHandler } from "express";
import {
  getListingById,
  getListings,
  patchListing,
  postArchiveListing,
  postListing,
} from "../controllers/listings.controller.js";

// Every listing route needs a signed-in campus user, including reading: listings show a
// student's name and when they're free, which shouldn't be visible to the whole internet.
// (Categories and listing options stay public: they contain nothing about people.)
export function createListingsRouter(requireAuth: RequestHandler) {
  const router = Router();
  router.use(requireAuth);
  router.get("/", getListings); // browse / search / filter
  router.post("/", postListing);
  router.get("/:id", getListingById);
  router.patch("/:id", patchListing);
  router.post("/:id/archive", postArchiveListing);
  return router;
}
