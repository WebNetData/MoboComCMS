ALTER TABLE "Product" ADD COLUMN "purchaseInfo" TEXT NOT NULL DEFAULT '{}';
ALTER TABLE "OrderLine" ADD COLUMN "purchaseInfo" TEXT NOT NULL DEFAULT '{}';
ALTER TABLE "OrderLine" ADD COLUMN "deliveryMode" TEXT NOT NULL DEFAULT '';
ALTER TABLE "OrderLine" ADD CONSTRAINT "OrderLine_deliveryMode_check" CHECK ("deliveryMode" IN ('','PHYSICAL','FILES','CODES','MANUAL'));
CREATE UNIQUE INDEX "OrderLine_id_orderId_key" ON "OrderLine"("id","orderId");
CREATE TABLE "OrderLineDelivery" (
 "id" SERIAL PRIMARY KEY, "orderId" INTEGER NOT NULL, "lineId" INTEGER NOT NULL UNIQUE,
 "version" INTEGER NOT NULL DEFAULT 1 CHECK ("version">0),
 "status" TEXT NOT NULL DEFAULT 'DELIVERED' CHECK ("status"='DELIVERED'),
 "digitalDelivery" TEXT NOT NULL DEFAULT '', "completionKey" TEXT NOT NULL UNIQUE,
 "completionHash" TEXT NOT NULL, "deliveredBy" INTEGER,
 "deliveredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 "expiresAt" TIMESTAMP(3), "erasedAt" TIMESTAMP(3),
 CONSTRAINT "OrderLineDelivery_lineId_orderId_fkey" FOREIGN KEY ("lineId","orderId") REFERENCES "OrderLine"("id","orderId") ON DELETE CASCADE,
 CONSTRAINT "OrderLineDelivery_expiry_check" CHECK ("expiresAt" IS NULL OR "expiresAt">="deliveredAt")
);
CREATE INDEX "OrderLineDelivery_orderId_idx" ON "OrderLineDelivery"("orderId");
CREATE UNIQUE INDEX "OrderLineDelivery_lineId_orderId_key" ON "OrderLineDelivery"("lineId","orderId");
ALTER TABLE "OrderDeliveryFile" ADD COLUMN "lineId" INTEGER;
ALTER TABLE "OrderDeliveryFile" ADD CONSTRAINT "OrderDeliveryFile_lineId_orderId_fkey" FOREIGN KEY ("lineId","orderId") REFERENCES "OrderLine"("id","orderId") ON DELETE CASCADE;
-- Historical order-level results/files remain shared. Do not invent a per-line owner or expiry.
