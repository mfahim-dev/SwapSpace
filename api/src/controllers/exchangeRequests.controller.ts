import type { RequestHandler } from "express";
import {
  confirmMeetingSchema,
  createExchangeRequestSchema,
  exchangeStatusChangeSchema,
  myExchangeRequestsQuerySchema,
  proposeMeetingSchema,
  rejectExchangeSchema,
  STATUS_ACTIONS,
} from "../schemas/exchange.schema.js";
import {
  confirmMeeting,
  createExchangeRequest,
  getExchangeRequest,
  getExchangeSummary,
  listMyExchangeRequests,
  performExchangeAction,
  proposeMeeting,
  removeContact,
  shareContact,
} from "../services/exchange.service.js";
import type { ExchangeAction } from "../services/exchangeRules.js";
import { shareContactSchema } from "../schemas/contact.schema.js";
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

// POST /api/v1/exchange-requests/:id/accept | reject | withdraw
// No body: who may do it, and when, is decided by the service from the token and the row.
function actionHandler(action: ExchangeAction): RequestHandler<ExchangeParams> {
  return async (req, res) => {
    res.status(200).json(await performExchangeAction(currentUser(req), req.params.id, action));
  };
}

export const postAccept = actionHandler("accept");
export const postWithdraw = actionHandler("withdraw");

// POST /api/v1/exchange-requests/:id/reject  { reason? } (a body is optional)
export const postReject: RequestHandler<ExchangeParams> = async (req, res) => {
  const user = currentUser(req);
  const { reason } = parseInput(rejectExchangeSchema, req.body ?? {});
  res.status(200).json(await performExchangeAction(user, req.params.id, "reject", reason ?? null));
};

// GET /api/v1/exchange-requests/summary
export const getSummary: RequestHandler = async (req, res) => {
  res.status(200).json(await getExchangeSummary(currentUser(req)));
};

// POST /api/v1/exchange-requests/:id/status  { "status": "in_progress" | "completed" | "cancelled" }
export const postStatus: RequestHandler<ExchangeParams> = async (req, res) => {
  const user = currentUser(req);
  const { status, reason } = parseInput(exchangeStatusChangeSchema, req.body);
  res.status(200).json(await performExchangeAction(user, req.params.id, STATUS_ACTIONS[status], reason ?? null));
};

// PUT /api/v1/exchange-requests/:id/meeting  { format, spotId?, startsAt? }
export const putMeeting: RequestHandler<ExchangeParams> = async (req, res) => {
  const user = currentUser(req);
  const input = parseInput(proposeMeetingSchema, req.body);
  res.status(200).json(await proposeMeeting(user, req.params.id, input));
};

// POST /api/v1/exchange-requests/:id/meeting/confirm  { proposedAt }
export const postConfirmMeeting: RequestHandler<ExchangeParams> = async (req, res) => {
  const user = currentUser(req);
  const input = parseInput(confirmMeetingSchema, req.body);
  res.status(200).json(await confirmMeeting(user, req.params.id, input));
};

// PUT /api/v1/exchange-requests/:id/contact  { whatsapp?, instagram?, uniEmail?, saveToProfile? }
export const putContact: RequestHandler<ExchangeParams> = async (req, res) => {
  const user = currentUser(req);
  const input = parseInput(shareContactSchema, req.body);
  res.status(200).json(await shareContact(user, req.params.id, input));
};

// DELETE /api/v1/exchange-requests/:id/contact: stop sharing (returns the updated exchange)
export const deleteContact: RequestHandler<ExchangeParams> = async (req, res) => {
  res.status(200).json(await removeContact(currentUser(req), req.params.id));
};
