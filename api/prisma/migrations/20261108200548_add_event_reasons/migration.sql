-- AlterTable
ALTER TABLE "exchange_events" ADD COLUMN     "reason" VARCHAR(40);

-- Hand-written rules. Reasons are fixed codes (validated by the API against the lists in
-- services/exchangeRules.ts); the database makes sure they only appear where they belong.
ALTER TABLE "exchange_events" ADD CONSTRAINT "exchange_events_reason_only_on_decline_or_cancel"
  CHECK ("reason" IS NULL OR "type" IN ('rejected', 'cancelled'));
ALTER TABLE "exchange_events" ADD CONSTRAINT "exchange_events_cancel_has_reason"
  CHECK ("type" <> 'cancelled' OR "reason" IS NOT NULL);
ALTER TABLE "exchange_events" ADD CONSTRAINT "exchange_events_reason_format"
  CHECK ("reason" IS NULL OR "reason" ~ '^[a-z_]{1,40}$');
