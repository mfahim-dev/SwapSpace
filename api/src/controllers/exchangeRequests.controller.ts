import type { RequestHandler } from "express";
import { createExchangeRequestSchema, myExchangeRequestsQuerySchema } from "../schemas/exchange.schema.js";
import { createExchangeRequest, getExchangeRequest, listMyExchangeRequests } from "../services/exchange.service.js";
import { currentUser } from "../utils/currentUser.js";
import { parseInput } from "../utils/validation.js";

type ExchangeParams = { id: string };

// GET /api/v1/exchange-requests?role=sent|received&status=...
export const getExchangeRequests: RequestHandler = async (req, res) => {
  const user = currentUser(req);
  const query = parseInput(myExchangeRequestsQuerySchema, req.query);
  res.status(200).json(await listMyExchangeRequests(user, query));
};

// POST /api/v1/exchange-requests
export const postExchangeRequest: RequestHandler = async (req, res) => {
  const user = currentUser(req);
  const input = parseInput(createExchangeRequestSchema, req.body);
  const exchange = await createExchangeRequest(user, input);
  res.status(201).location(`/api/v1/exchange-requests/${exchange.id}`).json(exchange);
};

// GET /api/v1/exchange-requests/:id
export const getExchangeRequestById: RequestHandler<ExchangeParams> = async (req, res) => {
  res.status(200).json(await getExchangeRequest(currentUser(req), req.params.id));
};
