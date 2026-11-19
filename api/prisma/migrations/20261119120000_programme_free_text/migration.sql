-- Programme becomes free text typed by the student (user decision 2026-11-19): keeping an
-- admin-managed list of departments up to date was too much work. The programmes table was
-- empty and no profile pointed to it, so nothing is lost.
-- The audit log CHECKs still allow the old programme_* action codes; no such rows exist,
-- and audit rows are permanent, so the CHECKs are left alone.

-- DropForeignKey
ALTER TABLE "profiles" DROP CONSTRAINT "profiles_programme_id_fkey";

-- DropIndex
DROP INDEX "profiles_programme_id_idx";

-- AlterTable
ALTER TABLE "profiles" DROP COLUMN "programme_id",
ADD COLUMN     "programme" VARCHAR(80);

-- DropTable
DROP TABLE "programmes";

-- Hand-written rule, mirrored by the Zod schema (2 to 80 characters, one line).
ALTER TABLE "profiles" ADD CONSTRAINT "profiles_programme_not_blank" CHECK (
  "programme" IS NULL OR char_length(btrim("programme")) >= 2
);
