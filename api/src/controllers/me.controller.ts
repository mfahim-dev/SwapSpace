import type { RequestHandler } from "express";
import { updateMyProfileSchema } from "../schemas/profile.schema.js";
import { getOrCreateMyProfile, updateMyProfile } from "../services/profile.service.js";
import { currentUser } from "../utils/currentUser.js";
import { parseInput } from "../utils/validation.js";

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
