ALTER TABLE "OrderLine"
  ADD COLUMN "prerequisiteVersion" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "prerequisiteStepKey" TEXT,
  ADD COLUMN "prerequisiteLineId" INTEGER,
  ADD CONSTRAINT "OrderLine_prerequisiteLineId_orderId_fkey"
    FOREIGN KEY ("prerequisiteLineId", "orderId") REFERENCES "OrderLine"("id", "orderId"),
  ADD CONSTRAINT "OrderLine_prerequisite_shape" CHECK (
    "prerequisiteVersion" >= 0 AND
    ("prerequisiteLineId" IS NULL OR "prerequisiteLineId" <> "id") AND
    ("prerequisiteStepKey" IS NULL OR "prerequisiteStepKey" ~ '^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$')
  );
CREATE INDEX "OrderLine_prerequisiteLineId_orderId_idx" ON "OrderLine"("prerequisiteLineId", "orderId");
