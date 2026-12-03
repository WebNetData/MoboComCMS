CREATE TABLE "OrderEscalation" (
 "id" SERIAL PRIMARY KEY, "orderId" INTEGER NOT NULL REFERENCES "Order"("id") ON DELETE CASCADE,
 "kind" TEXT NOT NULL, "reason" TEXT NOT NULL,
 "requestedAssigneeId" INTEGER REFERENCES "User"("id") ON DELETE SET NULL,
 "targetAssigneeId" INTEGER REFERENCES "User"("id") ON DELETE SET NULL,
 "requestKey" TEXT NOT NULL UNIQUE, "requestHash" TEXT NOT NULL,
 "status" TEXT NOT NULL DEFAULT 'REQUESTED', "version" INTEGER NOT NULL DEFAULT 1,
 "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "expiresAt" TIMESTAMP(3) NOT NULL,
 "decidedAt" TIMESTAMP(3), "decidedById" INTEGER REFERENCES "User"("id") ON DELETE SET NULL,
 "resolution" TEXT NOT NULL DEFAULT '', "decisionHash" TEXT NOT NULL DEFAULT '',
 CONSTRAINT "OrderEscalation_kind" CHECK ("kind" IN ('REVIEW','CHANGE_EXPERT')),
 CONSTRAINT "OrderEscalation_reason" CHECK ("reason" IN ('WAITING_TOO_LONG','COMMUNICATION','SPECIALIST_CHANGE','REVIEW_NEEDED')),
 CONSTRAINT "OrderEscalation_status" CHECK ("status" IN ('REQUESTED','RESOLVED','REASSIGNED','REJECTED','CANCELLED','EXPIRED')),
 CONSTRAINT "OrderEscalation_resolution" CHECK (
  ("status" IN ('REQUESTED','CANCELLED','EXPIRED') AND "resolution"='')
  OR ("status"='RESOLVED' AND "resolution" IN ('KEEP_SPECIALIST','ALREADY_HANDLED'))
  OR ("status"='REJECTED' AND "resolution" IN ('NO_CHANGE_NEEDED','CONTACT_IN_THREAD'))
  OR ("status"='REASSIGNED' AND "resolution"='EXPERT_CHANGED')
 ),
 CONSTRAINT "OrderEscalation_version" CHECK ("version">0 AND "expiresAt">"createdAt")
);
CREATE UNIQUE INDEX "OrderEscalation_one_pending" ON "OrderEscalation"("orderId") WHERE "status"='REQUESTED';
CREATE INDEX "OrderEscalation_orderId_createdAt_idx" ON "OrderEscalation"("orderId","createdAt");
CREATE INDEX "OrderEscalation_status_expiresAt_idx" ON "OrderEscalation"("status","expiresAt");
