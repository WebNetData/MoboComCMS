-- Keep every persisted observation representable by the application.
ALTER TABLE "PaySmsSource" ADD CONSTRAINT "PaySmsSource_heartbeat_finite_time_check" CHECK (
  "heartbeatAt" IS NULL OR (isfinite("heartbeatAt")
    AND "heartbeatAt" >= TIMESTAMP '1970-01-01 00:00:00'
    AND "heartbeatAt" <= TIMESTAMP '9999-12-31 23:59:59.999')
);
