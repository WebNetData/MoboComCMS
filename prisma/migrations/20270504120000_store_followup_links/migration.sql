ALTER TABLE "Ticket"
 ADD COLUMN "storePrimaryTicketId" INTEGER REFERENCES "Ticket"("id") ON DELETE RESTRICT,
 ADD COLUMN "storeLinkedAt" TIMESTAMP(3),
 ADD COLUMN "storeLinkRequestKey" TEXT,
 ADD COLUMN "storeLinkRequestHash" TEXT,
 ADD CONSTRAINT "Ticket_store_link_complete" CHECK (
  ("storePrimaryTicketId" IS NULL AND "storeLinkedAt" IS NULL AND "storeLinkRequestKey" IS NULL AND "storeLinkRequestHash" IS NULL)
  OR ("storePrimaryTicketId" IS NOT NULL AND "storePrimaryTicketId" <> "id" AND "storeLinkedAt" IS NOT NULL AND "storeLinkRequestKey" IS NOT NULL AND "storeLinkRequestHash" IS NOT NULL AND "status"='CLOSED')
 );
CREATE UNIQUE INDEX "Ticket_storeLinkRequestKey_key" ON "Ticket"("storeLinkRequestKey");
CREATE INDEX "Ticket_storePrimaryTicketId_idx" ON "Ticket"("storePrimaryTicketId");
