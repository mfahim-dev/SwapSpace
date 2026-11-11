import type { RequestHandler } from "express";
import { createReportSchema } from "../schemas/report.schema.js";
import { createReport } from "../services/report.service.js";
import { currentUser } from "../utils/currentUser.js";
import { parseInput } from "../utils/validation.js";

// POST /api/v1/reports
export const postReport: RequestHandler = async (req, res) => {
  const user = currentUser(req);
  const input = parseInput(createReportSchema, req.body);
  const report = await createReport(user, input);
  // 201 with just the id: the reporter never sees a status page (docs/moderation.md §2).
  res.status(201).json(report);
};
