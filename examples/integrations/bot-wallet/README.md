# Wallet-only underpayment receiver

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

After reviewing the service entry points, add `--apply`, reload the PHP workers
and run a synthetic no-service trial. The installer preflights destination conflicts,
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
The original requested price is retained, and the original order is never
reported as a successful service purchase.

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
The fresh installer refuses existing receivers/history; do not overwrite or delete
the two tables to reset installation or retry money. File fingerprints and synthetic
fixtures do not certify every path in an installed proprietary MirzaPro version.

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

## Maintained local checks

`node scripts/pay-bot-wallet-receiver.connected.cjs` runs isolated unprivileged
PHP/MariaDB protocol/service-race fixtures and removes its containers/network.
`node scripts/run-pg-checks.cjs --pay` includes the CMS financial disposition.
`node scripts/run-pg-checks.cjs pay-wallet-upgrade` requires a separate empty
disposable `mobocom_pay_test_*` PostgreSQL database and a non-superuser role;
it compares populated historical financial fields across the additive migration.
These are synthetic local checks, not authorization to install on a live bot.
