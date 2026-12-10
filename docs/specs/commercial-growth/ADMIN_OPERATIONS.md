# Commercial admin operations

The December 10 worktree `commercial-admin-operations-20261210` is based on
merged PR #596 at `f7f3f65a`.

| Admin surface | Delivered work |
| --- | --- |
| Activity audit | Filter by exact staff ID, find an exact request ID, match operation text literally, validate Tehran date ranges, and return to the preceding cursor page |
| Product feedback | Search feedback text or exact numeric ID, choose an exact product slug, filter rating or answer status, sort oldest first, and browse stable filtered pages |
| Version history | Find an exact version number, filter revision source, filter a Tehran calendar day, sort oldest first, and page the matching summaries |
| Email history | Find a subject or exact numeric ID, classify messages by source, select a rolling time window, sort oldest first, and see contextual success/failure counts |

Audit accepts Persian digits for the staff ID. Its inclusive day range
covers both selected local dates, and paging uses the submitted filters
even while the next filter is being typed. Feedback preserves the
Catalog permission and current moderation commands. Its contextual
control uses the score for reviews and whether an answer is recorded
for questions. Results count and listing use the same PostgreSQL snapshot.

Version filters act on the existing response of at most 50 version
summaries for one item. The owner permission and the existing commands
for viewing a diff and restoring a version continue to apply. The
newest version is determined from the complete response, so filtering
does not turn it into a restore candidate.

Email keeps the existing settings permission and whole-site volume
counters. The log shows separate counts over the filtered source,
subject and window, even while one status is selected. Windows cover
the preceding 24 hours, 7 days or 30 days, inclusive at both ends.
A newsletter test belongs to test mail. The read path uses recorded
entries and has no delivery side effect.

Rollback consists of reverting the source commit and resynchronizing
the affected paths in the current local app. This update needs zero
schema migrations.

## Verification

- The new connected suite, content revisions, moderation cases, newsletter
  sending and configuration history passed on disposable PostgreSQL with
  the Linux node account and no project `.env`. TypeScript, repository
  architecture, source and security checks passed in the same checkout.
  The run cleaned up its test database and workspace.
- The existing `mobocom-local / mobocom-app` accepted all 11 changed source
  paths after the source comparison and answered HTTP 200 on port 3000.
- Chromium through Playwright tested each live panel at 1440 px in light
  mode and 390 px in dark mode. It walked the audit pages, found review and
  question records, opened a filtered version's detail, and found the
  failed newsletter record. Eight scoped axe scans passed, with zero page
  errors and no viewport overflow. The run removed its synthetic records.
  The controls use the checked-in MoboCom design tokens and components.
- React Doctor inspected four changed files and reported zero errors and
  11 warnings. It reported incomplete maintainability checking.
- The existing Bridge ran `qwen3.8-max-thinking-agent` as development manager
  and `qwen3.8-max-agent` as QA worker with synthetic briefs after the
  stopped loopback Bridge was started. Both process and agent exits were
  zero and each `run_result.finishReason` was `completed`. Verified code
  acceptance is based on the separately executed local checks.
