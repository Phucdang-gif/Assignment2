-- Add voucher usage limits and audience targeting columns to Promotion
ALTER TABLE "Promotion"
  ADD COLUMN IF NOT EXISTS "maxUses" INTEGER,
  ADD COLUMN IF NOT EXISTS "usedCount" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "maxUsesPerUser" INTEGER DEFAULT 1,
  ADD COLUMN IF NOT EXISTS "assignedUserId" BIGINT,
  ADD COLUMN IF NOT EXISTS "requiredTier" VARCHAR(50);

-- Foreign key to User for user-specific vouchers (e.g. birthday / 100% reward)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'Promotion_assignedUserId_fkey'
  ) THEN
    ALTER TABLE "Promotion"
      ADD CONSTRAINT "Promotion_assignedUserId_fkey"
      FOREIGN KEY ("assignedUserId") REFERENCES "User"("id")
      ON DELETE SET NULL ON UPDATE NO ACTION;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS "idx_promotion_assigned_userid" ON "Promotion"("assignedUserId");
