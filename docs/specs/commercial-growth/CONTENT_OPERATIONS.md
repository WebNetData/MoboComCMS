# Commercial content and operations queues

The December 10 worktree `commercial-content-operations-20261210` builds on
merged PR #594 at `a54dc0d7`.

| Admin surface | Delivered work |
| --- | --- |
| Magazine comments | Search literal text or exact comment ID, filter by article title or slug, distinguish replies and root comments, sort newest or oldest, and show filtered counts with clamped pages |
| Import history | Search filename or exact job ID, filter registration time, isolate failed or completed-with-errors jobs, sort by recency or modification, and show authorized matching pages and counts |
| Location stock ledger | Filter the recorded location, reason and movement direction, find movements by exact order number, and browse stable filtered pages |
| Form webhook history | Find an exact event UUID, filter event type, filter recorded HTTP response family, choose a registration-time window, and display matching totals across cursor pages |

Magazine keeps its section permission and excludes author-deleted placeholders.
Import history resolves restricted destinations with the same current authority
as the existing report. Counts use the authorized rows. Stock stays scoped to
one product, or to one variant if selected, including movements at an old
location. Legacy unfiltered ledger requests retain the 60-row response.

The webhook API checks form-management permission before looking up any
events. It returns the existing safe summary fields and a filtered total.
Checked boundaries use rolling 24-hour days, including the first moment of
the selected window. A missing HTTP code means the job has no recorded HTTP
response. These reads use the existing ledger, queue and moderation owners.

The update does not require a schema migration. Roll back by reverting the
source commit and synchronizing the affected paths in the current local app.

## Verification

- The new connected suite, article comment notifications, import provenance,
  stock locations and form webhook delivery passed on a new disposable
  PostgreSQL database using the Linux node account and no project `.env`.
  The new check covered destination permissions, deleted placeholders,
  product/variant separation, rolling date boundaries and gap-free webhook
  cursor pages. TypeScript, repository architecture, source and security
  checks passed in the same disposable checkout.
- Docker Desktop briefly stopped responding. The owner authorized its
  restart. The existing app and PostgreSQL containers returned, the app
  answered HTTP 200 on port 3000, and 11 source paths were verified and
  synchronized. The interrupted run's dedicated database, role and tagged
  workspace were cleaned up. The completed run cleaned up its own fixtures.
- Edge through Playwright verified the four live panels at 1440 px light and
  390 px dark against the local APIs. It covered article and reply filtering,
  failed import searches, warehouse movement lookup using Persian digits and
  exact webhook-event filtering. Eight scoped axe scans passed, with zero
  page errors and no viewport overflow. Synthetic browser records were removed.
- Host source, architecture and security invariants passed. The source check
  used the installed TypeScript API under its test alias in the scratch runner.
  The existing form unit suite passed all 31 tests.
- React Doctor inspected four changed React files and reported zero errors and
  24 warnings. It reported incomplete maintainability checking.
- Qwen Thinking and Qwen Agent reviewed synthetic scope and fixtures through
  the existing Bridge. Reported models were `qwen3.8-max-thinking-agent` and
  `qwen3.8-max-agent`. Both exits were zero and both reported
  `run_result.finishReason=completed`.
