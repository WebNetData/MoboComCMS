CREATE TABLE "ProductPriceSchedule" (
 "id" SERIAL PRIMARY KEY, "productId" INTEGER NOT NULL REFERENCES "Product"("id") ON DELETE RESTRICT,
 "variantId" INTEGER REFERENCES "ProductVariant"("id") ON DELETE RESTRICT,
 "createdById" INTEGER NOT NULL REFERENCES "User"("id") ON DELETE RESTRICT,
 "authAt" DOUBLE PRECISION, "authMethod" TEXT NOT NULL DEFAULT '',
 "requestKey" TEXT NOT NULL UNIQUE, "requestHash" TEXT NOT NULL,
 "basis" TEXT NOT NULL, "currency" TEXT NOT NULL,
 "priceMinor" BIGINT NOT NULL, "compareAtMinor" BIGINT NOT NULL DEFAULT 0, "memberPriceMinor" BIGINT NOT NULL DEFAULT 0,
 "activate" BOOLEAN NOT NULL DEFAULT FALSE, "runAt" TIMESTAMP(3) NOT NULL,
 "status" TEXT NOT NULL DEFAULT 'SCHEDULED', "reason" TEXT NOT NULL DEFAULT '', "version" INTEGER NOT NULL DEFAULT 1,
 "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "decidedAt" TIMESTAMP(3),
 CONSTRAINT "ProductPriceSchedule_state" CHECK ("status" IN ('SCHEDULED','APPLIED','CANCELLED','CONFLICT')),
 CONSTRAINT "ProductPriceSchedule_price" CHECK ("priceMinor">0 AND ("compareAtMinor"=0 OR "compareAtMinor">"priceMinor") AND "memberPriceMinor">=0 AND "memberPriceMinor"<"priceMinor" AND (NOT "activate" OR "variantId" IS NOT NULL))
);
CREATE UNIQUE INDEX "ProductPriceSchedule_pending_target" ON "ProductPriceSchedule" ("productId", COALESCE("variantId",0)) WHERE "status"='SCHEDULED';
CREATE INDEX "ProductPriceSchedule_product_created" ON "ProductPriceSchedule" ("productId","createdAt");
