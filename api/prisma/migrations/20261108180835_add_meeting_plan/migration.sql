-- CreateEnum
CREATE TYPE "MeetingFormat" AS ENUM ('in_person', 'online_arranged');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "ExchangeEventType" ADD VALUE 'meeting_proposed';
ALTER TYPE "ExchangeEventType" ADD VALUE 'meeting_confirmed';

-- AlterTable
ALTER TABLE "exchange_requests" ADD COLUMN     "meeting_at" TIMESTAMPTZ,
ADD COLUMN     "meeting_confirmed_at" TIMESTAMPTZ,
ADD COLUMN     "meeting_format" "MeetingFormat",
ADD COLUMN     "meeting_proposed_at" TIMESTAMPTZ,
ADD COLUMN     "meeting_proposed_by_id" UUID,
ADD COLUMN     "meeting_spot_id" UUID;

-- CreateTable
CREATE TABLE "campus_spots" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "name" VARCHAR(60) NOT NULL,
    "description" VARCHAR(200),
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "sort_order" SMALLINT NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "campus_spots_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "campus_spots_name_key" ON "campus_spots"("name");

-- AddForeignKey
ALTER TABLE "exchange_requests" ADD CONSTRAINT "exchange_requests_meeting_spot_id_fkey" FOREIGN KEY ("meeting_spot_id") REFERENCES "campus_spots"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exchange_requests" ADD CONSTRAINT "exchange_requests_meeting_proposed_by_id_fkey" FOREIGN KEY ("meeting_proposed_by_id") REFERENCES "profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Hand-written rules (Prisma can't express these). The API checks first with friendly
-- messages; these make sure no code path stores a half-made meeting plan.

ALTER TABLE "campus_spots" ADD CONSTRAINT "campus_spots_name_not_blank" CHECK (char_length(btrim("name")) > 0);

-- A proposal is all-or-nothing: format, proposer and proposal time together.
ALTER TABLE "exchange_requests" ADD CONSTRAINT "exchange_requests_meeting_proposal_complete" CHECK (
  ("meeting_format" IS NULL) = ("meeting_proposed_by_id" IS NULL)
  AND ("meeting_format" IS NULL) = ("meeting_proposed_at" IS NULL)
);
-- In person needs a spot and a time; online never has a spot (no links either, E7).
ALTER TABLE "exchange_requests" ADD CONSTRAINT "exchange_requests_meeting_fits_format" CHECK (
      ("meeting_format" IS DISTINCT FROM 'in_person' OR ("meeting_spot_id" IS NOT NULL AND "meeting_at" IS NOT NULL))
  AND ("meeting_format" IS DISTINCT FROM 'online_arranged' OR "meeting_spot_id" IS NULL)
  AND ("meeting_format" IS NOT NULL OR ("meeting_spot_id" IS NULL AND "meeting_at" IS NULL))
);
-- Only a participant can propose, and only a proposal can be confirmed.
ALTER TABLE "exchange_requests" ADD CONSTRAINT "exchange_requests_meeting_proposer_is_participant"
  CHECK ("meeting_proposed_by_id" IS NULL OR "meeting_proposed_by_id" IN ("requester_id", "owner_id"));
ALTER TABLE "exchange_requests" ADD CONSTRAINT "exchange_requests_meeting_confirmed_needs_proposal"
  CHECK ("meeting_confirmed_at" IS NULL OR "meeting_proposed_at" IS NOT NULL);

-- No access through Supabase's auto Data API; only our API reads it.
ALTER TABLE "campus_spots" ENABLE ROW LEVEL SECURITY;
