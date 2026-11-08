import { Router, type RequestHandler } from "express";
import {
  getExchangeRequestById,
  getExchangeRequests,
  postExchangeRequest,
} from "../controllers/exchangeRequests.controller.js";

// Exchange requests (M4). Every route needs a signed-in campus user; the service makes sure
// only the two participants of an exchange can see or change it.
export function createExchangeRequestsRouter(requireAuth: RequestHandler) {
  const router = Router();
  router.use(requireAuth);
  router.get("/", getExchangeRequests);
  router.post("/", postExchangeRequest);
  router.get("/:id", getExchangeRequestById);
  return router;
}
