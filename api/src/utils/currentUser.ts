import type { Request } from "express";
import type { SignedInUser } from "../lib/auth/types.js";
import { AppError } from "./AppError.js";

// The signed-in user (id + email from the VERIFIED token, role from our database),
// as set by requireAuth.
// requireAuth runs first, so this only fails if a route is wired up wrongly (fail closed).
export function currentUser(req: Request): SignedInUser {
  if (!req.auth) throw new AppError(401, "UNAUTHENTICATED", "Sign in to use this endpoint");
  return req.auth;
}
