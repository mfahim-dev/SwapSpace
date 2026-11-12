import { Router } from "express";

// Public settings a client needs BEFORE the user signs in, e.g. to warn on the
// sign-up form that only campus emails work. Rules stay defined in one place: here.
export function createAuthRouter(allowedEmailDomains: readonly string[], supportEmail?: string | null) {
  const router = Router();
  router.get("/config", (_req, res) => {
    // supportEmail: where a suspended student writes (null until the admin sets SUPPORT_EMAIL).
    res.json({ allowedEmailDomains, supportEmail: supportEmail ?? null });
  });
  return router;
}
