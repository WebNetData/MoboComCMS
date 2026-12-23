CREATE TABLE "HostingResourceMonitor" (
    "id" TEXT NOT NULL,
    "serviceId" INTEGER NOT NULL,
    "scope" TEXT NOT NULL,
    "nextSampleAt" TIMESTAMP(3) NOT NULL,
    "lastHighCpuAt" TIMESTAMP(3),
    CONSTRAINT "HostingResourceMonitor_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "HostingResourceMonitor_serviceId_fkey" FOREIGN KEY ("serviceId") REFERENCES "HostingService"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "HostingResourceMonitor_serviceId_key"
    ON "HostingResourceMonitor"("serviceId");
CREATE INDEX "HostingResourceMonitor_nextSampleAt_serviceId_idx"
    ON "HostingResourceMonitor"("nextSampleAt", "serviceId");
