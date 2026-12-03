ALTER TABLE "ProductFile"
  ADD COLUMN "integrityStatus" TEXT NOT NULL DEFAULT 'UNCHECKED',
  ADD COLUMN "integrityCheckedAt" TIMESTAMP(3),
  ADD COLUMN "integrityDueAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  ADD CONSTRAINT "ProductFile_integrityStatus_check"
    CHECK ("integrityStatus" IN ('UNCHECKED', 'OK', 'MISSING', 'CHANGED', 'UNREADABLE'));
CREATE INDEX "ProductFile_integrityDueAt_id_idx" ON "ProductFile" ("integrityDueAt", "id");

ALTER TABLE "OrderDeliveryFile"
  ADD COLUMN "integrityStatus" TEXT NOT NULL DEFAULT 'UNCHECKED',
  ADD COLUMN "integrityCheckedAt" TIMESTAMP(3),
  ADD COLUMN "integrityDueAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  ADD CONSTRAINT "OrderDeliveryFile_integrityStatus_check"
    CHECK ("integrityStatus" IN ('UNCHECKED', 'OK', 'MISSING', 'CHANGED', 'UNREADABLE'));
CREATE INDEX "OrderDeliveryFile_integrityDueAt_id_idx" ON "OrderDeliveryFile" ("integrityDueAt", "id");
