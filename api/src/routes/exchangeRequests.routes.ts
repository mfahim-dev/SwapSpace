import { Router, type RequestHandler } from "express";
import {
  deleteContact,
  getExchangeRequestById,
  getExchangeRequests,
  getSummary,
  postAccept,
  postConfirmMeeting,
  postExchangeRequest,
  postReject,
  postStatus,
  postWithdraw,
  putContact,
  putMeeting,
} from "../controllers/exchangeRequests.controller.js";
import { exchangeWriteLimiter } from "../middleware/rateLimit.js";

// Exchange requests (M4). Every route needs a signed-in campus user; the service makes sure
// only the two participants of an exchange can see or change it.
export function createExchangeRequestsRouter(requireAuth: RequestHandler) {
  const router = Router();
  router.use(requireAuth);
  router.get("/", getExchangeRequests);
  router.post("/", exchangeWriteLimiter, postExchangeRequest);
  router.get("/summary", getSummary); // before "/:id", or "summary" would be read as an id
  router.get("/:id", getExchangeRequestById);
  router.post("/:id/accept", exchangeWriteLimiter, postAccept); // owner
  router.post("/:id/reject", exchangeWriteLimiter, postReject); // owner
  router.post("/:id/withdraw", exchangeWriteLimiter, postWithdraw); // requester, while pending
  router.post("/:id/status", exchangeWriteLimiter, postStatus); // either: in_progress / completed / cancelled
  router.put("/:id/meeting", exchangeWriteLimiter, putMeeting); // either, while accepted: propose or replace the plan
  router.post("/:id/meeting/confirm", exchangeWriteLimiter, postConfirmMeeting); // the other side agrees
  router.put("/:id/contact", exchangeWriteLimiter, putContact); // either, after acceptance: share my contact
  router.delete("/:id/contact", exchangeWriteLimiter, deleteContact); // stop sharing
  return router;
}
