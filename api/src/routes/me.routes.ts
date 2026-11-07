import { Router, type RequestHandler } from "express";
import { getMe } from "../controllers/me.controller.js";

export function createMeRouter(requireAuth: RequestHandler) {
  const router = Router();
  router.use(requireAuth); // every /me route needs a signed-in user
  router.get("/", getMe);
  return router;
}
