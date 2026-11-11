-- CreateEnum
CREATE TYPE "ReportTargetType" AS ENUM ('listing', 'need', 'user');

-- CreateEnum
CREATE TYPE "ReportStatus" AS ENUM ('open', 'dismissed', 'resolved');

-- CreateTable
CREATE TABLE "reports" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "reporter_id" UUID NOT NULL,
    "target_type" "ReportTargetType" NOT NULL,
    "listing_id" UUID,
    "need_id" UUID,
    "user_id" UUID,
    "exchange_id" UUID,
    "reason" VARCHAR(30) NOT NULL,
    "details" VARCHAR(500),
    "status" "ReportStatus" NOT NULL DEFAULT 'open',
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "reports_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "reports_status_created_at_idx" ON "reports"("status", "created_at");

-- CreateIndex
CREATE INDEX "reports_listing_id_idx" ON "reports"("listing_id");

-- CreateIndex
CREATE INDEX "reports_need_id_idx" ON "reports"("need_id");

-- CreateIndex
CREATE INDEX "reports_user_id_idx" ON "reports"("user_id");

-- CreateIndex
CREATE INDEX "reports_reporter_id_idx" ON "reports"("reporter_id");

-- AddForeignKey
ALTER TABLE "reports" ADD CONSTRAINT "reports_reporter_id_fkey" FOREIGN KEY ("reporter_id") REFERENCES "profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reports" ADD CONSTRAINT "reports_listing_id_fkey" FOREIGN KEY ("listing_id") REFERENCES "listings"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reports" ADD CONSTRAINT "reports_need_id_fkey" FOREIGN KEY ("need_id") REFERENCES "needs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reports" ADD CONSTRAINT "reports_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reports" ADD CONSTRAINT "reports_exchange_id_fkey" FOREIGN KEY ("exchange_id") REFERENCES "exchange_requests"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Hand-written rules (Prisma can't express these). The API checks first with friendly
-- messages; these make sure no code path can store an impossible report.
-- They mirror services/reportRules.ts; change both together.

-- Exactly one target id is set, and it matches target_type. Together these two CHECKs mean
-- a report always points at one real thing of the right kind.
ALTER TABLE "reports" ADD CONSTRAINT "reports_one_target" CHECK (
  (CASE WHEN "listing_id" IS NOT NULL THEN 1 ELSE 0 END
 + CASE WHEN "need_id"    IS NOT NULL THEN 1 ELSE 0 END
 + CASE WHEN "user_id"    IS NOT NULL THEN 1 ELSE 0 END) = 1
);
ALTER TABLE "reports" ADD CONSTRAINT "reports_target_matches_type" CHECK (
      ("target_type" = 'listing' AND "listing_id" IS NOT NULL)
   OR ("target_type" = 'need'    AND "need_id"    IS NOT NULL)
   OR ("target_type" = 'user'    AND "user_id"    IS NOT NULL)
);

-- The linked exchange is only for a person report (it says what happened between them).
ALTER TABLE "reports" ADD CONSTRAINT "reports_exchange_only_for_user"
  CHECK ("exchange_id" IS NULL OR "target_type" = 'user');

-- You can't report yourself.
ALTER TABLE "reports" ADD CONSTRAINT "reports_not_self"
  CHECK ("user_id" IS NULL OR "user_id" <> "reporter_id");

-- The reason is one of the known codes...
ALTER TABLE "reports" ADD CONSTRAINT "reports_reason_in_list"
  CHECK ("reason" IN ('spam_scam', 'inappropriate', 'pirated', 'fake_misleading', 'harassment', 'money', 'other'));

-- ...and each reason only applies to the target types it's meant for (reportRules.ts table):
-- 'pirated' is about content (listing/need), 'harassment' is about a person, the rest are general.
ALTER TABLE "reports" ADD CONSTRAINT "reports_reason_fits_target" CHECK (
      ("reason" = 'pirated'    AND "target_type" IN ('listing', 'need'))
   OR ("reason" = 'harassment' AND "target_type" = 'user')
   OR ("reason" IN ('spam_scam', 'inappropriate', 'fake_misleading', 'money', 'other'))
);

-- 'Other' must come with something to go on, otherwise a moderator has nothing to review.
ALTER TABLE "reports" ADD CONSTRAINT "reports_other_needs_details"
  CHECK ("reason" <> 'other' OR ("details" IS NOT NULL AND char_length(btrim("details")) > 0));

-- One OPEN report per reporter per target (partial unique indexes, which Prisma can't write).
-- Dismissed/resolved ones don't count, so you can report again after a case is closed.
CREATE UNIQUE INDEX "reports_one_open_per_listing" ON "reports" ("reporter_id", "listing_id")
  WHERE "status" = 'open' AND "listing_id" IS NOT NULL;
CREATE UNIQUE INDEX "reports_one_open_per_need" ON "reports" ("reporter_id", "need_id")
  WHERE "status" = 'open' AND "need_id" IS NOT NULL;
CREATE UNIQUE INDEX "reports_one_open_per_user" ON "reports" ("reporter_id", "user_id")
  WHERE "status" = 'open' AND "user_id" IS NOT NULL;

-- No access through Supabase's auto Data API; only our API reads them.
ALTER TABLE "reports" ENABLE ROW LEVEL SECURITY;
