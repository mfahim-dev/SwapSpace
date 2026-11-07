import type { RequestHandler } from "express";
import type { Role } from "../generated/prisma/enums.js";
import { AppError } from "../utils/AppError.js";

// Lets a request through only if the signed-in user has one of the listed roles.
// Must come AFTER requireAuth. Roles are listed explicitly (no "admin beats moderator"
// magic), so each route says exactly who may use it:
//
//   router.get("/reports", requireRole("moderator", "admin"), listReports);
//   router.patch("/users/:id", requireRole("admin"), updateUser);
export function requireRole(...allowed: [Role, ...Role[]]): RequestHandler {
  return (req, _res, next) => {
    if (!req.auth) {
      // requireAuth wasn't run first: a wiring bug, so fail closed.
      throw new AppError(401, "UNAUTHENTICATED", "Sign in to use this endpoint");
    }
    if (!allowed.includes(req.auth.role)) {
      // We know who they are; they just aren't allowed: 403, not 401.
      throw new AppError(403, "FORBIDDEN", "You don't have permission to do this");
    }
    next();
  };
}
