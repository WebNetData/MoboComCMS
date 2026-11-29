BEGIN;
ALTER TABLE "PayFinancialPeriod"
  ADD COLUMN "scopeKey" TEXT NOT NULL DEFAULT 'PLATFORM',
  ADD COLUMN "merchantId" TEXT REFERENCES "PayMerchant"("id") ON DELETE RESTRICT ON UPDATE RESTRICT,
  ADD CONSTRAINT "PayFinancialPeriod_scope_check" CHECK (
    ("merchantId" IS NULL AND "scopeKey" = 'PLATFORM')
    OR ("merchantId" IS NOT NULL AND "scopeKey" = 'merchant:' || "merchantId" AND status = 'CLOSED')
  );
CREATE UNIQUE INDEX "PayFinancialPeriod_scopeKey_fromDay_toDay_key" ON "PayFinancialPeriod"("scopeKey", "fromDay", "toDay");
CREATE INDEX "PayFinancialPeriod_merchantId_idx" ON "PayFinancialPeriod"("merchantId");
DROP INDEX "PayFinancialPeriod_fromDay_toDay_key";
CREATE FUNCTION "mobocom_pay_period_scope_immutable"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF ROW(OLD."scopeKey", OLD."merchantId", OLD."fromDay", OLD."toDay") IS DISTINCT FROM
     ROW(NEW."scopeKey", NEW."merchantId", NEW."fromDay", NEW."toDay")
    THEN RAISE EXCEPTION 'financial period scope and dates are immutable' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER "PayFinancialPeriod_scope_immutable" BEFORE UPDATE ON "PayFinancialPeriod"
FOR EACH ROW EXECUTE FUNCTION "mobocom_pay_period_scope_immutable"();
COMMIT;
