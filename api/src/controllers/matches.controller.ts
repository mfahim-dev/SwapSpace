import type { RequestHandler } from "express";
import { matchesQuerySchema } from "../schemas/match.schema.js";
import { listMatches } from "../services/match.service.js";
import { currentUser } from "../utils/currentUser.js";
import { parseInput } from "../utils/validation.js";

// GET /api/v1/matches?needId=&page=&limit=
export const getMatches: RequestHandler = async (req, res) => {
  const user = currentUser(req);
  const query = parseInput(matchesQuerySchema, req.query);
  res.status(200).json(await listMatches(user, query));
};
