# Core + Magazine private subscription pilot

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
