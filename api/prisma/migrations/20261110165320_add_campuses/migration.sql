-- AlterTable
ALTER TABLE "profiles" ADD COLUMN     "campus_id" UUID;

-- CreateTable
CREATE TABLE "campuses" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "slug" VARCHAR(40) NOT NULL,
    "name" VARCHAR(60) NOT NULL,
    "description" VARCHAR(200),
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "sort_order" SMALLINT NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "campuses_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "campuses_slug_key" ON "campuses"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "campuses_name_key" ON "campuses"("name");

-- CreateIndex
CREATE INDEX "profiles_campus_id_idx" ON "profiles"("campus_id");

-- AddForeignKey
ALTER TABLE "profiles" ADD CONSTRAINT "profiles_campus_id_fkey" FOREIGN KEY ("campus_id") REFERENCES "campuses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Same slug rule as categories (lowercase words joined by single hyphens).
ALTER TABLE "campuses"
  ADD CONSTRAINT "campuses_slug_format"
  CHECK ("slug" ~ '^[a-z0-9]+(-[a-z0-9]+)*$');

-- No access through Supabase's auto Data API; only our API reads it.
ALTER TABLE "campuses" ENABLE ROW LEVEL SECURITY;

-- The university's two campuses. Reference data (like the starter categories), not student
-- data, so it ships with the migration. Names match the campus spot names ("— Dhamtour",
-- "— Main campus"). When everyone has moved to Dhamtour, hide "main" with is_active = false.
INSERT INTO "campuses" ("slug", "name", "description", "sort_order", "updated_at") VALUES
  ('dhamtour', 'Dhamtour',    'The new campus',            10, CURRENT_TIMESTAMP),
  ('main',     'Main campus', 'The original campus in Mandian', 20, CURRENT_TIMESTAMP);
