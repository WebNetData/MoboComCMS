ALTER TABLE "CrmFollowUp"
  ADD COLUMN "sourceKind" TEXT,
  ADD COLUMN "sourceId" INTEGER,
  ADD COLUMN "result" TEXT NOT NULL DEFAULT '',
  ADD CONSTRAINT "CrmFollowUp_context_check" CHECK (
    ("sourceKind" IS NULL AND "sourceId" IS NULL)
    OR ("sourceKind" IS NOT NULL AND "sourceId" IS NOT NULL AND "sourceId" > 0
      AND "sourceKind" IN ('payment', 'ticket', 'repair', 'hosting'))
  );

CREATE TABLE "PayDiscrepancyCase" (
  "id" SERIAL PRIMARY KEY,
  "kind" TEXT NOT NULL CHECK ("kind" IN ('NO_EVIDENCE', 'AMOUNT_MISMATCH', 'UNLINKED_BANK', 'UNLINKED_SMS', 'DATE_SHIFT', 'BANK_ATTESTED')),
  "sourceId" TEXT NOT NULL,
  "day" TEXT NOT NULL,
  "evidence" TEXT NOT NULL,
  "assigneeId" INTEGER NOT NULL,
  "dueDay" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'OPEN',
  "result" TEXT NOT NULL DEFAULT '',
  "version" INTEGER NOT NULL DEFAULT 1 CHECK ("version" >= 1),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "PayDiscrepancyCase_status_check" CHECK (
    ("status" = 'OPEN' AND "result" = '') OR ("status" = 'RESOLVED' AND length(trim("result")) BETWEEN 1 AND 1000)
  )
);

CREATE UNIQUE INDEX "PayDiscrepancyCase_kind_sourceId_key" ON "PayDiscrepancyCase"("kind", "sourceId");
CREATE INDEX "PayDiscrepancyCase_status_dueDay_id_idx" ON "PayDiscrepancyCase"("status", "dueDay", "id");
CREATE INDEX "PayDiscrepancyCase_status_updatedAt_id_idx" ON "PayDiscrepancyCase"("status", "updatedAt", "id");
