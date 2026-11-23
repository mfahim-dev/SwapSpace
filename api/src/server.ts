import "./instrument.js"; // first: crash reports (no-op without SENTRY_DSN)
import { createApp } from "./app.js";
import { env } from "./config/env.js";
import { startCleanupJobs } from "./jobs/cleanupJobs.js";
import { prisma } from "./lib/prisma.js";

const app = createApp();

const server = app.listen(env.PORT, () => {
  console.log(`SwapSpace API listening on http://localhost:${env.PORT}`);
  if (!prisma) console.warn("DATABASE_URL not set: running without a database.");
});

// Hourly clean-up (expired shared contacts), so /privacy's promises hold without a manual script.
const stopCleanupJobs = prisma ? startCleanupJobs() : () => {};

// Close connections cleanly on Ctrl+C or when the host stops the process.
async function shutdown() {
  stopCleanupJobs();
  server.close();
  await prisma?.$disconnect();
  process.exit(0);
}
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
