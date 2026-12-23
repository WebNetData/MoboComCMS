ALTER TABLE "HostingResourceMonitor"
  ADD COLUMN "lastHighMemoryAt" TIMESTAMP(3),
  ADD COLUMN "lastHighDiskAt" TIMESTAMP(3);
