-- Operational observations do not change source financial versions or old evidence.
ALTER TABLE "PaySmsSource"
  ADD COLUMN "heartbeatIntervalSeconds" INTEGER,
  ADD COLUMN "heartbeatConfigVersion" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "heartbeatSourceVersion" INTEGER,
  ADD COLUMN "heartbeatSequence" BIGINT,
  ADD COLUMN "heartbeatAt" TIMESTAMP(3),
  ADD CONSTRAINT "PaySmsSource_heartbeat_check" CHECK (
    ("heartbeatIntervalSeconds" IS NULL OR "heartbeatIntervalSeconds" BETWEEN 60 AND 3600)
    AND "heartbeatConfigVersion" >= 0
    AND (("heartbeatSourceVersion" IS NULL AND "heartbeatSequence" IS NULL AND "heartbeatAt" IS NULL)
      OR ("heartbeatSourceVersion" IS NOT NULL AND "heartbeatSequence" IS NOT NULL AND "heartbeatAt" IS NOT NULL
        AND "heartbeatSourceVersion" >= 1 AND "heartbeatSequence" BETWEEN 1 AND 9007199254740991))
  );

ALTER TABLE "PayBotIntegration" ADD COLUMN "statusRecovery" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "PayBotDelivery" ADD COLUMN "statusRecovery" BOOLEAN NOT NULL DEFAULT false;
CREATE FUNCTION "pay_bot_status_recovery_snapshot_guard"() RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  IF NEW."statusRecovery" IS DISTINCT FROM OLD."statusRecovery" THEN
    RAISE EXCEPTION 'bot status recovery snapshot is immutable';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER "PayBotDelivery_status_recovery_snapshot_guard" BEFORE UPDATE ON "PayBotDelivery"
FOR EACH ROW EXECUTE FUNCTION "pay_bot_status_recovery_snapshot_guard"();
