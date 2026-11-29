BEGIN;
CREATE TABLE "PayBankReplacementSchedule" (
  "id" TEXT PRIMARY KEY, "fromBankId" INTEGER NOT NULL, "toBankId" INTEGER NOT NULL,
  "fingerprint" TEXT NOT NULL CHECK ("fingerprint" ~ '^[a-f0-9]{64}$'),
  "actorId" INTEGER NOT NULL, "authorizedAt" TIMESTAMP(3) NOT NULL, "runAt" TIMESTAMP(3) NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'QUEUED', "reason" TEXT NOT NULL DEFAULT '',
  "finishedAt" TIMESTAMP(3), "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CHECK ("fromBankId" > 0 AND "toBankId" > 0 AND "actorId" > 0 AND "fromBankId" <> "toBankId"),
  CHECK (("status" = 'QUEUED' AND "finishedAt" IS NULL)
    OR ("status" IN ('APPLIED', 'BLOCKED', 'CANCELLED') AND "finishedAt" IS NOT NULL))
);
CREATE INDEX "PayBankReplacementSchedule_status_runAt_idx" ON "PayBankReplacementSchedule"("status","runAt");
CREATE UNIQUE INDEX "PayBankReplacementSchedule_queued_from_idx" ON "PayBankReplacementSchedule"("fromBankId") WHERE "status"='QUEUED';
COMMIT;
