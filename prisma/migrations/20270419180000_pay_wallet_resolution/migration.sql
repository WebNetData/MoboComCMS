-- Original purchase, invoice, receipt and unique amount facts are retained.
ALTER TABLE "PayPayment" ADD COLUMN "feePolicyJson" TEXT NOT NULL DEFAULT '', ADD COLUMN "walletOnlyResolved" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "PayBotIntegration" ADD COLUMN "walletProfile" TEXT NOT NULL DEFAULT 'NONE', ADD COLUMN "walletReadyVersion" INTEGER;
ALTER TABLE "PayBotIntegration" ADD CONSTRAINT "PayBotIntegration_wallet_profile" CHECK (
  "walletProfile" IN ('NONE','MIRZA_WALLET_V1','CIRO_WALLET_V1') AND
  ("walletReadyVersion" IS NULL OR ("walletProfile" <> 'NONE' AND "walletReadyVersion" > 0 AND "walletReadyVersion" <= "version")));
ALTER TABLE "PayBotDelivery" ADD COLUMN "deliveryAction" TEXT NOT NULL DEFAULT 'ORDER', ADD COLUMN "walletPayload" TEXT NOT NULL DEFAULT '';
ALTER TABLE "PayBotDelivery" ADD CONSTRAINT "PayBotDelivery_wallet_action" CHECK (
  ("deliveryAction" = 'ORDER' AND "walletPayload" = '') OR
  ("deliveryAction" = 'WALLET_ONLY' AND "statusRecovery" AND length("walletPayload") BETWEEN 10 AND 3000));

CREATE TABLE "PayWalletResolution" (
  "originalPaymentId" TEXT PRIMARY KEY REFERENCES "PayPayment"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "settlementPaymentId" TEXT NOT NULL UNIQUE REFERENCES "PayPayment"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "receiptId" INTEGER NOT NULL UNIQUE REFERENCES "PaymentReceipt"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "integrationId" TEXT NOT NULL REFERENCES "PayBotIntegration"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "deliveryId" TEXT NOT NULL UNIQUE REFERENCES "PayBotDelivery"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "bankAccountId" INTEGER NOT NULL REFERENCES "BankAccount"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "receivedRial" BIGINT NOT NULL, "feeRial" BIGINT NOT NULL, "customerFeeRial" BIGINT NOT NULL,
  "customerCreditRial" BIGINT NOT NULL, "merchantCreditRial" BIGINT NOT NULL, "roundingRial" BIGINT NOT NULL,
  "feePolicyJson" TEXT NOT NULL, "feePolicyOrigin" TEXT NOT NULL,
  "requestHash" TEXT NOT NULL, "trackingCode" TEXT NOT NULL, "note" TEXT NOT NULL,
  "reviewedBy" INTEGER NOT NULL REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "PayWalletResolution_money" CHECK (
    "originalPaymentId" <> "settlementPaymentId" AND "receivedRial" > 0 AND "receivedRial" % 10 = 0
    AND "feeRial" >= 0 AND "customerFeeRial" BETWEEN 0 AND "feeRial"
    AND "merchantCreditRial" > 0 AND "customerCreditRial" > 0 AND "customerCreditRial" % 10 = 0
    AND "receivedRial" = "merchantCreditRial" + "feeRial"
    AND "receivedRial" = "customerCreditRial" + "customerFeeRial"
    AND "roundingRial" BETWEEN 0 AND 9 AND "roundingRial" <= "customerFeeRial"
    AND "feePolicyOrigin" IN ('PAYMENT','CURRENT_REVIEW')
    AND "requestHash" ~ '^[a-f0-9]{64}$' AND length("trackingCode") BETWEEN 6 AND 64
    AND length("note") BETWEEN 10 AND 300)
);

