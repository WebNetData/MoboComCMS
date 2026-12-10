# Service delivery operations

The existing Services page serves two desks. The forms desk finds services by title, slug or exact ID, filters publication, payment configuration and waiting work, and can rank by waiting volume. The store desk finds service products by name, slug or exact ID, filters active state, configured pricing and paid work waiting for delivery, and can rank by waiting volume. Both use the authorized rows already returned by Services.

The download reports desk searches link label or exact ID, filters issue reason, owner section and link status, and ranks by volume or recency. Results cover the stored open reports and display up to six matching reports per link. The Link Health desk filters stored status, source type, schedule state and consecutive failures, and sorts by due time or last check. Both desks use bounded pages and keep their current permissions.

The new reads work from PostgreSQL observations and reports. The existing worker and command routes continue to own checks, resolution and scheduling.

The Services controls use the existing authorized result, including the Store desk's 200-row cap. Global totals keep their original meaning. Reports and observations page at 20 rows. A reason filter sets the report count and notes on each row, and resolution still applies to all open reports for the selected link. The paginated report view returns a link identifier and member flag for triage. The previous GET contracts remain available to their current callers.

## Verification and rollback

The new connected suite used a freshly migrated PostgreSQL database and a non-root app role. It checked the combined filters, service scopes, canonical prices, unpaid and spam handling, exact report totals, a 21-link queue, disabled links, both observation source types, scheduled and never-checked rows, and zero calls to the probe or job queue during reads. The existing site-demand/shared-cart/link-health, dashboard service-ordering, and Store order-services suites passed. TypeScript, source, architecture and security invariant checks passed.

Chromium used the existing `mobocom-local / mobocom-app` at port 3000 with synthetic data. All four desks were exercised at 1440 px light and 390 px dark, with zero violations in eight scoped axe scans and no page-level horizontal overflow. Changing observation filters preserved the unsaved settings draft. The synthetic rows were removed. React Doctor found zero errors and 21 warnings in the five-file scoped check.

Reverting the application change restores the prior desk views. This change has no migration or backfill.
