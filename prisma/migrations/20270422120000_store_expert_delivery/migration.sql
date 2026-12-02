ALTER TABLE "ProductDelivery" ADD COLUMN "completionKey" TEXT;
ALTER TABLE "ProductDelivery" ADD COLUMN "completionHash" TEXT NOT NULL DEFAULT '';
CREATE UNIQUE INDEX "ProductDelivery_completionKey_key" ON "ProductDelivery"("completionKey");

CREATE TABLE "OrderSecureRequest" (
  "id" SERIAL NOT NULL,
  "orderId" INTEGER NOT NULL,
  "requestedById" INTEGER NOT NULL,
  "requestKey" TEXT NOT NULL,
  "label" TEXT NOT NULL,
  "kind" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'OPEN',
  "encryptedValue" TEXT NOT NULL DEFAULT '',
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "answeredAt" TIMESTAMP(3),
  "consumedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "OrderSecureRequest_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "OrderSecureRequest_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "OrderSecureRequest_requestedById_fkey" FOREIGN KEY ("requestedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "OrderSecureRequest_shape" CHECK (
    "kind" IN ('CODE','TEXT') AND "status" IN ('OPEN','ANSWERED','CONSUMED','CANCELLED') AND
    (("status" = 'ANSWERED' AND "encryptedValue" <> '' AND "answeredAt" IS NOT NULL AND "consumedAt" IS NULL) OR
     ("status" <> 'ANSWERED' AND "encryptedValue" = ''))
  )
);
CREATE UNIQUE INDEX "OrderSecureRequest_requestKey_key" ON "OrderSecureRequest"("requestKey");
CREATE INDEX "OrderSecureRequest_orderId_status_idx" ON "OrderSecureRequest"("orderId", "status");
CREATE INDEX "OrderSecureRequest_status_expiresAt_idx" ON "OrderSecureRequest"("status", "expiresAt");
