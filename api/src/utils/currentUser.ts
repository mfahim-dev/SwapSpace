import type { Request } from "express";
import type { AuthUser } from "../lib/auth/tokenVerifier.js";
import { AppError } from "./AppError.js";

// The signed-in user, as set by requireAuth from the VERIFIED token.
// requireAuth runs first, so this only fails if a route is wired up wrongly (fail closed).
export function currentUser(req: Request): AuthUser {
  if (!req.auth) throw new AppError(401, "UNAUTHENTICATED", "Sign in to use this endpoint");
  return req.auth;
}
