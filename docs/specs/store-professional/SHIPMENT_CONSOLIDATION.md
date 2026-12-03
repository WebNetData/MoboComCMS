# Consolidated physical shipments (#15)

A buyer can request one shipment for up to five of their paid, unshipped
physical orders with the same destination, recipient, carrier, and delivery
window. The feature covers first-party physical orders on a prepaid or free
carrier. The order panel lists eligible orders and shows the request's
status. Buyer cancellation and staff rejection are available before a waybill
has been issued. Each invoice and the amount charged to it stay recorded as
paid. The buyer sees the shipping terms before submitting a request.

The existing Shipping dashboard issues the shared waybill after verifying the
current shipping address, packing checks, refunds, and pending order changes
of each order. Shipping uses the selected carrier and current aggregate
serviceability and weight limits. All active orders in the group receive the
same tracking and delivery state on their own order pages. A physical order
with its own issued waybill cannot become a member of a new group. A staff
action outside the grouping workflow cannot separately dispatch a grouped
order. A group uses the first-party shipping workflow and preserves separate
order histories.

Concurrency uses the same canonical order row locks in increasing order for
requests, cancellation, issuance and handoff. The transaction that publishes
the waybill claims the request and its exact orders. Foreign users cannot list
or join another buyer's groups. Public tracking exposes one parcel journey
without addresses, additional order IDs or invoice amounts.
