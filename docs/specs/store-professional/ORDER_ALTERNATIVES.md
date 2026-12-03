# Buyer consent for an alternative service (#13)

An assigned specialist can propose up to five live alternative offers for a
first-party order with one paid, undelivered manual virtual service. Each offer
records the full new price, service terms and expiration. The existing order
conversation and the buyer's order actions lead to the choice. The buyer can
reject an offer or explicitly accept one. Only the exact buyer can decide.

Accepting a more expensive option creates a canonical supplemental order and
invoice for the difference. The buyer can explicitly pay it from the wallet in
the choices panel. Delivery waits for both child records to show the exact
paid amount and currency. A cheaper option credits the exact difference
to the customer's wallet in the decision transaction. Equal prices need no
money movement. The main order line and paid invoice retain their original
values. Delivery identifies the selected alternative on the same line.

Store serializes consent, fulfillment, return and cancellation on the parent
Order row. A positive-difference invoice is closed or refunded through Billing
before the parent can close. After the child invoice is closed, staff can
cancel the choice and deliver the original or propose another service. An
already-credited choice retains its history. Corrections reduce the parent
return balance and reconcile club points.

The initial scope excludes automatic files and codes, multi-line orders,
marketplace sales, deposit orders and orders purchased with express service.
Migration 294 is additive. On code rollback retain the offers, invoices,
wallet movements and the migration's validation constraints.
