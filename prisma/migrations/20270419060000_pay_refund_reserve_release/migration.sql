BEGIN;
ALTER TABLE "PayRefundRequest"
  ADD COLUMN "releaseWalletTxId" INTEGER REFERENCES "WalletTx"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD COLUMN "releasedAt" TIMESTAMP(3),
  ADD COLUMN "releaseNote" TEXT NOT NULL DEFAULT '';
CREATE UNIQUE INDEX "PayRefundRequest_releaseWalletTxId_key" ON "PayRefundRequest"("releaseWalletTxId");
ALTER TABLE "PayRefundRequest" ADD CONSTRAINT "PayRefundRequest_release_note_check" CHECK (
  ("status" = 'RELEASED' AND length(btrim("releaseNote")) BETWEEN 8 AND 400)
  OR ("status" <> 'RELEASED' AND "releaseNote" = '')
);
ALTER TABLE "PayRefundRequest" DROP CONSTRAINT "PayRefundRequest_state_check";
ALTER TABLE "PayRefundRequest" ADD CONSTRAINT "PayRefundRequest_state_check" CHECK (
  (
    (("status" = 'REQUESTED' AND "reviewerId" IS NULL AND "decisionNote" = '' AND "version" = 0)
    OR ("status" = 'REVIEWING' AND "reviewerId" IS NOT NULL AND "reviewerId" > 0 AND "decisionNote" = '' AND "version" = 1)
    OR ("status" IN ('READY', 'DECLINED') AND "reviewerId" IS NOT NULL AND "reviewerId" > 0 AND length(btrim("decisionNote")) >= 8 AND "version" = 2))
    AND "reserveWalletTxId" IS NULL AND "amountMinor" IS NULL AND "transferReference" IS NULL AND "completedAt" IS NULL
    AND "releaseWalletTxId" IS NULL AND "releasedAt" IS NULL
  ) OR (
    "reviewerId" IS NOT NULL AND "reviewerId" > 0 AND length(btrim("decisionNote")) >= 8
    AND "reserveWalletTxId" IS NOT NULL AND "amountMinor" IS NOT NULL AND "amountMinor" > 0
    AND (
      ("status" = 'FUNDED' AND "version" = 3 AND "transferReference" IS NULL AND "completedAt" IS NULL
       AND "releaseWalletTxId" IS NULL AND "releasedAt" IS NULL)
      OR ("status" = 'COMPLETED' AND "version" = 4 AND "transferReference" IS NOT NULL
       AND "transferReference" ~ '^[A-Z0-9_-]{6,100}$' AND "completedAt" IS NOT NULL
       AND "releaseWalletTxId" IS NULL AND "releasedAt" IS NULL)
      OR ("status" = 'RELEASED' AND "version" = 4 AND "transferReference" IS NULL AND "completedAt" IS NULL
       AND "releaseWalletTxId" IS NOT NULL AND "releasedAt" IS NOT NULL)
    )
  )
);
CREATE FUNCTION "mobocom_pay_refund_release_guard"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF OLD."status" = 'RELEASED' THEN
      RAISE EXCEPTION 'released refund is immutable' USING ERRCODE = '23514';
    END IF;
  END IF;
  IF NEW."status" <> 'RELEASED' THEN RETURN NEW; END IF;
  IF TG_OP <> 'UPDATE' THEN
    RAISE EXCEPTION 'refund release requires a funded request' USING ERRCODE = '23514';
  END IF;
  IF OLD."status" <> 'FUNDED' OR NEW."reviewerId" IS DISTINCT FROM OLD."reviewerId" OR NOT EXISTS (
    SELECT 1 FROM "WalletTx" debit JOIN "WalletTx" release ON release.id=NEW."releaseWalletTxId"
    WHERE debit.id=NEW."reserveWalletTxId" AND debit."userId"=release."userId"
      AND release.currency='IRR' AND release.status='DONE' AND release.type='PAY_RELEASE'
      AND release."idempotencyKey"='pay-refund-release:' || NEW.id
      AND release."amountMinor"=NEW."amountMinor" AND release."withdrawableDeltaMinor"=NEW."amountMinor"
  ) THEN RAISE EXCEPTION 'refund release proof is incomplete' USING ERRCODE = '23514'; END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER "PayRefundRequest_release_guard" BEFORE INSERT OR UPDATE ON "PayRefundRequest"
FOR EACH ROW EXECUTE FUNCTION "mobocom_pay_refund_release_guard"();
COMMIT;
