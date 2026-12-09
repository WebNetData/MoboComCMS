Current continuation2026-12-09: [reviewed wallet checkout and owner-confirmed toman pricing](CHECKOUT.md). Default sales off; historical private-pilot exclusions below describe their original slice.

# Core + Magazine private subscription pilot

## Funded checkout acceptance — 2026-12-09

Continue merged PR579/main41ba3923 in
`.mobocom/commercial-platform-funding-20261209`, branch
`feat/platform-funded-checkout-2026-12-09`. The owner authorized completing and
testing Wallet funding through subscription issuance on the existing local app.
Use the existing Wallet -> Invoice -> Mellat callback -> canonical atomic
settlement/Wallet credit -> Repository checkout. Do not duplicate financial,
identity, gateway or receipt owners. No schema/API/provider contract change.

In the guarded owned nonroot/no.env lifecycle, monthly/yearly users start at zero.
Each starts a 200m IRT top-up through actual Wallet UI/API; the existing Mellat
adapter sends exactly2b IRR. Only the bank is simulated: a temporary UID1000
loopback SOAP fixture uses the existing MELLAT_API_URL override in the owned Next
child, plus an explicitly labelled intercepted bank form. Application endpoints,
callback, PostgreSQL, invoice claims, WalletTx and Payment are real. No external
bank request, real credential/fund, normal startup/config/production route or
persistent service changes. Simulator failure closes the owned server; cleanup
and original data/env/mount restoration remain mandatory.

Assert pending invoice/ledger and zero initial credit, successful confirmation
with one PAID invoice/CONFIRMED payment/DONE top-up and exact canonical IRR balance,
then the existing monthly buy/renew/yearly buy and durable licenses/receipts.
Reject cancelled/unknown/wrong-order/invalid-reference verification without credit;
ignore caller amount claims in favour of stored invoice amounts. Exercise explicit
same-key top-up recovery, duplicate/concurrent/lost-response callbacks and one
simulated lost verify response resolved by inquiry. Neither a retry nor a forged
callback may create another credit/payment. Check current account/Origin and own
invoice access. Bank simulation establishes only local contract/integration proof.

Only proposed product delta: owned public WALLET_TOPUP invoices return to the
canonical Wallet through checkoutPath, preserving Cloud, staff and non-top-up
routing/guards and existing SDS/RTL visuals. No arbitrary redirect or automatic
purchase. Actual site sales remainOFF, approved prices8m/80m toman. Validate
connected units/currency/checkout invariants, real browser/a11y1440/390 light/dark,
recovery and original financial hashes; record actual evidence before publication.
Rollback is source/test-only, retaining all original financial history. Live bank,
full production release and public-sale approval remain separate.

The existing Repository vendor issues a private one-site subscription for an
active account that an authorized operator selects by its canonical user ID.
It supports one or twelve calendar months in UTC, preserving time of day and
clamping month-end dates. A renewal uses the same license, key, and period. It
claims the previously displayed end date and refuses stale or revoked requests.
If the period ended, renewal starts from the current date. The existing update
window can be extended independently. Neither expiry nor revocation changes the
installed Core, Magazine, data, backups, or exports.

The private product uses the reserved slug `mobocom-core-magazine` in the
existing Repository. Product grants and renewal require the existing vendor
transaction and audit authority. The ordinary package catalog, archive upload
and wallet purchase leave this SKU unpublished. Price, payment collection,
automatic renewal, staging allowances, and a public delivery channel require
their commercial contract and artifact approval before public offers.

Use the existing host-bound signed Repository certificate. The private SKU
requires the signed subscription term and use deadline. Certificate refresh
and paid-use expiry are distinct. Revoked licenses and old unsigned/missing
claims cannot establish current subscription status. Expiry is observational
on the installed site. No global installation gate is added.

Acceptance covers monthly and yearly issuance, month-end, owner binding,
scope denial, revocation, tampered certificate, stale and concurrent renewal,
legacy license retention and rejection of the SKU through package purchase
and archive paths. Rollback keeps additive fields, audit history and any
issued keys. Use the existing Repository rather than a second license store.


## Publication checkpoint — 2026-12-08

The owner requested publishing the existing implementation for review. Branch `feat/commercial-core-magazine-2026-12-08` is based on main `4eed6b0c`. This is a Draft, not approval for commercial launch. Existing local evidence includes 18 scoped unit tests, full TypeScript, schema/money invariants, migration-manifest checks and Docker HTTP/browser smoke. Those browser checks prove the existing site starts, not a complete subscription operator journey.

At publication the maintained `repository-platform-plan.connected.cjs` failed because the fixture omitted the license email while lookup used the owner email. The schema default is an empty string, not SQL NULL; the earlier NULL diagnosis was inaccurate. A diagnostic populated-email copy passed, but was not accepted as the legacy regression. The fix and source acceptance evidence are recorded below; public redistribution approval remains a launch requirement. Prices, payment collection, auto-renewal and public delivery remain outside this private pilot. No production certification, merge or release is claimed.

