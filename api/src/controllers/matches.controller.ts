import type { RequestHandler } from "express";
import { matchesQuerySchema } from "../schemas/match.schema.js";
import { dismissMatch, listMatches, undoDismissMatch } from "../services/match.service.js";
import { currentUser } from "../utils/currentUser.js";
import { parseInput } from "../utils/validation.js";

// GET /api/v1/matches?needId=&page=&limit=
export const getMatches: RequestHandler = async (req, res) => {
  const user = currentUser(req);
  const query = parseInput(matchesQuerySchema, req.query);
  res.status(200).json(await listMatches(user, query));
};

type DismissalParams = { id: string; listingId: string };

// PUT /api/v1/needs/:id/dismissed-listings/:listingId ("Not useful" on a suggestion)
export const putDismissal: RequestHandler<DismissalParams> = async (req, res) => {
  await dismissMatch(currentUser(req), req.params.id, req.params.listingId);
  res.status(204).end();
};

// DELETE /api/v1/needs/:id/dismissed-listings/:listingId (Undo)
export const deleteDismissal: RequestHandler<DismissalParams> = async (req, res) => {
  await undoDismissMatch(currentUser(req), req.params.id, req.params.listingId);
  res.status(204).end();
};
