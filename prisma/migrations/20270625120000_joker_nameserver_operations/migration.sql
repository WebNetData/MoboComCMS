ALTER TABLE "HostingOperation" ADD COLUMN "nameserverActionId" INTEGER;
ALTER TABLE "HostingOperation" ADD CONSTRAINT "HostingOperation_nameserverActionId_fkey"
  FOREIGN KEY ("nameserverActionId") REFERENCES "DomainAction"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE UNIQUE INDEX "HostingOperation_nameserverActionId_key" ON "HostingOperation"("nameserverActionId");

ALTER TABLE "HostingOperation" ADD CONSTRAINT "HostingOperation_contract_v3" CHECK (
  ("serviceId" IS NOT NULL)::int+("domainId" IS NOT NULL)::int=1
  AND "command" IN ('CREATE','SUSPEND','UNSUSPEND','TERMINATE','START','STOP','SHUTDOWN','REBOOT','REGISTER','RENEW','SNAPSHOT','ENABLE_BACKUP','SYNC_PLAN','SET_NAMESERVERS')
  AND ("command" NOT IN ('SNAPSHOT','ENABLE_BACKUP','SYNC_PLAN') OR "serviceId" IS NOT NULL)
  AND (
    ("command" = 'SET_NAMESERVERS' AND "domainId" IS NOT NULL AND "nameserverActionId" IS NOT NULL AND "orderId" IS NULL)
    OR ("command" <> 'SET_NAMESERVERS' AND "nameserverActionId" IS NULL)
  )
  AND "status" IN ('QUEUED','RUNNING','PENDING','UNKNOWN','DONE','FAILED','BLOCKED')
  AND "version">0 AND "attempts">=0 AND "snapshot" LIKE 'encv1:%'
  AND ("status"<>'RUNNING' OR ("leaseAt" IS NOT NULL AND length("token")>0))
) NOT VALID;
ALTER TABLE "HostingOperation" VALIDATE CONSTRAINT "HostingOperation_contract_v3";
ALTER TABLE "HostingOperation" DROP CONSTRAINT "HostingOperation_contract";
ALTER TABLE "HostingOperation" RENAME CONSTRAINT "HostingOperation_contract_v3" TO "HostingOperation_contract";
