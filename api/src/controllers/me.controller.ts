import type { RequestHandler } from "express";
import { getOrCreateMyProfile } from "../services/profile.service.js";
import { AppError } from "../utils/AppError.js";

export const getMe: RequestHandler = async (req, res) => {
  // requireAuth runs first, so this only fails if the route is wired up wrongly.
  if (!req.auth) throw new AppError(401, "UNAUTHENTICATED", "Sign in to use this endpoint");

  const profile = await getOrCreateMyProfile(req.auth);
  res.status(200).json(profile);
};
