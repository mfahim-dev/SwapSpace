import type { RequestHandler } from "express";
import { myListingsQuerySchema } from "../schemas/listing.schema.js";
import { myNeedsQuerySchema } from "../schemas/need.schema.js";
import { updateMyProfileSchema } from "../schemas/profile.schema.js";
import { listMyListings } from "../services/listing.service.js";
import { listMyNeeds } from "../services/need.service.js";
import { uploadPhotoQuerySchema } from "../schemas/photo.schema.js";
import { deleteMyPhoto, uploadMyPhoto } from "../services/photo.service.js";
import { getOrCreateMyProfile, updateMyProfile } from "../services/profile.service.js";
import { AppError } from "../utils/AppError.js";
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

// GET /api/v1/me/listings
export const getMyListings: RequestHandler = async (req, res) => {
  const user = currentUser(req);
  const query = parseInput(myListingsQuerySchema, req.query); // 400 for ?page=abc etc.
  res.status(200).json(await listMyListings(user, query));
};

// GET /api/v1/me/needs
export const getMyNeeds: RequestHandler = async (req, res) => {
  const user = currentUser(req);
  const query = parseInput(myNeedsQuerySchema, req.query);
  res.status(200).json(await listMyNeeds(user, query));
};

// POST /api/v1/me/photo?visibility=partners&confirmed=true, body = the image bytes
// (Content-Type image/jpeg, image/png or image/webp). express.raw only reads those types,
// so anything else arrives as no Buffer: 415. The real type is checked from the bytes later.
export const postMyPhoto: RequestHandler = async (req, res) => {
  const user = currentUser(req);
  const query = parseInput(uploadPhotoQuerySchema, req.query);
  if (!Buffer.isBuffer(req.body) || req.body.length === 0) {
    throw new AppError(415, "UNSUPPORTED_FILE_TYPE", "Send the photo as JPEG, PNG or WebP");
  }
  res.status(201).json(await uploadMyPhoto(user, req.body, query));
};

// DELETE /api/v1/me/photo: removes the live and the waiting photo at once.
export const removeMyPhoto: RequestHandler = async (req, res) => {
  res.status(200).json(await deleteMyPhoto(currentUser(req)));
};
