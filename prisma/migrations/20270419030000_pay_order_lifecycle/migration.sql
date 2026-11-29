ALTER TABLE "PayPayment" DROP CONSTRAINT "PayPayment_status_check";
ALTER TABLE "PayPayment" ADD CONSTRAINT "PayPayment_status_check" CHECK ("status" IN ('PENDING','PAID','EXPIRED','CANCELLED'));
ALTER TABLE "PayPayment" ADD COLUMN "replacesPaymentId" TEXT;
ALTER TABLE "PayPayment" ADD CONSTRAINT "PayPayment_replacesPaymentId_fkey" FOREIGN KEY ("replacesPaymentId") REFERENCES "PayPayment"("id") ON DELETE SET NULL ON UPDATE CASCADE;
CREATE UNIQUE INDEX "PayPayment_replacesPaymentId_key" ON "PayPayment"("replacesPaymentId");
ALTER TABLE "PayPayment" ADD CONSTRAINT "PayPayment_cancelled_unstarted" CHECK ("status" <> 'CANCELLED' OR ("invoiceId" IS NULL AND "walletTxId" IS NULL AND "gatewayAttemptStatus" = '' AND "transferReference" = ''));
