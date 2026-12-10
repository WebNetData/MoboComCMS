# Commercial editorial operations

The December 10 worktree `commercial-editorial-operations-20261210` is based
on merged PR #597 at `8f8e74fa`.

| Admin surface | Delivered work |
| --- | --- |
| Editorial collections | Search titles, descriptions or exact IDs, separate member and staff origins, filter publication state, rank by reactions within each origin, and browse stable filtered pages |
| Prompt templates | Filter by category, select editorial-featured status, find templates with or without a sample, sort by last update, and see statuses counted within the active filters |
| Studio profiles | Search a name or exact ID, filter profile completeness, filter published catalogue references, show public role counts per catalogue, and sort by last update |
| Cinema link vocabulary | Search the code and both labels, filter active state, filter usage, sort by name or usage, and browse filtered pages with a matching count |

Collection filters intersect the existing visibility predicate. Staff
collections can be drafts or scheduled, while member collections appear
only if public or featured. The scheduled label represents a stored
publication time and stays visible while the schedule is recorded.

Template status totals apply the author boundary, plus the same category,
featured, sample and search predicates used by the list. The status
selector narrows the rows while the counts show the alternatives. Public
discovery and the existing publication, revision and cleanup commands
continue through their original owners.

Studio completeness means a logo, description and website are present.
The catalogue filter and counts use the Studio directory's published,
time-ready, unrestricted title predicate and effective Games/Software
module availability. A title can contribute one developer role and one
publisher role. An unavailable catalogue returns zero matches and counts.

Cinema controls filter the existing authorized vocabulary response for one
tab and display up to 25 entries per page. The canonical usage values still
govern whether an entry can be deleted. Other vocabulary screens keep
their existing display.

Rollback consists of reverting the source commit and resynchronizing the
affected paths in the current local app. This batch requires zero schema
migrations.

## Verification

- The new connected suite, editorial collections, Prompt Master, vocabulary
  and Cinema formats passed on disposable PostgreSQL using the Linux node
  account and no project `.env`. TypeScript, repository architecture,
  source and security checks passed in the same disposable checkout.
- The running `mobocom-local / mobocom-app` accepted all 14 changed source
  paths after the source comparison and answered HTTP 200 on port 3000.
  The existing container and PostgreSQL returned after Docker Desktop was
  started. The interrupted run's known temporary workspace, database and
  role were cleaned up.
- Chromium through Playwright tested each of the four live panels at
  1440 px in light mode and 390 px in dark mode. It queried a scheduled
  collection, a featured prompt with a sample, a Studio with no public
  titles, and both inactive and used Cinema vocabulary. Eight scoped axe
  scans passed, with zero page errors and no viewport overflow. The run
  removed its synthetic browser records.
- React Doctor inspected six changed React files and reported zero errors
  and four complexity warnings. Its maintainability coverage was incomplete.
- The existing Bridge ran `qwen3.8-max-thinking-agent` as development manager
  and `qwen3.8-max-agent` as QA worker with synthetic briefs. Their process and
  agent exits were zero and both `run_result.finishReason` values were
  `completed`. The QA manager, also using Qwen Thinking, returned exit zero
  and `completed`. Its remaining browser gate was checked in the executed
  Chromium run.
