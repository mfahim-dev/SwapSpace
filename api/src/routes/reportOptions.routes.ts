import { Router } from "express";
import { getReportOptions } from "../controllers/reportOptions.controller.js";

// Public: reasons, labels, statuses and limits for the Report dialog.
export function createReportOptionsRouter() {
  const router = Router();
  router.get("/", getReportOptions);
  return router;
}
