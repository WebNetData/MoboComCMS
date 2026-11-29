ALTER TABLE "PaymentReceipt" ADD COLUMN "imageDigest" TEXT NOT NULL DEFAULT '';
CREATE INDEX "PaymentReceipt_imageDigest_idx" ON "PaymentReceipt"("imageDigest");
CREATE INDEX "PaymentReceipt_trackingCode_idx" ON "PaymentReceipt"("trackingCode");

ALTER TABLE "PayPayment" ADD COLUMN "receiptVerificationCode" TEXT;
CREATE UNIQUE INDEX "PayPayment_receiptVerificationCode_key" ON "PayPayment"("receiptVerificationCode");
