-- CreateEnum
CREATE TYPE "NeedStatus" AS ENUM ('open', 'closed');

-- CreateTable
CREATE TABLE "needs" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "owner_id" UUID NOT NULL,
    "category_id" UUID NOT NULL,
    "title" VARCHAR(80) NOT NULL,
    "description" VARCHAR(2000) NOT NULL,
    "desired_types" "ListingType"[],
    "acceptable_modes" "ExchangeMode"[],
    "availability" "Availability"[] DEFAULT ARRAY[]::"Availability"[],
    "status" "NeedStatus" NOT NULL DEFAULT 'open',
    "closed_at" TIMESTAMPTZ,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "needs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "needs_owner_id_idx" ON "needs"("owner_id");

-- CreateIndex
CREATE INDEX "needs_category_id_idx" ON "needs"("category_id");

-- CreateIndex
CREATE INDEX "needs_status_created_at_idx" ON "needs"("status", "created_at");

-- AddForeignKey
ALTER TABLE "needs" ADD CONSTRAINT "needs_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "needs" ADD CONSTRAINT "needs_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "categories"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Hand-written rules (Prisma can't express CHECK constraints). The API validates first with
-- friendly messages; these guarantee no code path can store an impossible need.
ALTER TABLE "needs" ADD CONSTRAINT "needs_title_not_blank"       CHECK (char_length(btrim("title")) > 0);
ALTER TABLE "needs" ADD CONSTRAINT "needs_description_not_blank" CHECK (char_length(btrim("description")) > 0);
ALTER TABLE "needs" ADD CONSTRAINT "needs_desired_types_present"
  CHECK ("desired_types" IS NOT NULL AND cardinality("desired_types") >= 1);
ALTER TABLE "needs" ADD CONSTRAINT "needs_acceptable_modes_present"
  CHECK ("acceptable_modes" IS NOT NULL AND cardinality("acceptable_modes") >= 1);
ALTER TABLE "needs" ADD CONSTRAINT "needs_availability_present" CHECK ("availability" IS NOT NULL);

-- Every acceptable mode must fit at least one desired type (same table as listingRules.ts:
-- swap/give_away -> physical or digital, lend -> physical, skill_exchange/free_help -> skill).
-- "&&" = the arrays share at least one element.
ALTER TABLE "needs" ADD CONSTRAINT "needs_modes_fit_types" CHECK (
      (NOT ('swap'           = ANY("acceptable_modes")) OR "desired_types" && ARRAY['physical_resource', 'digital_resource']::"ListingType"[])
  AND (NOT ('lend'           = ANY("acceptable_modes")) OR 'physical_resource' = ANY("desired_types"))
  AND (NOT ('give_away'      = ANY("acceptable_modes")) OR "desired_types" && ARRAY['physical_resource', 'digital_resource']::"ListingType"[])
  AND (NOT ('skill_exchange' = ANY("acceptable_modes")) OR 'skill' = ANY("desired_types"))
  AND (NOT ('free_help'      = ANY("acceptable_modes")) OR 'skill' = ANY("desired_types"))
);

-- closed_at is set exactly when the need is closed.
ALTER TABLE "needs" ADD CONSTRAINT "needs_closed_at_matches_status"
  CHECK (("status" = 'closed') = ("closed_at" IS NOT NULL));

-- No access through Supabase's auto Data API; only our API reads it.
ALTER TABLE "needs" ENABLE ROW LEVEL SECURITY;
