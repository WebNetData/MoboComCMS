ALTER TABLE "Ticket" ADD COLUMN "payPaymentId" TEXT;
ALTER TABLE "Ticket" ADD COLUMN "appealedPayReceiptId" INTEGER;
ALTER TABLE "Ticket" ADD CONSTRAINT "Ticket_payPaymentId_fkey" FOREIGN KEY ("payPaymentId") REFERENCES "PayPayment"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "Ticket" ADD CONSTRAINT "Ticket_appealedPayReceiptId_fkey" FOREIGN KEY ("appealedPayReceiptId") REFERENCES "PaymentReceipt"("id") ON DELETE SET NULL ON UPDATE CASCADE;
CREATE INDEX "Ticket_payPaymentId_idx" ON "Ticket"("payPaymentId");
