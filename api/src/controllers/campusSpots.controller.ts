import type { RequestHandler } from "express";
import { listActiveSpots } from "../services/campusSpot.service.js";

// GET /api/v1/campus-spots
export const getCampusSpots: RequestHandler = async (_req, res) => {
  // Same for every signed-in student and rarely changes; "private" = only the browser may
  // keep a copy (the response is behind sign-in), for 5 minutes.
  res.set("Cache-Control", "private, max-age=300");
  res.status(200).json({ items: await listActiveSpots() });
};
