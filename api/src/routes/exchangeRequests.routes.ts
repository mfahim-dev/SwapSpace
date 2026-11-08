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

// Exchange requests (M4). Every route needs a signed-in campus user; the service makes sure
// only the two participants of an exchange can see or change it.
export function createExchangeRequestsRouter(requireAuth: RequestHandler) {
  const router = Router();
  router.use(requireAuth);
  router.get("/", getExchangeRequests);
  router.post("/", postExchangeRequest);
  router.get("/summary", getSummary); // before "/:id", or "summary" would be read as an id
  router.get("/:id", getExchangeRequestById);
  router.post("/:id/accept", postAccept); // owner
  router.post("/:id/reject", postReject); // owner
  router.post("/:id/withdraw", postWithdraw); // requester, while pending
  router.post("/:id/status", postStatus); // either: in_progress / completed / cancelled
  router.put("/:id/meeting", putMeeting); // either, while accepted: propose or replace the plan
  router.post("/:id/meeting/confirm", postConfirmMeeting); // the other side agrees
  router.put("/:id/contact", putContact); // either, after acceptance: share my contact
  router.delete("/:id/contact", deleteContact); // stop sharing
  return router;
}
