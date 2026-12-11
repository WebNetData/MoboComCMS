ALTER TABLE "ReturnRequest" ADD COLUMN "resolution" TEXT NOT NULL DEFAULT 'REFUND';
ALTER TABLE "ReturnRequest" ADD CONSTRAINT "ReturnRequest_resolution_check"
  CHECK ("resolution" = 'REFUND' OR ("kind" = 'RETURN' AND "resolution" = 'EXCHANGE'));

ALTER TABLE "ProductBundle" ADD COLUMN "discountBps" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "ProductBundle" ADD CONSTRAINT "ProductBundle_discountBps_check" CHECK ("discountBps" BETWEEN 0 AND 9000);
ALTER TABLE "ProductBundleComponent" ADD COLUMN "selectable" BOOLEAN NOT NULL DEFAULT false;
