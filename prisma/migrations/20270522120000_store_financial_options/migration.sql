ALTER TABLE "Product" ADD COLUMN "storeDepositBps" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "Product" ADD CONSTRAINT "Product_storeDepositBps_range"
  CHECK ("storeDepositBps" = 0 OR "storeDepositBps" BETWEEN 100 AND 9900);

CREATE TABLE "StoreOrderDeposit" (
  "orderId" INTEGER PRIMARY KEY REFERENCES "Order"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "invoiceId" INTEGER NOT NULL UNIQUE REFERENCES "Invoice"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "depositMinor" BIGINT NOT NULL,
  "totalMinor" BIGINT NOT NULL,
  "currency" TEXT NOT NULL,
  "bps" INTEGER NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "StoreOrderDeposit_exact_nonzero" CHECK (
    "bps" BETWEEN 100 AND 9900 AND "depositMinor" > 0 AND "depositMinor" < "totalMinor"
  )
);

ALTER TABLE "StoreExpressSlot"
  ADD COLUMN "deadlineAt" TIMESTAMP(3),
  ADD COLUMN "resolvedAt" TIMESTAMP(3),
  ADD COLUMN "compensatedAt" TIMESTAMP(3);
ALTER TABLE "StoreExpressSlot" ADD CONSTRAINT "StoreExpressSlot_deadline_resolution"
  CHECK (("deadlineAt" IS NULL OR "deadlineAt" > "createdAt") AND
    ("resolvedAt" IS NULL OR "deadlineAt" IS NOT NULL) AND
    ("compensatedAt" IS NULL OR ("resolvedAt" = "compensatedAt" AND "compensatedAt" >= "deadlineAt")));
CREATE INDEX "StoreExpressSlot_resolvedAt_deadlineAt_idx" ON "StoreExpressSlot"("resolvedAt", "deadlineAt");

CREATE TABLE "StoreOrderAlternative" (
  "id" SERIAL PRIMARY KEY,
  "requestKey" TEXT NOT NULL UNIQUE,
  "orderId" INTEGER NOT NULL REFERENCES "Order"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "lineId" INTEGER NOT NULL,
  "createdById" INTEGER NOT NULL REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "status" TEXT NOT NULL DEFAULT 'OFFERED',
  "version" INTEGER NOT NULL DEFAULT 1,
  "title" TEXT NOT NULL,
  "description" TEXT NOT NULL,
  "totalMinor" BIGINT NOT NULL,
  "amountDeltaMinor" BIGINT NOT NULL,
  "currency" TEXT NOT NULL,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "decidedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "chargeId" INTEGER UNIQUE REFERENCES "OrderServiceCharge"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "StoreOrderAlternative_line_fkey" FOREIGN KEY ("lineId", "orderId")
    REFERENCES "OrderLine"("id", "orderId") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "StoreOrderAlternative_valid_snapshot" CHECK (
    "totalMinor" > 0 AND "version" > 0 AND "expiresAt" > "createdAt" AND
    "status" IN ('OFFERED', 'ACCEPTED', 'REJECTED', 'CANCELLED')
  )
);
CREATE INDEX "StoreOrderAlternative_orderId_status_idx" ON "StoreOrderAlternative"("orderId", "status");
CREATE UNIQUE INDEX "StoreOrderAlternative_one_acceptance_idx" ON "StoreOrderAlternative"("orderId") WHERE "status" = 'ACCEPTED';

CREATE FUNCTION store_alternative_preserve_terms() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF ROW(NEW."requestKey", NEW."orderId", NEW."lineId", NEW."createdById", NEW."title",
         NEW."description", NEW."totalMinor", NEW."amountDeltaMinor", NEW."currency", NEW."expiresAt", NEW."createdAt")
     IS DISTINCT FROM
     ROW(OLD."requestKey", OLD."orderId", OLD."lineId", OLD."createdById", OLD."title",
         OLD."description", OLD."totalMinor", OLD."amountDeltaMinor", OLD."currency", OLD."expiresAt", OLD."createdAt") THEN
    RAISE EXCEPTION 'Store alternative terms are immutable';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER "StoreOrderAlternative_preserve_terms"
  BEFORE UPDATE ON "StoreOrderAlternative" FOR EACH ROW EXECUTE FUNCTION store_alternative_preserve_terms();
