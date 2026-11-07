import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../generated/prisma/client.js";
import { env } from "../config/env.js";

// One shared PrismaClient for the whole API.
// It is null until DATABASE_URL is configured.
export const prisma: PrismaClient | null = env.DATABASE_URL
  ? new PrismaClient({ adapter: new PrismaPg({ connectionString: env.DATABASE_URL }) })
  : null;
