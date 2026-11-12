import type { RequestHandler } from "express";
import { createAppealSchema } from "../schemas/appeal.schema.js";
import { createAppeal } from "../services/appeal.service.js";
import { currentUser } from "../utils/currentUser.js";
import { parseInput } from "../utils/validation.js";

// POST /api/v1/appeals { actionId, message }: the owner of a hidden post asks for a review.
export const postAppeal: RequestHandler = async (req, res) => {
  const input = parseInput(createAppealSchema, req.body);
  res.status(201).json(await createAppeal(currentUser(req), input));
};
