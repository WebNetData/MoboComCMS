CREATE TABLE "ShipmentConsolidation" (
  "id" SERIAL PRIMARY KEY,
  "buyerId" INTEGER REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  "shipmentId" INTEGER REFERENCES "Shipment"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "requestKey" TEXT NOT NULL,
  "destinationDigest" TEXT NOT NULL,
  "state" TEXT NOT NULL DEFAULT 'REQUESTED',
  "version" INTEGER NOT NULL DEFAULT 1,
  "closedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ShipmentConsolidation_state_check" CHECK (
    "version" > 0 AND (
      ("state" = 'REQUESTED' AND "shipmentId" IS NULL AND "closedAt" IS NULL) OR
      ("state" = 'ISSUED' AND "shipmentId" IS NOT NULL AND "closedAt" IS NOT NULL) OR
      ("state" IN ('REJECTED', 'WITHDRAWN') AND "shipmentId" IS NULL AND "closedAt" IS NOT NULL)
    )
  )
);
CREATE UNIQUE INDEX "ShipmentConsolidation_requestKey_key" ON "ShipmentConsolidation"("requestKey");
CREATE UNIQUE INDEX "ShipmentConsolidation_shipmentId_key" ON "ShipmentConsolidation"("shipmentId");
CREATE INDEX "ShipmentConsolidation_buyerId_id_idx" ON "ShipmentConsolidation"("buyerId", "id");
CREATE TABLE "ShipmentConsolidationMember" (
  "consolidationId" INTEGER NOT NULL REFERENCES "ShipmentConsolidation"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "orderId" INTEGER NOT NULL REFERENCES "Order"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "closedAt" TIMESTAMP(3),
  PRIMARY KEY ("consolidationId", "orderId")
);
CREATE UNIQUE INDEX "ShipmentConsolidationMember_active_order_key" ON "ShipmentConsolidationMember"("orderId") WHERE "closedAt" IS NULL;
CREATE INDEX "ShipmentConsolidationMember_orderId_closedAt_idx" ON "ShipmentConsolidationMember"("orderId", "closedAt");
