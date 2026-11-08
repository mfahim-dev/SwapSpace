import type { RequestHandler } from "express";
import { browseListingsQuerySchema } from "../schemas/listing.schema.js";
import { createNeedSchema, updateNeedSchema } from "../schemas/need.schema.js";
import { browseNeeds, closeNeed, createNeed, getNeed, updateNeed } from "../services/need.service.js";
import { currentUser } from "../utils/currentUser.js";
import { parseInput } from "../utils/validation.js";

type NeedParams = { id: string };

// GET /api/v1/needs (same query parameters as GET /listings)
export const getNeeds: RequestHandler = async (req, res) => {
  const user = currentUser(req);
  const query = parseInput(browseListingsQuerySchema, req.query);
  res.status(200).json(await browseNeeds(user, query));
};

// POST /api/v1/needs
export const postNeed: RequestHandler = async (req, res) => {
  const user = currentUser(req);
  const input = parseInput(createNeedSchema, req.body);
  const need = await createNeed(user, input);
  res.status(201).location(`/api/v1/needs/${need.id}`).json(need);
};

// GET /api/v1/needs/:id
export const getNeedById: RequestHandler<NeedParams> = async (req, res) => {
  res.status(200).json(await getNeed(currentUser(req), req.params.id));
};

// PATCH /api/v1/needs/:id
export const patchNeed: RequestHandler<NeedParams> = async (req, res) => {
  const user = currentUser(req);
  const input = parseInput(updateNeedSchema, req.body);
  res.status(200).json(await updateNeed(user, req.params.id, input));
};

// POST /api/v1/needs/:id/close
export const postCloseNeed: RequestHandler<NeedParams> = async (req, res) => {
  res.status(200).json(await closeNeed(currentUser(req), req.params.id));
};
