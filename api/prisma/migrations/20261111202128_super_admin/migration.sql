-- AlterTable
ALTER TABLE "profiles" ADD COLUMN     "is_super_admin" BOOLEAN NOT NULL DEFAULT false;

-- Hand-written rules (mirrored by services/account.service.ts).

-- At most ONE super admin: a unique index over the rows where the flag is true.
CREATE UNIQUE INDEX "profiles_one_super_admin" ON "profiles" ("is_super_admin") WHERE "is_super_admin";

-- The super admin is always an active admin, so demoting or suspending them is impossible
-- on any code path; the role can only be handed over (flag moved to another admin).
ALTER TABLE "profiles" ADD CONSTRAINT "profiles_super_admin_is_active_admin"
  CHECK (NOT "is_super_admin" OR ("role" = 'admin' AND "account_status" = 'active'));

-- Handing the role over is audited like the other account decisions (reason + note, on a user).
ALTER TABLE "moderation_actions" DROP CONSTRAINT "moderation_actions_action_in_list";
ALTER TABLE "moderation_actions" ADD CONSTRAINT "moderation_actions_action_in_list" CHECK ("action" IN (
  'dismiss_reports', 'hide_listing', 'hide_need', 'restore_listing', 'restore_need', 'suspend_account', 'view_exchange',
  'reinstate_account', 'change_role', 'transfer_super_admin',
  'category_add', 'category_edit', 'category_hide', 'category_show',
  'spot_add', 'spot_edit', 'spot_hide', 'spot_show'
));
ALTER TABLE "moderation_actions" DROP CONSTRAINT "moderation_actions_target_fits_action";
ALTER TABLE "moderation_actions" ADD CONSTRAINT "moderation_actions_target_fits_action" CHECK (
  ("action" NOT LIKE 'category\_%' OR "target_type" = 'category')
  AND ("action" NOT LIKE 'spot\_%' OR "target_type" = 'campus_spot')
  AND ("action" NOT IN ('suspend_account', 'reinstate_account', 'change_role', 'transfer_super_admin') OR "target_type" = 'user')
);
