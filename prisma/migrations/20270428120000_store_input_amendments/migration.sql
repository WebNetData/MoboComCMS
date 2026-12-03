ALTER TABLE "OrderLine" ADD COLUMN "inputVersion" INTEGER NOT NULL DEFAULT 1 CHECK ("inputVersion">0);
CREATE TABLE "OrderInputAmendment" (
 "id" SERIAL PRIMARY KEY, "orderId" INTEGER NOT NULL, "lineId" INTEGER NOT NULL,
 "version" INTEGER NOT NULL DEFAULT 1 CHECK ("version">0),
 "baseInputVersion" INTEGER NOT NULL CHECK ("baseInputVersion">0),
 "status" TEXT NOT NULL DEFAULT 'REQUESTED' CHECK ("status" IN ('REQUESTED','ACCEPTED','REJECTED','CANCELLED','EXPIRED')),
 "reason" TEXT NOT NULL CHECK ("reason" IN ('TYPO','DESTINATION','REGION','OTHER')),
 "originalInputs" TEXT NOT NULL DEFAULT '', "proposedInputs" TEXT NOT NULL DEFAULT '',
 "requestKey" TEXT NOT NULL UNIQUE, "requestHash" TEXT NOT NULL,
 "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 "expiresAt" TIMESTAMP(3) NOT NULL, "decidedAt" TIMESTAMP(3), "decidedBy" INTEGER, "erasedAt" TIMESTAMP(3),
 FOREIGN KEY ("lineId","orderId") REFERENCES "OrderLine"("id","orderId") ON DELETE CASCADE,
 CHECK ("expiresAt">"createdAt")
);
CREATE INDEX "OrderInputAmendment_orderId_status_idx" ON "OrderInputAmendment"("orderId","status");
CREATE INDEX "OrderInputAmendment_lineId_createdAt_idx" ON "OrderInputAmendment"("lineId","createdAt");
CREATE UNIQUE INDEX "OrderInputAmendment_pending_line_key" ON "OrderInputAmendment"("lineId") WHERE "status"='REQUESTED';
