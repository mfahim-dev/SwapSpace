import { beforeEach, describe, expect, it, vi } from "vitest";

// A fake Prisma that counts the "SELECT 1" checks.
const queryRaw = vi.fn().mockResolvedValue([{ "?column?": 1 }]);
vi.mock("../src/lib/prisma.js", () => ({ prisma: { $queryRaw: queryRaw } }));

const { getHealthReport, resetHealthCache } = await import("../src/services/health.service.js");

beforeEach(() => {
  queryRaw.mockClear();
  resetHealthCache();
});

describe("health check database query", () => {
  it("shares one database check between requests a few seconds apart", async () => {
    const start = 1_000_000;
    const reports = await Promise.all([0, 10, 5_000, 9_999].map((ms) => getHealthReport(start + ms)));
    expect(reports.every((r) => r.database === "connected")).toBe(true);
    expect(queryRaw).toHaveBeenCalledTimes(1);
  });

  it("checks the database again once the window has passed", async () => {
    await getHealthReport(1_000_000);
    await getHealthReport(1_010_000);
    expect(queryRaw).toHaveBeenCalledTimes(2);
  });
});
