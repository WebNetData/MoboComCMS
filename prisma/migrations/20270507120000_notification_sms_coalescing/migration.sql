ALTER TABLE "UserNotification" ADD COLUMN "smsJobKey" TEXT;
ALTER TABLE "UserNotification" ADD CONSTRAINT "UserNotification_sms_group_scope" CHECK (
 "smsJobKey" IS NULL OR ("kind"='TICKET_REPLY' AND "smsJobKey" LIKE 'notification:store-copy:' || "userId"::text || ':%')
);
CREATE INDEX "UserNotification_userId_smsJobKey_idx" ON "UserNotification"("userId","smsJobKey");
