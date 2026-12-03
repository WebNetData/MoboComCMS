ALTER TABLE "ProductFile"
  ADD COLUMN "recalledAt" TIMESTAMP(3),
  ADD COLUMN "recallReason" TEXT,
  ADD CONSTRAINT "ProductFile_recall_shape" CHECK (
    ("recalledAt" IS NULL AND "recallReason" IS NULL) OR
    ("recalledAt" IS NOT NULL AND NOT "active" AND "recallReason" IS NOT NULL AND
      "recallReason" IN ('CORRUPT','WRONG_FILE','WITHDRAWN'))
  );
ALTER TABLE "OrderDeliveryFile"
  ADD COLUMN "recalledAt" TIMESTAMP(3),
  ADD COLUMN "recallReason" TEXT,
  ADD CONSTRAINT "OrderDeliveryFile_recall_shape" CHECK (
    ("recalledAt" IS NULL AND "recallReason" IS NULL) OR
    ("recalledAt" IS NOT NULL AND "recallReason" IS NOT NULL AND "recallReason" IN ('CORRUPT','WRONG_FILE','WITHDRAWN'))
  );
CREATE TABLE "OrderProductFileAccess" (
  "fileId" INTEGER NOT NULL REFERENCES "ProductFile"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "orderId" INTEGER NOT NULL REFERENCES "Order"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "authorizedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "recallProcessedAt" TIMESTAMP(3),
  PRIMARY KEY ("fileId", "orderId")
);
CREATE INDEX "OrderProductFileAccess_recallProcessedAt_fileId_idx" ON "OrderProductFileAccess"("recallProcessedAt", "fileId");
CREATE INDEX "OrderProductFileAccess_orderId_idx" ON "OrderProductFileAccess"("orderId");
