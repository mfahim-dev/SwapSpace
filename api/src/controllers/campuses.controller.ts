import type { RequestHandler } from "express";
import { listActiveCampuses } from "../services/campus.service.js";

// GET /api/v1/campuses (public, like categories: the profile form needs the list).
export const getCampuses: RequestHandler = async (_req, res) => {
  const campuses = await listActiveCampuses();
  res.set("Cache-Control", "public, max-age=300");
  res.status(200).json({ items: campuses });
};
