# Store checkout funnel by product and device

The existing Analytics dashboard keeps its site-wide Store totals. Staff with
`analytics.view` or full access can filter the Store detail by Tehran date
range, coarse device and product name. The drilldown requires Analytics and
Store. Existing staff access to the site overview is preserved.

- Product views are tracked through the existing first-party pageview collector
  for open, published product pages. Cart additions come from successful Store
  add responses. Exact account-add replay contributes no second product event.
  Final-review requests count only after the authenticated quote succeeds.
- Product and device counters contain a numeric Catalog ID, stage, coarse device
  and Tehran day. The existing Analytics module switch, bot classification and
  retention apply. Product counts deduplicate lines within each event.
- The original web Store order records the coarse checkout device when Analytics
  is enabled. Billing's currently paid online invoices provide the paid count
  by actual payment day and distinct product on the purchased order. Early
  historical invoices, non-web purchases and unclassified devices are covered
  by the unknown bucket. Counter sales and non-Store invoices are excluded.
  The existing Analytics retention job expires the device marker without
  changing order state or timestamps. All existing financial flows and replay
  continue to use their original owners.
- Counts describe activity during the selected range. A mixed purchase appears
  under each of its products. Earlier stages are available from collection
  onward. The report offers neither a visitor history nor a conversion rate.
- The admin query returns bounded rows after grouping the complete selected
  range. Its response contains product IDs, titles and counts. Buyer identifiers,
  order references, requests, inputs and user agents stay out of Analytics output.

Verification covers additive migration, original/replayed orders, exact product
membership including multi-account lines, cross-channel exclusions, day bounds,
bot/module-off handling, restricted report access and expired device cleanup.
The browser exercises Store collection through the buyer flow and the Admin
drilldown on desktop and mobile.
