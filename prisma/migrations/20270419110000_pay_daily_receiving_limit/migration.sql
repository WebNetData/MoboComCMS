BEGIN;
ALTER TABLE "PayMerchant" ADD COLUMN "dailyReceivingLimitMinor" BIGINT;
ALTER TABLE "PayMerchant" ADD CONSTRAINT "PayMerchant_dailyReceivingLimit_positive"
  CHECK ("dailyReceivingLimitMinor" > 0);
CREATE INDEX "PayPayment_daily_receiving_paid_idx" ON "PayPayment" ("merchantId", "paidAt") WHERE status = 'PAID';
CREATE INDEX "PayPayment_daily_receiving_open_idx" ON "PayPayment" ("merchantId", "expiresAt") WHERE status IN ('PENDING', 'EXPIRED');
COMMIT;
