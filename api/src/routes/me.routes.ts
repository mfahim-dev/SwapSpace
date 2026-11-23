import express, { Router, type RequestHandler } from "express";
import { getMe, getMyListings, getMyNeeds, postMyPhoto, removeMyPhoto, updateMe } from "../controllers/me.controller.js";
import {
  getDeletion,
  postDeletion,
  postDeletionCancel,
  postDeletionCode,
  postDeletionCodeVerify,
} from "../controllers/accountDeletion.controller.js";
import { exchangeWriteLimiter } from "../middleware/rateLimit.js";
import { PHOTO_LIMITS } from "../services/photoRules.js";

export function createMeRouter(requireAuth: RequestHandler) {
  const router = Router();
  router.use(requireAuth); // every /me route needs a signed-in user
  router.get("/", getMe);
  router.patch("/", updateMe);
  router.get("/listings", getMyListings); // my own listings, including archived ones
  router.get("/needs", getMyNeeds); // my own needs, including closed ones
  // Profile photo: the raw image as the body (no multipart library needed). Too big -> 413.
  router.post(
    "/photo",
    exchangeWriteLimiter,
    express.raw({ type: [...PHOTO_LIMITS.types], limit: PHOTO_LIMITS.maxBytes }),
    postMyPhoto,
  );
  router.delete("/photo", exchangeWriteLimiter, removeMyPhoto);
  // Deleting the account (docs/account-deletion.md): status, email code, schedule, keep it.
  router.get("/deletion", getDeletion);
  router.post("/deletion/code", exchangeWriteLimiter, postDeletionCode);
  router.post("/deletion/code/verify", exchangeWriteLimiter, postDeletionCodeVerify);
  router.post("/deletion", exchangeWriteLimiter, postDeletion);
  router.post("/deletion/cancel", exchangeWriteLimiter, postDeletionCancel);
  return router;
}
