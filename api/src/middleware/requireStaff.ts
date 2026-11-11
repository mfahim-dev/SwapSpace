import type { RequestHandler } from "express";
import { AppError } from "../utils/AppError.js";

// Guards the whole staff area (/api/v1/admin/...). Must come AFTER requireAuth.
// Members get exactly the answer a missing route gives (404 "Route ... does not exist"), so
// the staff area looks like it doesn't exist (docs/moderation.md §1). Moderators then get 403
// on admin-only routes via requireRole("admin"), because they know the area exists.
export const requireStaff: RequestHandler = (req, _res, next) => {
  const role = req.auth?.role;
  if (role !== "moderator" && role !== "admin") {
    throw new AppError(404, "NOT_FOUND", `Route ${req.method} ${req.baseUrl}${req.path} does not exist`);
  }
  next();
};
