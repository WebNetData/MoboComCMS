# Express specialist service (#36)

The manager configures an express option for an eligible first-party virtual
product with a manual expert workflow. The buyer sees the added price, the
promised response or start deadline, required inputs, and the remedy for a
missed deadline before choosing the option in final order review. The option
applies to an order with one matching expert-service line. The standard
service remains available through the existing purchase flow.

Checkout rechecks the published terms in the order creation transaction and
holds a finite slot when the review is accepted. The hold and invoice belong
to the same canonical order. A ready, authorized expert with the matching
product and first step skill must have a free slot after counting ordinary
assignments and active express reservations. Slot claims use the existing
expert profile lock. Count an assigned express order once when it converts
from an unpaid reservation into live work.

The system keeps the paid terms and deadline in the purchased order. Unpaid
reservations expire and stop taking capacity. Paid reservations move to the
existing specialist queue and assignment commands. Staff see their deadline
and buyer-action pauses. The order records SLA start, first actual work,
pause durations and missed deadline states. A missed deadline needs an
observable remedy through the existing service and Billing owners.

Acceptance covers concurrent purchase and assignment, capacity reduction and
expired expert presence, abandoned or late payments, independent pending and
paid states, stale reviews, and cancellation or refund. No external gateway
or customer communication is required for local synthetic verification.

## Capacity implementation checkpoint

The starter scope supports a single first-party manual service line. A hold
expires after 20 minutes or at the end of the expert's presence lease,
whichever comes first. The same canonical expert profile lock serializes
holds and ordinary assignment. An unassigned paid order still counts before
fulfillment initializes. Converting its reservation into assignment consumes
one slot. Migration 293 and allocation tests ran in fresh isolated
PostgreSQL inside the existing local stack.

The customer checkout option, manager terms form, payment-before-expiry
claim, deadline projection and missed-deadline remedy remain in progress.
The existing localhost:3000 runtime still has migration 292.
