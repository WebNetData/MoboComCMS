ALTER TABLE "Promotion"
  ADD COLUMN "recipientUserId" INTEGER,
  ADD COLUMN "automationIssueKey" TEXT,
  ADD CONSTRAINT "Promotion_recipient_required_for_automation" CHECK (
    ("recipientUserId" IS NULL OR "recipientUserId" > 0)
    AND ("automationIssueKey" IS NULL OR "recipientUserId" IS NOT NULL OR NOT active)
  );

CREATE UNIQUE INDEX "Promotion_automationIssueKey_key" ON "Promotion"("automationIssueKey");

-- Attribute a code only when the recorded action and inbox evidence agree.
-- Disable an identified automation code that has no unambiguous recipient.
WITH automated AS (
  SELECT p.id, p.code, p."createdAt" AS issued, r."createdAt" AS recorded, r."ruleId", r."subjectKey"
  FROM "Promotion" p
  JOIN "AutomationRun" r
    ON r."createdAt" BETWEEN p."createdAt" AND p."createdAt" + INTERVAL '10 minutes'
    AND r.status IN ('DONE', 'PARTIAL')
    AND r.detail ~ ('(^| · )کد تخفیف ' || p.code || '($| · )')
  WHERE p.code ~ '^MC[0-9A-F]{8}$' AND p.active AND p."endsAt" > (CURRENT_TIMESTAMP AT TIME ZONE 'UTC')
), evidence AS (
  SELECT a.id, CASE WHEN count(DISTINCT n."userId") = 1 THEN min(n."userId") END AS recipient
  FROM automated a
  LEFT JOIN "UserNotification" n
    ON n.kind = 'AUTOMATION' AND n.href = '/cart'
    -- Legacy inbox writes can store the database session's wall time.
    AND n."createdAt" BETWEEN a.issued - INTERVAL '14 hours' AND a.recorded + INTERVAL '14 hours'
    AND starts_with(n."dedupeKey", 'auto:' || a."ruleId" || ':' || a."subjectKey" || ':')
    AND (strpos(n."bodyFa", a.code) > 0 OR strpos(n."titleFa", a.code) > 0)
  GROUP BY a.id
)
UPDATE "Promotion" p SET
  "recipientUserId" = evidence.recipient,
  "automationIssueKey" = 'legacy:' || p.id,
  active = evidence.recipient IS NOT NULL
FROM evidence WHERE p.id = evidence.id;
