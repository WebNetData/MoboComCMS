CREATE TABLE "PayRefundRequest" (
  "id" TEXT PRIMARY KEY,
  "paymentId" TEXT NOT NULL UNIQUE REFERENCES "PayPayment"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "status" TEXT NOT NULL DEFAULT 'REQUESTED',
  "reason" TEXT NOT NULL CHECK (length(btrim("reason")) BETWEEN 8 AND 400),
  "decisionNote" TEXT NOT NULL DEFAULT '' CHECK (length("decisionNote") <= 400),
  "reviewerId" INTEGER,
  "version" INTEGER NOT NULL DEFAULT 0 CHECK ("version" >= 0),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "PayRefundRequest_state_check" CHECK (
    ("status" = 'REQUESTED' AND "reviewerId" IS NULL AND "decisionNote" = '' AND "version" = 0)
    OR ("status" = 'REVIEWING' AND "reviewerId" > 0 AND "reviewerId" IS NOT NULL AND "decisionNote" = '' AND "version" = 1)
    OR ("status" IN ('READY', 'DECLINED') AND "reviewerId" > 0 AND "reviewerId" IS NOT NULL AND length(btrim("decisionNote")) >= 8 AND "version" = 2)
  )
);
CREATE INDEX "PayRefundRequest_status_createdAt_id_idx" ON "PayRefundRequest"("status", "createdAt", "id");
