-- Preserve all existing operation states, ownership and lease checks.
ALTER TABLE "HostingOperation" ADD CONSTRAINT "HostingOperation_contract_v2" CHECK (
  ("serviceId" IS NOT NULL)::int+("domainId" IS NOT NULL)::int=1
  AND "command" IN ('CREATE','SUSPEND','UNSUSPEND','TERMINATE','START','STOP','SHUTDOWN','REBOOT','REGISTER','RENEW','SNAPSHOT','ENABLE_BACKUP','SYNC_PLAN')
  AND ("command" NOT IN ('SNAPSHOT','ENABLE_BACKUP','SYNC_PLAN') OR "serviceId" IS NOT NULL)
  AND "status" IN ('QUEUED','RUNNING','PENDING','UNKNOWN','DONE','FAILED','BLOCKED')
  AND "version">0 AND "attempts">=0 AND "snapshot" LIKE 'encv1:%'
  AND ("status"<>'RUNNING' OR ("leaseAt" IS NOT NULL AND length("token")>0))
) NOT VALID;
ALTER TABLE "HostingOperation" VALIDATE CONSTRAINT "HostingOperation_contract_v2";
ALTER TABLE "HostingOperation" DROP CONSTRAINT "HostingOperation_contract";
ALTER TABLE "HostingOperation" RENAME CONSTRAINT "HostingOperation_contract_v2" TO "HostingOperation_contract";
