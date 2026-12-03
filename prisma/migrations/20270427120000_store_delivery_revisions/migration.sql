ALTER TABLE "OrderDeliveryFile" ADD COLUMN "deliveryVersion" INTEGER CHECK ("deliveryVersion" IS NULL OR "deliveryVersion" BETWEEN 2 AND 50);
CREATE TABLE "OrderLineDeliveryRevision" (
 "id" SERIAL PRIMARY KEY,
 "orderId" INTEGER NOT NULL,
 "lineId" INTEGER NOT NULL,
 "version" INTEGER NOT NULL CHECK ("version" BETWEEN 2 AND 50),
 "reason" TEXT NOT NULL CHECK ("reason" IN ('INCORRECT_VALUE','INCOMPLETE','FILE_REPLACED','CLARIFICATION','OTHER')),
 "digitalDelivery" TEXT NOT NULL DEFAULT '',
 "fileIds" TEXT NOT NULL DEFAULT '[]' CHECK (jsonb_typeof("fileIds"::jsonb)='array' AND jsonb_array_length("fileIds"::jsonb)<=20),
 "requestKey" TEXT NOT NULL UNIQUE,
 "requestHash" TEXT NOT NULL,
 "createdBy" INTEGER,
 "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 "erasedAt" TIMESTAMP(3),
 FOREIGN KEY ("lineId","orderId") REFERENCES "OrderLineDelivery"("lineId","orderId") ON DELETE CASCADE,
 UNIQUE ("lineId","version")
);
CREATE INDEX "OrderLineDeliveryRevision_orderId_idx" ON "OrderLineDeliveryRevision"("orderId");
