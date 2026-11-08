import type { RequestHandler } from "express";
import { listActiveCategories } from "../services/category.service.js";

export const getCategories: RequestHandler = async (_req, res) => {
  const categories = await listActiveCategories();
  // Same for every visitor and rarely changes, so browsers and proxies may reuse it
  // for 5 minutes instead of asking again on every page.
  res.set("Cache-Control", "public, max-age=300");
  // Wrapped in { items } (not a bare array), the same shape paginated lists will use.
  res.status(200).json({ items: categories });
};
