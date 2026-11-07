-- CreateEnum
CREATE TYPE "Role" AS ENUM ('member', 'moderator', 'admin');

-- CreateEnum
CREATE TYPE "AccountStatus" AS ENUM ('active', 'suspended');

-- CreateTable
CREATE TABLE "profiles" (
    "id" UUID NOT NULL,
    "email" TEXT NOT NULL,
    "display_name" VARCHAR(50),
    "bio" VARCHAR(300),
    "role" "Role" NOT NULL DEFAULT 'member',
    "account_status" "AccountStatus" NOT NULL DEFAULT 'active',
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "profiles_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "profiles_email_key" ON "profiles"("email");

-- Supabase exposes tables in "public" through its auto-generated Data API (anon key).
-- RLS with no policies = that path can read/write nothing. Our API connects as the
-- table owner, which bypasses RLS, so all access goes through our own rules instead.
ALTER TABLE "profiles" ENABLE ROW LEVEL SECURITY;
