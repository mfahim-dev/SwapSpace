import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CLEANUP_INTERVAL_MS, runCleanupTasks, startCleanupJobs, type CleanupTask } from "../src/jobs/cleanupJobs.js";

describe("clean-up jobs", () => {
  beforeEach(() => {
    vi.spyOn(console, "log").mockImplementation(() => {});
    vi.spyOn(console, "error").mockImplementation(() => {});
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("runs every task, and one failing task doesn't stop the next", async () => {
    const order: string[] = [];
    const tasks: CleanupTask[] = [
      { name: "broken", run: async () => (order.push("broken"), Promise.reject(new Error("db down"))) },
      { name: "contacts", run: async () => (order.push("contacts"), 3) },
    ];

    await runCleanupTasks(tasks);

    expect(order).toEqual(["broken", "contacts"]);
    expect(console.error).toHaveBeenCalledWith("Clean-up failed: broken", expect.any(Error));
    expect(console.log).toHaveBeenCalledWith("Clean-up: contacts: 3");
  });

  it("runs a minute after start, then every hour, until stopped", async () => {
    vi.useFakeTimers();
    const run = vi.fn(async () => 0);
    const stop = startCleanupJobs([{ name: "contacts", run }]);

    await vi.advanceTimersByTimeAsync(59_000);
    expect(run).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1_000);
    expect(run).toHaveBeenCalledTimes(1);

    await vi.advanceTimersByTimeAsync(CLEANUP_INTERVAL_MS);
    expect(run).toHaveBeenCalledTimes(2);

    stop();
    await vi.advanceTimersByTimeAsync(CLEANUP_INTERVAL_MS * 3);
    expect(run).toHaveBeenCalledTimes(2);
  });
});
