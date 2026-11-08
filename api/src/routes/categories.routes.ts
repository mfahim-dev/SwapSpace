import { Router } from "express";
import { getCategories } from "../controllers/categories.controller.js";

// Public: the browse page and filters need categories before anyone signs in.
// Managing categories (admin only) comes in M6.
export function createCategoriesRouter() {
  const router = Router();
  router.get("/", getCategories);
  return router;
}
