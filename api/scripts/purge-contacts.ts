// Deletes shared contacts that must no longer exist (docs/exchange-flow.md E6):
// cancelled/rejected exchanges, and exchanges completed more than 7 days ago.
//
//   npm run contacts:purge
//
// The API already HIDES these; this removes the data itself (data minimisation).
// The API also runs this every hour by itself (src/jobs/cleanupJobs.ts); this script is for
// running it by hand.
import { prisma } from "../src/lib/prisma.js";
import { purgeExpiredContactShares } from "../src/services/exchange.service.js";

purgeExpiredContactShares()
  .then((count) => console.log(`Deleted ${count} expired contact share${count === 1 ? "" : "s"}.`))
  .catch((err: unknown) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => prisma?.$disconnect());
