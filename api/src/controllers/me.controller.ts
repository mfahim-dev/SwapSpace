import type { Request, RequestHandler } from "express";
import type { AuthUser } from "../lib/auth/tokenVerifier.js";
import { updateMyProfileSchema } from "../schemas/profile.schema.js";
import { getOrCreateMyProfile, updateMyProfile } from "../services/profile.service.js";
import { AppError } from "../utils/AppError.js";
import { parseInput } from "../utils/validation.js";

// requireAuth runs first, so this only fails if a route is wired up wrongly.
function currentUser(req: Request): AuthUser {
  if (!req.auth) throw new AppError(401, "UNAUTHENTICATED", "Sign in to use this endpoint");
  return req.auth;
}

export const getMe: RequestHandler = async (req, res) => {
  const profile = await getOrCreateMyProfile(currentUser(req));
  res.status(200).json(profile);
};

export const updateMe: RequestHandler = async (req, res) => {
  const user = currentUser(req);
  const input = parseInput(updateMyProfileSchema, req.body); // 400 if anything is off
  const profile = await updateMyProfile(user, input);
  res.status(200).json(profile);
};
