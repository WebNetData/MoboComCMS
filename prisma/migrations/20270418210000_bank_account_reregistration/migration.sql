CREATE OR REPLACE FUNCTION mobocom_dedicated_bank_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND OLD."collectionUse" = 'MOBOCOM_PAY' AND
    ROW(NEW."accountNumber", NEW."cardNumber", NEW."sheba") IS DISTINCT FROM
    ROW(OLD."accountNumber", OLD."cardNumber", OLD."sheba") THEN
    RAISE EXCEPTION 'dedicated bank identity is immutable';
  END IF;
  IF TG_OP = 'UPDATE' AND NEW."collectionUse" IS DISTINCT FROM OLD."collectionUse" THEN
    IF NEW."archivedAt" IS NOT NULL OR OLD."archivedAt" IS NOT NULL THEN
      RAISE EXCEPTION 'archived bank purpose cannot change';
    END IF;
    IF EXISTS (
      SELECT 1 FROM "PaymentReceipt" r JOIN "Invoice" i ON i."id" = r."invoiceId"
      WHERE r."bankAccountId" = OLD."id" AND r."status" = 'PENDING' AND i."status" = 'UNPAID'
    ) OR EXISTS (
      SELECT 1 FROM "PayPayment" p
      WHERE (p."bankAccountId" = OLD."id" OR p."assignedBankAccountId" = OLD."id")
        AND p."status" = 'PENDING' AND p."expiresAt" > CURRENT_TIMESTAMP
    ) OR EXISTS (
      SELECT 1 FROM "PayBaleCollection" c JOIN "Invoice" i ON i."id" = c."invoiceId"
      LEFT JOIN "PayTransferReview" r ON r."noticeId" = c."noticeId"
      WHERE c."bankAccountId" = OLD."id" AND i."status" = 'UNPAID' AND (
        (c."status" = 'PENDING' AND c."expiresAt" > CURRENT_TIMESTAMP)
        OR c."status" = 'UNDER_REVIEW'
        OR (c."status" = 'REVIEW' AND (r."noticeId" IS NULL OR r."status" = 'OPEN'))
        OR EXISTS (SELECT 1 FROM "PayTransferReview" linked WHERE linked."collectionId" = c."id" AND linked."status" = 'OPEN')
      )
    ) THEN
      RAISE EXCEPTION 'bank account purpose has open payments';
    END IF;
  END IF;
  IF NEW."collectionUse" = 'MOBOCOM_PAY' AND NEW."accountNumber" !~ '^[0-9]{6,30}$' THEN
    RAISE EXCEPTION 'dedicated collection account requires an 6 to 30 digit account';
  END IF;
  PERFORM pg_advisory_xact_lock(1885432165, 1);
  -- Archived rows retain their identity for historical reconciliation.
  -- Duplicate dedicated identities are still forbidden across operational rows.
  IF NEW."archivedAt" IS NULL AND EXISTS (
    SELECT 1 FROM "BankAccount" b WHERE b."id" <> NEW."id" AND b."archivedAt" IS NULL
    AND (b."collectionUse" = 'MOBOCOM_PAY' OR NEW."collectionUse" = 'MOBOCOM_PAY')
    AND ((mobocom_bank_digits(NEW."accountNumber") <> '' AND mobocom_bank_digits(b."accountNumber") = mobocom_bank_digits(NEW."accountNumber"))
      OR (mobocom_bank_digits(NEW."cardNumber") <> '' AND mobocom_bank_digits(b."cardNumber") = mobocom_bank_digits(NEW."cardNumber"))
      OR (mobocom_bank_digits(NEW."sheba") <> '' AND mobocom_bank_digits(b."sheba") = mobocom_bank_digits(NEW."sheba")))) THEN
    RAISE EXCEPTION 'dedicated bank identity cannot be aliased or exposed through another account';
  END IF;
  RETURN NEW;
END $$;
