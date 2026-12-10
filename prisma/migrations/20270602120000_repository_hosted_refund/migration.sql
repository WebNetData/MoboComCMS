ALTER TABLE "RepoLicense"
  ADD COLUMN "hostedRefundedAt" TIMESTAMP(3),
  ADD CONSTRAINT "RepoLicense_hosted_refund_revoked" CHECK (
    "hostedRefundedAt" IS NULL OR (
      "status" = 'REVOKED' AND "source" = 'PURCHASE'
      AND "subscriptionMonths" IS NOT NULL AND "subscriptionMonths" IN (1, 12)
      AND "currency" = 'IRT' AND "paidMinor" > 0
      AND "hostedDeliveredAt" IS NULL AND "hostedDeliveredSite" IS NULL
    )
  );
