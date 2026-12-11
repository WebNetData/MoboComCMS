# Store development pack

The existing Store, Shipping, Catalog, Billing and Analytics owners keep their routes, records and permissions.

| Area | Behavior and acceptance |
|---|---|
| Order changes | The owner of a paid physical order previews the exact shipping difference before requesting an address change. Dispatch holds and a stale quote prevent application. Store keeps its shipping adjustment policy and immutable paid invoice. A delivery appointment change uses the existing capacity owner. |
| Delivery exceptions | Fulfillment lists late, failed and returned physical shipments for the authorized staff scope. Customers see the recorded retry and a way to ask Support for another arrangement. |
| Returns | The existing return request shows inspection, receipt, refund and replacement milestones backed by persisted events and the linked exchange order. |
| Restock notices | An alert links to its active variant. Finite stock limits each round of notices, and audience rules are checked at subscription and delivery. |
| Compatibility | Existing exact model records drive a Store listing of confirmed compatible products, preserving normal publication and audience visibility. Unverified models remain unknown. |
| Bundles | A customer chooses permitted variants per component. Store prices the entire selection and validates it again within the atomic cart operation. |
| Supply planning | Inventory shows per-variant demand, current stock and incoming purchase quantities to authorized staff. A suggested quantity is advisory and creates no purchase automatically. |
| Order contribution | Store composes recorded settlement, refund, product and delivery costs in each original currency. Incomplete costs leave contribution unknown. |
| Catalog quality | Catalog's existing report locates incomplete variants and feed readiness issues and links to the corresponding editor section. Public validation remains compatible with existing products. |
| Checkout funnel | Analytics adds only bounded coarse steps to the existing device breakdown. Payment uses the existing settled invoice facts. Stage totals are aggregate events. |

Use the connected PostgreSQL fixture for reads, state claims and compatibility, and verify visible interactions with the existing local application. Keep database changes additive and reversible.

## Operation

- The customer can immediately confirm a same-fee address change. A different
  fee follows the existing staff approval and store-paid difference policy.
  Delivery appointments move within the existing schedule and booking capacity.
- A physical exchange request records the customer's preference. Staff can
  link the existing replacement sale after processing the return. The customer
  can open a replacement order only when it belongs to their account.
- Restock rounds cap scarce notices per product and variant for 24 hours.
  PostgreSQL serializes the production of notices for the same product.
- Bundle discounts apply to an exact cart of eligible physical items and
  quantities. A coupon takes precedence. Storefront's existing bundle toggle
  controls the offer, and checkout rechecks the rule and exact amount.
- Supply planning counts recently settled units, outstanding purchases and
  active alerts. It subtracts purchases due by the planning horizon and
  pre-fills a draft directly in the existing purchase tool.
- The order contribution report retains unknown costs and keeps amounts in the
  invoice currency. It does not allocate shared carrier cost across orders.
  Funnel ratios use aggregate events by device and never imply person-level
  attribution.

The additive migration adds a return preference, bundle discount and variant
selection setting, each with a legacy-safe default. Reverting the application
source can leave these columns in place.

## Verification

The development-pack scenario passed in authorized disposable PostgreSQL,
including an address change, booking capacity update, a resolved delivery
exception, exchange preference, parallel restock claims, exact compatibility,
stale bundle discount rejection, stock planning, contribution, catalog quality
and coarse funnel stages. The fixed bundle, delivery amendments, funnel and
shipping checkout regressions also passed. TypeScript, source, architecture,
security, schema and migration manifest checks passed.

The local `mobocom-local` runtime used its existing `mobocom-app` container.
A verified PostgreSQL dump preceded the single additive migration. Synthetic
requests on localhost confirmed that an older order with no recorded address
could preview and confirm a same-fee address change. The same runtime served
the supply plan, per-order contribution, and delivery exception reports.

Edge at 390px confirmed exact device compatibility, a selectable bundle's
discount in the cart, the physical exchange option, and the failed delivery
reason and Support link. Edge at 1440px rendered supply suggestions, the
requested order's contribution, and funnel stage ratios, and reached the
variant editor from catalog quality data. Scoped axe checks passed on the
bundle and the three report regions. The operations page's delivery filter
did not complete in the browser run. The matching authenticated local API
and connected PostgreSQL scenario passed. The optional bundle flag was
restored and the synthetic fixture records were removed.

The 67 scoped unit tests passed. The broader site suite still fails on
Windows host and translation assertions outside this pack's changed files.
