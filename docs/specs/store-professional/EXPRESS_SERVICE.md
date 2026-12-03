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

The initial purchase lane uses full wallet payment. Stock reservation, wallet
debit, paid invoice, deadline and durable fulfillment job commit together.
The start commitment is available when a qualified specialist has a live
presence lease and sufficient capacity. Paid reservations feed the canonical
assignment command. The specialist and buyer see the start deadline in the
existing order. The clock continues to run until actual work starts, including
if a buyer response or a staff handoff is pending.

The existing fulfillment worker compensates a missed start deadline, once,
with an exact refund of the surcharge to the buyer's wallet. The order remains
available for normal work. This credit reduces the amount eligible for a later
return. The deadline and result stay in the order even if the manager changes
the current product terms.

Acceptance covers concurrent purchase and assignment, expired expert presence,
stale reviews, atomic wallet settlement, assignment, a timely start and
idempotent late-start compensation. Synthetic local verification exercises
Billing, Wallet, notifications and PostgreSQL.

## Capacity and local operation

The starter scope supports a single first-party manual service line. A hold
expires after 20 minutes or at the end of the expert's presence lease,
whichever comes first. The same canonical expert profile lock serializes
holds and ordinary assignment. An unassigned paid order still counts before
fulfillment initializes. Converting its reservation into assignment consumes
one slot. Migration 293 and allocation tests ran in fresh isolated
PostgreSQL inside the existing local stack.

Migration 294 adds the deadline outcome and its searchable worker state.
The local main runtime keeps its original image at port 3000. That preview's
global background scheduler is disabled in its existing Compose override.
The connected tests invoke the actual deadline processor with synthetic orders.
