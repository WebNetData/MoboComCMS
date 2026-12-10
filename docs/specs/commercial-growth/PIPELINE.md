# Commercial pipeline and publishing tools

| Area | Five changes |
|---|---|
| Store quotations | Title or ID lookup, lifecycle filter including expired quotations, 48-hour expiry filter, bounded pages, actual linked invoice status |
| CRM follow-ups | Customer-name or task-ID search, read-only views for done and cancelled tasks, date range, due-date or last-update sort, direct link to the exact task in the customer file |
| Store funnel | Stage-specific rankings, totals across the active filters, aggregate invoice-pair to view ratio, public product links, filtered current-page CSV |
| Journal schedule | 7/14/30-day windows, exact day view, category filter, author filter, filtered schedule CSV |

An unconverted quotation becomes expired in the projection at its recorded
expiry. The existing checkout and cancellation owners retain their transaction
rules. The new list sends purchase links only while the quotation is usable.

The CRM search evaluates the customer name and task ID. A title hidden by
source permissions cannot be inferred by searching. A focused task still
requires the customer relationship and the existing role and assignment scope.

Funnel totals count distinct product–invoice pairs. They can exceed unique
invoices because one invoice can contain several products. The view and invoice
totals have separate sources. A ratio with zero recorded views is unavailable.

The editorial schedule counts future scheduled posts in Tehran calendar days.
The category filter also considers descendants and additional categorization.
CSV exports use the current filters and page. Article bodies and private
customer data are excluded from the downloads.

## Verification

Five connected PostgreSQL suites passed in an isolated database for
commercial growth, commercial operations, CRM follow-ups, the Store funnel
and the Journal dashboard. The checks include expired quotation projection,
invoice evidence, protected search fields, exact dates, whole-filter totals,
CSV escaping and the scheduled-post filters. TypeScript, source, architecture,
security, audit and money UI checks passed. The existing local application
received 21 source paths. This batch adds no migration.
