# Wallet credit receiver for Mirzabot and Ciro

This separate bot-side extension supports Mirzabot/MirzaPro-compatible sources
and Ciro. It does not activate a live integration or replace the bot's normal
custom gateway. Never send `custom_payment_verify` to resolve an underpaid purchase.

Reviewed upstreams: [Mirzabot ecc9ea5](https://github.com/mahdiMGF2/mirzabot/tree/ecc9ea5120d27510560b7c91c6182144245fc819)
and [Ciro 8b892d9](https://github.com/Alfred-1313/Ciro/tree/8b892d932be651c29ea3f17642129920d10eca1e).
Their public `add_balance` actions lack order-bound idempotency; Ciro's existing
shortfall handler can still buy service using the customer's old balance.
Installed/proprietary variants require compatibility review of their actual
service entry points. A matching name is not proof of a matching implementation.

Installation is a separate deployment action on the BOT server after backup.
PHP8.1+64bit, PDO MySQL, strict SQL mode and InnoDB are required. First preview:

```sh
php install.php --root=/path/to/bot --profile=MIRZA_WALLET_V1
# or --profile=CIRO_WALLET_V1
```

After reviewing the service entry points, stop the bot, cron and PHP workers.
Add `--apply`, reload the workers and run a synthetic no-service trial. The
installer preflights destination conflicts,
stages dependencies with credits disabled and activates only after source writes.
It creates
two small tables, backs up source, guards original service attempts and installs
`/api/mobocom-pay-wallet.php`. It never rewrites payment prices or calls a panel,
Telegram or `DirectPayment`. The endpoint uses the bot API `Token` header,
not BotFather. The receiver's authenticated capability check must pass when
selecting the corresponding wallet profile in MoboCom's existing bot connection.
The public reference sources do not contain the legacy custom gateway verifier;
keep the installed gateway's existing purchase contract separately configured.

The transaction locks the saved payment and customer, verifies original order
price/user, prevents competing service attempts, and commits the exact wallet
increment, unique event and `wallet_credited` disposition together. Identical
replay returns the original result. Changed event/order/money conflicts. Status
lookup never posts credit. A lost response must be reconciled by event ID.
The original requested price is retained. The underpayment response records
wallet credit and a blocked service order.

Ciro support in this version is explicitly IRR collection into an **active IRT
wallet**, with the original order currency also explicitly IRT. Missing currency
or an active USD/inactive IRT wallet refuses without credit; it is not silently
converted. Whole toman and the source's bounded Balance capacity are enforced.
Telegram notifications are not sent by this financial endpoint. Delivery is
confirmed only by the exact stored credit response, not HTTP200 alone.

Keep the ledger and service guards after any credited event. Removing them, or
reverting to unguarded source, can let an old callback fulfill the original order.
After source upgrades, the file fingerprint check disables new wallet credits
until the changed service entry points have been reviewed in a controlled upgrade.
The fresh installer refuses existing receivers or history. Keep both tables
through upgrades and retries. File fingerprints verify the installed guard
files. Review any extra service entry points in a proprietary MirzaPro version.

## Version1 wire contract

All three actions POST strict JSON to the fixed HTTPS path above, with the
existing panel `Token` header. Credentials never appear in the URL or body.
Capabilities body contains exactly `version:1` and
`actions:"wallet_credit_capabilities_v1"`. The successful reply has exactly:

```json
{"version":1,"profile":"MIRZA_WALLET_V1","wallet_only":true,"idempotency":true,"status_query":true,"currency":"IRR","service_guard":true}
```

Use `CIRO_WALLET_V1` for the Ciro profile. A capability is a prerequisite; it does
not prove that a particular customer's credit has happened. Credit body:

```json
{"version":1,"actions":"wallet_credit_v1","delivery_id":"12345678-1234-4123-8123-123456789abc","order_id":"saved-order-123","user_id":"123456789","requested_amount_rial":"750000","received_amount_rial":"740000","credit_amount_rial":"732600","currency":"IRR"}
```

Money and user IDs are positive decimal strings without separators or leading
zeroes; the event is a UUIDv4. Credit must be whole toman, not exceed actual
received gross, and actual gross must be smaller than the original requested
amount. The receiver derives customer/order/price from its saved payment rather
than trusting a claimed user. Requests include `Idempotency-Key` equal to
`delivery_id`. Exact repeated events return the saved result; changed money or
customer/order for the event conflicts. Strict successful proof has exactly:

```json
{"version":1,"delivery_id":"12345678-1234-4123-8123-123456789abc","order_id":"saved-order-123","user_id":"123456789","credit_amount_rial":"732600","currency":"IRR","status":"credited","service_delivered":false}
```

Status lookup sends the same body/binding with
`actions:"wallet_credit_status_v1"`. It cannot increment Balance. A committed
event returns that exact credited proof. A proved absent event returns the same
fields with `status:"not_found"`; MoboCom may retry the same immutable event,
bounded to5 attempts. Other negative, malformed, mismatched, timeout or unknown
results remain unresolved; they never become service success. Manual delivery
confirmation and post-attempt URL/token rebinding are disabled for wallet credit.

MoboCom v1 payment polling/return still reports the original order CANCELLED;
this child financial collection does not emit a normal purchase `payment.paid`
webhook. Existing ordinary full-order approval contracts are unchanged. Only the
verified payer can see the private wallet disposition on the original checkout.
Ordinary MoboCom refund of this child collection is refused until an external
wallet reversal protocol can prove that its customer credit was reversed.

## Version 2 wallet credits

Select `MIRZA_WALLET_V2` or `CIRO_WALLET_V2` on a fresh install to support
overpayments and shortfalls, including when a customer pays the original order
price but misses the fee or unique amount added by MoboCom. Version 2 continues
to accept version 1 underpayment requests. For an installed V1 receiver, keep
the bot and PHP workers stopped during the upgrade. Preview and review before
adding `--apply`.

```sh
php install.php --root=/path/to/bot --profile=MIRZA_WALLET_V2 --upgrade
# or --profile=CIRO_WALLET_V2 --upgrade
```

The upgrade checks the original saved source hashes and backs up the receiver and
its configuration. It adds a disposition column, assigns historical entries
`ALL_WALLET`, and installs the new SQL guards before retiring the V1 guards.
Existing event fingerprints and exact V1 replies remain valid. A failed
upgrade keeps the receiver disabled while retaining the guards and credit
history. Keep the saved backups and inspect the reported error before retrying.
After a V2 credit, preserve the V2 SQL and service guards for its history.

Use the version 2 actions `wallet_credit_capabilities_v2`, `wallet_credit_v2`,
and `wallet_credit_status_v2`. The capability reply adds
`"surplus_after_paid":true`, returns `version:2` and uses the selected V2 profile.
Credit and status requests have the V1 identity and money fields with
`version:2` and an additional `disposition`.

- `ALL_WALLET` requires a pending order with no durable service claim. It
  accepts a positive received amount and credits at most that amount. This applies
  below, at or above the original order price. It records `wallet_credited`.
- `SURPLUS` requires the original order to be paid and to have a durable native
  service claim. The received amount must exceed the original order price. The
  credit is capped at that difference and the order keeps its paid state.
  A service claim records an attempt.

MoboCom waits for the original bot delivery to be recorded as sent before
sending the surplus credit. The panel's configured acknowledgement is the
basis for that delivery status. A native request still running when the
surplus commits can reach a later guarded function and be stopped there.
Review an unresolved service in the bot before attempting recovery.

The credit must be a positive whole toman, while the actual received amount can
include a remainder in rial. Ciro requires an explicitly priced IRT order and
an active IRT wallet in either mode.

```json
{"version":2,"actions":"wallet_credit_v2","delivery_id":"12345678-1234-4123-8123-123456789abc","order_id":"saved-order-123","user_id":"123456789","requested_amount_rial":"750000","received_amount_rial":"760007","credit_amount_rial":"9800","currency":"IRR","disposition":"SURPLUS"}
```

Both credit and status return the bound disposition and paid state. An accepted
`SURPLUS` proof looks like this.

```json
{"version":2,"delivery_id":"12345678-1234-4123-8123-123456789abc","order_id":"saved-order-123","user_id":"123456789","credit_amount_rial":"9800","currency":"IRR","status":"credited","disposition":"SURPLUS","order_paid":true}
```

`ALL_WALLET` uses `order_paid:false`. A status lookup with no matching event
returns `not_found` only if the stated disposition is valid for the saved order.
A changed request for an already recorded order conflicts. The service guard
blocks later native attempts after either wallet disposition.

## Maintained local checks

`node scripts/pay-bot-wallet-receiver.connected.cjs --existing-app` covers both
protocol versions, populated V1 upgrades and service races in the existing
`mobocom-app` development container. It requires PHP CLI with PDO MySQL and
MariaDB CLI/server tools in that container. The test runs as UID 1000 and uses a
private MariaDB socket, a loopback PHP port and a disposable directory under
`/tmp`. The app and its PostgreSQL database remain available. Running without
`--existing-app` is reserved for environments that permit separate test containers.
`node scripts/run-pg-checks.cjs --pay` includes the CMS financial disposition.
`node scripts/run-pg-checks.cjs pay-wallet-upgrade` requires a separate empty
disposable `mobocom_pay_test_*` PostgreSQL database and a non-superuser role;
it compares populated historical financial fields across the additive migration.
These are synthetic local checks, not authorization to install on a live bot.
