-- CreateTable
CREATE TABLE "categories" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "slug" VARCHAR(40) NOT NULL,
    "name" VARCHAR(60) NOT NULL,
    "description" VARCHAR(200),
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "sort_order" SMALLINT NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "categories_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "categories_slug_key" ON "categories"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "categories_name_key" ON "categories"("name");

-- Slugs are lowercase words joined by single hyphens ("ai-data-science").
-- Prisma can't express CHECK constraints, so this is hand-written SQL.
ALTER TABLE "categories"
  ADD CONSTRAINT "categories_slug_format"
  CHECK ("slug" ~ '^[a-z0-9]+(-[a-z0-9]+)*$');

-- Same as profiles: no access through Supabase's auto Data API; only our API reads it.
ALTER TABLE "categories" ENABLE ROW LEVEL SECURITY;

-- Starter categories. These are reference data the app cannot work without (you can't
-- create a listing without one), so they ship with the migration and every database
-- gets the same set. Subject-based, roughly following the campus departments.
-- Fictional demo users/listings go in a separate seed script later, never here.
INSERT INTO "categories" ("slug", "name", "description", "sort_order", "updated_at") VALUES
  ('programming',            'Programming & Software',       'Coding help, software projects, programming books and notes',      10, CURRENT_TIMESTAMP),
  ('databases',              'Databases',                    'SQL, database design, DBMS courses',                               20, CURRENT_TIMESTAMP),
  ('networks-systems',       'Networks & Computer Systems',  'Networking, operating systems, computer architecture, security',   30, CURRENT_TIMESTAMP),
  ('ai-data-science',        'AI & Data Science',            'Machine learning, data analysis, statistics tools',                40, CURRENT_TIMESTAMP),
  ('mathematics',            'Mathematics & Statistics',     'Calculus, linear algebra, probability, discrete maths',            50, CURRENT_TIMESTAMP),
  ('physics',                'Physics',                      'Applied physics, lab work, physics references',                    60, CURRENT_TIMESTAMP),
  ('electrical-electronics', 'Electrical & Electronics',     'Circuits, electronics, signals, lab kits and components',          70, CURRENT_TIMESTAMP),
  ('civil-architecture',     'Civil Engineering & Architecture', 'Drawing tools, structures, design studios',                    80, CURRENT_TIMESTAMP),
  ('business-economics',     'Business & Economics',         'Management, accounting, finance, economics',                       90, CURRENT_TIMESTAMP),
  ('life-sciences',          'Life Sciences',                'Biosciences, pharmacy, environmental sciences',                   100, CURRENT_TIMESTAMP),
  ('languages-writing',      'Languages & Writing',          'English, academic writing, presentations, other languages',       110, CURRENT_TIMESTAMP),
  ('design-creative',        'Design & Creative',            'Graphic and UI design, video, photography, design feedback',      120, CURRENT_TIMESTAMP),
  ('general',                'General & Other',              'Calculators, stationery, lab coats, anything else',               999, CURRENT_TIMESTAMP);
