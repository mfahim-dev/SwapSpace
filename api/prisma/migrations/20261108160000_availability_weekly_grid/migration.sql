-- Availability becomes a weekly grid: 7 days x 3 parts of the day (21 slots).
-- Written by hand because Prisma can't convert existing values: each old value is
-- translated to the slots it meant, so no listing loses its availability.
--   weekday_mornings   -> mon..fri mornings        weekday_afternoons -> mon..fri afternoons
--   weekday_evenings   -> mon..fri evenings        weekends           -> every Sat/Sun slot

-- 1. The new set of values.
CREATE TYPE "Availability_new" AS ENUM ('mon_morning', 'mon_afternoon', 'mon_evening', 'tue_morning', 'tue_afternoon', 'tue_evening', 'wed_morning', 'wed_afternoon', 'wed_evening', 'thu_morning', 'thu_afternoon', 'thu_evening', 'fri_morning', 'fri_afternoon', 'fri_evening', 'sat_morning', 'sat_afternoon', 'sat_evening', 'sun_morning', 'sun_afternoon', 'sun_evening');

-- 2. A temporary column filled with the translated values. (ALTER COLUMN ... USING can't
--    contain a subquery in Postgres, so the conversion goes through a new column.)
ALTER TABLE "listings" ADD COLUMN "availability_new" "Availability_new"[] NOT NULL DEFAULT ARRAY[]::"Availability_new"[];

UPDATE "listings" SET "availability_new" = ARRAY(
  SELECT DISTINCT slot::"Availability_new"
  FROM unnest("availability"::text[]) AS old(value)
  CROSS JOIN LATERAL unnest(CASE old.value
    WHEN 'weekday_mornings'   THEN ARRAY['mon_morning', 'tue_morning', 'wed_morning', 'thu_morning', 'fri_morning']
    WHEN 'weekday_afternoons' THEN ARRAY['mon_afternoon', 'tue_afternoon', 'wed_afternoon', 'thu_afternoon', 'fri_afternoon']
    WHEN 'weekday_evenings'   THEN ARRAY['mon_evening', 'tue_evening', 'wed_evening', 'thu_evening', 'fri_evening']
    WHEN 'weekends'           THEN ARRAY['sat_morning', 'sat_afternoon', 'sat_evening', 'sun_morning', 'sun_afternoon', 'sun_evening']
  END) AS slot
  ORDER BY 1  -- enum order: Monday morning first
);

-- 3. Swap the columns and the types. Dropping the old column also drops its CHECK
--    constraint, which is re-created below.
ALTER TABLE "listings" DROP COLUMN "availability";
ALTER TABLE "listings" RENAME COLUMN "availability_new" TO "availability";
DROP TYPE "Availability";
ALTER TYPE "Availability_new" RENAME TO "Availability";
ALTER TABLE "listings" ALTER COLUMN "availability" DROP NOT NULL;  -- same shape Prisma generates
ALTER TABLE "listings" ADD CONSTRAINT "listings_availability_present" CHECK ("availability" IS NOT NULL);
