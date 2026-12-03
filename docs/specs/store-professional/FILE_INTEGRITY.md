# Periodic Store file integrity checks (#37)

Private Media retains the expected size and SHA-256 at upload. Store checks
active catalog attachments and retained order attachments through that owner.
The existing scheduler and Operations queue dispatch a bounded job. Each check
reads the private blob locally, verifies its size and hashes its bytes in chunks.
No customer request, public download URL or bearer credential is needed.

Record a time and outcome on the exact attachment, conditional on its original
storage identity and the worker's lease. An interrupted worker becomes eligible
for retry when the lease expires. Missing, changed and unreadable files remain
distinguishable. A later successful check clears the earlier failure. File
checks do not change buyer access, financial history or delivery state.

Catalog managers see the last outcome in the existing product file editor.
Order managers and authorized specialists see the same information on their
order's attachments. Ordinary download metadata stays unchanged. Existing files
start unchecked and become eligible without waking every historical order.

Verify a healthy file, missing file, same-size byte change, recovery, failed
reads, concurrent claims and late results after deletion or replacement.
Check actual staff rendering, authorization and existing purchase/download paths.
