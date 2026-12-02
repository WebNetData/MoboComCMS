-- Reported actual deposit is evidence. Canonical invoice/receipt and quote money stay intact.
ALTER TABLE "PaymentReceipt" ADD COLUMN "reportedAmountMinor" BIGINT;
ALTER TABLE "PaymentReceipt" ADD CONSTRAINT "PaymentReceipt_reported_amount_check"
  CHECK ("reportedAmountMinor" IS NULL OR (currency='IRR' AND "reportedAmountMinor">0 AND "reportedAmountMinor"%10=0));

CREATE FUNCTION pay_reported_receipt_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP='UPDATE' AND NEW."reportedAmountMinor" IS DISTINCT FROM OLD."reportedAmountMinor" THEN
    RAISE EXCEPTION 'reported receipt evidence is immutable' USING ERRCODE='23514';
  END IF;
  IF NEW."reportedAmountMinor" IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM "Invoice" i JOIN "PayPayment" p ON p."invoiceId"=i.id JOIN "PayTerminal" t ON t.id=p."terminalId"
    WHERE i.id=NEW."invoiceId" AND i.kind='PAY_COLLECTION' AND i.currency='IRR' AND p."creditCurrency"='IRR' AND t."channelType"='BOT'
  ) THEN RAISE EXCEPTION 'reported actual amount is scoped to Rial bot collections' USING ERRCODE='23514'; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER "PaymentReceipt_reported_guard" BEFORE INSERT OR UPDATE ON "PaymentReceipt" FOR EACH ROW EXECUTE FUNCTION pay_reported_receipt_guard();

ALTER TABLE "PayBaleCollection" DROP CONSTRAINT "PayBaleCollection_money_check";
ALTER TABLE "PayBaleCollection" ADD CONSTRAINT "PayBaleCollection_money_check" CHECK (
  "dueMinor">0 AND "principalRial">0 AND "adjustmentRial" BETWEEN 10 AND 99990 AND "collectedRial"%10=0
  AND "collectedRial"::numeric="principalRial"::numeric+"adjustmentRial"::numeric
  AND ((currency='IRR' AND "principalRial"="dueMinor") OR (currency IN ('IRT','TMN') AND "principalRial"::numeric="dueMinor"::numeric*10))
  AND (("receiptId" IS NULL AND "receiptAmountRial" IS NULL) OR
    ("receiptId" IS NOT NULL AND "receiptAmountRial" IS NOT NULL AND "receiptAmountRial">0)));

CREATE FUNCTION pay_collection_reported_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW."receiptAmountRial" IS NOT NULL AND NEW."receiptAmountRial" NOT IN (NEW."principalRial",NEW."collectedRial") AND NOT (
    NEW.currency='IRR' AND NEW."receiptAmountRial"%10=0 AND EXISTS(
      SELECT 1 FROM "Invoice" i JOIN "PayPayment" p ON p."invoiceId"=i.id JOIN "PayTerminal" t ON t.id=p."terminalId"
      JOIN "PaymentReceipt" r ON r.id=NEW."receiptId"
      WHERE i.id=NEW."invoiceId" AND i.kind='PAY_COLLECTION' AND p."creditCurrency"='IRR' AND t."channelType"='BOT'
        AND r."reportedAmountMinor"=NEW."receiptAmountRial" AND r."invoiceId"=i.id)
  ) THEN RAISE EXCEPTION 'different reported amount needs a scoped bot receipt' USING ERRCODE='23514'; END IF;
  IF NEW.status='PAID' AND (TG_OP='INSERT' OR OLD.status<>'PAID') AND NEW."settlementMethod"<>'MANUAL'
    AND NEW."receiptAmountRial" IS NOT NULL AND NEW."receiptAmountRial"<>NEW."collectedRial"
    AND EXISTS(SELECT 1 FROM "PaymentReceipt" r WHERE r.id=NEW."receiptId" AND r."reportedAmountMinor" IS NOT NULL) THEN
    RAISE EXCEPTION 'reported difference requires manual financial review' USING ERRCODE='23514';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER "PayBaleCollection_reported_guard" BEFORE INSERT OR UPDATE ON "PayBaleCollection" FOR EACH ROW EXECUTE FUNCTION pay_collection_reported_guard();

-- Generic invoice approval must not bypass the Pay discrepancy decision either.
CREATE FUNCTION pay_reported_payment_proof() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.status='PAID' AND EXISTS (
    SELECT 1 FROM "PaymentReceipt" r LEFT JOIN "PayBaleCollection" q ON q."receiptId"=r.id
    WHERE r."invoiceId"=NEW."invoiceId" AND r.status IN ('PENDING','APPROVED') AND r."reportedAmountMinor" IS NOT NULL
      AND r."reportedAmountMinor"<>COALESCE(q."collectedRial",NEW."totalMinor")
  ) AND NOT EXISTS (
    SELECT 1 FROM "PayWalletResolution" x WHERE x."originalPaymentId"=NEW.id AND x."resolutionMode"='SERVICE_SURPLUS'
  ) THEN RAISE EXCEPTION 'reported discrepancy needs its explicit financial disposition' USING ERRCODE='23514'; END IF;
  RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER "PayPayment_reported_proof" AFTER INSERT OR UPDATE ON "PayPayment"
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION pay_reported_payment_proof();

