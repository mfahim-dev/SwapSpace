import type { RequestHandler } from "express";
import { getHealthReport } from "../services/health.service.js";

export const getHealth: RequestHandler = async (_req, res) => {
  const report = await getHealthReport();
  // 503 tells monitors (and us) that the API is up but the DB is not.
  res.status(report.status === "ok" ? 200 : 503).json(report);
};