ALTER TABLE "PayPayment" DROP CONSTRAINT "PayPayment_cancelled_unstarted";
ALTER TABLE "PayPayment" ADD CONSTRAINT "PayPayment_cancelled_unstarted" CHECK (
  (NOT "walletOnlyResolved" OR "status"='CANCELLED') AND
  ("status" <> 'CANCELLED' OR "walletOnlyResolved" OR
    ("invoiceId" IS NULL AND "walletTxId" IS NULL AND "gatewayAttemptStatus"='' AND "transferReference"='')));

CREATE FUNCTION pay_wallet_facts_immutable() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_TABLE_NAME='PayWalletResolution' THEN
    RAISE EXCEPTION 'wallet disposition history is immutable' USING ERRCODE='23514';
  ELSIF TG_TABLE_NAME='PayPayment' THEN
    IF NEW."feePolicyJson" IS DISTINCT FROM OLD."feePolicyJson" OR (OLD."walletOnlyResolved" AND NOT NEW."walletOnlyResolved") THEN
      RAISE EXCEPTION 'payment fee policy and wallet disposition are immutable' USING ERRCODE='23514';
    END IF;
  ELSE
    IF ROW(NEW."deliveryAction",NEW."walletPayload") IS DISTINCT FROM ROW(OLD."deliveryAction",OLD."walletPayload") THEN
      RAISE EXCEPTION 'wallet delivery intent is immutable' USING ERRCODE='23514';
    END IF;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER "PayWalletResolution_immutable" BEFORE UPDATE OR DELETE ON "PayWalletResolution" FOR EACH ROW EXECUTE FUNCTION pay_wallet_facts_immutable();
CREATE TRIGGER "PayPayment_fee_policy_immutable" BEFORE UPDATE ON "PayPayment" FOR EACH ROW EXECUTE FUNCTION pay_wallet_facts_immutable();
CREATE TRIGGER "PayBotDelivery_wallet_immutable" BEFORE UPDATE ON "PayBotDelivery" FOR EACH ROW EXECUTE FUNCTION pay_wallet_facts_immutable();

CREATE FUNCTION pay_wallet_resolution_proof() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE x "PayWalletResolution"; p "PayPayment"; c "PayPayment"; r "PaymentReceipt"; d "PayBotDelivery"; j jsonb; policy jsonb;
  contract_fee numeric; customer_fee numeric; cap numeric; dust numeric;
