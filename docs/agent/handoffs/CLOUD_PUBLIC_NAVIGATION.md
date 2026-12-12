# Shared Cloud address — 2026-12-12

On `feat/nova-journal-controls`, open `/admin/sections/hosting` and set
one first-party hostname after DNS and TLS point to the existing site.
For `cloud.mobocom.net`, the public catalogue uses the root, `/hosting`,
`/servers` and `/domains`. Clearing the field restores main-site links.
The existing section-host setting, permission, origin, revision and audit
checks own this change. Existing service host records are retained for
bookmarks. When the shared host is configured those hosts redirect their
landing pages to the corresponding Cloud address.

The site module supplies the public entry addresses to the existing Link
provider. Only exact catalogue links and their configured aliases use them.
The logo on Cloud returns to the main site. Authentication and the customer
workspace keep their main-site routing. Main-site canonical URLs, the
noindex policy on entry hosts and existing internal paths are unchanged.
Do not delete the Hosting manifest routes or migrate stored menu entries.

Local checks covered a disposable PostgreSQL database with
`scripts/section-hosts.connected.cjs`, routing units, and a browser fixture
using the settings page and Link provider with synthetic settings. The
fixture verified input validation, preview at 390 and 1240px, save and
clear payloads, and Cloud, home, private and API link targets. The connected
test checks the actual maintenance document request, section, status and
retry headers. No live DNS, certificate or production settings were changed.
Clear the shared host before reverting code if a return to the original
main-site navigation is needed. No database migration is required.

## Public Cloud navigation and1.7.14 — 2026-11-10

From owner-merged PR403/main102616f6. SiteConfig/SiteLink, the existing
NavigationBranch and theme headers remain the owners. Hosting retains module,
service, catalogue and checkout authority. Six editable destinations under a
three-column Cloud mega menu; the branch is placed after Shop (or Home) without
reordering existing items. Module-off removes the public branch and preserves data.

New defaults cover fresh installs. Migration20270227120000 adds only a missing
branch to stored navigation, under a row lock. Existing nested/hidden/custom Cloud
links, malformed input and menus without seven free entries are kept. No runtime
reinsertion: future owner removal/visibility edits remain effective. Migration
metadata is sealed in1.7.14 beside the previously merged optional popup-template
column;180 migrations total and all178 previously published hashes unchanged.

Actual mobile verification found Escape closing both nested submenu and drawer;
the theme now respects consumed Escape events and restores launcher focus when
the drawer itself closes. No visual redesign or new renderer. The real installed
config also retained an obsolete plugin key: Site PUT now permits only its exact
unchanged stored value inside the existing claimed/audited transaction. New or
changed unknown plugin keys still return400; module activation stays exclusively
with Extensions. Existing Origin, permission, stale revision and audit rules remain.

Executed feature evidence: two focused menu units; exact SQL in an isolated
PostgreSQL Setting table (preservation, order, parity, repeat, nested-hidden,
capacity, invalid JSON/tree and missing row); native navigation-control check on
a fresh180-migration database including the new legacy-key200/unknown-key400
cases. Scoped TypeScript, architecture, manifest checks passed. Four actual
1440/390 light/dark menu views: six destinations, keyboard, nested Escape,
navigation to the existing Hosting page and scoped axe0. Actual Admin API
hide/reload/restore succeeded. The mobile CSS decorative arrow adds a suffix to
the accessible link name; the harness uses the actual destination. Initial cold
hydration and an unregistered native command were corrected without weakening
product checks. Affected theme React Doctor:0 errors/four reviewed existing
warnings; no suppressions added. Local SAST/leaks and release receipts live under
ignored `.mobocom/cloud-public-nav` and `.mobocom/release-1.7.14`.

Release preparation uses the original publisher and immutable1.7.13 updater
admission. Exact-source production build, upgrade/HTTPS smoke and asset download
receipts must complete before stable/latest. Feature evidence already attached
to merged PR390–403 is reused; a full-suite rerun or hosted dispatch is not part
of this request. Owner merges the combined navigation/version PR before stable
publication; no VPS deployment. Roll back code while retaining the added column,
menu and service data. The owner can edit the branch from Studio menus; a full or
invalid old menu needs deliberate repair rather than silent replacement.

Cloud customer workspace continuation: public Cloud pages remain protected;
private `/cloud/dashboard` uses canonical Identity/Hosting guards and existing
Billing/Support/Wallet owners. The earlier public navigation and service-ordering
history stays in [Cloud public navigation](CLOUD_PUBLIC_NAVIGATION.md) and
[Hosting/Cloud](HOSTING_CLOUD.md). Current local evidence and pending browser,
gate and cleanup confirmation are in [Cloud workspace](CLOUD_WORKSPACE.md).
