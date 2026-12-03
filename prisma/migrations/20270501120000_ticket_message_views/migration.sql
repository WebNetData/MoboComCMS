-- Existing messages have no inferred receipt. Reading an Inbox notice is not viewing a message.
ALTER TABLE "TicketMessage" ADD COLUMN "recipientViewedAt" TIMESTAMP(3);