-- A fee/unique-amount shortfall also resolves to wallet only under protocol V2.
ALTER TABLE "PayWalletResolution" DROP CONSTRAINT "PayWalletResolution_money";
ALTER TABLE "PayWalletResolution" ADD CONSTRAINT "PayWalletResolution_money" CHECK (
  "originalPaymentId"<>"settlementPaymentId" AND "receivedRial">0 AND "receivedRial"%10=0
  AND "feeRial">=0 AND "customerFeeRial" BETWEEN 0 AND "feeRial" AND "merchantCreditRial">0
  AND "customerCreditRial">0 AND "customerCreditRial"%10=0 AND "receivedRial"="merchantCreditRial"+"feeRial"
  AND "receivedRial"="customerCreditRial"+"customerFeeRial"+"serviceAmountRial"
  AND "serviceAmountRial">=0 AND "collectionAdjustmentRial">=0
  AND "resolutionMode" IN ('UNDERPAID_WALLET','SHORTFALL_WALLET','OVERPAID_WALLET','SERVICE_SURPLUS')
  AND ("resolutionMode"='SERVICE_SURPLUS' OR "serviceAmountRial"=0)
  AND "roundingRial" BETWEEN 0 AND 9 AND "roundingRial"<="customerFeeRial"
  AND "feePolicyOrigin" IN ('PAYMENT','CURRENT_REVIEW') AND "requestHash"~'^[a-f0-9]{64}$'
  AND length("trackingCode") BETWEEN 6 AND 64 AND length("note") BETWEEN 10 AND 300);
