ALTER TABLE "Product" ADD COLUMN "shippingFragile" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Product" ADD COLUMN "shippingBulky" BOOLEAN NOT NULL DEFAULT false;
CREATE TABLE "ShipmentParcel" (
  "id" SERIAL PRIMARY KEY,
  "shipmentId" INTEGER NOT NULL REFERENCES "Shipment"("id") ON DELETE CASCADE,
  "position" INTEGER NOT NULL,
  "version" INTEGER NOT NULL DEFAULT 1,
  "carrier" TEXT NOT NULL, "carrierName" TEXT NOT NULL,
  "trackingCode" TEXT NOT NULL DEFAULT '', "status" TEXT NOT NULL DEFAULT 'READY',
  "shippedAt" TIMESTAMP(3), "deliveredAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ShipmentParcel_shape" CHECK ("position" BETWEEN 1 AND 50 AND "version">0 AND "status" IN ('READY','PICKED_UP','IN_TRANSIT','OUT_FOR_DELIVERY','DELIVERED','RETURNED','CANCELLED'))
);
CREATE UNIQUE INDEX "ShipmentParcel_shipmentId_position_key" ON "ShipmentParcel"("shipmentId","position");
CREATE INDEX "ShipmentParcel_trackingCode_idx" ON "ShipmentParcel"("trackingCode");
ALTER TABLE "ShipmentEvent" ADD COLUMN "parcelId" INTEGER REFERENCES "ShipmentParcel"("id") ON DELETE RESTRICT;
-- Preserve the existing package count and primary code. No code/status/timestamp is fabricated.
INSERT INTO "ShipmentParcel" ("shipmentId","position","carrier","carrierName","trackingCode","status","shippedAt","deliveredAt","createdAt","updatedAt")
SELECT s.id,n,s.carrier,s."carrierName",CASE WHEN n=1 THEN s."trackingCode" ELSE '' END,s.status,s."shippedAt",s."deliveredAt",s."createdAt",s."updatedAt"
FROM "Shipment" s CROSS JOIN LATERAL generate_series(1,LEAST(50,GREATEST(1,s.parcels))) n;
