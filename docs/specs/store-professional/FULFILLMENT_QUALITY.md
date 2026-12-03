# First-party fulfillment quality (#6)

The buyer can rate the fulfillment of each delivered line in their own online
Store order. The order detail offers one optional score from 1 to 5 for each
eligible line and displays its saved score. Store managers can read the scores
from the existing order detail. The account label identifies separate service
destinations on the same product and order.

Store owns fulfillment eligibility and the private line evaluation. The rating
uses the existing Reviews 1–5 scale. Creation requires the current buyer, a paid
order and invoice, a first-party line with a completed fulfillment, and zero
refunded units on that line. A pending sibling in a mixed order does not prevent
rating a completed line. An existing evaluation remains visible to its buyer and
Store managers after a return. Evaluations use a fixed score so the form has no
fields that can collect passwords, codes, files, or messages.

The buyer writes through the authenticated, same-origin Store line endpoint.
PostgreSQL serializes the evaluation against the existing order lock used for
returns and fulfillment. One row per OrderLine preserves the first submission.
An identical retry returns the saved result and a different score conflicts.
The evaluation records neither a fulfillment state change nor an acknowledgment.
It is not a public review, marketplace seller rating, or product ranking signal.

The additive migration introduces a bounded score with an OrderLine
reference and canonical author. The preceding app version can ignore this
table. No historical scores are fabricated.

Verify missing and foreign buyers, wrong origin, wrong line/order pairing,
unpaid and incomplete lines, canceled or refunded lines, marketplace lines,
per-account separation, concurrent and replayed submissions, and manager-only
read. Verify actual buyer submission and manager view at desktop and mobile
widths using private fixtures in the isolated local Store runtime.
