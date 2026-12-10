ALTER TABLE "Order" ADD COLUMN "checkoutCampaign" TEXT;
ALTER TABLE "Order" ADD CONSTRAINT "Order_checkoutCampaign_format" CHECK (
  "checkoutCampaign" IS NULL OR (
    "saleSource" = 'ONLINE' AND "checkoutCampaign" ~ '^[a-z0-9][a-z0-9_-]{0,31}:[a-z0-9][a-z0-9_-]{0,47}$'
  )
);
