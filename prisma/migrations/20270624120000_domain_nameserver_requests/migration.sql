ALTER TABLE "Domain" ADD COLUMN "nameserversUncertain" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "DomainAction" ADD COLUMN "nameserverTarget" TEXT;
ALTER TABLE "DomainAction" DROP CONSTRAINT "DomainAction_status_check";
ALTER TABLE "DomainAction" ADD CONSTRAINT "DomainAction_status_check"
    CHECK ("status" IN ('WAITING', 'DONE', 'FAILED', 'SUPERSEDED'));

-- Earlier requests overwrote Domain.nameservers before a staff member completed the task.
-- Preserve the stored request without inferring what is currently active at the registry.
WITH waiting AS (
    SELECT "id", row_number() OVER (PARTITION BY "domainId" ORDER BY "id" DESC) AS position
    FROM "DomainAction" WHERE "kind" = 'NAMESERVERS' AND "status" = 'WAITING'
)
UPDATE "DomainAction" action
SET "status" = 'SUPERSEDED', "finishedAt" = COALESCE(action."finishedAt", CURRENT_TIMESTAMP)
FROM waiting
WHERE action."id" = waiting."id" AND waiting.position > 1;

UPDATE "DomainAction" action SET "nameserverTarget" = domain."nameservers"
FROM "Domain" domain
WHERE domain."id" = action."domainId" AND action."kind" = 'NAMESERVERS' AND action."status" = 'WAITING';

UPDATE "Domain" domain SET "nameserversUncertain" = true
WHERE EXISTS (
    SELECT 1 FROM "DomainAction" action
    WHERE action."domainId" = domain."id" AND action."kind" = 'NAMESERVERS' AND action."status" = 'WAITING'
);

CREATE UNIQUE INDEX "DomainAction_waiting_nameserver_key" ON "DomainAction"("domainId")
    WHERE "kind" = 'NAMESERVERS' AND "status" = 'WAITING';
