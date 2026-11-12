-- CreateEnum
CREATE TYPE "AppealStatus" AS ENUM ('pending', 'upheld', 'overturned');

-- CreateTable
CREATE TABLE "appeals" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "action_id" UUID NOT NULL,
    "appellant_id" UUID NOT NULL,
    "message" VARCHAR(500) NOT NULL,
    "status" "AppealStatus" NOT NULL DEFAULT 'pending',
    "decided_by_action_id" UUID,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "decided_at" TIMESTAMPTZ,

    CONSTRAINT "appeals_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "appeals_action_id_key" ON "appeals"("action_id");

-- CreateIndex
CREATE UNIQUE INDEX "appeals_decided_by_action_id_key" ON "appeals"("decided_by_action_id");

-- CreateIndex
CREATE INDEX "appeals_status_created_at_idx" ON "appeals"("status", "created_at");

-- CreateIndex
CREATE INDEX "appeals_appellant_id_idx" ON "appeals"("appellant_id");

-- AddForeignKey
ALTER TABLE "appeals" ADD CONSTRAINT "appeals_action_id_fkey" FOREIGN KEY ("action_id") REFERENCES "moderation_actions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "appeals" ADD CONSTRAINT "appeals_appellant_id_fkey" FOREIGN KEY ("appellant_id") REFERENCES "profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "appeals" ADD CONSTRAINT "appeals_decided_by_action_id_fkey" FOREIGN KEY ("decided_by_action_id") REFERENCES "moderation_actions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Hand-written rules (Prisma can't express these). They mirror services/appealRules.ts.

-- Pending, or decided by exactly one audit row (the three columns move together).
ALTER TABLE "appeals" ADD CONSTRAINT "appeals_decided_matches_status" CHECK (
  ("status" = 'pending') = ("decided_at" IS NULL)
  AND ("status" = 'pending') = ("decided_by_action_id" IS NULL)
);
ALTER TABLE "appeals" ADD CONSTRAINT "appeals_message_not_blank" CHECK (char_length(btrim("message")) >= 10);

-- The new audit action: a staff member upheld a hide after an appeal (reason + note required).
ALTER TABLE "moderation_actions" DROP CONSTRAINT "moderation_actions_action_in_list";
ALTER TABLE "moderation_actions" ADD CONSTRAINT "moderation_actions_action_in_list" CHECK ("action" IN (
  'dismiss_reports', 'hide_listing', 'hide_need', 'restore_listing', 'restore_need', 'suspend_account', 'view_exchange',
  'reinstate_account', 'change_role', 'transfer_super_admin', 'uphold_appeal',
  'category_add', 'category_edit', 'category_hide', 'category_show',
  'spot_add', 'spot_edit', 'spot_hide', 'spot_show'
));

-- No access through Supabase's auto Data API; only our API reads it.
ALTER TABLE "appeals" ENABLE ROW LEVEL SECURITY;
