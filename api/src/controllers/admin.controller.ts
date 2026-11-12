import type { RequestHandler } from "express";
import {
  adminUsersQuerySchema,
  auditQuerySchema,
  createCategorySchema,
  createProgrammeSchema,
  createSpotSchema,
  updateCategorySchema,
  updateProgrammeSchema,
  transferSuperAdminSchema,
  updateSpotSchema,
  updateUserSchema,
} from "../schemas/admin.schema.js";
import {
  createCategory,
  createProgramme,
  createSpot,
  handOverSuperAdmin,
  listAllCategories,
  listAllProgrammes,
  listAllSpotsForAdmin,
  listAudit,
  listUsers,
  updateCategory,
  updateProgramme,
  updateSpot,
  updateUser,
} from "../services/admin.service.js";
import { adminPhotosQuerySchema, approvePhotoSchema, rejectPhotoSchema, removePhotoSchema } from "../schemas/photo.schema.js";
import { decidePhoto, listPhotosForReview, type PhotoDecision } from "../services/photo.service.js";
import { currentUser } from "../utils/currentUser.js";
import { parseInput } from "../utils/validation.js";

type IdParams = { id: string };

// GET /api/v1/admin/users?q=&role=&status=&page=
export const getUsers: RequestHandler = async (req, res) => {
  res.status(200).json(await listUsers(currentUser(req), parseInput(adminUsersQuerySchema, req.query)));
};

// PATCH /api/v1/admin/users/:id
export const patchUser: RequestHandler<IdParams> = async (req, res) => {
  const input = parseInput(updateUserSchema, req.body);
  res.status(200).json(await updateUser(currentUser(req), req.params.id, input));
};

// POST /api/v1/admin/super-admin/transfer
export const postTransferSuperAdmin: RequestHandler = async (req, res) => {
  const input = parseInput(transferSuperAdminSchema, req.body);
  res.status(200).json(await handOverSuperAdmin(currentUser(req), input));
};

// GET /api/v1/admin/categories (hidden ones too)
export const getAdminCategories: RequestHandler = async (_req, res) => {
  res.status(200).json(await listAllCategories());
};

// POST /api/v1/admin/categories
export const postCategory: RequestHandler = async (req, res) => {
  const input = parseInput(createCategorySchema, req.body);
  res.status(201).json(await createCategory(currentUser(req), input));
};

// PATCH /api/v1/admin/categories/:id
export const patchCategory: RequestHandler<IdParams> = async (req, res) => {
  const input = parseInput(updateCategorySchema, req.body);
  res.status(200).json(await updateCategory(currentUser(req), req.params.id, input));
};

// GET /api/v1/admin/campus-spots (hidden ones too)
export const getAdminSpots: RequestHandler = async (_req, res) => {
  res.status(200).json(await listAllSpotsForAdmin());
};

// POST /api/v1/admin/campus-spots
export const postSpot: RequestHandler = async (req, res) => {
  const input = parseInput(createSpotSchema, req.body);
  res.status(201).json(await createSpot(currentUser(req), input));
};

// PATCH /api/v1/admin/campus-spots/:id
export const patchSpot: RequestHandler<IdParams> = async (req, res) => {
  const input = parseInput(updateSpotSchema, req.body);
  res.status(200).json(await updateSpot(currentUser(req), req.params.id, input));
};

// GET /api/v1/admin/audit?action=&page=
export const getAudit: RequestHandler = async (req, res) => {
  res.status(200).json(await listAudit(parseInput(auditQuerySchema, req.query)));
};

// GET /api/v1/admin/programmes (hidden ones too, with how many students chose each)
export const getAdminProgrammes: RequestHandler = async (_req, res) => {
  res.status(200).json(await listAllProgrammes());
};

// POST /api/v1/admin/programmes
export const postProgramme: RequestHandler = async (req, res) => {
  const input = parseInput(createProgrammeSchema, req.body);
  res.status(201).json(await createProgramme(currentUser(req), input));
};

// PATCH /api/v1/admin/programmes/:id (name, order, hide / show; the code never changes)
export const patchProgramme: RequestHandler<IdParams> = async (req, res) => {
  const input = parseInput(updateProgrammeSchema, req.body);
  res.status(200).json(await updateProgramme(currentUser(req), req.params.id, input));
};

// GET /api/v1/admin/photos?status=pending|approved&userId=&page= (moderators and admins)
export const getPhotos: RequestHandler = async (req, res) => {
  const query = parseInput(adminPhotosQuerySchema, req.query);
  res.status(200).json(await listPhotosForReview(currentUser(req), query));
};

const DECISION_SCHEMAS = { approve: approvePhotoSchema, reject: rejectPhotoSchema, remove: removePhotoSchema } as const;

// POST /api/v1/admin/photos/:id/approve | reject | remove
export function postPhotoDecision(decision: PhotoDecision): RequestHandler<IdParams> {
  return async (req, res) => {
    const input = parseInput(DECISION_SCHEMAS[decision], req.body ?? {});
    res.status(200).json(await decidePhoto(currentUser(req), req.params.id, decision, input));
  };
}
