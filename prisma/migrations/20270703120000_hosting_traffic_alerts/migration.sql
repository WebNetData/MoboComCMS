ALTER TABLE "HostingResourceMonitor"
  ADD COLUMN "trafficAlertPercent" INTEGER,
  ADD COLUMN "lastHighTrafficAt" TIMESTAMP(3),
  ADD COLUMN "trafficAlertRevision" INTEGER NOT NULL DEFAULT 0,
  ADD CONSTRAINT "HostingResourceMonitor_traffic_alert_percent_check"
    CHECK ("trafficAlertPercent" BETWEEN 1 AND 100);
