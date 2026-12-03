ALTER TABLE "Order" ADD COLUMN "storeWorkStartedAt" TIMESTAMP(3);
-- Preserve known historical starts before enabling pre-start amendments.
UPDATE "Order" o SET "storeWorkStartedAt"=o."createdAt"
WHERE EXISTS (SELECT 1 FROM "StoreExpertWork" w WHERE w."orderId"=o."id")
OR EXISTS (SELECT 1 FROM "ProductDelivery" d WHERE d."orderId"=o."id" AND d."status"<>'PENDING')
OR EXISTS (SELECT 1 FROM "OrderLineDelivery" l WHERE l."orderId"=o."id")
OR EXISTS (SELECT 1 FROM "OrderEvent" e WHERE e."orderId"=o."id" AND e."status" IN ('PROCESSING','PACKED','SHIPPED','DELIVERED'));
