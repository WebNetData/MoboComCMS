BEGIN;
ALTER TABLE "PayRefundRequest"
  ADD COLUMN "reserveWalletTxId" INTEGER REFERENCES "WalletTx"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD COLUMN "amountMinor" BIGINT,
  ADD COLUMN "transferReference" TEXT,
  ADD COLUMN "completedAt" TIMESTAMP(3);
CREATE UNIQUE INDEX "PayRefundRequest_reserveWalletTxId_key" ON "PayRefundRequest"("reserveWalletTxId");
CREATE UNIQUE INDEX "PayRefundRequest_transferReference_key" ON "PayRefundRequest"("transferReference");
ALTER TABLE "PayRefundRequest" DROP CONSTRAINT "PayRefundRequest_state_check";
ALTER TABLE "PayRefundRequest" ADD CONSTRAINT "PayRefundRequest_state_check" CHECK (
  (
    (("status" = 'REQUESTED' AND "reviewerId" IS NULL AND "decisionNote" = '' AND "version" = 0)
    OR ("status" = 'REVIEWING' AND "reviewerId" IS NOT NULL AND "reviewerId" > 0 AND "decisionNote" = '' AND "version" = 1)
    OR ("status" IN ('READY', 'DECLINED') AND "reviewerId" IS NOT NULL AND "reviewerId" > 0 AND length(btrim("decisionNote")) >= 8 AND "version" = 2))
    AND "reserveWalletTxId" IS NULL AND "amountMinor" IS NULL AND "transferReference" IS NULL AND "completedAt" IS NULL
  ) OR (
    "reviewerId" IS NOT NULL AND "reviewerId" > 0 AND length(btrim("decisionNote")) >= 8
    AND "reserveWalletTxId" IS NOT NULL AND "amountMinor" IS NOT NULL AND "amountMinor" > 0
    AND (("status" = 'FUNDED' AND "version" = 3 AND "transferReference" IS NULL AND "completedAt" IS NULL)
      OR ("status" = 'COMPLETED' AND "version" = 4 AND "transferReference" IS NOT NULL
          AND "transferReference" ~ '^[A-Z0-9_-]{6,100}$' AND "completedAt" IS NOT NULL))
  )
);
CREATE FUNCTION "mobocom_pay_refund_funding_guard"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF (TG_OP = 'INSERT' AND NEW."reserveWalletTxId" IS NOT NULL) THEN
    RAISE EXCEPTION 'refund execution requires an approved request' USING ERRCODE = '23514';
  END IF;
  IF TG_OP = 'UPDATE' THEN
    IF OLD."paymentId" <> NEW."paymentId" OR
       (OLD."reserveWalletTxId" IS NOT NULL AND ROW(OLD."reserveWalletTxId", OLD."amountMinor") IS DISTINCT FROM ROW(NEW."reserveWalletTxId", NEW."amountMinor")) OR
       (OLD."status" = 'COMPLETED' AND OLD IS DISTINCT FROM NEW)
      THEN RAISE EXCEPTION 'refund execution facts are immutable' USING ERRCODE = '23514';
    END IF;
    IF (NEW."status" = 'FUNDED' AND OLD."status" <> 'READY') OR
       (NEW."status" = 'COMPLETED' AND (OLD."status" <> 'FUNDED' OR OLD."reviewerId" IS DISTINCT FROM NEW."reviewerId"))
      THEN RAISE EXCEPTION 'refund execution transition is invalid' USING ERRCODE = '23514';
    END IF;
  END IF;
  IF NEW."reserveWalletTxId" IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM "PayPayment" p JOIN "PayMerchant" m ON m.id=p."merchantId"
    JOIN "WalletTx" w ON w.id=NEW."reserveWalletTxId"
    WHERE p.id=NEW."paymentId" AND p.status='PAID' AND p."creditCurrency"='IRR'
      AND p."totalMinor"=NEW."amountMinor" AND m."userId"=w."userId"
      AND w.currency='IRR' AND w.status='DONE' AND w.type='PAY_RESERVE'
      AND w."idempotencyKey"='pay-refund-reserve:' || NEW.id
      AND w."amountMinor"=-NEW."amountMinor" AND w."withdrawableDeltaMinor"=-NEW."amountMinor"
  ) THEN RAISE EXCEPTION 'refund funding proof is incomplete' USING ERRCODE = '23514'; END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER "PayRefundRequest_funding_guard" BEFORE INSERT OR UPDATE ON "PayRefundRequest"
FOR EACH ROW EXECUTE FUNCTION "mobocom_pay_refund_funding_guard"();
COMMIT;
