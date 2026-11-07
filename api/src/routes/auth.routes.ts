import { Router } from "express";

// Public settings a client needs BEFORE the user signs in, e.g. to warn on the
// sign-up form that only campus emails work. Rules stay defined in one place: here.
export function createAuthRouter(allowedEmailDomains: readonly string[]) {
  const router = Router();
  router.get("/config", (_req, res) => {
    res.json({ allowedEmailDomains });
  });
  return router;
}
