import "./instrument.js"; // first: crash reports (no-op without SENTRY_DSN)
import { createApp } from "./app.js";
import { env } from "./config/env.js";
import { prisma } from "./lib/prisma.js";

const app = createApp();

const server = app.listen(env.PORT, () => {
  console.log(`SwapSpace API listening on http://localhost:${env.PORT}`);
  if (!prisma) console.warn("DATABASE_URL not set: running without a database.");
});

// Close connections cleanly on Ctrl+C or when the host stops the process.
async function shutdown() {
  server.close();
  await prisma?.$disconnect();
  process.exit(0);
}
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
