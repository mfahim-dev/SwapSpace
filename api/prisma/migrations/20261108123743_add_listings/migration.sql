-- CreateEnum
CREATE TYPE "ListingType" AS ENUM ('physical_resource', 'digital_resource', 'skill');

-- CreateEnum
CREATE TYPE "ExchangeMode" AS ENUM ('swap', 'lend', 'give_away', 'skill_exchange', 'free_help');

-- CreateEnum
CREATE TYPE "ItemCondition" AS ENUM ('new', 'like_new', 'good', 'fair', 'worn');

-- CreateEnum
CREATE TYPE "Availability" AS ENUM ('weekday_mornings', 'weekday_afternoons', 'weekday_evenings', 'weekends');

-- CreateEnum
CREATE TYPE "ListingStatus" AS ENUM ('active', 'archived');

-- CreateTable
CREATE TABLE "listings" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "owner_id" UUID NOT NULL,
    "category_id" UUID NOT NULL,
    "type" "ListingType" NOT NULL,
    "title" VARCHAR(80) NOT NULL,
    "description" VARCHAR(2000) NOT NULL,
    "exchange_modes" "ExchangeMode"[],
    "condition" "ItemCondition",
    "availability" "Availability"[] DEFAULT ARRAY[]::"Availability"[],
    "rights_declared_at" TIMESTAMPTZ,
    "status" "ListingStatus" NOT NULL DEFAULT 'active',
    "archived_at" TIMESTAMPTZ,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "listings_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "listings_owner_id_idx" ON "listings"("owner_id");

-- CreateIndex
CREATE INDEX "listings_category_id_idx" ON "listings"("category_id");

-- CreateIndex
CREATE INDEX "listings_status_created_at_idx" ON "listings"("status", "created_at");

-- AddForeignKey
ALTER TABLE "listings" ADD CONSTRAINT "listings_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "listings" ADD CONSTRAINT "listings_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "categories"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Hand-written rules (Prisma can't express CHECK constraints). The API validates all of
-- this first with friendly messages; these are the last line of defence, so no buggy
-- code path can ever store an impossible listing.

-- Text must not be blank.
ALTER TABLE "listings" ADD CONSTRAINT "listings_title_not_blank"       CHECK (char_length(btrim("title")) > 0);
ALTER TABLE "listings" ADD CONSTRAINT "listings_description_not_blank" CHECK (char_length(btrim("description")) > 0);

-- At least one exchange mode; availability may be empty (= flexible) but never NULL.
ALTER TABLE "listings" ADD CONSTRAINT "listings_exchange_modes_present"
  CHECK ("exchange_modes" IS NOT NULL AND cardinality("exchange_modes") >= 1);
ALTER TABLE "listings" ADD CONSTRAINT "listings_availability_present" CHECK ("availability" IS NOT NULL);

-- Modes must fit the type (same table as services/listingRules.ts).
-- "<@" = "every element of the left array is in the right array".
ALTER TABLE "listings" ADD CONSTRAINT "listings_modes_fit_type" CHECK (
  CASE "type"
    WHEN 'physical_resource' THEN "exchange_modes" <@ ARRAY['swap', 'lend', 'give_away']::"ExchangeMode"[]
    WHEN 'digital_resource'  THEN "exchange_modes" <@ ARRAY['swap', 'give_away']::"ExchangeMode"[]
    WHEN 'skill'             THEN "exchange_modes" <@ ARRAY['skill_exchange', 'free_help']::"ExchangeMode"[]
  END
);

-- Physical items have a condition; nothing else does.
ALTER TABLE "listings" ADD CONSTRAINT "listings_condition_only_physical"
  CHECK (("type" = 'physical_resource') = ("condition" IS NOT NULL));

-- Digital resources need the owner's rights declaration; nothing else has one.
ALTER TABLE "listings" ADD CONSTRAINT "listings_rights_only_digital"
  CHECK (("type" = 'digital_resource') = ("rights_declared_at" IS NOT NULL));

-- archived_at is set exactly when the listing is archived.
ALTER TABLE "listings" ADD CONSTRAINT "listings_archived_at_matches_status"
  CHECK (("status" = 'archived') = ("archived_at" IS NOT NULL));

-- No access through Supabase's auto Data API; only our API reads it.
ALTER TABLE "listings" ENABLE ROW LEVEL SECURITY;
