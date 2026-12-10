# Commercial operations desks

| Area | Five changes |
|---|---|
| Delayed deliveries | Exact order search, delivery-stage filter, assignment filter, bounded pages, latest audited private outcome for the current stage |
| Support deadlines | Overdue and upcoming windows, scoped department filter, assignee filter, exact filtered counts, bounded pages |
| CRM opportunities | Literal title or ID search, Tehran-date filters, currency filter, target-date sort, copyable internal link |
| Page publication | Literal title/slug search, bounded pages, findings by category, candidate canonical copy, preview for first-party media |

Store filters keep the same paid-online and stalled-stage constraints. The
latest outcome is drawn from the existing private timeline and its audit event,
and must match the delivery stage's current update timestamp. Store retains the
same permissions and the same stale review rejection.

The support deadline desk applies authorization, department, owner, status and
search before counting and paging. Counts and rows use one database snapshot.
The existing ticket array responses stay available to their current callers.

CRM deadline filters include open opportunities only. The “next seven days”
bucket starts tomorrow by Tehran date. Sorting by target places unplanned
opportunities at the end and uses the existing update order as a tie-breaker.

The page checklist only reads drafts. The share image is rendered on request
through existing local public media paths. Other image URLs remain available
as text. Browsing the checklist initiates no remote checks.

## Verification

The connected commercial suites passed in an isolated PostgreSQL database.
They covered authorization, queue window totals and paging, matching private
outcomes to audit records, literal searches, Tehran deadlines, and media-origin
restrictions. TypeScript, source, architecture, security and audit checks
passed. The local Docker application verified 16 source paths and answered
readiness on port 3000. No schema change is required.
