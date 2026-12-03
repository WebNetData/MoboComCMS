CREATE TABLE "StoreConsultation" (
 "id" SERIAL PRIMARY KEY,
 "ticketId" INTEGER NOT NULL REFERENCES "Ticket"("id") ON DELETE CASCADE,
 "questionMessageId" INTEGER NOT NULL UNIQUE REFERENCES "TicketMessage"("id") ON DELETE CASCADE,
 "replyMessageId" INTEGER UNIQUE REFERENCES "TicketMessage"("id") ON DELETE SET NULL,
 "requestedById" INTEGER REFERENCES "User"("id") ON DELETE SET NULL,
 "consultantId" INTEGER REFERENCES "User"("id") ON DELETE SET NULL,
 "holderId" INTEGER REFERENCES "User"("id") ON DELETE SET NULL,
 "assignmentEventId" INTEGER NOT NULL DEFAULT 0,
 "topic" TEXT NOT NULL, "status" TEXT NOT NULL DEFAULT 'REQUESTED', "version" INTEGER NOT NULL DEFAULT 1,
 "requestKey" TEXT NOT NULL UNIQUE, "requestHash" TEXT NOT NULL,
 "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "expiresAt" TIMESTAMP(3) NOT NULL,
 "decidedAt" TIMESTAMP(3), "decidedById" INTEGER REFERENCES "User"("id") ON DELETE SET NULL,
 "decisionHash" TEXT NOT NULL DEFAULT '',
 CONSTRAINT "StoreConsultation_topic" CHECK ("topic" IN ('PROCEDURE','COMPATIBILITY','TROUBLESHOOTING','DELIVERY_REVIEW')),
 CONSTRAINT "StoreConsultation_status" CHECK ("status" IN ('REQUESTED','ANSWERED','DECLINED','CANCELLED')),
 CONSTRAINT "StoreConsultation_version" CHECK ("version">0 AND "assignmentEventId">=0 AND "expiresAt">"createdAt"),
 CONSTRAINT "StoreConsultation_messages" CHECK ("replyMessageId" IS NULL OR "replyMessageId"<>"questionMessageId")
);
CREATE INDEX "StoreConsultation_ticketId_createdAt_idx" ON "StoreConsultation"("ticketId","createdAt");
CREATE INDEX "StoreConsultation_consultantId_status_expiresAt_idx" ON "StoreConsultation"("consultantId","status","expiresAt");
