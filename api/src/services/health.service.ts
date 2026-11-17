import { prisma } from "../lib/prisma.js";

export type DatabaseStatus = "connected" | "unreachable" | "not_configured";

export interface HealthReport {
  status: "ok" | "degraded";
  database: DatabaseStatus;
  uptimeSeconds: number;
  timestamp: string;
}

// Generous enough for the first (cold) TLS connection to a remote Supabase region.
const DB_CHECK_TIMEOUT_MS = 5000;

async function checkDatabase(): Promise<DatabaseStatus> {
  if (!prisma) return "not_configured";

  try {
    await Promise.race([
      prisma.$queryRaw`SELECT 1`,
      new Promise((_, reject) =>
        setTimeout(() => reject(new Error("DB check timed out")), DB_CHECK_TIMEOUT_MS),
      ),
    ]);
    return "connected";
  } catch {
    return "unreachable";
  }
}

// /health is public and not rate-limited (Render's own health checks and the keep-alive ping
// use it, and a 429 there could make Render restart the API). So one database check is
// shared for a few seconds: a flood of /health requests costs at most one query per window.
const DB_CHECK_REUSE_MS = 10_000;
let recentCheck: { at: number; result: Promise<DatabaseStatus> } | null = null;

function sharedDatabaseCheck(now = Date.now()): Promise<DatabaseStatus> {
  if (!recentCheck || now - recentCheck.at >= DB_CHECK_REUSE_MS) {
    recentCheck = { at: now, result: checkDatabase() };
  }
  return recentCheck.result;
}

// Tests only: start each test with no remembered check.
export function resetHealthCache(): void {
  recentCheck = null;
}

export async function getHealthReport(now?: number): Promise<HealthReport> {
  const database = await sharedDatabaseCheck(now);
  return {
    status: database === "unreachable" ? "degraded" : "ok",
    database,
    uptimeSeconds: Math.round(process.uptime()),
    timestamp: new Date().toISOString(),
  };
}