## Source acceptance fixes — 2026-12-08

Both private operator entrypoints reject missing context with 403 before using the existing canonical vendor transaction. Renewal also requires the reserved `mobocom-core-magazine` product slug, rather than accepting every PLATFORM product. No shared legacy authority contract, schema, migration or transaction layer was replaced. The connected regression retains the legacy email as `''`, searches its unique note and separately asserts populated-email search.

Run `node scripts/run-pg-checks.cjs repository-platform-plan repository-vendor-licenses repository-license-map repository-license-owner repository-vendor-admin repository-entitlement`. All six passed on a fresh PostgreSQL 17 database after all 298 migrations, as Linux UID1000 and a non-superuser owner, without .env or customer data. Eighteen tests in `repository.test.cjs` and `release-distribution-audit.test.cjs` plus full `tsc --noEmit --incremental false` passed. Tests include current permission revocation, strict Audit failure rollback, exactly one winning grant/renew under concurrency, foreign-SKU refusal without date/Audit changes and historical license retention. The foreign-SKU assertion failed before its fix. Removing the context guards in an isolated snapshot caused the expected regression failure; restoring them passed. Synthetic databases and roles were dropped afterward.

Qwen Thinking reviewed the supplied implementation/verification evidence with no remaining concrete findings; it did not independently execute tests. Sol independently reviewed the canonical transaction/permission/Audit boundary and executed the checks. No new operator UI is added: the earlier site-start browser smoke is not a full operator journey. This private source slice may be reviewed for merge; it does not authorize public sales, prices, collection, auto-renewal, public delivery or redistribution rights. Roll back source while retaining additive fields, issued keys and Audit history.

## Private operator interface — 2026-12-08

Owner requested continuing commercial development after merging PRs #571–573.
Branch `feat/commercial-platform-operator-2026-12-08` starts at main `b163b7ca`.
This slice connects the tested private subscription commands to the existing
`/admin/repository/licenses` operator page. Repository remains the owner; canonical
Identity numeric UserId, `repository.manage` OR `settings.manage`, existing module
and Origin guards, Serializable claims and strict Audit remain authoritative.
No schema, permission registry, public route or dependency change is planned.

The operator opens a distinct manual subscription form, enters the active account
ID, one/twelve-month term and required reason, then receives the actual generated
key. The UI keeps keys in page state only. The license row shows the stored use
deadline/period independently of its update window; missing legacy claims are not
inferred from update dates. Renewal reviews the current stored cutoff, requires
explicit acknowledgment and sends that exact cutoff once. A changed row clears
the prior review. Busy controls and a synchronous lock prevent double submission.
After a failure, an explicit refresh/review is required before another manual
decision; a network failure is not proof that the write was absent.

Preserve legacy free grants, revoke/reactivate and site-release controls. Keep
generic update-window extension separate from period renewal. Platform revocation
copy must preserve the contract that installed code/data are retained. The private
product remains unpublished; prices, billing, auto-renewal and public distribution
remain subsequent commercial-contract work.

UI direction: extend the existing wide RTL Repository shell, SDS/MoboCom semantic
form/card/table styles and Persian typography. Use explicit field labels, concise
private-pilot explanation, visible busy/error/success/empty/revoked/expired states,
keyboard confirmation/cancel and focus return. Figma frames are not connected in
this session; checked-in primitives and current Admin baseline are authoritative.

Acceptance: maintained browser regression exercises manual 1/12-month issuance,
exact-cutoff renewal, changed/stale acknowledgment, ambiguous-failure blocking,
current permission denial and legacy controls. Browser requests send Origin for
mutations. Use synthetic owned local fixtures, never customer data, and clean up
only owned IDs. Check 1440 light/dark and 390 for layout, keyboard/focus, errors and
scoped axe. Independently run registered `repository-platform-plan` plus relevant
Repository unit/connected regressions on a fresh PostgreSQL DB without .env as
non-root/non-superuser; run types, affected React Doctor and focused source/security
checks. Report executed evidence separately from Qwen review claims.

Develop/test on the existing `mobocom-local / mobocom-app` at localhost:3000;
source stays in this Git worktree. Preserve current DB/storage/env and the single
running development server. Synchronize named files and verify parity before
browser checks. After acceptance, commit/push and open a PR to main; owner merges.
Rollback removes the UI slice while retaining issued licenses, keys and Audit.

### Operator acceptance result — 2026-12-09

The scoped implementation and actual checks above completed locally. See
[the verified handoff](../../agent/handoffs/COMMERCIAL_MODULARITY.md#private-subscription-operator-interface--verified2026-12-09)
for exact exercised flows, negative regression, cleanup/reference proof, one
reviewed Doctor maintainability warning, execution-path limits and rollback.
Public commercial launch remains a separate contract; the owner merges the PR.
