# Commercial service quality and content audit

The changes extend the existing Store, Reviews and SEO owners. The base is
`5c40b7c12d220a84746f4b8636ddf602b20d9fe8`, after PR #591. Development
uses the `commercial-service-quality-20261210` worktree on branch
`feat/commercial-service-quality-2026-12-10`.

| Admin surface | Delivered work |
| --- | --- |
| Store returns | Request kind filter, rolling 48-hour age, oldest-first sorting with ID tie-break, filtered counts for each status, and clamped deep-link pagination |
| Review moderation | Canonical section filter, exact rating, literal text or exact numeric ID search, stable oldest-first sorting, and filtered counts on every status including the text-only tab |
| Inventory | Search active variant name or SKU alongside the product, filter active or inactive products, find products with unlimited stock rows, match the product's low-stock threshold including its variants, and display direct versus variant reservations |
| SEO content audit | Filter by section and severity, search Persian titles or URLs, paginate all findings within audited coverage, and disclose when a section hits the sampling limit |

Returns uses the existing Store `orders.manage` guard and reads the canonical
return requests. The boundary exactly 48 hours ago falls in the recent bucket.
No financial transitions are involved. Reviews retains `reviews.moderate`
and leaves business reviews with their existing owner. Inventory retains
`cms.products`. Staff edit location-owned stock through the original location
flow. A product qualifies for a stock filter when the base row or an
active variant matches. Displayed reservation quantities are direct units for
each row. The legacy product `held` total remains in the API.

SEO uses the existing `settings.manage` guard. Findings are derived from up to
500 pages and 2,000 entries per other supported section in ascending ID order.
The extra sampled row detects when the cap excludes content. Site-level totals
and score describe that sample, while the findings list has its own filtered
total and returns at most 50 rows per request. A data query failure surfaces as
an error. These limits apply to the audit and have no impact on page publication,
setting saves or IndexNow.

## Verification

- The new `commercial-service-quality.connected.cjs` check passed against an
  empty, disposable PostgreSQL database in the existing Docker stack as UID
  1000, with its own database role and no project `.env`. The loader uses a
  synthetic permission provider for the four GETs. It checks allowed/denied
  routes, exact boundaries, tie ordering, literal wildcards and IDs, scoped
  counts, a 501-page audit sample, and suppressed inactive variants.
- Existing PostgreSQL checks for return inspection, stock locations, review
  dimensions and business experiences passed. TypeScript, repository
  architecture, source checks and security invariants passed.
- All nine existing SEO and stock-alert unit tests passed in the isolated
  Docker checkout. The host runner lacked the checkout's TypeScript test alias.
- Edge through Playwright exercised all four panels at 1440 px in light mode
  and 390 px in dark mode on the existing `mobocom-local / mobocom-app` at
  port 3000. It verified request-kind and age filters, variant search and
  reservation counts, review filters and SEO title/path filtering using the live
  local APIs. A contrast failure on the review search control was corrected
  with the existing primary button style. All eight scoped axe scans passed on
  the final run. There were no page errors or horizontal viewport overflow.
  The synthetic browser records were cleaned up.
- React Doctor inspected six changed React files and reported zero errors and
  24 warnings. The async handlers check their abort signal before applying
  responses. The tool reported incomplete maintainability checking.
- Qwen Thinking and Qwen Agent returned acceptance and fixture suggestions via
  the existing Bridge using synthetic briefs. Reported models were
  `qwen3.8-max-thinking-agent` and `qwen3.8-max-agent`. Both launcher exits were
  zero and each `run_result.finishReason` was `completed`. Neither result was
  treated as implementation verification.

No schema migration is required. Roll back by reverting the source commit and
resynchronizing the corresponding paths in the existing local app.
