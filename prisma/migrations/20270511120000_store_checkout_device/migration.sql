ALTER TABLE "Order"
  ADD COLUMN "checkoutDevice" TEXT,
  ADD CONSTRAINT "Order_checkoutDevice_check"
    CHECK ("checkoutDevice" IN ('desktop', 'mobile', 'tablet'));
