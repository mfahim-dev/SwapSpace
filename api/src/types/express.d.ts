import type { SignedInUser } from "../lib/auth/types.js";

// Teaches TypeScript that requests may carry the signed-in user set by requireAuth.
declare global {
  namespace Express {
    interface Request {
      auth?: SignedInUser;
    }
  }
}

export {};
