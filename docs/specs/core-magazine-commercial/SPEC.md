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

The maintained `repository-platform-plan.connected.cjs` fails its legacy fixture because the stored license email is null while the search uses that email. A diagnostic copy populated only the synthetic email and passed; the maintained test is unchanged and remains a merge blocker. Complete the intended legacy case, independent security/transaction review, test-runner registration and redistribution-rights/BOM review before readiness promotion. Prices, payment collection, auto-renewal and public delivery remain outside this private pilot. No production certification, merge or release is claimed.
