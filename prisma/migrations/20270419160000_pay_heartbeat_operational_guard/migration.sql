-- Operational observations do not rotate a frozen financial source.
CREATE OR REPLACE FUNCTION mobocom_sms_source_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE bank "BankAccount";
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW."heartbeatConfigVersion" <> 0 OR NEW."heartbeatIntervalSeconds" IS NOT NULL OR
       NEW."heartbeatSourceVersion" IS NOT NULL OR NEW."heartbeatSequence" IS NOT NULL OR NEW."heartbeatAt" IS NOT NULL THEN
      RAISE EXCEPTION 'new SMS sources start with unconfigured heartbeat';
    END IF;
  ELSE
    IF ROW(NEW."id", NEW."bankAccountId", NEW."ownerUserId", NEW."createdAt") IS DISTINCT FROM
       ROW(OLD."id", OLD."bankAccountId", OLD."ownerUserId", OLD."createdAt") THEN
      RAISE EXCEPTION 'SMS source identity immutable; versioned claim required';
    END IF;
    IF NEW."version" = OLD."version" THEN
      IF (to_jsonb(NEW) - ARRAY['heartbeatIntervalSeconds','heartbeatConfigVersion','heartbeatSourceVersion','heartbeatSequence','heartbeatAt','updatedAt']) IS DISTINCT FROM
         (to_jsonb(OLD) - ARRAY['heartbeatIntervalSeconds','heartbeatConfigVersion','heartbeatSourceVersion','heartbeatSequence','heartbeatAt','updatedAt']) THEN
        RAISE EXCEPTION 'SMS financial source changes require a versioned claim';
      END IF;
      IF NEW."heartbeatConfigVersion" IS DISTINCT FROM OLD."heartbeatConfigVersion" THEN
        IF NEW."heartbeatConfigVersion" <> OLD."heartbeatConfigVersion" + 1 OR
           NEW."heartbeatAt" IS NOT NULL OR NEW."heartbeatSequence" IS NOT NULL OR NEW."heartbeatSourceVersion" IS NOT NULL THEN
          RAISE EXCEPTION 'SMS heartbeat configuration requires a fresh revision and cleared observation';
        END IF;
      ELSE
        IF NEW."heartbeatIntervalSeconds" IS DISTINCT FROM OLD."heartbeatIntervalSeconds" THEN
          RAISE EXCEPTION 'SMS heartbeat interval requires a versioned claim';
        END IF;
        IF ROW(NEW."heartbeatSourceVersion", NEW."heartbeatSequence", NEW."heartbeatAt") IS DISTINCT FROM
           ROW(OLD."heartbeatSourceVersion", OLD."heartbeatSequence", OLD."heartbeatAt") THEN
          IF NEW."heartbeatIntervalSeconds" IS NULL OR NEW."heartbeatSourceVersion" IS DISTINCT FROM NEW."version" OR
             NEW."heartbeatSequence" IS NULL OR NEW."heartbeatAt" IS NULL OR
             (OLD."heartbeatSourceVersion" = NEW."version" AND
               (NEW."heartbeatSequence" <= OLD."heartbeatSequence" OR NEW."heartbeatAt" < OLD."heartbeatAt")) THEN
            RAISE EXCEPTION 'SMS heartbeat observation must advance within the current source';
          END IF;
        END IF;
      END IF;
    ELSE
      IF NEW."version" <> OLD."version" + 1 THEN
        RAISE EXCEPTION 'SMS source identity immutable; versioned claim required';
      END IF;
      IF ROW(NEW."heartbeatIntervalSeconds", NEW."heartbeatConfigVersion", NEW."heartbeatSourceVersion", NEW."heartbeatSequence", NEW."heartbeatAt") IS DISTINCT FROM
         ROW(OLD."heartbeatIntervalSeconds", OLD."heartbeatConfigVersion", OLD."heartbeatSourceVersion", OLD."heartbeatSequence", OLD."heartbeatAt") THEN
        RAISE EXCEPTION 'SMS source rotation cannot rewrite heartbeat history';
      END IF;
    END IF;
  END IF;
  SELECT * INTO bank FROM "BankAccount" WHERE "id" = NEW."bankAccountId" FOR UPDATE;
  IF bank."id" IS NULL OR (bank."collectionUse" = 'GENERAL' AND mobocom_bank_digits(bank."accountNumber") !~ '^[0-9]{5,30}$') THEN
    RAISE EXCEPTION 'SMS source needs an identifiable bank account';
  END IF;
  RETURN NEW;
END $$;

ALTER TABLE "PaySmsSource" ADD CONSTRAINT "PaySmsSource_heartbeat_configuration_check" CHECK (
  ("heartbeatIntervalSeconds" IS NULL OR "heartbeatConfigVersion" >= 1)
  AND ("heartbeatAt" IS NULL OR ("heartbeatIntervalSeconds" IS NOT NULL AND "heartbeatSourceVersion" <= "version"))
);
