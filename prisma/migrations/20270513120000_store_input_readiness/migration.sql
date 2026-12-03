CREATE TABLE "StoreInputReadiness" (
  "orderId" INTEGER PRIMARY KEY,
  "expertId" INTEGER NOT NULL,
  "assignmentEventId" INTEGER,
  "revision" TEXT NOT NULL,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "withdrawnAt" TIMESTAMP(3),
  CONSTRAINT "StoreInputReadiness_orderId_fkey" FOREIGN KEY ("orderId")
    REFERENCES "Order" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "StoreInputReadiness_revision_key" ON "StoreInputReadiness" ("revision");
