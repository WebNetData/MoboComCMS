# Commercial growth and daily operations

1. Ads owns its campaign ID and counted clicks. Placements and shared links use
   `mobocom-ads:c<ID>` and `mobocom-ads-link:c<ID>` respectively. Analytics reuses paid invoice cohorts and exact net.
   Approved staff record spend by UTC day and currency separately from
   advertising receipts. Missing inputs remain unknown.
2. The campaign detail builds same-site UTM URLs from the existing campaign ID.
3. Fulfillment scans stalled paid Store orders and alerts the current eligible
   staff owner. The existing private order timeline records reviewed outcomes.
4. Support scans unanswered initial-response deadlines and escalates overdue
   tickets to an eligible manager using protected inbox notices.
5. CRM verifies the linked settled sale at disposition time, retains its
   existing versioned stage transition and can add a linked follow-up.
6. Store uses confirmed delivery and current consent for a bounded, deduplicated
   inbox invitation. Refunded, returning, open-ticket and ineligible accounts
   are excluded.
7. Store reports exact by-product net for attributable direct-order facts, with
   known stock and shipment costs, unknown lines and unallocated amounts shown.
8. Analytics and Support show aggregate search gaps alongside scoped open
   demand. They remain different signals and expose no supporter identity.
9. Site inspects stored Builder blocks and shows effective share metadata,
   under the existing Page authorization and without fetching remote targets.
10. Reporting extends the current workdesk with today’s sales, fulfillment,
    response deadlines and editorial schedule, each with canonical permission.

Acceptance includes denied permissions, disabled modules, empty states,
separate currencies, exact refund arithmetic, stale claims, no duplicate
notices, and real Admin navigation in the existing local Docker application.

## Operation and rollback

- The ad report uses 30 UTC days. Each spend amount is an audited daily
  record for one campaign currency. Placement order-to-click rate excludes
  purchases tagged with shared links. Costs apply only where recorded.
- The product report subtracts settled reversals from the invoice cohort.
  Delivery costs use recorded carrier costs in the same currency. For
  multi-product orders, the report displays the unallocated totals. Where
  tax and refunds cannot be disentangled or costs are incomplete, contribution
  is unknown.
- The existing background scheduler checks Store and Support every five
  minutes when it owns background work. Notices use the inbox and create no
  SMS, email, or push deliveries. Delivery invitations require current
  marketing consent, a confirmed delivery between one and fourteen days old,
  and no linked open ticket or active/settled return.
- With external cron, the existing fulfillment and engage endpoints also
  run Store and Support notices respectively. Their named response fields
  include `completed`, `leased`, or `failed`. Runtime paths use the same
  database lease to prevent overlapping scans. Existing worker fields remain
  available to cron callers.
- The daily workdesk requests its data while the dashboard overview and
  financial figures are loading, and stays mounted through overview errors
  or changes to the report's availability.
- The CRM migration widens the follow-up context constraint to accept Store
  order references and validates existing rows. Code can roll back with the
  wider constraint retained. The change needs no new Prisma fields.

## Executed verification

- Ten connected suites passed in disposable PostgreSQL without a project
  environment file. A focused rerun covered mixed carts including a canceled
  line, current consent, notification deduplication, and the CRM constraint.
- TypeScript, source, architecture, security, audit, schema parity, and money
  checks passed. The scoped page checklist passed axe in Edge.
- The existing local application applied the constraint after a PostgreSQL
  backup, synchronized 32 source paths, and passed readiness on port 3000.

## Follow-through

| Area | Completed changes |
|---|---|
| Campaigns | 7/30/90-day selector, daily impressions and clicks, editable spend register, audited removal of an incorrect spend record, CSV export of campaign performance |
| Demand | permission-scoped section picker, status filter, title search, sort by supporters, direct Analytics link to the request |
| Product report | name or ID filter, currency filter, sorting by volume/net/missing cost, stable pagination, filtered current-page CSV |
| Delivery feedback | skip orders with only rated lines, verify that an unrated line can actually be evaluated, suppress expired inbox items and badges, suppress previous invitations when consent changes, exclude these notices from digest email |

Financial CSVs preserve the original minor units. Product ranking by net is
within a currency. CSV names are protected against spreadsheet formulas.

The follow-through passed connected PostgreSQL checks for the real notice
handlers, lease contention, expired and withdrawn invitations, campaign spend,
CSV encoding, filtered demand and product totals. In the local browser the
workdesk rendered with the dashboard statistics request held open and stayed
mounted when that request failed. The campaign, demand and Store controls also
passed in the desktop browser against their local APIs.

## Store customer journey

- The storefront shows stock for the current variant. A public physical product
  can quote a single unit by province and city using Shipping's tariff rules.
  Delivery appointments and the amount payable use the address and basket in
  checkout. A collect carrier identifies the freight due at delivery and any
  service fees due at purchase.
- Store search normalizes Persian letters, joiners and digits and matches
  English names, brands and product SKUs. Category facets count matching
  combinations on an individual active variant. An availability filter
  requires that variant to be purchasable. Comparison shows regular prices,
  active variant options and condition and warranty facts.
- The default public variant, Product structured data and partner feeds use
  the same regular online offer. An in-stock variant takes precedence over a
  cheaper sold-out one. Public offers exclude restricted and variable-price
  products. The page labels preorders and shows the configured return policy.
  Torob and Emalls feeds skip preorders and keep their current availability and
  currency formats.
- The customer's physical order page uses the existing payment, fulfillment,
  parcel, pickup and returns records. It shows partial delivery and the next
  action, including a link to the pickup code, shipment, payment or return.

The change uses the current database schema. Reverting the source changes
restores the previous storefront, feeds and order view.

Verification ran on a disposable PostgreSQL database owned by a non-superuser.
The customer-journey, feed, shipping simulator and shipping checkout suites
passed. The checkout suite covers ownership, stale tariffs, exact totals and
replay. Edge verified the product variants, exact structured price, destination
quote, bilingual search, comparison, split shipment and checkout summary on the
existing local application. The estimate and tracking panels passed scoped axe
checks at 390 px and 1440 px, and the checkout summary passed at 390 px.
