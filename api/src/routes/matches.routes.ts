import { Router, type RequestHandler } from "express";
import { getMatches } from "../controllers/matches.controller.js";

// Suggestions for my open needs. Read-only: a suggestion never creates an exchange.
export function createMatchesRouter(requireAuth: RequestHandler) {
  const router = Router();
  router.use(requireAuth);
  router.get("/", getMatches);
  return router;
}
