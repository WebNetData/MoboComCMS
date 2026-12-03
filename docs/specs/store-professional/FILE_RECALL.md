# Exact virtual file recall (#38)

A file recall targets an immutable private attachment. Order attachments keep
their original order, line and revision. A catalog download gains attribution
only after the existing access checks and a successful file open, with an
explicit verified order or one unambiguous active paid purchase.

The responsible Store manager selects a fixed reason. The recall blocks new
downloads of that attachment, preserves earlier revision metadata, and creates
an order update and one Inbox event for each affected buyer. The existing
delivery correction or catalog upload path supplies the corrected file.
No payment, paid amount or purchase entitlement changes.

Catalog dispatch scans order access rows in bounded batches through the existing
worker. The download stays blocked if notification is delayed. Unknown historical
downloads remain unknown and do not produce guessed affected orders.
