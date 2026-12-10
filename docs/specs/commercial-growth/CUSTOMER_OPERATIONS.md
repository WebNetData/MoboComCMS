# Commercial customer operations

The December 10 worktree `commercial-customer-operations-20261210` builds on
merged PR #595 at `9de46ad9`.

| Admin surface | Delivered work |
| --- | --- |
| Shipments | Distinguish incomplete and complete parcel tracking, filter by creation window, sort oldest first, group the three in-motion states under the existing tab, and count the shipments matching the search and filters |
| Store pickup | Find customers, exact invoices and exact order numbers, filter the two active states, isolate locked pickup codes, show scoped counts for each state, and page results consistently |
| Expert consultations | Search questions and answers with Persian normalization, filter by topic, filter by state, prioritize by response deadline, and show matching totals while retaining unsubmitted drafts during filter changes |
| Community reports | Find text, notes and exact report IDs, filter by reason, filter by post or comment, sort oldest first, and page results with filtered status counts |

Shipment windows cover the preceding 24 hours, 7 days or 30 days, inclusive at
both ends. When a shipment has parcel records, tracking is complete once each
parcel has a code. Legacy shipments use their shipment-level code. Desk
search also finds individual parcel codes and exact order IDs in Persian
digits. Calls using the legacy shipment list keep the exact status predicate.

Pickup filters use the existing order scope and require both a paid order
and a paid invoice. The list selects the customer label, invoice number and
order summary. The existing operational routes handle issuing or checking
pickup codes. The consultation controls filter the existing authorized
inbox projection, whose current server limit is 50 candidates before current
grants are rechecked. Community report filters and counts share the predicate
that excludes business reports. The filtered database queues break timestamp
ties by ID and clamp the requested page to the available range.

Rollback consists of reverting the source commit and synchronizing those
paths in the existing local app. The change requires zero schema migrations.

## Verification

- The new connected suite, shipment consolidation, store counter,
  expert consultations and community moderation passed on a new disposable
  PostgreSQL database using the Linux node account and no project `.env`.
  The new check covered tracking on multiple parcels, both time boundaries,
  paid-order and paid-invoice scope, exact identifiers, consultation priority,
  report scope and existing API guards. TypeScript, repository architecture,
  source and security checks passed in the same disposable checkout.
- The running `mobocom-local / mobocom-app` accepted all 11 changed source
  paths after the source comparison and answered HTTP 200 on port 3000.
  Docker Desktop was started after it stopped. The same app container
  came back, and the 11 paths were checked again.
- Chromium through Playwright tested each of the four live panels at
  1440 px in light mode and 390 px in dark mode. The run covered partial
  parcel tracking, pickup code locks, retained consultation drafts and
  filtered community reports. All eight scoped axe scans passed. Both
  viewports fit the screen and recorded zero page errors. The test removed
  its synthetic records.
- React Doctor inspected four changed files and reported zero errors and
  one warning for shipment-page complexity. Maintainability coverage was
  incomplete.
- The existing Bridge ran `qwen3.8-max-thinking-agent` as development manager
  and `qwen3.8-max-agent` as QA worker with synthetic briefs. Both launcher
  processes and both agent exits were zero. Both `run_result.finishReason`
  values were `completed`. Launcher evidence covers CLI transport. Repo
  verification comes from the executed checks.
