import cors from "cors";
import express from "express";
import helmet from "helmet";
import { env } from "./config/env.js";
import { errorHandler } from "./middleware/errorHandler.js";
import { notFound } from "./middleware/notFound.js";
import { healthRouter } from "./routes/health.routes.js";
import { supabaseTokenVerifier, type TokenVerifier } from "./lib/auth/tokenVerifier.js";
import type { AccountLookup } from "./lib/auth/types.js";
import { getAccountForAuth } from "./services/profile.service.js";
import { createRequireAuth } from "./middleware/requireAuth.js";
import { createApiV1Router } from "./routes/index.js";
import { createGlobalLimiter } from "./middleware/rateLimit.js";
import type { Mailer } from "./lib/mailer.js";

interface AppOptions {
  // Checks login tokens. Defaults to Supabase; tests pass one that trusts a local key.
  tokenVerifier?: TokenVerifier | null;
  // Campus email domains allowed in. Defaults to ALLOWED_EMAIL_DOMAINS from .env.
  allowedEmailDomains?: readonly string[];
  // Reads role/status for a signed-in user. Defaults to the database; tests pass a fake.
  lookupAccount?: AccountLookup;
  // Where suspended students are told to write. Defaults to SUPPORT_EMAIL from .env; null = none
  // (tests pass null so a developer's own .env can't change their results).
  supportEmail?: string | null;
  // Optional mailer override for mobile OTP tests.
  getMailerFn?: () => Mailer | null;
}

// Builds the Express app without starting a server, so tests can use it directly.
export function createApp({
  tokenVerifier = supabaseTokenVerifier,
  allowedEmailDomains = env.ALLOWED_EMAIL_DOMAINS,
  lookupAccount = getAccountForAuth,
  supportEmail = env.SUPPORT_EMAIL,
  getMailerFn,
}: AppOptions = {}) {
  const app = express();

  // So rate limiting sees the real client IP when we're behind a proxy (0 = none locally).
  app.set("trust proxy", env.TRUST_PROXY);

  app.use(helmet());
  // Browsers need CORS. A future Flutter app doesn't, so this setting won't affect it.
  app.use(cors({ origin: env.WEB_ORIGIN }));
  app.use(express.json({ limit: "100kb" }));

  app.use("/health", healthRouter);
  const requireAuth = createRequireAuth({
    verifier: tokenVerifier,
    allowedEmailDomains,
    lookupAccount,
    supportEmail,
  });
  // Global flood brake on everything under /api/v1, per student or per IP (health stays unlimited).
  app.use(
    "/api/v1",
    createGlobalLimiter({ verifier: tokenVerifier }),
    createApiV1Router({ requireAuth, allowedEmailDomains, supportEmail, getMailerFn }),
  );

  app.use(notFound);
  app.use(errorHandler);

  return app;
}
