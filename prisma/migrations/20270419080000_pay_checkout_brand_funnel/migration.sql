BEGIN;
ALTER TABLE "PayTerminal"
  ADD COLUMN "checkoutAccent" TEXT NOT NULL DEFAULT '' CHECK ("checkoutAccent" IN ('', 'OCEAN', 'JADE', 'PLUM')),
  ADD COLUMN "checkoutLabel" TEXT NOT NULL DEFAULT '' CHECK (length("checkoutLabel") <= 48),
  ADD COLUMN "checkoutBrandVersion" INTEGER NOT NULL DEFAULT 0 CHECK ("checkoutBrandVersion" >= 0);
CREATE TABLE "PayCheckoutVisit" (
  "paymentId" TEXT PRIMARY KEY REFERENCES "PayPayment"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "openedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
COMMIT;
