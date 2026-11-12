import type { RequestHandler } from "express";
import { adminAppealsQuerySchema, decideAppealSchema } from "../schemas/appeal.schema.js";
import { decideAppeal, listAppeals } from "../services/appeal.service.js";
import { adminReportsQuerySchema, resolveReportSchema, restorePostSchema } from "../schemas/moderation.schema.js";
import {
  getReportCase,
  listReportCases,
  resolveReportCase,
  restoreListing,
  restoreNeed,
} from "../services/moderation.service.js";
import { currentUser } from "../utils/currentUser.js";
import { parseInput } from "../utils/validation.js";

type IdParams = { id: string };

// GET /api/v1/admin/reports?status=open&targetType=listing&page=1
export const getReportCases: RequestHandler = async (req, res) => {
  const query = parseInput(adminReportsQuerySchema, req.query);
  res.status(200).json(await listReportCases(currentUser(req), query));
};

// GET /api/v1/admin/reports/:id (the case that report belongs to)
export const getReportCaseById: RequestHandler<IdParams> = async (req, res) => {
  res.status(200).json(await getReportCase(currentUser(req), req.params.id));
};

// POST /api/v1/admin/reports/:id/resolve
export const postResolveReport: RequestHandler<IdParams> = async (req, res) => {
  const input = parseInput(resolveReportSchema, req.body);
  res.status(200).json(await resolveReportCase(currentUser(req), req.params.id, input));
};

// POST /api/v1/admin/listings/:id/restore
export const postRestoreListing: RequestHandler<IdParams> = async (req, res) => {
  const input = parseInput(restorePostSchema, req.body);
  res.status(200).json(await restoreListing(currentUser(req), req.params.id, input));
};

// POST /api/v1/admin/needs/:id/restore
export const postRestoreNeed: RequestHandler<IdParams> = async (req, res) => {
  const input = parseInput(restorePostSchema, req.body);
  res.status(200).json(await restoreNeed(currentUser(req), req.params.id, input));
};

// GET /api/v1/admin/appeals?status=pending|decided&page=1
export const getAppeals: RequestHandler = async (req, res) => {
  const query = parseInput(adminAppealsQuerySchema, req.query);
  res.status(200).json(await listAppeals(currentUser(req), query));
};

// POST /api/v1/admin/appeals/:id/decide
export const postDecideAppeal: RequestHandler<IdParams> = async (req, res) => {
  const input = parseInput(decideAppealSchema, req.body);
  res.status(200).json(await decideAppeal(currentUser(req), req.params.id, input));
};
