-- CreateEnum
CREATE TYPE "PhotoStatus" AS ENUM ('pending', 'approved', 'rejected', 'removed');

-- AlterTable
ALTER TABLE "profiles" ADD COLUMN     "photo_visibility" "ProfileVisibility" NOT NULL DEFAULT 'partners';

-- CreateTable
CREATE TABLE "profile_photos" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "user_id" UUID NOT NULL,
    "storage_path" VARCHAR(200),
    "status" "PhotoStatus" NOT NULL DEFAULT 'pending',
    "reason" VARCHAR(40),
    "decided_by_action_id" UUID,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "decided_at" TIMESTAMPTZ,

    CONSTRAINT "profile_photos_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "profile_photos_decided_by_action_id_key" ON "profile_photos"("decided_by_action_id");

-- CreateIndex
CREATE INDEX "profile_photos_status_created_at_idx" ON "profile_photos"("status", "created_at");

-- CreateIndex
CREATE INDEX "profile_photos_user_id_idx" ON "profile_photos"("user_id");

-- AddForeignKey
ALTER TABLE "profile_photos" ADD CONSTRAINT "profile_photos_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "profile_photos" ADD CONSTRAINT "profile_photos_decided_by_action_id_fkey" FOREIGN KEY ("decided_by_action_id") REFERENCES "moderation_actions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Hand-written rules (Prisma can't express these). They mirror services/photoRules.ts.

-- At most one waiting and one live photo per student.
CREATE UNIQUE INDEX "profile_photos_one_pending" ON "profile_photos"("user_id") WHERE "status" = 'pending';
CREATE UNIQUE INDEX "profile_photos_one_approved" ON "profile_photos"("user_id") WHERE "status" = 'approved';

-- A file exists exactly while the photo is waiting or live.
ALTER TABLE "profile_photos" ADD CONSTRAINT "profile_photos_file_matches_status" CHECK (
  ("status" IN ('pending', 'approved')) = ("storage_path" IS NOT NULL)
);
-- Decided by exactly one audit row (the three columns move together, like appeals).
ALTER TABLE "profile_photos" ADD CONSTRAINT "profile_photos_decided_matches_status" CHECK (
  ("status" = 'pending') = ("decided_at" IS NULL)
  AND ("status" = 'pending') = ("decided_by_action_id" IS NULL)
);
-- A rejected or removed photo says why (the owner sees the label).
ALTER TABLE "profile_photos" ADD CONSTRAINT "profile_photos_reason_matches_status" CHECK (
  ("status" IN ('rejected', 'removed')) = ("reason" IS NOT NULL)
);

-- A photo is uploaded to be seen: no "only me".
ALTER TABLE "profiles" ADD CONSTRAINT "profiles_photo_visibility_not_only_me" CHECK ("photo_visibility" <> 'only_me');

-- Photo decisions join the audit log. Approving needs no reason (note optional); rejecting
-- names the reason (note optional, the student sees only the label); removing a live photo
-- is a decision about a person, so reason AND note, like hiding a post.
ALTER TABLE "moderation_actions" DROP CONSTRAINT "moderation_actions_action_in_list";
ALTER TABLE "moderation_actions" ADD CONSTRAINT "moderation_actions_action_in_list" CHECK ("action" IN (
  'dismiss_reports', 'hide_listing', 'hide_need', 'restore_listing', 'restore_need', 'suspend_account', 'view_exchange',
  'reinstate_account', 'change_role', 'transfer_super_admin', 'uphold_appeal',
  'category_add', 'category_edit', 'category_hide', 'category_show',
  'spot_add', 'spot_edit', 'spot_hide', 'spot_show',
  'programme_add', 'programme_edit', 'programme_hide', 'programme_show',
  'approve_photo', 'reject_photo', 'remove_photo'
));
ALTER TABLE "moderation_actions" DROP CONSTRAINT "moderation_actions_target_type_in_list";
ALTER TABLE "moderation_actions" ADD CONSTRAINT "moderation_actions_target_type_in_list" CHECK ("target_type" IN (
  'listing', 'need', 'user', 'exchange', 'category', 'campus_spot', 'programme', 'profile_photo'
));
ALTER TABLE "moderation_actions" DROP CONSTRAINT "moderation_actions_reason_and_note";
ALTER TABLE "moderation_actions" ADD CONSTRAINT "moderation_actions_reason_and_note" CHECK (
  ("action" = 'view_exchange' AND "reason" IS NULL AND "note" IS NULL)
  OR (("action" LIKE 'category\_%' OR "action" LIKE 'spot\_%' OR "action" LIKE 'programme\_%' OR "action" = 'approve_photo')
      AND "reason" IS NULL)
  OR ("action" = 'reject_photo' AND "reason" IS NOT NULL)
  OR ("action" NOT IN ('view_exchange', 'approve_photo', 'reject_photo')
      AND "action" NOT LIKE 'category\_%' AND "action" NOT LIKE 'spot\_%' AND "action" NOT LIKE 'programme\_%'
      AND "reason" IS NOT NULL AND "note" IS NOT NULL AND char_length(btrim("note")) > 0)
);
ALTER TABLE "moderation_actions" DROP CONSTRAINT "moderation_actions_target_fits_action";
ALTER TABLE "moderation_actions" ADD CONSTRAINT "moderation_actions_target_fits_action" CHECK (
  ("action" NOT LIKE 'category\_%' OR "target_type" = 'category')
  AND ("action" NOT LIKE 'spot\_%' OR "target_type" = 'campus_spot')
  AND ("action" NOT LIKE 'programme\_%' OR "target_type" = 'programme')
  AND ("action" NOT LIKE '%\_photo' OR "target_type" = 'profile_photo')
  AND ("action" NOT IN ('suspend_account', 'reinstate_account', 'change_role') OR "target_type" = 'user')
);

-- No access through Supabase's auto Data API; only our API reads it.
ALTER TABLE "profile_photos" ENABLE ROW LEVEL SECURITY;
