ALTER TABLE "ShipmentEvent"
  ADD COLUMN "requestKey" TEXT,
  ADD COLUMN "retryDay" TEXT,
  ADD CONSTRAINT "ShipmentEvent_redelivery_check" CHECK (
    ("retryDay" IS NULL AND "status" <> 'REDELIVERY_SCHEDULED')
    OR ("retryDay" IS NOT NULL AND "retryDay" ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' AND "status" = 'REDELIVERY_SCHEDULED')
  );
CREATE UNIQUE INDEX "ShipmentEvent_requestKey_key" ON "ShipmentEvent" ("requestKey");
