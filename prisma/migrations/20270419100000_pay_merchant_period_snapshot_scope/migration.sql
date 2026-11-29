BEGIN;
CREATE FUNCTION "mobocom_pay_period_snapshot_scope"() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE book "PayFinancialPeriod";
BEGIN
  SELECT * INTO book FROM "PayFinancialPeriod" WHERE id=NEW."periodId";
  IF book."merchantId" IS NOT NULL AND (
    NEW.action NOT IN ('CLOSE', 'CORRECT')
    OR NEW.version <> book.version
    OR (NEW.snapshot::jsonb->>'scopeKey') IS DISTINCT FROM book."scopeKey"
    OR (NEW.snapshot::jsonb #>> '{report,from}') IS DISTINCT FROM book."fromDay"
    OR (NEW.snapshot::jsonb #>> '{report,to}') IS DISTINCT FROM book."toDay"
  ) THEN RAISE EXCEPTION 'merchant financial snapshot scope does not match period' USING ERRCODE = '23514'; END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER "PayFinancialPeriodRevision_snapshot_scope" BEFORE INSERT ON "PayFinancialPeriodRevision"
FOR EACH ROW EXECUTE FUNCTION "mobocom_pay_period_snapshot_scope"();
COMMIT;
