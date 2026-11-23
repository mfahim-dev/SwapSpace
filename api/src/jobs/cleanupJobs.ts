import { reportError } from "../lib/errorTracking.js";
import { finishDueDeletions, purgeStaleDeletionCodes } from "../services/accountDeletion.service.js";
import { purgeExpiredContactShares } from "../services/exchange.service.js";

// Background clean-up that keeps the privacy page's promises true without anyone running a
// script by hand (docs/exchange-flow.md E6, /privacy):
//   - shared contacts are deleted once the exchange was cancelled / declined, or completed
//     more than 7 days ago (the API already hides them; this removes the data itself).
//   - accounts whose 7-day deletion grace period is over are erased (docs/account-deletion.md D8);
//   - unused "delete my account" codes older than a day are removed.
// Every task is idempotent (running it twice does nothing extra), so it is safe to run on
// every start and then every hour. The free Render instance stays awake (ops/keepalive), and
// a restart simply runs the tasks again.

export interface CleanupTask {
  name: string;
  run: () => Promise<number>; // how many rows it removed or changed
}

export const CLEANUP_TASKS: CleanupTask[] = [
  { name: "expired contact shares", run: () => purgeExpiredContactShares() },
  { name: "due account deletions", run: () => finishDueDeletions() },
  { name: "stale deletion codes", run: () => purgeStaleDeletionCodes() },
];

const FIRST_RUN_DELAY_MS = 60_000; // let the server finish starting first
export const CLEANUP_INTERVAL_MS = 60 * 60 * 1000; // hourly: one small query per task

// Runs each task once. One failing task never stops the others; failures go to the log and
// to Sentry (when it's on).
export async function runCleanupTasks(tasks: CleanupTask[] = CLEANUP_TASKS): Promise<void> {
  for (const task of tasks) {
    try {
      const count = await task.run();
      if (count > 0) console.log(`Clean-up: ${task.name}: ${count}`);
    } catch (error) {
      console.error(`Clean-up failed: ${task.name}`, error);
      reportError(error, { where: `cleanup: ${task.name}` });
    }
  }
}

// Starts the schedule. Returns a function that stops it (used by tests and on shutdown).
export function startCleanupJobs(tasks: CleanupTask[] = CLEANUP_TASKS): () => void {
  let running = false;
  const tick = async () => {
    if (running) return; // a slow run never overlaps the next one
    running = true;
    try {
      await runCleanupTasks(tasks);
    } finally {
      running = false;
    }
  };
  const first = setTimeout(tick, FIRST_RUN_DELAY_MS);
  const every = setInterval(tick, CLEANUP_INTERVAL_MS);
  first.unref(); // never keep the process alive just for clean-up
  every.unref();
  return () => {
    clearTimeout(first);
    clearInterval(every);
  };
}
