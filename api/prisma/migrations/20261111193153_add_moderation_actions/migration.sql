-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "ExchangeEventType" ADD VALUE 'listing_hidden';
ALTER TYPE "ExchangeEventType" ADD VALUE 'account_suspended';

-- AlterTable
ALTER TABLE "listings" ADD COLUMN     "hidden_by_action_id" UUID;

-- AlterTable
ALTER TABLE "needs" ADD COLUMN     "hidden_by_action_id" UUID;

-- AlterTable
ALTER TABLE "reports" ADD COLUMN     "closed_at" TIMESTAMPTZ,
ADD COLUMN     "closed_by_action_id" UUID;

-- CreateTable
CREATE TABLE "moderation_actions" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "actor_id" UUID NOT NULL,
    "action" VARCHAR(40) NOT NULL,
    "target_type" VARCHAR(20) NOT NULL,
    "target_id" UUID NOT NULL,
    "reason" VARCHAR(40),
    "note" VARCHAR(500),
    "details" JSONB,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "moderation_actions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "moderation_actions_target_type_target_id_created_at_idx" ON "moderation_actions"("target_type", "target_id", "created_at");

-- CreateIndex
CREATE INDEX "moderation_actions_actor_id_created_at_idx" ON "moderation_actions"("actor_id", "created_at");

-- CreateIndex
CREATE INDEX "listings_hidden_by_action_id_idx" ON "listings"("hidden_by_action_id");

-- CreateIndex
CREATE INDEX "needs_hidden_by_action_id_idx" ON "needs"("hidden_by_action_id");

-- CreateIndex
CREATE INDEX "reports_closed_by_action_id_idx" ON "reports"("closed_by_action_id");

-- AddForeignKey
ALTER TABLE "listings" ADD CONSTRAINT "listings_hidden_by_action_id_fkey" FOREIGN KEY ("hidden_by_action_id") REFERENCES "moderation_actions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "needs" ADD CONSTRAINT "needs_hidden_by_action_id_fkey" FOREIGN KEY ("hidden_by_action_id") REFERENCES "moderation_actions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reports" ADD CONSTRAINT "reports_closed_by_action_id_fkey" FOREIGN KEY ("closed_by_action_id") REFERENCES "moderation_actions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "moderation_actions" ADD CONSTRAINT "moderation_actions_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Hand-written rules (Prisma can't express these). They mirror services/moderationRules.ts;
-- change both together. (M6e adds the admin actions to the lists.)

-- Known action codes and target types only.
ALTER TABLE "moderation_actions" ADD CONSTRAINT "moderation_actions_action_in_list" CHECK ("action" IN (
  'dismiss_reports', 'hide_listing', 'hide_need', 'restore_listing', 'restore_need', 'suspend_account', 'view_exchange'
));
ALTER TABLE "moderation_actions" ADD CONSTRAINT "moderation_actions_target_type_in_list" CHECK ("target_type" IN (
  'listing', 'need', 'user', 'exchange', 'category', 'campus_spot'
));
-- Every decision has a reason code and a non-blank internal note. Only the automatic
-- "a staff member opened this exchange" entry has neither.
ALTER TABLE "moderation_actions" ADD CONSTRAINT "moderation_actions_reason_and_note" CHECK (
  ("action" = 'view_exchange' AND "reason" IS NULL AND "note" IS NULL)
  OR ("action" <> 'view_exchange' AND "reason" IS NOT NULL AND "note" IS NOT NULL AND char_length(btrim("note")) > 0)
);
ALTER TABLE "moderation_actions" ADD CONSTRAINT "moderation_actions_reason_format"
  CHECK ("reason" IS NULL OR "reason" ~ '^[a-z_]{1,40}$');

-- The audit log can't be edited or deleted, by any code path (only our API can reach the
-- table at all, because of RLS). Corrections are new rows, e.g. restore_listing after a hide.
CREATE FUNCTION "moderation_actions_insert_only"() RETURNS trigger
  LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  RAISE EXCEPTION 'moderation_actions is an insert-only audit log';
END;
$$;
CREATE TRIGGER "moderation_actions_no_update_or_delete"
  BEFORE UPDATE OR DELETE ON "moderation_actions"
  FOR EACH ROW EXECUTE FUNCTION "moderation_actions_insert_only"();
CREATE TRIGGER "moderation_actions_no_truncate"
  BEFORE TRUNCATE ON "moderation_actions"
  FOR EACH STATEMENT EXECUTE FUNCTION "moderation_actions_insert_only"();

-- A report is open, or closed by exactly one staff action (both columns set together).
ALTER TABLE "reports" ADD CONSTRAINT "reports_closed_matches_status" CHECK (
  ("status" = 'open') = ("closed_at" IS NULL)
  AND ("status" = 'open') = ("closed_by_action_id" IS NULL)
);

-- Only a hidden post points at the hiding action (restore clears both).
ALTER TABLE "listings" ADD CONSTRAINT "listings_hidden_only_when_archived"
  CHECK ("hidden_by_action_id" IS NULL OR "status" = 'archived');
ALTER TABLE "needs" ADD CONSTRAINT "needs_hidden_only_when_closed"
  CHECK ("hidden_by_action_id" IS NULL OR "status" = 'closed');

-- No access through Supabase's auto Data API; only our API reads it.
ALTER TABLE "moderation_actions" ENABLE ROW LEVEL SECURITY;
