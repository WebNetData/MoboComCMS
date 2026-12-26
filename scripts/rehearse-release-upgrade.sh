#!/usr/bin/env bash
set -euo pipefail

version=$(node -p "require('./package.json').version")
previous=$(node -e '
  const { releases, unreleased } = require("./prisma/release-manifest.json")
  const versions = Object.keys(releases)
  if (versions.at(-1) !== process.argv[1] || unreleased.length || versions.length < 2) process.exit(1)
  console.log(versions.at(-2))
' "$version")
source_tag="v$previous"
test_db=mobocom_release_test
rollback_db=mobocom_release_rollback_test
work=$(mktemp -d)
trap 'rm -rf -- "$work"' EXIT

node scripts/release-migrations.cjs
git archive "$source_tag" prisma | tar -xf - -C "$work"
db() {
  docker exec -i "${RELEASE_POSTGRES_CONTAINER:?}" psql -X -v ON_ERROR_STOP=1 -At -U ci -d "$@"
}
migration_count() {
  db "$1" -c 'SELECT count(*) FROM "_prisma_migrations" WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL'
}

npx --no-install prisma migrate deploy --schema "$work/prisma/schema.postgresql.prisma"
before_count=$(migration_count "$test_db")
expected_before=$(find "$work/prisma/migrations" -name migration.sql | wc -l)
test "$before_count" -eq "$expected_before"
db "$test_db" <<'SQL'
BEGIN;
INSERT INTO "User" (id, email, name, "passwordHash")
VALUES (-101, 'release-upgrade@example.test', 'Release fixture', 'unusable-fixture-password-hash');
INSERT INTO "Order" (id, "userId", "totalAmount", "totalMinor", status) VALUES (-102, -101, 12.50, 1250, 'PENDING');
INSERT INTO "WalletAccount" (id, "userId", currency, "balanceMinor") VALUES (-103, -101, 'USD', 3450);
INSERT INTO "WalletTx" (id, "userId", amount, "amountMinor", "balanceAfter", "balanceAfterMinor", "idempotencyKey")
VALUES (-104, -101, 34.50, 3450, 34.50, 3450, 'release-fixture-wallet');
INSERT INTO "LoyaltyAccount" ("userId", balance, lifetime) VALUES (-101, 37, 90);
INSERT INTO "LoyaltyEntry" (id, "userId", points, kind, "idempotencyKey") VALUES
  (-105, -101, 90, 'BONUS', 'release-fixture-loyalty-credit'),
  (-106, -101, -53, 'REDEEM', 'release-fixture-loyalty-debit');
INSERT INTO "Setting" (key, value) VALUES ('release-upgrade.fixture', '{"keep":true}');
COMMIT;
SQL

snapshot() {
  db "$1" <<'SQL'
SELECT email, name, status FROM "User" WHERE id = -101;
SELECT "userId", "totalMinor", currency, status FROM "Order" WHERE id = -102;
SELECT "userId", currency, "balanceMinor" FROM "WalletAccount" WHERE id = -103;
SELECT "userId", "amountMinor", "balanceAfterMinor", type, status FROM "WalletTx" WHERE id = -104;
SELECT "userId", balance, lifetime FROM "LoyaltyAccount" WHERE "userId" = -101;
SELECT "userId", points, kind, "idempotencyKey" FROM "LoyaltyEntry" WHERE id IN (-105, -106) ORDER BY id;
SELECT value FROM "Setting" WHERE key = 'release-upgrade.fixture';
SQL
}

snapshot "$test_db" > "$work/expected"
test "$(wc -l < "$work/expected")" -eq 8
docker exec "$RELEASE_POSTGRES_CONTAINER" pg_dump -Fc -U ci "$test_db" > "$work/previous.dump"
npm run deploy:migrate
after_count=$(migration_count "$test_db")
expected_after=$(find prisma/migrations -name migration.sql | wc -l)
test "$after_count" -eq "$expected_after"
snapshot "$test_db" > "$work/upgraded"
cmp "$work/expected" "$work/upgraded"

npm run deploy:migrate
test "$(migration_count "$test_db")" -eq "$after_count"

db postgres -c 'CREATE DATABASE mobocom_release_rollback_test'
docker exec -i "$RELEASE_POSTGRES_CONTAINER" pg_restore --exit-on-error -U ci -d "$rollback_db" < "$work/previous.dump"
test "$(migration_count "$rollback_db")" -eq "$before_count"
snapshot "$rollback_db" > "$work/restored"
cmp "$work/expected" "$work/restored"

printf 'Upgrade %s to %s preserved fixture data (%s to %s migrations). Repeat and backup recovery passed.\n' \
  "$previous" "$version" "$before_count" "$after_count"
