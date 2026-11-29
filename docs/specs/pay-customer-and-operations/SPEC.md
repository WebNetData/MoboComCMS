# MoboCom Pay customer and operations roadmap

The first delivery uses the existing merchant payment-link composer and canonical
MoboCom login and profile completion. Billing retains the guest collection
invoice and links the Pay payment to a verified account through a separate
optional relation. The claim requires a valid Pay payer ticket and a canonical
session with the same currently verified phone. Linked users can reopen the
checkout in an authenticated browser. There is no historical phone backfill.

Order details are an immutable snapshot of the description and up to 20 lines.
Exact Rial amounts are checked server-side against the principal. Identical
non-bot requests for the same terminal and order reuse the existing payment.
Bot identity and delivery ownership retain their original checks. Private
references are returned only after checkout verification. Public descriptions
and line labels are entered specifically for customer display.

This delivery covers items 1, 2, 4, 5, 6 and 8 in part or in full. The existing
Identity SMS sign-in is a separate step from verification of the Pay payer
ticket. Customer fulfilment status is limited to recorded Pay facts and bot
acknowledgement. No provider or merchant fulfilment signal is created here.

Subsequent slices:

- Checkout: branding, funnel events, merchant invoice replacement and
  cancellation, operator-only order references, message timeline and public
  digital receipt verification.
- Evidence and support: refund review, linked support tickets, receipt quality
  feedback, receipt appeals, anomaly flags and transaction dossier exports.
- Routing: daily limits and reservations, scheduled destination cutover,
  amount-based eligibility, usage reporting and frozen decision explanations.
- Finance: extend existing discrepancy cases, CSV reports, settlement views and
  financial periods to cover order status, refund effects and period closure
  with exact Wallet entries.

Verify the first delivery in PostgreSQL with `mobocom-pay` and
`pay-shared-checkout`: changing price or line details must fail for an existing
order, another account cannot link or enumerate a payment, a verified owner
can resume, and the exact-once wallet and invoice rules remain in force.
