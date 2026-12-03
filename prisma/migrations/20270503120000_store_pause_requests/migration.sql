CREATE TABLE "OrderPauseRequest" (
 "id" SERIAL PRIMARY KEY, "orderId" INTEGER NOT NULL REFERENCES "Order"("id") ON DELETE CASCADE,
 "baseWorkVersion" INTEGER NOT NULL, "reason" TEXT NOT NULL, "untilAt" TIMESTAMP(3) NOT NULL,
 "requestKey" TEXT NOT NULL UNIQUE, "requestHash" TEXT NOT NULL,
 "status" TEXT NOT NULL DEFAULT 'REQUESTED', "version" INTEGER NOT NULL DEFAULT 1,
 "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "expiresAt" TIMESTAMP(3) NOT NULL,
 "decidedAt" TIMESTAMP(3), "decidedById" INTEGER REFERENCES "User"("id") ON DELETE SET NULL,
 "decisionReason" TEXT NOT NULL DEFAULT '', "appliedWorkVersion" INTEGER,
 CONSTRAINT "OrderPauseRequest_status" CHECK ("status" IN ('REQUESTED','ACCEPTED','REJECTED','CANCELLED','EXPIRED')),
 CONSTRAINT "OrderPauseRequest_reason" CHECK ("reason" IN ('CUSTOMER_UNAVAILABLE','ACCOUNT_CHECK','NEED_TIME')),
 CONSTRAINT "OrderPauseRequest_decision" CHECK ("decisionReason" IN ('','CANNOT_INTERRUPT','ALREADY_FINISHED','PLEASE_CONTACT')),
 CONSTRAINT "OrderPauseRequest_applied" CHECK ("status" <> 'ACCEPTED' OR "appliedWorkVersion" IS NOT NULL)
);
CREATE UNIQUE INDEX "OrderPauseRequest_one_pending" ON "OrderPauseRequest" ("orderId") WHERE "status"='REQUESTED';
CREATE INDEX "OrderPauseRequest_order_created" ON "OrderPauseRequest" ("orderId","createdAt");
