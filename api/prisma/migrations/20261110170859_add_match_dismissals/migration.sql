-- CreateTable
CREATE TABLE "match_dismissals" (
    "need_id" UUID NOT NULL,
    "listing_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "match_dismissals_pkey" PRIMARY KEY ("need_id","listing_id")
);

-- CreateIndex
CREATE INDEX "match_dismissals_listing_id_idx" ON "match_dismissals"("listing_id");

-- AddForeignKey
ALTER TABLE "match_dismissals" ADD CONSTRAINT "match_dismissals_need_id_fkey" FOREIGN KEY ("need_id") REFERENCES "needs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "match_dismissals" ADD CONSTRAINT "match_dismissals_listing_id_fkey" FOREIGN KEY ("listing_id") REFERENCES "listings"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- No access through Supabase's auto Data API; only our API reads it.
ALTER TABLE "match_dismissals" ENABLE ROW LEVEL SECURITY;
