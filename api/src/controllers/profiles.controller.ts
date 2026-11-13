import type { RequestHandler } from "express";
import { getPublicProfile } from "../services/people.service.js";
import {
  DETAIL_FIELDS,
  DEFAULT_VISIBILITY,
  GENDERS,
  LANGUAGES,
  PHOTO_VISIBILITIES,
  PROFILE_LIMITS,
  SEMESTERS,
  VISIBILITIES,
} from "../services/profileRules.js";
import {
  PHOTO_CONFIRMATION,
  PHOTO_LIMITS,
  PHOTO_REJECT_REASONS,
  PHOTO_RULES,
  PHOTO_STATUS_LABELS,
  photoReviewRequired,
} from "../services/photoRules.js";
import { listActiveProgrammes } from "../services/programme.service.js";
import { currentUser } from "../utils/currentUser.js";

const asOptions = (labels: Record<string, string>) => Object.entries(labels).map(([value, label]) => ({ value, label }));

// GET /api/v1/profile-options (public): every value and label the profile form and the
// profile page need, so clients never hard-code them (like /listing-options).
export const getProfileOptions: RequestHandler = (_req, res) => {
  res.set("Cache-Control", "public, max-age=300");
  res.status(200).json({
    semesters: asOptions(SEMESTERS),
    languages: asOptions(LANGUAGES),
    genders: asOptions(GENDERS),
    visibilities: Object.entries(VISIBILITIES).map(([value, v]) => ({ value, ...v })),
    detailFields: DETAIL_FIELDS,
    defaultVisibility: DEFAULT_VISIBILITY,
    photoVisibilities: PHOTO_VISIBILITIES.map((value) => ({ value, ...VISIBILITIES[value] })),
    limits: PROFILE_LIMITS,
    photo: {
      rules: PHOTO_RULES,
      confirmation: PHOTO_CONFIRMATION,
      maxBytes: PHOTO_LIMITS.maxBytes,
      minSide: PHOTO_LIMITS.minSide,
      outputSize: PHOTO_LIMITS.outputSize,
      types: PHOTO_LIMITS.types,
      rejectReasons: asOptions(PHOTO_REJECT_REASONS),
      statusLabels: PHOTO_STATUS_LABELS,
      // Whether a new photo waits for a moderator (the upload form and the staff page adapt).
      reviewRequired: photoReviewRequired(),
    },
  });
};

// GET /api/v1/programmes (public, like campuses).
export const getProgrammes: RequestHandler = async (_req, res) => {
  const items = await listActiveProgrammes();
  res.set("Cache-Control", "public, max-age=300");
  res.status(200).json({ items });
};

// GET /api/v1/profiles/:id (signed in): another student's profile as the viewer may see it.
export const getProfile: RequestHandler = async (req, res) => {
  res.status(200).json(await getPublicProfile(currentUser(req), String(req.params.id)));
};
