# Protected requested documents (#14 and #52)

The current assigned expert can ask for one document through the order's secure
requests panel. The buyer uploads a PDF, PNG or JPEG up to 2 MiB. The same panel
shows each version as received, returned for correction, accepted or closed.
Only the current expert can retrieve the current file while its request and
order line are active. A correction gives the buyer a predefined reason and
allows a replacement. Up to three versions fit in the original 24-hour window.

Store owns the request, immutable version sequence, and access decisions.
The existing Store encryption owner protects the short-lived payload at rest.
The payload is small and stored with its revision so correction and erasure are
transactional. Only format, size, version numbers and disposition remain after
erasure, without original filenames, content hashes or the file itself.
The attachment response has a generated name and disables caching and sniffing.
There is no public file URL or preview.

Upload replay is scoped to the exact request and version. Status changes compare
the current revision. Correction and acceptance erase the bytes of that version
in the deciding transaction. Cancellation, reassignment, refunds and expiry
deny future access and the existing fulfillment cleanup removes closed bytes.
The initial request and corrections use the existing action-required notification
policy. Notifications, events and audit metadata carry no submitted bytes.

Verify buyer ownership, assignment fencing, corrections, version replay, exact
file download, cancellation and retention alongside existing CODE/TEXT requests.
