import { Router } from "express";
import { getListingOptions } from "../controllers/listingOptions.controller.js";

// Public: labels and form rules for listings (types, modes, conditions, availability).
export function createListingOptionsRouter() {
  const router = Router();
  router.get("/", getListingOptions);
  return router;
}
