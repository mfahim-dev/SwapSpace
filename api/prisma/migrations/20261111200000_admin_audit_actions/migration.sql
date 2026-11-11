-- M6e: the admin actions join the audit log (mirrors services/moderationRules.ts).
-- Hand-written: only CHECK constraints change, nothing Prisma tracks.

ALTER TABLE "moderation_actions" DROP CONSTRAINT "moderation_actions_action_in_list";
ALTER TABLE "moderation_actions" ADD CONSTRAINT "moderation_actions_action_in_list" CHECK ("action" IN (
  'dismiss_reports', 'hide_listing', 'hide_need', 'restore_listing', 'restore_need', 'suspend_account', 'view_exchange',
  'reinstate_account', 'change_role',
  'category_add', 'category_edit', 'category_hide', 'category_show',
  'spot_add', 'spot_edit', 'spot_hide', 'spot_show'
));

-- Decisions about people or posts need a reason code AND a non-blank note. Config changes
-- (categories, spots) have no rule to cite: no reason, the note is optional. The automatic
-- view_exchange entry has neither.
ALTER TABLE "moderation_actions" DROP CONSTRAINT "moderation_actions_reason_and_note";
ALTER TABLE "moderation_actions" ADD CONSTRAINT "moderation_actions_reason_and_note" CHECK (
  ("action" = 'view_exchange' AND "reason" IS NULL AND "note" IS NULL)
  OR ("action" LIKE 'category\_%' OR "action" LIKE 'spot\_%') AND "reason" IS NULL
  OR ("action" <> 'view_exchange' AND "action" NOT LIKE 'category\_%' AND "action" NOT LIKE 'spot\_%'
      AND "reason" IS NOT NULL AND "note" IS NOT NULL AND char_length(btrim("note")) > 0)
);

-- Config actions point at a category or a spot; account actions at a person.
ALTER TABLE "moderation_actions" ADD CONSTRAINT "moderation_actions_target_fits_action" CHECK (
  ("action" NOT LIKE 'category\_%' OR "target_type" = 'category')
  AND ("action" NOT LIKE 'spot\_%' OR "target_type" = 'campus_spot')
  AND ("action" NOT IN ('suspend_account', 'reinstate_account', 'change_role') OR "target_type" = 'user')
);
