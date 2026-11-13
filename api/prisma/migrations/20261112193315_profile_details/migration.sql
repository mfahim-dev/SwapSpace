-- CreateEnum
CREATE TYPE "ProfileVisibility" AS ENUM ('everyone', 'partners', 'only_me');

-- AlterTable
ALTER TABLE "profiles" ADD COLUMN     "gender" VARCHAR(10),
ADD COLUMN     "gender_visibility" "ProfileVisibility" NOT NULL DEFAULT 'only_me',
ADD COLUMN     "headline" VARCHAR(80),
ADD COLUMN     "languages" VARCHAR(20)[] DEFAULT ARRAY[]::VARCHAR(20)[],
ADD COLUMN     "languages_visibility" "ProfileVisibility" NOT NULL DEFAULT 'everyone',
ADD COLUMN     "programme_id" UUID,
ADD COLUMN     "programme_visibility" "ProfileVisibility" NOT NULL DEFAULT 'everyone',
ADD COLUMN     "semester" VARCHAR(10),
ADD COLUMN     "semester_visibility" "ProfileVisibility" NOT NULL DEFAULT 'everyone';

-- CreateTable
CREATE TABLE "programmes" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "code" VARCHAR(10) NOT NULL,
    "name" VARCHAR(80) NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "sort_order" SMALLINT NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "programmes_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "programmes_code_key" ON "programmes"("code");

-- CreateIndex
CREATE UNIQUE INDEX "programmes_name_key" ON "programmes"("name");

-- CreateIndex
CREATE INDEX "profiles_programme_id_idx" ON "profiles"("programme_id");

-- AddForeignKey
ALTER TABLE "profiles" ADD CONSTRAINT "profiles_programme_id_fkey" FOREIGN KEY ("programme_id") REFERENCES "programmes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Hand-written rules (Prisma can't express these). They mirror services/profileRules.ts.
ALTER TABLE "profiles" ADD CONSTRAINT "profiles_headline_not_blank" CHECK ("headline" IS NULL OR char_length(btrim("headline")) > 0);
ALTER TABLE "profiles" ADD CONSTRAINT "profiles_semester_in_list" CHECK ("semester" IS NULL OR "semester" IN (
  '1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12', 'graduated'
));
ALTER TABLE "profiles" ADD CONSTRAINT "profiles_gender_in_list" CHECK ("gender" IS NULL OR "gender" IN ('female', 'male'));
-- Known languages only, at most 6 (<@ = "every element is in"). The service de-duplicates.
ALTER TABLE "profiles" ADD CONSTRAINT "profiles_languages_in_list" CHECK (
  "languages" <@ ARRAY['english', 'urdu', 'hindko', 'pashto', 'punjabi', 'saraiki', 'sindhi', 'balochi', 'kashmiri', 'arabic', 'chinese']::VARCHAR(20)[]
  AND cardinality("languages") <= 6
);

ALTER TABLE "programmes" ADD CONSTRAINT "programmes_code_format" CHECK ("code" ~ '^[A-Z]{2,6}$');

-- Admins manage programmes like categories and spots: audited, no reason, optional note.
ALTER TABLE "moderation_actions" DROP CONSTRAINT "moderation_actions_action_in_list";
ALTER TABLE "moderation_actions" ADD CONSTRAINT "moderation_actions_action_in_list" CHECK ("action" IN (
  'dismiss_reports', 'hide_listing', 'hide_need', 'restore_listing', 'restore_need', 'suspend_account', 'view_exchange',
  'reinstate_account', 'change_role', 'transfer_super_admin', 'uphold_appeal',
  'category_add', 'category_edit', 'category_hide', 'category_show',
  'spot_add', 'spot_edit', 'spot_hide', 'spot_show',
  'programme_add', 'programme_edit', 'programme_hide', 'programme_show'
));
ALTER TABLE "moderation_actions" DROP CONSTRAINT "moderation_actions_target_type_in_list";
ALTER TABLE "moderation_actions" ADD CONSTRAINT "moderation_actions_target_type_in_list" CHECK ("target_type" IN (
  'listing', 'need', 'user', 'exchange', 'category', 'campus_spot', 'programme'
));
ALTER TABLE "moderation_actions" DROP CONSTRAINT "moderation_actions_reason_and_note";
ALTER TABLE "moderation_actions" ADD CONSTRAINT "moderation_actions_reason_and_note" CHECK (
  ("action" = 'view_exchange' AND "reason" IS NULL AND "note" IS NULL)
  OR ("action" LIKE 'category\_%' OR "action" LIKE 'spot\_%' OR "action" LIKE 'programme\_%') AND "reason" IS NULL
  OR ("action" <> 'view_exchange' AND "action" NOT LIKE 'category\_%' AND "action" NOT LIKE 'spot\_%'
      AND "action" NOT LIKE 'programme\_%'
      AND "reason" IS NOT NULL AND "note" IS NOT NULL AND char_length(btrim("note")) > 0)
);
ALTER TABLE "moderation_actions" DROP CONSTRAINT "moderation_actions_target_fits_action";
ALTER TABLE "moderation_actions" ADD CONSTRAINT "moderation_actions_target_fits_action" CHECK (
  ("action" NOT LIKE 'category\_%' OR "target_type" = 'category')
  AND ("action" NOT LIKE 'spot\_%' OR "target_type" = 'campus_spot')
  AND ("action" NOT LIKE 'programme\_%' OR "target_type" = 'programme')
  AND ("action" NOT IN ('suspend_account', 'reinstate_account', 'change_role') OR "target_type" = 'user')
);

-- No access through Supabase's auto Data API; only our API reads it.
ALTER TABLE "programmes" ENABLE ROW LEVEL SECURITY;
