import cors from "cors";
import express from "express";
import helmet from "helmet";
import { env } from "./config/env.js";
import { errorHandler } from "./middleware/errorHandler.js";
import { notFound } from "./middleware/notFound.js";
import { healthRouter } from "./routes/health.routes.js";
import { apiV1Router } from "./routes/index.js";

// Builds the Express app without starting a server, so tests can use it directly.
export function createApp() {
  const app = express();

  app.use(helmet());
  // Browsers need CORS. A future Flutter app doesn't, so this setting won't affect it.
  app.use(cors({ origin: env.WEB_ORIGIN }));
  app.use(express.json({ limit: "100kb" }));

  app.use("/health", healthRouter);
  app.use("/api/v1", apiV1Router);

  app.use(notFound);
  app.use(errorHandler);

  return app;
}
