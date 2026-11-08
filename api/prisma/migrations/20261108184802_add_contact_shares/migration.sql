-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "ExchangeEventType" ADD VALUE 'contact_shared';
ALTER TYPE "ExchangeEventType" ADD VALUE 'contact_removed';

-- AlterTable
ALTER TABLE "profiles" ADD COLUMN     "instagram_handle" VARCHAR(30),
ADD COLUMN     "whatsapp_e164" VARCHAR(16);

-- CreateTable
CREATE TABLE "contact_shares" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "exchange_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "whatsapp_e164" VARCHAR(16),
    "instagram_handle" VARCHAR(30),
    "share_uni_email" BOOLEAN NOT NULL DEFAULT false,
    "shared_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "contact_shares_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "contact_shares_exchange_id_user_id_key" ON "contact_shares"("exchange_id", "user_id");

-- AddForeignKey
ALTER TABLE "contact_shares" ADD CONSTRAINT "contact_shares_exchange_id_fkey" FOREIGN KEY ("exchange_id") REFERENCES "exchange_requests"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "contact_shares" ADD CONSTRAINT "contact_shares_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Hand-written rules (Prisma can't express these). The API normalises and validates first
-- with friendly messages; these make sure nothing malformed is ever stored.

-- WhatsApp: Pakistani mobile in E.164 (+92 3xx xxxxxxx). Instagram: lowercase handle rules.
ALTER TABLE "contact_shares" ADD CONSTRAINT "contact_shares_whatsapp_format"
  CHECK ("whatsapp_e164" IS NULL OR "whatsapp_e164" ~ '^\+923[0-9]{9}$');
ALTER TABLE "contact_shares" ADD CONSTRAINT "contact_shares_instagram_format"
  CHECK ("instagram_handle" IS NULL OR ("instagram_handle" ~ '^[a-z0-9._]{1,30}$'
         AND "instagram_handle" !~ '^\.|\.$|\.\.'));
-- A share must share something.
ALTER TABLE "contact_shares" ADD CONSTRAINT "contact_shares_has_a_method"
  CHECK ("whatsapp_e164" IS NOT NULL OR "instagram_handle" IS NOT NULL OR "share_uni_email");

-- Same formats for the private prefill fields on profiles.
ALTER TABLE "profiles" ADD CONSTRAINT "profiles_whatsapp_format"
  CHECK ("whatsapp_e164" IS NULL OR "whatsapp_e164" ~ '^\+923[0-9]{9}$');
ALTER TABLE "profiles" ADD CONSTRAINT "profiles_instagram_format"
  CHECK ("instagram_handle" IS NULL OR ("instagram_handle" ~ '^[a-z0-9._]{1,30}$'
         AND "instagram_handle" !~ '^\.|\.$|\.\.'));

-- No access through Supabase's auto Data API; only our API reads it.
ALTER TABLE "contact_shares" ENABLE ROW LEVEL SECURITY;
