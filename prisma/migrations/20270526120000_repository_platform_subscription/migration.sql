ALTER TABLE "RepoLicense"
  ADD COLUMN "subscriptionMonths" INTEGER,
  ADD COLUMN "entitlementUntil" TIMESTAMP(3),
  ADD CONSTRAINT "RepoLicense_subscription_period_check" CHECK (
    ("subscriptionMonths" IS NULL AND "entitlementUntil" IS NULL)
    OR (
      "subscriptionMonths" IS NOT NULL AND "subscriptionMonths" IN (1, 12)
      AND "entitlementUntil" IS NOT NULL AND "entitlementUntil" > "createdAt"
    )
  );
