# Combined delivery and sending ready goods first (#33)

Checkout offers a choice when an online cart has first-party physical items
available now and other first-party physical items with a preorder arrival
estimate. The default keeps the order together. Choosing to send ready items
first shows which goods travel in each group, the preorder estimate, each
eligible carrier quote, and the total before the purchase is confirmed.

The existing checkout review binds the choice, eligible line ordinals and
shipping quotes into the purchase snapshot. The final transaction rechecks
those facts through Checkout and Shipping before an invoice is created. Ready
and delayed goods continue to belong to the same order and paid invoice.
The split option uses the same unscheduled prepaid or free carrier for both
groups. Pickup, collect, scheduled carrier rates, third-party sellers and
previously accepted quotations keep combined delivery.

The existing packing checklist records verification for exact physical
lines. For a split order, a parcel can move when its attributed lines have
their own recorded packing verification. Delayed lines need actual
verification before handoff. The buyer's line and parcel sections expose
which part is on its way and which is still waiting. Aggregate delivery
still requires the full physical shipment. Whole-order cancellation and its
refund stop at the first parcel handoff. The ordinary return flow opens after
the aggregate delivery. Once a waybill exists, the normal address-change
fence continues to apply.

Connected tests cover paid totals, stale prices and intent, scope between
groups, repeat submissions, packing, partial handoff, final delivery and
unchanged combined behavior. Browser tests cover cart review through order
tracking with synthetic orders on the local runtime.
