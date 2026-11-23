-- Self-service account deletion (docs/account-deletion.md).

-- AlterEnum: a pending request cancelled because one side asked to delete their account.
ALTER TYPE "ExchangeEventType" ADD VALUE 'account_closing';

-- AlterTable
ALTER TABLE "profiles" ADD COLUMN     "deleted_at" TIMESTAMPTZ,
ADD COLUMN     "deletion_due_at" TIMESTAMPTZ,
ADD COLUMN     "deletion_requested_at" TIMESTAMPTZ;

-- CreateTable
CREATE TABLE "account_deletion_codes" (
    "user_id" UUID NOT NULL,
    "code_hash" CHAR(64) NOT NULL,
    "sent_at" TIMESTAMPTZ NOT NULL,
    "expires_at" TIMESTAMPTZ NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "verified_at" TIMESTAMPTZ,
    "window_started_at" TIMESTAMPTZ NOT NULL,
    "sent_in_window" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "account_deletion_codes_pkey" PRIMARY KEY ("user_id")
);

-- AddForeignKey
ALTER TABLE "account_deletion_codes" ADD CONSTRAINT "account_deletion_codes_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Hand-written rules (mirrored by services/accountDeletionRules.ts and accountDeletion.service.ts).

-- The grace period: both dates or neither, and the end comes after the request.
ALTER TABLE "profiles" ADD CONSTRAINT "profiles_deletion_dates_together"
  CHECK (("deletion_requested_at" IS NULL) = ("deletion_due_at" IS NULL));
ALTER TABLE "profiles" ADD CONSTRAINT "profiles_deletion_due_after_request"
  CHECK ("deletion_due_at" IS NULL OR "deletion_due_at" > "deletion_requested_at");

-- Only members leave this way (staff are made members first), and the super admin never.
ALTER TABLE "profiles" ADD CONSTRAINT "profiles_deletion_members_only"
  CHECK (("deletion_due_at" IS NULL AND "deleted_at" IS NULL) OR ("role" = 'member' AND NOT "is_super_admin"));

-- A deleted account has no grace period left and no real email.
ALTER TABLE "profiles" ADD CONSTRAINT "profiles_deleted_is_anonymous"
  CHECK ("deleted_at" IS NULL OR ("deletion_due_at" IS NULL AND "email" LIKE 'deleted-%@deleted.invalid'));

-- The code row: sane numbers, and the code expires after it was sent.
ALTER TABLE "account_deletion_codes" ADD CONSTRAINT "account_deletion_codes_numbers"
  CHECK ("attempts" >= 0 AND "sent_in_window" >= 1 AND "expires_at" > "sent_at");

-- Finds accounts whose 7 days are over (the hourly clean-up).
CREATE INDEX "profiles_deletion_due_at_idx" ON "profiles" ("deletion_due_at") WHERE "deletion_due_at" IS NOT NULL;

-- No access through Supabase's auto Data API; only our API reads it.
ALTER TABLE "account_deletion_codes" ENABLE ROW LEVEL SECURITY;
