CREATE TABLE "HostingResourceSample" (
    "serviceId" INTEGER NOT NULL,
    "scope" TEXT NOT NULL,
    "bucketAt" TIMESTAMP(3) NOT NULL,
    "observedAt" TIMESTAMP(3) NOT NULL,
    "metrics" TEXT NOT NULL,
    CONSTRAINT "HostingResourceSample_pkey" PRIMARY KEY ("serviceId", "scope", "bucketAt"),
    CONSTRAINT "HostingResourceSample_serviceId_fkey" FOREIGN KEY ("serviceId") REFERENCES "HostingService"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "HostingResourceSample_observedAt_idx" ON "HostingResourceSample"("observedAt");
