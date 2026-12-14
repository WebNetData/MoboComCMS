# Operations and member workflows · 2026-12-14

Branch `feat/platform-workspaces` started at `e3ae13c6` after #641. The existing module owners, permission checks and URLs remain in use. The admin panels share scoped SDS styles. There is no migration, payment mutation or automatic publication.

## Scope

- `/admin` filters work queues by availability and pending work. Counts describe queues, and the timestamp records a successful refresh.
- `/admin/store` uses quantities from paid orders across currencies for the existing low-stock watchlist (up to eight products). The estimate rounds 30-day units scaled to 7, 14 or 30 days up and subtracts stock, with a floor of zero. It does not model returns, variants, pending replenishment or lead time. It cannot place an order.
- `/admin/translations` highlights site editions. The existing batch endpoint supports `view=published` for public sources with published translations. Reviewers can inspect live links, summary gaps and changes since review. Localized pages and collection indexes have structured data. Existing review gates remain. No language was enabled and no archive was translated in this change.
- `/admin/publication-quality` ranks the current page by required issues, filters suggestions, summarizes recurring issues and prepares a copyable writer checklist. Links to production, translation and analytics follow staff navigation independently.
- `/admin/analytics#demand-priority` combines equivalent Persian spellings within existing thresholded rows and shows token matches to visible requests. Staff can copy topics for production. No external AI request is sent. Empty public search results offer single-term retries without active facets.
- `/cloud/dashboard` filters the loaded renewal window and groups unpaid invoices by currency, counting each invoice number once per currency. Totals are scoped to the filtered rows.
- `/dashboard` allows four ordered shortcuts from the current menu, saved by account in this browser only. Both standard and command layouts honor the existing menu.

## Evidence and limits

- After isolated migrations, `npm run test:pg -- platform-workdesk store-desk content-translation site-demand-sharing-health search-correction cloud-workspace hosting-renewal seo-entities content-management` passed all nine checks. The store and translation fixtures cover paid unit counts, restricted access and the distinction between published URLs and drafts. `npm run check` passed, including TypeScript and test groups of 1325, 53, 4 and 14.
- Synthetic Edge component fixtures exercised all seven panels at 1280, 390 and 320 CSS pixels. Zero horizontal overflow. Axe found no violations in the fixture main regions at 390. Checks included queue visibility, estimated stock, published URLs, issue priority, Persian matching, duplicate unpaid bills and account isolation. Fixtures supplied session, navigation and data. Full signed-in end-to-end coverage remains open.
- The local Compose app passed source parity for 20 files. An anonymous Edge search at localhost:3000 returned 200 with two working query targets and no overflow at 390. No live customer data or production endpoint was used.
- React Doctor exited 0 on 13 TSX files with 19 warnings, including complexity, async state and rendering heuristics. No remaining accessibility warning in the scan.
- Serial NexusBridge read-only planning and review used qwen3.8-max-thinking-agent for managers (development 00923711, QA 4558d481) and qwen3.8-max-agent for workers (development 7baafcc1, QA 2c71675f). All four launchers exited 0 with a completed run result. Transport only, task_verified false. Integration and checks ran separately.
- Roll back the code together. The optional browser preference key is inactive with the previous UI. The existing database needs no rollback.
