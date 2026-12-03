CREATE TABLE "StoreExpressSlot" (
  "orderId" INTEGER PRIMARY KEY REFERENCES "Order"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "expertId" INTEGER NOT NULL REFERENCES "StoreExpertProfile"("userId") ON DELETE RESTRICT ON UPDATE CASCADE,
  "terms" TEXT NOT NULL,
  "surchargeMinor" BIGINT NOT NULL,
  "currency" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "holdUntil" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "StoreExpressSlot_positive_surcharge" CHECK ("surchargeMinor" > 0),
  CONSTRAINT "StoreExpressSlot_valid_hold" CHECK ("holdUntil" > "createdAt" AND "holdUntil" <= "createdAt" + INTERVAL '20 minutes')
);
CREATE INDEX "StoreExpressSlot_expertId_holdUntil_idx" ON "StoreExpressSlot"("expertId", "holdUntil");
