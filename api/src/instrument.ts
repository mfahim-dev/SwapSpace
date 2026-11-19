// Imported FIRST by server.ts, so Sentry is ready before Express and Prisma load and can see
// crashes during startup too (docs/error-tracking.md). Does nothing without SENTRY_DSN.
import { initErrorTracking } from "./lib/errorTracking.js";

initErrorTracking();
