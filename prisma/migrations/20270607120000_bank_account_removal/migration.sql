ALTER TABLE "BankAccount"
  ADD COLUMN "removedAt" TIMESTAMP(3),
  ADD CONSTRAINT "BankAccount_removed_inactive" CHECK (
    "removedAt" IS NULL OR ("archivedAt" IS NOT NULL AND NOT "active")
  );
