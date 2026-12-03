ALTER TABLE "CartLine" ADD COLUMN "accountKey" TEXT NOT NULL DEFAULT '';
ALTER TABLE "CartLine" ADD COLUMN "accountRequestHash" TEXT NOT NULL DEFAULT '';
DROP INDEX "CartLine_cartId_productId_variantKey_key";
CREATE UNIQUE INDEX "CartLine_cartId_productId_variantKey_accountKey_key" ON "CartLine"("cartId","productId","variantKey","accountKey");
ALTER TABLE "CartLine" ADD CONSTRAINT "CartLine_account_identity" CHECK (
 ("accountKey"='' AND "accountRequestHash"='') OR
 ("accountKey" ~* '^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$' AND "accountRequestHash" ~ '^[a-f0-9]{64}$')
);
ALTER TABLE "OrderLine" ADD COLUMN "accountKey" TEXT NOT NULL DEFAULT '';
ALTER TABLE "OrderLine" ADD COLUMN "accountLabel" TEXT NOT NULL DEFAULT '';
ALTER TABLE "OrderLine" ADD CONSTRAINT "OrderLine_account_label" CHECK ("accountLabel"='' OR "accountLabel" ~ '^حساب [۰-۹0-9]+$');
ALTER TABLE "OrderLine" ADD CONSTRAINT "OrderLine_account_identity" CHECK (
 "accountKey"='' OR "accountKey" ~* '^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$'
);
ALTER TABLE "OrderSecureRequest" ADD COLUMN "lineId" INTEGER;
ALTER TABLE "OrderSecureRequest" ADD CONSTRAINT "OrderSecureRequest_lineId_orderId_fkey" FOREIGN KEY ("lineId","orderId") REFERENCES "OrderLine"("id","orderId") ON DELETE CASCADE ON UPDATE CASCADE;
CREATE INDEX "OrderSecureRequest_orderId_lineId_status_idx" ON "OrderSecureRequest"("orderId","lineId","status");
