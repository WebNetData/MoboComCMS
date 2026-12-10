-- Widen the existing source contract for after-sale activities.
ALTER TABLE "CrmFollowUp"
  DROP CONSTRAINT "CrmFollowUp_context_check",
  ADD CONSTRAINT "CrmFollowUp_context_check" CHECK (
    ("sourceKind" IS NULL AND "sourceId" IS NULL)
    OR ("sourceKind" IS NOT NULL AND "sourceId" IS NOT NULL AND "sourceId" > 0
      AND "sourceKind" IN ('payment', 'ticket', 'repair', 'hosting', 'order'))
  ) NOT VALID;
ALTER TABLE "CrmFollowUp" VALIDATE CONSTRAINT "CrmFollowUp_context_check";
