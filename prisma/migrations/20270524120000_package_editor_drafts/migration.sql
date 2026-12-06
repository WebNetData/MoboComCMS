CREATE TABLE "PackageDraft" (
    "userId" INTEGER NOT NULL,
    "packageId" TEXT NOT NULL,
    "path" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "bytes" INTEGER NOT NULL,
    "baseToken" TEXT NOT NULL,
    "version" TEXT NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PackageDraft_pkey" PRIMARY KEY ("userId", "packageId", "path"),
    CONSTRAINT "PackageDraft_bytes_check" CHECK ("bytes" >= 0 AND "bytes" = octet_length("content")),
    CONSTRAINT "PackageDraft_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
