# Shipping readiness

| Desk | Operator improvements |
| --- | --- |
| Carriers | Search name or identifier, filter enabled state, carrier type, pricing method and configured delivery area scope. |
| Delivery areas | Search name, identifier, city or province, filter enabled state, shape, completeness and references from carriers or free-shipping rules. |
| Free shipping | Search rules, filter the current window, carrier and area scope, and order by minimum purchase. |
| Basket simulator | Look up a public physical product by literal name or exact localized ID, validate localized coordinates, validate localized quantities, reset the test basket, and filter quote availability. |

Filters preserve the configured order and all current settings. A row outside the active filters can stay visible while it is edited. Carrier references include exclusions. Radius completeness requires a valid origin, and the other shapes use the existing area validation. Rules that apply to every carrier appear when filtering for a named carrier. The minimum sort is for presentation.

The simulator uses the existing catalogue and quote owners, and records no order, invoice, cart, reservation or shipment. The manual preview uses the current draft. Product simulation uses the saved tariffs. The coordinate inputs share the existing bounds for Iran and support Persian and Arabic numerals.

## Local verification and rollback

The new connected suite used freshly migrated PostgreSQL and a non-root app role. Exact lookup and catalogue eligibility, literal wildcard search, area references, free-rule windows, integer quantities, localized coordinates and canonical quote amounts passed. It checked the before/after settings and commerce state. The Store shipping zones and checkout suites, 20 shipping unit tests, TypeScript, source, architecture and security invariants passed.

Chromium verified the four desks at 1440 px light and 390 px dark against the existing port 3000 container. Eight scoped axe scans passed. The browser test used local HTTP for the settings read, catalogue lookup, member-only product exclusion and simulator amount. Browser-only fixtures supplied a draft configuration and two availability outcomes. A direct settings read after the test verified the saved revision and payload. The temporary user and products were removed. React Doctor reported zero errors and 13 warnings.

Revert the application change to restore the previous desk views. This change has no migration or backfill.

## Dispatch in the Store launch card

The Store settings response includes the saved address-based carrier mode and counts of active and scheduled methods from Shipping. When the carrier mode is off, the card reports it as off even when individual methods are enabled in storage. An unreadable carrier configuration has its own unavailable state. The Store response exposes these counts and keeps carrier names, tariffs, and addresses in Shipping.

The launch card reports when address-based shipping is on without an active method. When all active methods use the enabled schedule and its visible window is full, it reports the missing slots. A destination and its cart still need to pass the real quote calculation. The card links to the existing Shipping simulator.

The connected tests `store-purchase-guides.connected.cjs` and `store-ready-first-checkout.connected.cjs` passed on freshly migrated PostgreSQL as UID 1000. They covered saved disabled, empty, mixed and unreadable carrier settings, read-only projection, permissions, and checkout with an exact paid dispatch snapshot. TypeScript, source, architecture, security and scoped React Doctor checks passed. There is no migration or backfill. Revert the Store launch-card change to restore its previous view.

On the existing `mobocom-local / mobocom-app` at port 3000, Chromium checked the real settings read and keyboard navigation to Shipping at 1440 px light and 390 px dark. Browser response fixtures exercised the four status messages with zero scoped axe findings across eight checks. The local browser fixture was removed. Actual routes and tariffs for a real destination remain an operator check.
