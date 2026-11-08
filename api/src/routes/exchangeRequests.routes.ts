import { Router, type RequestHandler } from "express";
import {
  getExchangeRequestById,
  getExchangeRequests,
  postAccept,
  postExchangeRequest,
  postReject,
  postStatus,
  postWithdraw,
} from "../controllers/exchangeRequests.controller.js";

// Exchange requests (M4). Every route needs a signed-in campus user; the service makes sure
// only the two participants of an exchange can see or change it.
export function createExchangeRequestsRouter(requireAuth: RequestHandler) {
  const router = Router();
  router.use(requireAuth);
  router.get("/", getExchangeRequests);
  router.post("/", postExchangeRequest);
  router.get("/:id", getExchangeRequestById);
  router.post("/:id/accept", postAccept); // owner
  router.post("/:id/reject", postReject); // owner
  router.post("/:id/withdraw", postWithdraw); // requester, while pending
  router.post("/:id/status", postStatus); // either: in_progress / completed / cancelled
  return router;
}
