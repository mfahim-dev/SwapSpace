import { Router, type RequestHandler } from "express";
import { postAppeal } from "../controllers/appeals.controller.js";
import { exchangeWriteLimiter } from "../middleware/rateLimit.js";

// Asking for a review of a hidden post (M6g). Signed in; the service checks it is YOUR post.
export function createAppealsRouter(requireAuth: RequestHandler) {
  const router = Router();
  router.use(requireAuth);
  router.post("/", exchangeWriteLimiter, postAppeal);
  return router;
}
