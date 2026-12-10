# Commercial catalog and operations queues

The December 10 worktree `commercial-catalog-operations-20261210` extends the
existing admin screens over merged PR #592 at `6b86456b`.

| Screen | Delivered work |
| --- | --- |
| Stock purchases | Search purchase number or supplier, filter status, filter receiving location, filter receipt deadlines, and browse stable filtered pages |
| Brands | Search either name or slug, filter featured status, filter by product usage, sort by display order/name/product count/recency, and browse filtered pages |
| Newsletter | Search subject/preheader or campaign ID, filter status, filter audience, browse historical campaigns by page, and see aggregate metrics over the whole filtered set |
| Media library | Case-insensitive literal search, exact tag selection, filter images without alternative text, sort by date or size, and use clamped pagination with filtered totals |

Purchase deadline windows apply to open and partly received orders. Overdue
means before the current instant. The seven-day window includes the current
instant and ends just before the same instant seven days later. The list
includes the recorded destination and expected receipt. The existing purchase
detail and receipt paths own the cost and stock writes.

Brands retain the unpaged response for calls without any new query arguments.
Brand product counts include the full catalog, matching the existing product
links. The newsletter uses the existing permission gate and a separate
`campaign-queue` read view. Its 25-row response excludes HTML bodies and
recipient records. Legacy campaign and settings responses, delivery actions
and provider settings are preserved.

Media keeps the authenticated library and picker access checks. Exact tag
matching uses the delimiters of the catalog's compact JSON tag array. The
image filter selects empty alt text on images. A filtered empty result avoids
triggering automatic discovery. Upload, archive and ownership rules remain
with the current library commands.

## Verification

- The new connected suite and the existing purchase, newsletter delivery and
  media library suites passed on a new disposable PostgreSQL database. The test
  process ran as UID 1000 with a dedicated database role and no project
  `.env`. Synthetic identities exercised the unchanged authorization helpers.
  The delivery suite uses test doubles for email, and the media suite uses
  local HTTP fixtures. The isolated database and work directory were removed.
- TypeScript, repository architecture, source and security checks passed.
- Edge through Playwright verified the four live panels at 1440 px in light
  mode and 390 px in dark mode on the existing `mobocom-local / mobocom-app`
  on port 3000. It verified purchase search/location/deadline, brand featured
  status and product count, 25+1 newsletter pages with the same aggregate, and
  literal media search, exact tags and empty image alt text. Eight scoped axe
  scans passed. There were no page errors or viewport overflow. Synthetic
  records were removed. The browser test waits for the initial API response
  before using controls so HMR and hydration cannot race the fixture.
- React Doctor inspected four files and reported 19 warnings and zero errors.
  Its output reported an incomplete maintainability pass.
- Qwen Thinking reviewed a synthetic scope using the existing Bridge. The
  launcher returned model `qwen3.8-max-thinking-agent`, exit code 0 and
  `run_result.finishReason=completed`. Qwen Agent reviewed the fixture matrix with
  model `qwen3.8-max-agent`, exit code 0 and the same finish reason. Their
  suggestions informed the tests. The connected and browser results come from
  the independently executed local checks.

No schema migration is required. Roll back by reverting the source commit
and synchronizing the affected paths in the current local app.
