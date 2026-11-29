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

## Receipt, evidence and support delivery

- Items 7 and 18 use an opaque receipt code issued only to the verified payer
  after a paid Wallet credit and a private, audited JSON dossier for Pay
  administrators. Public verification returns merchant, amount, time and
  status. The public code and payment link are independent. Dossier export
  omits structured phone and bot identity fields.
- Items 14 and 16 extend canonical Support tickets. The verified account
  can create a ticket for its own linked payment and reference a rejected
  receipt from that invoice. Evidence is sent as ordinary ticket attachments
  and remains review-only. Staff linking an existing ticket need both Pay
  and Support permission, the same customer, department scope and a free
  ticket without an existing service binding.
- Items 15 and 17 are advisory. The file picker checks dimensions and
  sampled sharpness locally. New uploads have a SHA-256 fingerprint;
  duplicate bytes on another invoice and repeated references for the same
  destination appear in the Pay staff dossier. Re-encoded image similarity
  and an image digest backfill are outside this slice. Flags do not settle,
  reject or revoke a payment.
- Additive migrations 20270419010000 and 20270419020000 carry the evidence
  and ticket relations. The connected shared checkout checks ownership,
  paid-only receipt issuance, minimal public projection, file replay,
  ticket scope and original evidence preservation.
- Item 25 now has paid transaction CSV rows using the selected Tehran date
  range and terminal. They include gross, total platform deductions, net
  and actual Wallet credit with private-panel links. The 1,000 row limit
  and full row count are sent in response headers. Refund reconciliation
  remains dependent on the refund workflow.
- Item 9 supports cancellation or atomic replacement for merchant-owned
  unstarted links. Existing invoices, provider attempts, bank evidence and
  bot orders remain in their original review owners. Replacement copies
  the old principal and item snapshot, applies current pricing and expiry,
  gets a new order reference, and links back to the original. Audit and
  source state claims commit with the replacement. Migration 20270419030000
  widens the status check and enforces an unstarted cancelled state.

Verify the first delivery in PostgreSQL with `mobocom-pay` and
`pay-shared-checkout`: changing price or line details must fail for an existing
order, another account cannot link or enumerate a payment, a verified owner
can resume, and the exact-once wallet and invoice rules remain in force.

## Refund review queue

Item 13 uses the linked and paid Pay payment as its source. One request is
stored per payment. A repeated customer submission reads the same request.
Pay managers can start review then decline or mark the request ready for
coordination, with a customer-visible explanation. Concurrent decisions
compete on the previous revision and status. Audit events go to the Pay
payment dossier and final decisions also create a canonical account inbox
event. The overview counts open requests and links to the queue.

The review state does not attest that money was transferred. Withdrawal
authority, provider proof, funding and exact ledger reversals remain part of
the separate refund-execution slice. The queue records an invoice amount for
context and does not calculate or promise a refund amount.

## Merchant settlement calendar

Item 26 shows scheduled open requests by Tehran date in the existing
merchant settlement center. It presents the live withdrawable and reserved
balance per currency. Payment and settlement state transitions remain in their
original services.

## Rial refund execution

After approval, an operator with Pay management and settlement permission
explicitly reserves the invoice total from the merchant's withdrawable IRR
balance. The reserve and the version claim share one transaction. The
original payment remains paid and the reserved balance appears in the
merchant balance view while the request is funded. The amount is the
invoice total, excluding any separate bank collection adjustment.

The operator completes the record after confirming the external bank
transfer and entering its distinct reference. A full administrator can
record a confirmed transfer on behalf of the original operator with an
explicit reconciliation confirmation. That handover and self-merchant
overrides are in the audit trail. Replaying the same completed transfer
adds no second wallet movement. The financial CSV is scoped by Tehran
completion date, merchant and terminal. The owner excluded USDT refund
execution. The operator can release a funded request after confirming the
bank has no completed or pending transfer and recording the reason.
Release posts one matching Wallet entry and closes the request. The
competing transfer confirmation and reserve release are mutually exclusive.
Bank transfers remain operator-initiated.

## Order, collection and wallet discrepancies

The existing finance report exposes a read-only comparison for paid
records in the selected Tehran range and terminal. It checks the exact
invoice amount/state, matching confirmed collection evidence and the
correct merchant wallet credit including currency and withdrawable delta.
For invoice-less legacy payments it also accepts the original matched
bank evidence with the same account, payment, reference, amount and time.
The report links to each payment case and exports up to 1,000 rows.

## Merchant order follow-up and customer invoice messages

Item 21 adds an optional merchant-only reference and freeform note keyed to
the Pay payment. Edits claim the prior revision and record an audit event
without copying the text. The private merchant payment list can search by
exact reference. Notes stay outside customer checkout, versioned APIs and
CSV. Replacement links remain distinct payments.

Item 11 presents the linked customer's canonical Inbox events on the
invoice. Payment confirmation, rejected receipt and refund outcomes point
to this view. The server resolves exact event keys from the owned payment,
its rejected receipts and its refund. It does not reconstruct missing
historical Inbox events. OTP and transport messages stay in their owners.

## Checkout identity and funnel reporting

Item 3 adds merchant-controlled preset color and optional short label per
terminal. The hosted checkout keeps the saved merchant name and MoboCom Pay
identity. Only validated presentation fields cross the checkout projection.
Terminals without custom settings use the existing appearance.

For item 12, one first-opening event is recorded per live hosted link.
The existing finance range and terminal filters select a Tehran-dated
creation cohort. Later steps are derived from existing verification,
invoice and payment facts. Counts are nested so they can show the number
of links that have not progressed from the preceding stage. The report
distinguishes observed openings from inference and separately counts
links within their initial payment window. No personal data is stored in
the opening record.

## Merchant financial-period close

Item 27 gives an active merchant an independent close book for completed
Tehran date ranges, using the existing immutable period revisions. A
merchant can close a non-overlapping range and append a reasoned correction
to a closed snapshot. The snapshot includes the merchant's recorded
collections, settlements and completed Rial refunds. Platform-wide review
and closure retain their existing rules. Native coverage checks overlap,
tenant isolation, revision claims and unchanged prior snapshots.

## Per-gateway amount eligibility

Admin may set an inclusive minimum or maximum for a gateway at either
merchant or terminal scope. Bounds use the final payable amount in rials,
including the customer-paid fee and before any separately quoted bank
adjustment. Both policies must allow the amount. Catalog requests that
specify an amount, payment creation and hosted gateway selection reuse the
same exact filter. Existing policies without bounds retain their behavior.
Already-started transfers keep their established settlement and review path.


## Daily receiving limit and destination replacement schedules

A full-access administrator can set or clear a merchant's daily receiving
limit, in exact rials, with a reason. The current Tehran day report and
CSV show recorded collections, reserved amounts, and remaining capacity.
Issuance reserves the final invoice amount including customer-paid fees
before any bank adjustment. A pending link releases its reservation on
expiry if payment has not started and no bank or receipt evidence needs
review. Open payment attempts and unresolved evidence can carry over to
the next day. Recorded payments remain confirmable at the limit.

On the bank accounts page a full-access administrator can use the existing
replacement preview to approve immediate replacement or schedule it up
to 30 days ahead. A queued schedule can be cancelled. The worker checks
the administrator's current authority and the approved destination and
routing state again when the job is due. A changed plan becomes blocked
with a reason. Queued jobs run when picked up by the worker. Existing
attempts keep their original destination.
