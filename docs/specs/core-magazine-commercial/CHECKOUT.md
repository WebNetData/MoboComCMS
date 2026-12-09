تصمیم جاری عرضهٔ اول: [میزبانی توسط موبوکام](HOSTED_LAUNCH.md).

Continuation2026-12-09 after merged PR575: [read-only receipt tracking and real HTTP browser acceptance](RECEIPTS.md).

# Core + Magazine wallet checkout — owner2026-12-09

Authoritative source: `feat/commercial-platform-checkout-2026-12-09`, worktree
`.mobocom/commercial-platform-checkout-20261209`, from merged main `157ad0df` / PR574.
The owner confirmed **8,000,000 toman monthly and 80,000,000 toman yearly**.
These are configurable defaults, currency `IRT`, not rial. The canonical Wallet
records the respective debits as 80,000,000 and 800,000,000 `IRR` minor units.
Sales default **off**. This implementation does not activate a live offer.

## Owners and persisted facts

Repository owns the reserved unpublished `mobocom-core-magazine` PLATFORM SKU,
one-site licenses, period claims and successful-operation receipts. Its shared
private SKU helper serves both manual grants and paid commands; creation is
transactional, never catalog publication. Generic package purchase, uploads,
installation and ZIP delivery remain excluded for PLATFORM. A license is a use
entitlement, not approval to redistribute the Core installation archive.

Canonical Identity, Settings, Wallet and strict Audit remain authoritative.
No second balance, payment gateway, identity, invoice, order or queue is created.
`repository.platform-commerce.v1` is an uncached Repository pricing value managed
by `Settings.updateJsonSetting`; it preserves unknown stored fields and checks
the displayed revision and current `repository.manage` OR `settings.manage`.
Legacy vendor settings are unchanged. Both vendor and sale switches must permit
new charges. Malformed persisted values fail closed and are never silently reset.

Additive migration299, `20270527120000_repository_platform_commerce`, creates
immutable `RepoPlatformPurchase` completion records. Each references a canonical
DONE/PURCHASE WalletTx and the license, with frozen term, price, currency, old/new
cutoff and request fingerprints. WalletTx is unique; `(userId, requestId)` is
unique; a license has many receipts. Restrictive FKs retain history. PostgreSQL
checks the exact owner, IRR amount, reserved SKU, term, final cutoff and canonical
wallet idempotency key before insertion. Update/delete are forbidden. Never
delete receipts to clean up an issued customer license or to repeat a payment.

## Same-process API contract

`GET /api/repo/platform` returns the authenticated offer, current account ID,
canonical spendable balance in toman and stored license claims. Multiple ACTIVE
or incompatible legacy claims make the offer unavailable; terms are not guessed.
An explicitly REVOKED history DTO is not renewable. Module/current-user guards
always apply. Responses are private/no-store.

`GET /api/repo/platform?requestId=<nonce>` returns `{receipt:null|receipt}` for
the current account only, including with vendor or sale switched off. Receipt
lookup is read-only and `repeated=false`; actual idempotent POST replay is true.

`POST /api/repo/platform` requires a nonempty same-site Origin, bounded16KiB JSON,
strict IP limit30/minute and `X-Platform-Account` matching the freshly resolved
authenticated account. GET uses a strict120/minute limit. JSON command fields:

- `requestId`: exact URL-safe8–64 characters, never normalized/truncated.
- `operation`: `BUY` or `RENEW`; `months`: numeric1 or12; `quoteHash`:64lowerhex.
- RENEW additionally requires owned `licenseId` and exact UTC-millisecond
  `expectedUntil`. BUY refuses these fields. Unknown keys/userId/amount refuse.

Response is `{receipt}`; no key, secret or request fingerprint is exposed.
401=current authentication,403=Origin/authority,404=module unavailable,
402=insufficient funds,409=stale/disabled/conflicting/orphan operation,
413=body limit,422=invalid command,429=rate limit. Unexpected failures remain500.
Admin uses the existing `/api/admin/repository` GET `view=platform-pricing` and
POST `op=platform.pricing`, complete `pricing`, and its displayed `version`.

## Transaction and recovery rules

Each purchase/renewal is one Serializable transaction: fresh auth/module/account
binding; owned receipt lookup; nonce fingerprint validation; current switches and
quote; SKU/period guards; license claim/issuance; canonical Wallet debit and exact
ledger proof; receipt; strict Audit. Any failure rolls all changes back. An orphan
wallet key without a receipt refuses rather than granting or charging again.
Only whole rolled-back database transactions retry P2034/P2002, at most3additional
attempts, with15s transaction/10s acquisition bounds. No provider or other external
side effect occurs inside them. This is separate from the Cline read-only policy.

BUY refuses any existing ACTIVE reserved license, including an expired one.
RENEW retains the same term and claims the exact displayed cutoff with updateMany
and count1. Expired periods restart now; otherwise extend the existing end by
calendar months. Keys, original source, original paid amount and creation date
remain; the new receipt records the new charge. Update windows only move forward.
Repository revenue includes renewals once without rewriting original license prices.

Customer UI lives at `/dashboard/licenses`; operator pricing is in existing
`/admin/repository/settings`. Both extend current SDS/MoboCom components, RTL and
light/dark styles. Purchase reviews amount/term/site limit before explicit payment;
there is no automatic renewal. The pending nonce/review terms are per-account
sessionStorage data, never a license key. The server account header prevents a
changed session from paying another account's draft. Unknown outcomes retain the
same operation for explicit receipt lookup or same-command retry after reload.
Known first-attempt business rejection permits a fresh review; no automatic POST.
Pending displayed prices come from the server quote, not stored display metadata.
If an unknown operation cannot resolve after a price/policy change, retain its
nonce for operator review; do not silently discard/replay it with a new cutoff.

## Verification and release boundary

Executed evidence and limits are in
[the handoff](../../agent/handoffs/COMMERCIAL_MODULARITY.md).
Pure unit checks: `node --test scripts/repository-platform-commerce.test.cjs`.
Connected check: `node scripts/run-pg-checks.cjs repository-platform-commerce`,
only on a disposable `mobocom_checkout_db_<hex>` database/role, UID!=0, no.env.
It retains synthetic money history until the whole owned DB is dropped.
Historical upgrade uses `repository-platform-commerce-upgrade.connected.cjs`
before298→299/after, with the same owned-database guard. Existing Repository
grant/license-owner/vendor regressions run separately before retained receipts.

`node scripts/repository-platform-commerce.browser.cjs` uses actual localhost UI,
owned nonfinancial identities and explicit page transport contract fixtures for
payment actions. Its default/Origin/permission HTTP probes are real server calls.
It does not prove a live browser-to-wallet payment; the real handlers/Wallet/
Identity/Audit are exercised separately on PostgreSQL. No live Pay/provider,
production build, complete Pay release suite or redistribution approval is claimed.

Rollback: switch sales off, review pending nonces and retain additive schema,
wallet history, license keys/cutoffs, receipts and Audit. Roll back compatible code
only; never downgrade the database or delete financial history. Owner merges and
deploys; this local implementation is not production launch authorization.