CREATE OR REPLACE FUNCTION pay_wallet_resolution_proof() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE x "PayWalletResolution"; p "PayPayment"; c "PayPayment"; r "PaymentReceipt"; d "PayBotDelivery"; j jsonb; policy jsonb;
  contract_fee numeric; customer_fee numeric; cap numeric; dust numeric; service boolean;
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
  service := x."resolutionMode"='SERVICE_SURPLUS';
  j := d."walletPayload"::jsonb;
  IF jsonb_typeof(j) IS DISTINCT FROM 'object' OR NOT (j ?& ARRAY['version','actions','delivery_id','order_id','user_id','requested_amount_rial','received_amount_rial','credit_amount_rial','currency'])
    OR (SELECT count(*) FROM jsonb_object_keys(j)) <> (CASE WHEN x."resolutionMode"='UNDERPAID_WALLET' THEN 9 ELSE 10 END) THEN RAISE EXCEPTION 'wallet payload is incomplete' USING ERRCODE='23514'; END IF;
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
  dust := mod(x."receivedRial"::numeric - customer_fee - x."collectionAdjustmentRial" - x."serviceAmountRial", 10);
  IF x."feeRial" <> contract_fee + x."collectionAdjustmentRial" + dust OR x."customerFeeRial" <> customer_fee + x."collectionAdjustmentRial" + dust OR x."roundingRial" <> dust
    THEN RAISE EXCEPTION 'wallet fees do not match the recorded policy' USING ERRCODE='23514'; END IF;
  IF (service AND (p.status<>'PAID' OR p."walletOnlyResolved" OR p."walletTxId" IS NULL OR x."serviceAmountRial"<>p."amountMinor"))
    OR (NOT service AND (p.status<>'CANCELLED' OR NOT p."walletOnlyResolved" OR p."walletTxId" IS NOT NULL OR x."serviceAmountRial"<>0)) OR p."creditCurrency"<>'IRR'
    OR p."payerVerifiedAt" IS NULL OR (x."resolutionMode"='UNDERPAID_WALLET' AND (x."receivedRial">=p."amountMinor" OR x."collectionAdjustmentRial"<>0))
    OR (x."resolutionMode"<>'UNDERPAID_WALLET' AND ((CASE WHEN x."resolutionMode"='SHORTFALL_WALLET'
      THEN x."receivedRial"<p."amountMinor" OR x."receivedRial">=p."totalMinor"+x."collectionAdjustmentRial"
      ELSE x."receivedRial"<=p."totalMinor"+x."collectionAdjustmentRial" END)
      OR x."collectionAdjustmentRial"<>COALESCE((SELECT q."adjustmentRial" FROM "PayBaleCollection" q WHERE q."receiptId"=r.id),0)))
    OR r."invoiceId" IS DISTINCT FROM p."invoiceId" OR r."status"<>'APPROVED' OR r."reviewedBy" IS DISTINCT FROM x."reviewedBy"
    OR r."trackingCode"<>x."trackingCode" OR r."bankAccountId" IS DISTINCT FROM x."bankAccountId"
    OR NOT EXISTS(SELECT 1 FROM "Invoice" i WHERE i.id=p."invoiceId" AND i.status=CASE WHEN service THEN 'PAID' ELSE 'VOID' END AND i.kind='PAY_COLLECTION')
    OR (service AND NOT EXISTS(SELECT 1 FROM "Payment" q WHERE q."invoiceId"=p."invoiceId" AND q.status='CONFIRMED' AND q.provider=p."gatewayAttemptProvider" AND q."amountMinor"=p."totalMinor" AND q."providerTxnId"=x."trackingCode"))
    OR c."status"<>'PAID' OR c."replacesPaymentId" IS DISTINCT FROM p.id OR c."merchantId"<>p."merchantId" OR c."terminalId"<>p."terminalId"
    OR c."payerVerifiedAt" IS NULL OR c."creditCurrency"<>'IRR' OR c."amountMinor"<>x."customerCreditRial"
    OR c."totalMinor"<>x."receivedRial"-(CASE WHEN service THEN p."totalMinor" ELSE 0 END)
    OR c."netMinor"<>x."merchantCreditRial"-(CASE WHEN service THEN p."netMinor" ELSE 0 END)
    OR c."feeMinor"<>x."feeRial"-(CASE WHEN service THEN p."feeMinor" ELSE 0 END) OR c."creditMinor"<>c."netMinor"
    OR c."gatewayAttemptProvider"<>'MANUAL' OR c."feePolicyJson"<>x."feePolicyJson"
    OR (p."feePolicyJson"<>'' AND p."feePolicyJson"<>x."feePolicyJson")
    OR NOT EXISTS(SELECT 1 FROM "Invoice" i JOIN "Payment" q ON q."invoiceId"=i.id WHERE i.id=c."invoiceId" AND i.kind='PAY_COLLECTION'
      AND i.status='PAID' AND i."totalMinor"=c."totalMinor" AND i."paidAmountMinor"=c."totalMinor"
      AND q.provider='MANUAL' AND q.status='CONFIRMED' AND q."amountMinor"=c."totalMinor" AND q."providerTxnId"=x."trackingCode")
    OR EXISTS(SELECT 1 FROM "PayBaleCollection" q WHERE q."invoiceId"=p."invoiceId" AND (q.status='PAID' OR q."activeInvoiceId" IS NOT NULL))
    OR NOT EXISTS(SELECT 1 FROM "PayBotDelivery" b WHERE b."paymentId"=p.id AND b."integrationId"=x."integrationId" AND b."orderType" IN ('purchase','renewal') AND (service OR b.status='BLOCKED')
      AND b."customerRefHash"=encode(sha256(convert_to('{"userId":"' || (j->>'user_id') || '","type":"' || b."orderType" || '"}', 'UTF8')), 'hex'))
    OR d."paymentId"<>c.id OR d."integrationId"<>x."integrationId" OR d."deliveryAction"<>'WALLET_ONLY' OR d."orderType"<>'balance_increase'
    OR j->>'version' IS DISTINCT FROM (CASE WHEN x."resolutionMode"='UNDERPAID_WALLET' THEN '1' ELSE '2' END)
    OR j->>'actions' IS DISTINCT FROM (CASE WHEN x."resolutionMode"='UNDERPAID_WALLET' THEN 'wallet_credit_v1' ELSE 'wallet_credit_v2' END)
    OR (x."resolutionMode"<>'UNDERPAID_WALLET' AND j->>'disposition' IS DISTINCT FROM (CASE WHEN service THEN 'SURPLUS' ELSE 'ALL_WALLET' END)) OR j->>'currency' IS DISTINCT FROM 'IRR'
    OR j->>'order_id' IS DISTINCT FROM p."externalId" OR j->>'delivery_id' IS DISTINCT FROM d.id OR j->>'received_amount_rial' IS DISTINCT FROM x."receivedRial"::text
    OR j->>'requested_amount_rial' IS DISTINCT FROM p."amountMinor"::text OR j->>'credit_amount_rial' IS DISTINCT FROM x."customerCreditRial"::text
    OR NOT COALESCE(j->>'user_id' ~ '^[1-9][0-9]{0,15}$', false)
    OR EXISTS(SELECT 1 FROM "PayWebhookDelivery" h WHERE h."paymentId"=c.id)
  THEN RAISE EXCEPTION 'wallet-only resolution proof is incomplete' USING ERRCODE='23514'; END IF;
  RETURN NULL;
END $$;
