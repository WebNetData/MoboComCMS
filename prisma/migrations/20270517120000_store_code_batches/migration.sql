CREATE TABLE "StoreCodeBatch" (
  "id" SERIAL PRIMARY KEY,
  "productId" INTEGER NOT NULL REFERENCES "Product"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "variantId" INTEGER,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "recalledAt" TIMESTAMP(3),
  "recallReason" TEXT,
  CONSTRAINT "StoreCodeBatch_recall_shape" CHECK (
    ("recalledAt" IS NULL AND "recallReason" IS NULL) OR
    ("recalledAt" IS NOT NULL AND "recallReason" IS NOT NULL AND "recallReason" IN ('INVALID','COMPROMISED','SUPPLIER_RECALL'))
  )
);
CREATE UNIQUE INDEX "StoreCodeBatch_id_productId_key" ON "StoreCodeBatch"("id", "productId");
CREATE INDEX "StoreCodeBatch_productId_id_idx" ON "StoreCodeBatch"("productId", "id");
ALTER TABLE "ProductDigitalCode"
  ADD COLUMN "batchId" INTEGER,
  ADD COLUMN "recalledAt" TIMESTAMP(3),
  ADD CONSTRAINT "ProductDigitalCode_batchId_productId_fkey"
    FOREIGN KEY ("batchId", "productId") REFERENCES "StoreCodeBatch"("id", "productId") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "ProductDigitalCode_recall_batch" CHECK ("recalledAt" IS NULL OR "batchId" IS NOT NULL);
CREATE INDEX "ProductDigitalCode_batchId_productId_idx" ON "ProductDigitalCode"("batchId", "productId");
