import "dotenv/config";
import { defineConfig } from "prisma/config";

// Prisma CLI settings (migrate, generate, studio).
// Migrations use the DIRECT connection; the running API uses DATABASE_URL (pooled).
export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
  },
  datasource: {
    url: process.env.DIRECT_URL ?? process.env.DATABASE_URL ?? "",
  },
});