BEGIN
  IF TG_TABLE_NAME='PayWalletResolution' THEN
    SELECT * INTO x FROM "PayWalletResolution" WHERE "originalPaymentId"=NEW."originalPaymentId";
  ELSIF TG_TABLE_NAME='PayPayment' THEN
    SELECT * INTO x FROM "PayWalletResolution" WHERE "originalPaymentId"=NEW."id" OR "settlementPaymentId"=NEW."id";
    IF NOT FOUND THEN
      IF NEW."walletOnlyResolved" THEN RAISE EXCEPTION 'wallet cancellation needs its immutable resolution' USING ERRCODE='23514'; END IF;
      RETURN NULL;
    END IF;
  ELSIF TG_TABLE_NAME='PaymentReceipt' THEN
    SELECT * INTO x FROM "PayWalletResolution" WHERE "receiptId"=NEW."id";
    IF NOT FOUND THEN RETURN NULL; END IF;
  ELSE
    SELECT * INTO x FROM "PayWalletResolution" WHERE "deliveryId"=NEW."id" OR "originalPaymentId"=NEW."paymentId";
    IF NOT FOUND THEN
      IF NEW."deliveryAction"='WALLET_ONLY' THEN RAISE EXCEPTION 'wallet delivery needs its financial resolution' USING ERRCODE='23514'; END IF;
      RETURN NULL;
    END IF;
  END IF;
  SELECT * INTO STRICT p FROM "PayPayment" WHERE "id"=x."originalPaymentId";
  SELECT * INTO STRICT c FROM "PayPayment" WHERE "id"=x."settlementPaymentId";
  SELECT * INTO STRICT r FROM "PaymentReceipt" WHERE "id"=x."receiptId";
  SELECT * INTO STRICT d FROM "PayBotDelivery" WHERE "id"=x."deliveryId";
  j := d."walletPayload"::jsonb;
  IF jsonb_typeof(j) IS DISTINCT FROM 'object' OR NOT (j ?& ARRAY['version','actions','delivery_id','order_id','user_id','requested_amount_rial','received_amount_rial','credit_amount_rial','currency'])
    OR (SELECT count(*) FROM jsonb_object_keys(j)) <> 9 THEN RAISE EXCEPTION 'wallet payload is incomplete' USING ERRCODE='23514'; END IF;
  policy := x."feePolicyJson"::jsonb;
  IF jsonb_typeof(policy) IS DISTINCT FROM 'object' OR NOT (policy ?& ARRAY['feeBearer','feeBps','flatFeeRial','feeCapRial','customerFeeShareBps'])
    OR NOT COALESCE(policy->>'feeBps' ~ '^[0-9]{1,4}$' AND (policy->>'feeBps')::numeric BETWEEN 0 AND 3000
      AND policy->>'customerFeeShareBps' ~ '^[0-9]{1,5}$' AND (policy->>'customerFeeShareBps')::numeric BETWEEN 0 AND 10000
      AND policy->>'flatFeeRial' ~ '^[0-9]{1,19}$' AND policy->>'feeCapRial' ~ '^[0-9]{1,19}$', false)
    THEN RAISE EXCEPTION 'wallet fee policy is invalid' USING ERRCODE='23514'; END IF;
  contract_fee := ceil(x."receivedRial"::numeric * (policy->>'feeBps')::numeric / 10000) + (policy->>'flatFeeRial')::numeric;
  cap := (policy->>'feeCapRial')::numeric;
  IF cap > 0 AND contract_fee > cap THEN contract_fee := cap; END IF;
  customer_fee := floor(contract_fee * (policy->>'customerFeeShareBps')::numeric / 10000);
  dust := mod(x."receivedRial"::numeric - customer_fee, 10);
  IF x."feeRial" <> contract_fee + dust OR x."customerFeeRial" <> customer_fee + dust OR x."roundingRial" <> dust
    THEN RAISE EXCEPTION 'wallet fees do not match the recorded policy' USING ERRCODE='23514'; END IF;
  IF p."status"<>'CANCELLED' OR NOT p."walletOnlyResolved" OR p."walletTxId" IS NOT NULL OR p."creditCurrency"<>'IRR'
    OR p."payerVerifiedAt" IS NULL OR x."receivedRial">=p."amountMinor"
    OR r."invoiceId" IS DISTINCT FROM p."invoiceId" OR r."status"<>'APPROVED' OR r."reviewedBy" IS DISTINCT FROM x."reviewedBy"
    OR r."trackingCode"<>x."trackingCode" OR r."bankAccountId" IS DISTINCT FROM x."bankAccountId"
    OR NOT EXISTS(SELECT 1 FROM "Invoice" i WHERE i.id=p."invoiceId" AND i.status='VOID' AND i.kind='PAY_COLLECTION')
    OR c."status"<>'PAID' OR c."replacesPaymentId" IS DISTINCT FROM p.id OR c."merchantId"<>p."merchantId" OR c."terminalId"<>p."terminalId"
    OR c."payerVerifiedAt" IS NULL OR c."creditCurrency"<>'IRR' OR c."amountMinor"<>x."customerCreditRial"
    OR c."totalMinor"<>x."receivedRial" OR c."netMinor"<>x."merchantCreditRial" OR c."feeMinor"<>x."feeRial" OR c."creditMinor"<>x."merchantCreditRial"
    OR c."gatewayAttemptProvider"<>'MANUAL' OR c."feePolicyJson"<>x."feePolicyJson"
    OR (p."feePolicyJson"<>'' AND p."feePolicyJson"<>x."feePolicyJson")
    OR NOT EXISTS(SELECT 1 FROM "Invoice" i JOIN "Payment" q ON q."invoiceId"=i.id WHERE i.id=c."invoiceId" AND i.kind='PAY_COLLECTION'
      AND i.status='PAID' AND i."totalMinor"=x."receivedRial" AND i."paidAmountMinor"=x."receivedRial"
      AND q.provider='MANUAL' AND q.status='CONFIRMED' AND q."amountMinor"=x."receivedRial" AND q."providerTxnId"=x."trackingCode")
    OR EXISTS(SELECT 1 FROM "PayBaleCollection" q WHERE q."invoiceId"=p."invoiceId" AND (q.status='PAID' OR q."activeInvoiceId" IS NOT NULL))
    OR NOT EXISTS(SELECT 1 FROM "PayBotDelivery" b WHERE b."paymentId"=p.id AND b."integrationId"=x."integrationId" AND b."orderType" IN ('purchase','renewal') AND b.status='BLOCKED'
      AND b."customerRefHash"=encode(sha256(convert_to('{"userId":"' || (j->>'user_id') || '","type":"' || b."orderType" || '"}', 'UTF8')), 'hex'))
    OR d."paymentId"<>c.id OR d."integrationId"<>x."integrationId" OR d."deliveryAction"<>'WALLET_ONLY' OR d."orderType"<>'balance_increase'
    OR j->>'version' IS DISTINCT FROM '1' OR j->>'actions' IS DISTINCT FROM 'wallet_credit_v1' OR j->>'currency' IS DISTINCT FROM 'IRR'
    OR j->>'order_id' IS DISTINCT FROM p."externalId" OR j->>'delivery_id' IS DISTINCT FROM d.id OR j->>'received_amount_rial' IS DISTINCT FROM x."receivedRial"::text
    OR j->>'requested_amount_rial' IS DISTINCT FROM p."amountMinor"::text OR j->>'credit_amount_rial' IS DISTINCT FROM x."customerCreditRial"::text
    OR NOT COALESCE(j->>'user_id' ~ '^[1-9][0-9]{0,15}$', false)
    OR EXISTS(SELECT 1 FROM "PayWebhookDelivery" h WHERE h."paymentId"=c.id)
  THEN RAISE EXCEPTION 'wallet-only resolution proof is incomplete' USING ERRCODE='23514'; END IF;
  RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER "PayWalletResolution_proof" AFTER INSERT ON "PayWalletResolution" DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION pay_wallet_resolution_proof();
