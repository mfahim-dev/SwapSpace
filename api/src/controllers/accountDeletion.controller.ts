import type { RequestHandler } from "express";
import { verifyDeletionCodeSchema } from "../schemas/accountDeletion.schema.js";
import {
  cancelDeletion,
  getDeletionStatus,
  scheduleDeletion,
  sendDeletionCode,
  verifyDeletionCode,
} from "../services/accountDeletion.service.js";
import { currentUser } from "../utils/currentUser.js";
import { parseInput } from "../utils/validation.js";

// Self-service account deletion (docs/account-deletion.md §4).

// GET /api/v1/me/deletion
export const getDeletion: RequestHandler = async (req, res) => {
  res.status(200).json(await getDeletionStatus(currentUser(req)));
};

// POST /api/v1/me/deletion/code
export const postDeletionCode: RequestHandler = async (req, res) => {
  res.status(202).json(await sendDeletionCode(currentUser(req)));
};

// POST /api/v1/me/deletion/code/verify { code }
export const postDeletionCodeVerify: RequestHandler = async (req, res) => {
  const { code } = parseInput(verifyDeletionCodeSchema, req.body);
  res.status(200).json(await verifyDeletionCode(currentUser(req), code));
};

// POST /api/v1/me/deletion
export const postDeletion: RequestHandler = async (req, res) => {
  res.status(200).json(await scheduleDeletion(currentUser(req)));
};

// POST /api/v1/me/deletion/cancel
export const postDeletionCancel: RequestHandler = async (req, res) => {
  res.status(200).json(await cancelDeletion(currentUser(req)));
};
