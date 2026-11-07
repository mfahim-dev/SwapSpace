import type { AuthUser } from "../lib/auth/tokenVerifier.js";

// Teaches TypeScript that requests may carry the verified user set by requireAuth.
declare global {
  namespace Express {
    interface Request {
      auth?: AuthUser;
    }
  }
}

export {};