CREATE CONSTRAINT TRIGGER "PayPayment_wallet_resolution_proof" AFTER INSERT OR UPDATE ON "PayPayment" DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION pay_wallet_resolution_proof();
CREATE CONSTRAINT TRIGGER "PayBotDelivery_wallet_resolution_proof" AFTER INSERT OR UPDATE ON "PayBotDelivery" DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION pay_wallet_resolution_proof();
CREATE CONSTRAINT TRIGGER "PaymentReceipt_wallet_resolution_proof" AFTER UPDATE ON "PaymentReceipt" DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION pay_wallet_resolution_proof();

CREATE FUNCTION pay_wallet_no_purchase_webhook() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS(SELECT 1 FROM "PayWalletResolution" x WHERE x."settlementPaymentId"=NEW."paymentId") THEN
    RAISE EXCEPTION 'wallet-only settlement cannot emit purchase success' USING ERRCODE='23514';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER "PayWebhookDelivery_wallet_guard" BEFORE INSERT OR UPDATE ON "PayWebhookDelivery" FOR EACH ROW EXECUTE FUNCTION pay_wallet_no_purchase_webhook();

CREATE FUNCTION pay_wallet_no_unproved_refund() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS(SELECT 1 FROM "PayWalletResolution" x WHERE x."settlementPaymentId"=NEW."paymentId") THEN
    RAISE EXCEPTION 'external wallet credit needs a separate proved reversal' USING ERRCODE='23514';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER "PayRefundRequest_wallet_guard" BEFORE INSERT OR UPDATE ON "PayRefundRequest" FOR EACH ROW EXECUTE FUNCTION pay_wallet_no_unproved_refund();
