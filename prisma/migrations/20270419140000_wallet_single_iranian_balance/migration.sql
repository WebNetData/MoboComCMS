BEGIN;

-- Keep completed ledger entries in their original unit. Move only the current
-- balances so historical receipts, invoice amounts and transaction IDs survive.
LOCK TABLE "WalletAccount" IN SHARE ROW EXCLUSIVE MODE;
INSERT INTO "WalletAccount" ("userId", "currency", "balanceMinor", "withdrawableMinor", "updatedAt")
SELECT "userId", 'IRR', (sum("balanceMinor") * 10)::bigint,
       (sum("withdrawableMinor") * 10)::bigint, CURRENT_TIMESTAMP
FROM "WalletAccount"
WHERE "currency" IN ('IRT', 'TMN')
GROUP BY "userId"
ON CONFLICT ("userId", "currency") DO UPDATE SET
  "balanceMinor" = "WalletAccount"."balanceMinor" + EXCLUDED."balanceMinor",
  "withdrawableMinor" = "WalletAccount"."withdrawableMinor" + EXCLUDED."withdrawableMinor",
  "updatedAt" = CURRENT_TIMESTAMP;

DELETE FROM "WalletAccount" WHERE "currency" IN ('IRT', 'TMN');
ALTER TABLE "WalletAccount" ADD CONSTRAINT "WalletAccount_iranian_unit_check"
  CHECK ("currency" NOT IN ('IRT', 'TMN'));

COMMIT;
