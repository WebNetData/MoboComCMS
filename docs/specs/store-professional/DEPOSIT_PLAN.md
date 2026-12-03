# Deposit and balance (#29)

A catalog manager may offer a deposit on a first-party manual virtual product
with fixed pricing, unlimited stock and no active variants or pre-order. The
option starts disabled. A buyer can still pay in full.

Final review identifies the amount coming from the buyer's wallet, the remaining
amount, the payment method for the balance and when delivery can begin. Checkout
revalidates eligibility and the reviewed split before taking the deposit. A single
same-currency Order and Invoice retain the full price. The transaction creates
the order, invoice, immutable split and wallet purchase movement together. The
invoice stays unpaid and fulfillment cannot begin at this stage.

The customer returns to the existing invoice to settle the exact balance via a
configured manual gateway or card transfer with receipt review. Canonical Billing
settlement marks the invoice and order paid only after both portions are covered.
Normal fulfillment, returns and rewards then operate on the full paid order.
The option is exclusive with express service and requires one eligible line.

Closing the unpaid invoice reverses its wallet reservation through canonical
Billing. Keep the order, invoice and split for financial history. Managers can
void the invoice or record verified payment through the existing actions. Editing
financial terms, reopening the invoice and deleting its history are disallowed.

Verify with PostgreSQL that the split is exact across wallet currency aliases,
insufficient wallet funds roll back, ownership protects read access, a partial
balance cannot settle and voiding restores the exact debit once. Verify the review,
unpaid order, balance payment and paid status in the local browser.
