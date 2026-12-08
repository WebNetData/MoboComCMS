CREATE TABLE "RepoPlatformPurchase" (
  "id" SERIAL NOT NULL,
  "userId" INTEGER NOT NULL,
  "requestId" TEXT NOT NULL,
  "operation" TEXT NOT NULL,
  "months" INTEGER NOT NULL,
  "priceMinor" BIGINT NOT NULL,
  "currency" TEXT NOT NULL,
  "quoteHash" TEXT NOT NULL,
  "requestHash" TEXT NOT NULL,
  "expectedUntil" TIMESTAMP(3),
  "entitlementUntil" TIMESTAMP(3) NOT NULL,
  "walletTxId" INTEGER NOT NULL,
  "licenseId" INTEGER NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "RepoPlatformPurchase_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "RepoPlatformPurchase_walletTxId_key" UNIQUE ("walletTxId"),
  CONSTRAINT "RepoPlatformPurchase_userId_requestId_key" UNIQUE ("userId", "requestId"),
  CONSTRAINT "RepoPlatformPurchase_operation_check" CHECK ("operation" IN ('BUY', 'RENEW')),
  CONSTRAINT "RepoPlatformPurchase_months_check" CHECK ("months" IN (1, 12)),
  CONSTRAINT "RepoPlatformPurchase_priceMinor_check" CHECK ("priceMinor" > 0 AND "priceMinor" <= 900719925474099),
  CONSTRAINT "RepoPlatformPurchase_currency_check" CHECK ("currency" = 'IRT'),
  CONSTRAINT "RepoPlatformPurchase_requestId_check" CHECK ("requestId" ~ '^[A-Za-z0-9_-]{8,64}$'),
  CONSTRAINT "RepoPlatformPurchase_quoteHash_check" CHECK ("quoteHash" ~ '^[a-f0-9]{64}$'),
  CONSTRAINT "RepoPlatformPurchase_requestHash_check" CHECK ("requestHash" ~ '^[a-f0-9]{64}$'),
  CONSTRAINT "RepoPlatformPurchase_entitlement_check" CHECK (isfinite("createdAt") AND isfinite("entitlementUntil") AND "entitlementUntil" > "createdAt"),
  CONSTRAINT "RepoPlatformPurchase_expected_check" CHECK (("operation" = 'BUY' AND "expectedUntil" IS NULL) OR ("operation" = 'RENEW' AND "expectedUntil" IS NOT NULL AND isfinite("expectedUntil") AND "expectedUntil" < "entitlementUntil"))
);

CREATE INDEX "RepoPlatformPurchase_licenseId_createdAt_idx" ON "RepoPlatformPurchase" ("licenseId", "createdAt");

ALTER TABLE "RepoPlatformPurchase" ADD CONSTRAINT "RepoPlatformPurchase_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "RepoPlatformPurchase" ADD CONSTRAINT "RepoPlatformPurchase_walletTxId_fkey" FOREIGN KEY ("walletTxId") REFERENCES "WalletTx"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "RepoPlatformPurchase" ADD CONSTRAINT "RepoPlatformPurchase_licenseId_fkey" FOREIGN KEY ("licenseId") REFERENCES "RepoLicense"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE OR REPLACE FUNCTION "repo_platform_purchase_validate_insert"() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  wallet_user_id INTEGER;
  wallet_status TEXT;
  wallet_type TEXT;
  wallet_currency TEXT;
  wallet_amount BIGINT;
  wallet_request_key TEXT;
  license_user_id INTEGER;
  license_status TEXT;
  license_months INTEGER;
  license_until TIMESTAMP(3);
  license_currency TEXT;
  license_site_limit INTEGER;
  license_product_id INTEGER;
  product_slug TEXT;
  product_kind TEXT;
BEGIN
  SELECT "userId", "status", "type", "currency", "amountMinor", "idempotencyKey"
    INTO wallet_user_id, wallet_status, wallet_type, wallet_currency, wallet_amount, wallet_request_key
    FROM "WalletTx" WHERE "id" = NEW."walletTxId";
  IF wallet_user_id IS DISTINCT FROM NEW."userId" OR wallet_status IS DISTINCT FROM 'DONE' OR wallet_type IS DISTINCT FROM 'PURCHASE' OR wallet_currency IS DISTINCT FROM 'IRR' OR wallet_amount IS DISTINCT FROM -(NEW."priceMinor" * 10) OR wallet_request_key IS DISTINCT FROM ('repo:platform:' || NEW."userId"::text || ':' || NEW."requestId") THEN
    RAISE EXCEPTION 'Invalid platform purchase wallet transaction' USING ERRCODE = '23514';
  END IF;

  SELECT "userId", "status", "subscriptionMonths", "entitlementUntil", "currency", "siteLimit", "productId"
    INTO license_user_id, license_status, license_months, license_until, license_currency, license_site_limit, license_product_id
    FROM "RepoLicense" WHERE "id" = NEW."licenseId";
  SELECT "slug", "kind" INTO product_slug, product_kind FROM "RepoProduct" WHERE "id" = license_product_id;
  IF license_user_id IS DISTINCT FROM NEW."userId" OR license_status IS DISTINCT FROM 'ACTIVE' OR license_months IS DISTINCT FROM NEW."months" OR license_currency IS DISTINCT FROM 'IRT' OR license_site_limit IS DISTINCT FROM 1 OR product_slug IS DISTINCT FROM 'mobocom-core-magazine' OR product_kind IS DISTINCT FROM 'PLATFORM' OR license_until IS DISTINCT FROM NEW."entitlementUntil" THEN
    RAISE EXCEPTION 'Invalid platform purchase license' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION "repo_platform_purchase_immutable"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'RepoPlatformPurchase is immutable' USING ERRCODE = '23514';
END;
$$;

CREATE TRIGGER "RepoPlatformPurchase_validate_insert" BEFORE INSERT ON "RepoPlatformPurchase" FOR EACH ROW EXECUTE FUNCTION "repo_platform_purchase_validate_insert"();
CREATE TRIGGER "RepoPlatformPurchase_immutable" BEFORE UPDATE OR DELETE ON "RepoPlatformPurchase" FOR EACH ROW EXECUTE FUNCTION "repo_platform_purchase_immutable"();
