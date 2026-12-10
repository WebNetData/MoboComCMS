# Commercial campaign and content workflows

The December 10 worktree `commercial-campaign-workflows-20261210` builds on
merged PR #593 at `1d8ff800`.

| Admin surface | Delivered work |
| --- | --- |
| Popups | Literal title search, audience filtering, effective display state, priority ordering and bounded pages with filtered totals |
| Discounts | Literal code search, configured channel, amount or percentage filter, effective validity window and bounded pages with filtered totals |
| Delivery failures | One-, three- or seven-day window, channel filter, retry or final failure, bounded pages with filtered totals and report-only refresh |
| Taxonomy | Persian-aware name and slug search, menu flag filter, incomplete SEO filter, zero published count filter and a contextual tree with a match-only count |

Popup and coupon dates use the stored instant. The start is included and the
end is excluded. Paused/draft popups and disabled codes have their own states.
A code shown within its date window may still have eligibility or capacity
constraints. Checkout uses the existing discount owner and continues to own
every reservation and redemption. The coupon channel filter refers to how the
code is configured. A code set to both channels appears under «هر دو».
The unfiltered legacy API shapes remain available.

Delivery failures use existing `notification.deliver` jobs and the current
settings permission gate. A queued job is a retry only after it has an attempt.
PostgreSQL validates legacy payloads before extracting the channel. The report
returns a bounded and redacted diagnostic snippet, plus status and timestamps.
Its refresh has no effect on the unsaved settings form. Navigation and ordering
for edited taxonomy terms use the canonical tree, while the filtered view
retains ancestors and counts only matches.

No schema migration is required. Roll back by reverting the source commit
and synchronizing the affected paths in the current local app.

## Verification

- The new connected suite and four existing suites passed against a fresh,
  disposable PostgreSQL database using a non-root identity and no project
  `.env`. The assertions cover exact timing boundaries, literal queries,
  legacy responses, insufficient staff, guest and module-off responses,
  checkout rules, job diagnostics redaction and taxonomy parent context.
- The existing taxonomy recount test initially failed to load a JSON
  manifest. Switching it to the shared connected-source loader preserved its
  assertions and made the real PostgreSQL recount and queue checks pass.
- TypeScript, repository architecture, source and security checks passed.
- Playwright ran all four live panels in Edge at 1440 px light and 390 px dark
  on the existing Docker app at port 3000. It verified the popup title, state
  and audience, coupon code, state and channel, delivery failure filters,
  report refresh while retaining an unsaved policy value, and taxonomy search
  with retained parent context. All eight scoped axe scans passed. There were
  zero page errors and no viewport overflow. Synthetic browser records were
  removed.
- React Doctor inspected five React files and reported zero errors and
  19 warnings. It reported incomplete maintainability checking.
- Qwen Thinking and Qwen Agent reviewed synthetic scope and fixtures through
  the existing Bridge. Reported models were `qwen3.8-max-thinking-agent` and
  `qwen3.8-max-agent`. Both exits were zero and both reported
  `run_result.finishReason=completed`. Independent local execution supplied the
  implementation evidence.
