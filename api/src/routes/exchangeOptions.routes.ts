import { Router } from "express";
import { getExchangeOptions } from "../controllers/exchangeOptions.controller.js";

// Public, like /listing-options: only labels and limits, nothing about anyone's exchanges.
export function createExchangeOptionsRouter() {
  const router = Router();
  router.get("/", getExchangeOptions);
  return router;
}
