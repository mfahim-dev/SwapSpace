-- CreateEnum
CREATE TYPE "ExchangeStatus" AS ENUM ('pending', 'accepted', 'in_progress', 'completed', 'rejected', 'cancelled');

-- CreateEnum
CREATE TYPE "ExchangeEventType" AS ENUM ('requested', 'accepted', 'rejected', 'withdrawn', 'cancelled', 'started', 'confirmed', 'completed', 'listing_archived');

-- CreateTable
CREATE TABLE "exchange_requests" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "listing_id" UUID NOT NULL,
    "requester_id" UUID NOT NULL,
    "owner_id" UUID NOT NULL,
    "mode" "ExchangeMode" NOT NULL,
    "note" VARCHAR(500) NOT NULL,
    "offered_listing_id" UUID,
    "return_due_on" DATE,
    "status" "ExchangeStatus" NOT NULL DEFAULT 'pending',
    "accepted_at" TIMESTAMPTZ,
    "requester_confirmed_at" TIMESTAMPTZ,
    "owner_confirmed_at" TIMESTAMPTZ,
    "ended_at" TIMESTAMPTZ,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "exchange_requests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "exchange_events" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "exchange_id" UUID NOT NULL,
    "actor_id" UUID NOT NULL,
    "type" "ExchangeEventType" NOT NULL,
    "from_status" "ExchangeStatus",
    "to_status" "ExchangeStatus" NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "exchange_events_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "exchange_requests_requester_id_updated_at_idx" ON "exchange_requests"("requester_id", "updated_at");

-- CreateIndex
CREATE INDEX "exchange_requests_owner_id_updated_at_idx" ON "exchange_requests"("owner_id", "updated_at");

-- CreateIndex
CREATE INDEX "exchange_requests_listing_id_status_idx" ON "exchange_requests"("listing_id", "status");

-- CreateIndex
CREATE INDEX "exchange_events_exchange_id_created_at_idx" ON "exchange_events"("exchange_id", "created_at");

-- AddForeignKey
ALTER TABLE "exchange_requests" ADD CONSTRAINT "exchange_requests_listing_id_fkey" FOREIGN KEY ("listing_id") REFERENCES "listings"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exchange_requests" ADD CONSTRAINT "exchange_requests_requester_id_fkey" FOREIGN KEY ("requester_id") REFERENCES "profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exchange_requests" ADD CONSTRAINT "exchange_requests_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exchange_requests" ADD CONSTRAINT "exchange_requests_offered_listing_id_fkey" FOREIGN KEY ("offered_listing_id") REFERENCES "listings"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exchange_events" ADD CONSTRAINT "exchange_events_exchange_id_fkey" FOREIGN KEY ("exchange_id") REFERENCES "exchange_requests"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exchange_events" ADD CONSTRAINT "exchange_events_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Hand-written rules (Prisma can't express these). The API checks first with friendly
-- messages; these make sure no code path can store an impossible exchange.

-- Nobody can request their own listing.
ALTER TABLE "exchange_requests" ADD CONSTRAINT "exchange_requests_not_own_listing"
  CHECK ("requester_id" <> "owner_id");
ALTER TABLE "exchange_requests" ADD CONSTRAINT "exchange_requests_note_not_blank"
  CHECK (char_length(btrim("note")) > 0);

-- Offering a listing in return: required for swap, optional for skill_exchange, never
-- otherwise, and never the requested listing itself.
ALTER TABLE "exchange_requests" ADD CONSTRAINT "exchange_requests_offered_listing_fits_mode" CHECK (
      ("mode" <> 'swap' OR "offered_listing_id" IS NOT NULL)
  AND ("mode" IN ('swap', 'skill_exchange') OR "offered_listing_id" IS NULL)
  AND ("offered_listing_id" IS NULL OR "offered_listing_id" <> "listing_id")
);

-- A return date exactly when lending.
ALTER TABLE "exchange_requests" ADD CONSTRAINT "exchange_requests_return_date_only_for_lend"
  CHECK (("mode" = 'lend') = ("return_due_on" IS NOT NULL));

-- Timestamps match the status (mirrors services/exchangeRules.ts):
--   accepted_at: set once accepted (stays set if later cancelled), never on pending/rejected
--   confirmations: only once in progress
--   ended_at: exactly for the terminal statuses
--   completed: the requester confirmed, and the owner too unless it was a give-away
ALTER TABLE "exchange_requests" ADD CONSTRAINT "exchange_requests_accepted_at_matches_status" CHECK (
      ("status" NOT IN ('accepted', 'in_progress', 'completed') OR "accepted_at" IS NOT NULL)
  AND ("status" NOT IN ('pending', 'rejected') OR "accepted_at" IS NULL)
);
ALTER TABLE "exchange_requests" ADD CONSTRAINT "exchange_requests_confirmations_only_when_started"
  CHECK ("status" IN ('in_progress', 'completed') OR ("requester_confirmed_at" IS NULL AND "owner_confirmed_at" IS NULL));
ALTER TABLE "exchange_requests" ADD CONSTRAINT "exchange_requests_ended_at_matches_status"
  CHECK (("status" IN ('completed', 'rejected', 'cancelled')) = ("ended_at" IS NOT NULL));
ALTER TABLE "exchange_requests" ADD CONSTRAINT "exchange_requests_completed_needs_confirmations" CHECK (
  "status" <> 'completed'
  OR ("requester_confirmed_at" IS NOT NULL AND ("owner_confirmed_at" IS NOT NULL OR "mode" = 'give_away'))
);

-- One OPEN request per student per listing. A partial unique index (Prisma can't write
-- these): rejected/cancelled/completed ones don't count, so asking again later is fine.
CREATE UNIQUE INDEX "exchange_requests_one_open_per_requester"
  ON "exchange_requests" ("listing_id", "requester_id")
  WHERE "status" IN ('pending', 'accepted', 'in_progress');

-- Events record real status changes (or a confirmation, which keeps the status).
ALTER TABLE "exchange_events" ADD CONSTRAINT "exchange_events_from_status_present"
  CHECK (("type" = 'requested') = ("from_status" IS NULL));

-- No access through Supabase's auto Data API; only our API reads them.
ALTER TABLE "exchange_requests" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "exchange_events" ENABLE ROW LEVEL SECURITY;
