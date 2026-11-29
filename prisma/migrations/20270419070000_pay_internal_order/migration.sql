BEGIN;
CREATE TABLE "PayInternalOrder" (
  "paymentId" TEXT PRIMARY KEY REFERENCES "PayPayment"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "reference" TEXT NOT NULL DEFAULT '' CHECK (length("reference") <= 80),
  "note" TEXT NOT NULL DEFAULT '' CHECK (length("note") <= 1000),
  "version" INTEGER NOT NULL DEFAULT 1 CHECK ("version" >= 1),
  "updatedAt" TIMESTAMP(3) NOT NULL
);
CREATE INDEX "PayInternalOrder_reference_idx" ON "PayInternalOrder"("reference");
COMMIT;
