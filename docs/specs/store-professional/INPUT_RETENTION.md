# Apply retention to the individual Store line (#52)

The existing seven-day retention worker erases incoming order details
and amendment history when the individual line has finished. The line's
recorded delivery time is authoritative for a manually completed line.
An aggregate delivery can close a physical line or a legacy virtual-only
order. A parcel's completion, cancellation or return does not close an
unfinished virtual line.

Cancellation and return of the whole order continue to close its inputs.
Recheck the same eligibility when applying the batch write. Retain the
existing explicit manager erasure path and short expiry for secure replies.
Paid financial snapshots and files delivered to the buyer continue to use
their established retention owners. Requested document retention will
attach to the protected document flow when that flow is available.
