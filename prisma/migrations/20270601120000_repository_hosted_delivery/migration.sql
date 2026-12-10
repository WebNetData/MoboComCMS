ALTER TABLE "RepoLicense"
  ADD COLUMN "hostedDeliveredAt" TIMESTAMP(3),
  ADD COLUMN "hostedDeliveredSite" TEXT,
  ADD CONSTRAINT "RepoLicense_hosted_delivery_pair" CHECK (
    ("hostedDeliveredAt" IS NULL AND "hostedDeliveredSite" IS NULL)
    OR ("hostedDeliveredAt" IS NOT NULL AND "hostedDeliveredSite" IS NOT NULL AND length("hostedDeliveredSite") BETWEEN 1 AND 253)
  );
