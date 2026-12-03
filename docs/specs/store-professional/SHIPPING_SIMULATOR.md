# Admin purchase and shipping simulator (#21)

An order manager opens the shipping settings page and tests a hypothetical
physical basket. They select published products and saved variants, provided
quantities and a test province/city with optional coordinates. Catalog and
Store resolve current online prices and the authoritative product weights.
Shipping applies the saved service area rules, tariff and free thresholds.
Show the item subtotal, which carriers accept the basket, the reason a carrier
is unavailable, each carrier's settlement mode and the estimated checkout total.

The simulator reads the saved settings and current prices. The initial scope
uses ordinary online prices and no buyer profile. It does not store the
test address or create a customer, cart, invoice, payment, stock reservation
or shipment. Volume and fragile restrictions come from Catalog and use the
same checks as a buyer's shipping quote. Keep the existing buyer checkout
and shipping settings entry points.

Verify near and far coverage, free thresholds, prepaid and collect methods,
different weights, an ineligible product and staff scope. Compare quoted
costs against the buyer's carrier path using the same fixture.
