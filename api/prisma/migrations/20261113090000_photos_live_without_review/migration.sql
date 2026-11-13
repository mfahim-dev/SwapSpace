-- Photos can go live without a moderator (PHOTO_REVIEW=off, user decision 2026-11-13).
-- Hand-written: only a CHECK changes, nothing Prisma tracks.
-- Before: every decided photo pointed to an audit row. Now: a waiting photo has no decision;
-- an approved photo may have one (a moderator approved it) or not (live at once); rejected
-- and removed photos always do (a moderator said no).
ALTER TABLE "profile_photos" DROP CONSTRAINT "profile_photos_decided_matches_status";
ALTER TABLE "profile_photos" ADD CONSTRAINT "profile_photos_decided_matches_status" CHECK (
  ("status" = 'pending') = ("decided_at" IS NULL)
  AND ("status" <> 'pending' OR "decided_by_action_id" IS NULL)
  AND ("status" NOT IN ('rejected', 'removed') OR "decided_by_action_id" IS NOT NULL)
);
