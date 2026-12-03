CREATE TABLE "StoreDigitalGift" (
  "id" SERIAL PRIMARY KEY,
  "lineId" INTEGER NOT NULL,
  "orderId" INTEGER NOT NULL,
  "recipientId" INTEGER NOT NULL REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "requestKey" TEXT NOT NULL,
  "requestedUsername" TEXT NOT NULL,
  "message" TEXT NOT NULL DEFAULT '',
  "releaseAt" TIMESTAMP(3) NOT NULL,
  "notifiedAt" TIMESTAMP(3),
  "cancelledAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "StoreDigitalGift_lineId_orderId_fkey" FOREIGN KEY ("lineId", "orderId") REFERENCES "OrderLine"("id", "orderId") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "StoreDigitalGift_release_shape" CHECK (
    "releaseAt" > "createdAt" AND
    ("notifiedAt" IS NULL OR ("cancelledAt" IS NULL AND "notifiedAt" >= "releaseAt"))
  )
);
CREATE UNIQUE INDEX "StoreDigitalGift_one_per_line" ON "StoreDigitalGift"("lineId") WHERE "cancelledAt" IS NULL;
CREATE INDEX "StoreDigitalGift_lineId_orderId_idx" ON "StoreDigitalGift"("lineId", "orderId");
CREATE UNIQUE INDEX "StoreDigitalGift_requestKey_key" ON "StoreDigitalGift"("requestKey");
CREATE INDEX "StoreDigitalGift_recipientId_releaseAt_id_idx" ON "StoreDigitalGift"("recipientId", "releaseAt", "id");
CREATE INDEX "StoreDigitalGift_notifiedAt_cancelledAt_releaseAt_idx" ON "StoreDigitalGift"("notifiedAt", "cancelledAt", "releaseAt");
