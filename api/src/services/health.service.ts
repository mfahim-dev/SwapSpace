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

export async function getHealthReport(): Promise<HealthReport> {
  const database = await checkDatabase();
  return {
    status: database === "unreachable" ? "degraded" : "ok",
    database,
    uptimeSeconds: Math.round(process.uptime()),
    timestamp: new Date().toISOString(),
  };
}
