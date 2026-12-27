# MoboCom performance review after PR #669

Base revision `93e9ba229422a20d06041946183b493db6978a7e`. Development and preview use the existing `mobocom-local` service `app-current` in `mobocom-app` at http://localhost:3000. No schema, permissions, financial writes, provider credentials or URL changes are required.

The final sync checked 6,208 tracked application, dependency manifest, script, schema and static paths. The only difference was the development service's pre-existing `tsconfig.json` adjustment. All 94 source and script changes matched their individual sync receipts. The live source, user data, storage and other worktrees were preserved.

## Store

The Store owns pricing. The public listing now shares eligibility predicates with search. SQL computes totals, stable page IDs, price bounds and exact quartiles in one statement when the inputs permit it. The price range includes free items. Quartiles require six positive offers. Approved ratings are rounded to one decimal before filtering.

Up to 128 exceptional products can use the regular Store offer evaluator in a repeatable-read transaction. The snapshot rechecks for missed exceptions. The 129th exceptional row, a relevant specification group, a non-IRT scope, text search or an unsupported filter leaves the shortcut. The general PostgreSQL path batches 500 products by descending ID with variant and review inputs. Extra viewer predicates keep the full Prisma filter. Only the visible cards need full descriptions and images. A compact frequency map plus numeric overflow storage keeps the general path exact even when all prices differ.

The connected fixture covers public and hidden rows, additional categories, sold-out ordering, paginated ties, reviews, expired discounts, sparse variants, free downloads, mixed currencies and 10,000 price points. The existing category assignment, variant and review keys support these joins. No new index was justified by a repeatable missing-index plan. Examine high-density offers and large facet catalogs separately before raising the shortcut limit.

### Reproduction

Use an isolated migrated PostgreSQL test database as a non-root user. Run `node --expose-gc scripts/store-search-intent.connected.cjs --measure-listings`. Ordinary correctness runs skip the repeated measurements. The optional run uses two warm-ups and 20 measured reads per shape. It records Prisma query events, elapsed time around the listing and the change in JavaScript heap since the pre-call collection. The last measure is sensitive to GC during the call. It does not measure peak RSS or database memory.

The final A/B harness alternated old and new implementations on the same fixtures, reversing their order on every iteration. The query asked for in-stock offers, cheapest first, in one category of 10,000 public products. An extra lower-priced product was hidden. The mixed sample added an unavailable and an available variant to one product with an expired sale. All samples returned the expected first product and count.

| Shape | SQL events before → after | P95 ms before → after | Median heap delta KiB before → after |
| --- | ---: | ---: | ---: |
| Simple | 21 → 9 | 93.2 → 52.3 | 3315 → 727.5 |
| Sparse variants | 76–77 → 16 | 457.2 → 89.6 | 2469 → 1058.5 |

The simple fixture used 57.1% fewer statements and its median heap delta fell by 78.1%. The sparse fixture used at least 78.9% fewer statements and its median heap delta fell by 57.1%. Both exceeded the proposed 30–50% reduction in queries and 25% reduction in the measured heap delta. Both P95 values stayed below 200 ms.

These are controlled listing-service timings. They exclude HTTP, browser rendering and concurrent builds. They do not establish the performance of an all-variant or all-facet store. The final comparison includes the positive-only quartile correction. An additional run under concurrent Webpack compilation saw some mixed requests exceed 200 ms. The two capacity profiles must stay separate.

## Search

Run `node scripts/search-measure.cjs --scratch-database --editions --docs=10000 --runs=3` on an isolated database. The harness rolls back synthetic rows and refreshes the planner statistics for its uncommitted fixture. Without that step an empty database estimated a single row and repeated a path scan thousands of times. The typo token is alphabetic so it reaches the actual typo search. Live snapshot, path, language, audience, draft and withdrawal conditions remain in force.

A lateral projection prevents repeated normalization per trigram. A title consisting solely of ASCII letters, digits and single internal spaces only needs lowercase conversion. Other titles keep full Unicode handling. The typo branch skips summary and body normalization. Both revisions used the same updated harness. The fixture uses Spanish editions and includes a Persian search term. Three EXPLAIN ANALYZE runs per case give directional medians only.

| Case | Base median ms | Updated median ms |
| --- | ---: | ---: |
| Common | 182.91 | 138.89 |
| Rare | 424.10 | 163.95 |
| Absent | 365.93 | 164.45 |
| Pending search text | 373.81 | 185.62 |
| Persian | 356.48 | 163.58 |
| Draft excluded | 385.00 | 156.03 |
| Typo | 1118.34 | 44.46 |

## Runtime boundaries

- Cache fills share one local promise. Invalidation disowns old fills and orders pending writes before deleting a prefix. Malformed entries become misses. The read-through cache holds at most 5,000 local keys. The underlying in-memory KV store has a separate limit. Redis races were exercised with a controlled store. This does not provide a cluster-wide invalidation barrier.
- Value-only refreshes for exact lease keys bypass settings invalidation. Regular settings writes retain the existing invalidation path. Scheduled retention uses the existing five-minute lease and processes at most 500 terminal jobs older than seven days, including on idle runs. Deletion rechecks status and finish time. A backlog can take several lease periods to drain.
- A vitals intake reads at most 4,000 bytes and batches at most ten samples. The authenticated dashboard shares the statistical report for 30 seconds. Access, live health and queue status are checked separately. Hidden tabs skip refresh. Node keeps up to 128 samples per fixed group, with elapsed time and a server-error flag. Comparisons use a user-selected browser-local snapshot. They are per process and depend on traffic mix and version. No individual URLs, user IDs, query strings or request bodies are stored by this sampler.

## Code ownership and local maintenance

The tracked inventory at `1f36e97d` covered 478 pages, 598 API routes, 74 modules and 52 manifests. Six file cycles remained, down from eight. The remaining groups were Store (16 files), Forms (5), Billing (4), Content (2), Navigation (2) and Settings (2). None crossed a module boundary in the static graph. The much broader graph of aggregate module relationships still contains a cycle. The downloads error and subtitle language mapping now have single dependency-free or lower-level owners, preserving the original import addresses. Dependency-cruiser found no violations in the 29 modules traversed for the two affected folders.

Knip's repository scan returned 449 advisory issue records. An exact reference search confirmed the unused brand helper and plugin catalog import. Helpers used by connected fixtures, public contracts and generated registries were retained. No bulk deletion was performed. React Doctor analyzed 58 affected files with no errors and 91 warnings across 18 files. The warning count includes unchanged component logic in files whose CSS imports moved. The earlier local worktree inventory classified 150 entries for preservation and 78 for owner review. Recheck mounts, branch history, locks and untracked work before any separate cleanup. No worktrees were removed.

## Client loading

Route layouts load the CSS for their own admin, account, checkout, invoice, community, forum and content views. The public form and newsletter components own the styles they need when embedded elsewhere. The compact newsletter in the footer no longer relies on the administrative uploads sheet. Product cards load after the storefront rules. The desktop feed keeps its wide middle column. Optional forms, plans, maps, player actions, ads, chat, the Remnawave administration page and selected editor controls load behind their existing feature or render conditions. Editorial media retain the native player until the enhanced player arrives. The default Persian body font preloads its Arabic subset. Eligible card and gallery images use the existing derivatives and low-data preference.

## Production route comparison

Raw bytes from the same manifest method on `93e9ba22` and `1f36e97d`, rounded to one decimal percent. Homepage gzip totals went from 332,632 to 212,205 bytes of CSS and from 434,210 to 304,949 bytes of JS. The homepage met the proposed 30% CSS and 20% JS reductions. Script reductions exceeded 20% on all ten sampled routes. CSS reductions exceeded 30% on seven. Magazine and Forum retain their section styles. Monitoring retains shared Admin rules and its CSS fell only 1.4%. Splitting the Admin cascade by owner needs separate visual coverage across those pages.

| Route | Base CSS | New CSS | Change | Base JS | New JS | Change |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| / | 1768666 | 1105720 | -37.5% | 1361312 | 958448 | -29.6% |
| /software | 1768666 | 1127361 | -36.3% | 1375715 | 972424 | -29.3% |
| /products | 1786638 | 1236645 | -30.8% | 1419326 | 1000703 | -29.5% |
| /music | 1768666 | 1105720 | -37.5% | 1375646 | 972143 | -29.3% |
| /blog | 1768666 | 1272091 | -28.1% | 1377183 | 970292 | -29.5% |
| /forum | 1768666 | 1304223 | -26.3% | 1383893 | 980803 | -29.1% |
| /games | 1768666 | 1105720 | -37.5% | 1385434 | 985629 | -28.9% |
| /cinema | 1768666 | 1105720 | -37.5% | 1378058 | 974555 | -29.3% |
| /login | 1768666 | 1156166 | -34.6% | 1392810 | 985048 | -29.3% |
| /admin/monitoring | 1928540 | 1901448 | -1.4% | 1534887 | 1192612 | -22.3% |

## Local browser measurements

Five measured Chromium navigations followed one warm-up at 390 × 900 in Persian. Each navigation opened the mobile menu and dismissed it with Escape three times after hydration. The Web Vitals library shipped with the installed Next version observed all six interactions per navigation. Routing allowed localhost only. Browser caching was disabled by request interception. No CPU or network throttling was applied. The service was running in development mode.

| Metric | Five observations | Nearest-rank P75 | Proposed target |
| --- | --- | ---: | ---: |
| LCP, ms | 552, 528, 14824, 2196, 464 | 2196 | < 2500 |
| INP, ms | 48, 40, 48, 48, 48 | 48 | < 200 |
| CLS | 0.00108, 0.00110, 0.00108, 0.00110, 0.00110 | 0.00110 | < 0.1 |

The slowest page took 14,442 ms just to receive the first byte. All three local P75 values met the proposed targets, with one large LCP outlier. These measurements do not establish field percentiles, a Production latency result or a before/after improvement in Core Web Vitals. Compare real traffic of similar volume with the existing vitals and timing views after an owner-approved rollout.

## Verification scope

- Both baseline and candidate use the repository production pipeline with the PostgreSQL client, Webpack, TypeScript, static page generation and trace check. The final build completed in 596 seconds with 146 generated pages, 1,085 trace manifests and 630,183 entries. The baseline produced 1,085 manifests and 624,504 entries. Runtime storage was excluded from both. The isolated build uses a 6,656 MiB Node heap ceiling, two configured worker slots and a separate output directory. The running development service keeps its own output. Use `node scripts/measure-route-assets.cjs` after each build. It compares unique client chunks associated with route entries plus root files, and route CSS entries excluding error-only CSS. The JS estimate includes shared error-boundary code. These totals describe the build graph. They are distinct from compressed bytes actually transferred to a particular visitor.
- PostgreSQL checks covered concurrent Settings leases, idle queue retention, job authority, vitals intake and dashboard health, translated publications, product search, extra categories, Store customer journey, checkout review, shared Pay checkout and invoice logo. The operations fixture confirms one batch insert for seven valid vitals. The scale suite also covers stale fills after invalidation, corrupted cache data and the bounded timing ring.
- Focused client checks exercised the Nova theme, navigation, media administration, forms, ads, realtime links and playback. The architecture boundary gate passed. No hosted CI or production deployment was requested.
- In Chromium the new Monitoring panel was mounted with controlled browser storage and two synthetic versions. The scenario checked a missing baseline, saving, comparing a P95 change from 225 to 175 ms and clearing the baseline. A duplicated region label found by axe was fixed. No scoped violations or page overflow remained at 390 and 1440 pixels. This scenario checks panel behavior independently of authentication.
- A second browser run used the local password form and a temporary role limited to settings management. The Monitoring API returned real groups. Save, compare and clear worked with that response. At 390 and 1440 pixels the panel had no scoped axe violations, page errors or horizontal overflow. The authenticated dashboard returned 200 with its shell. The temporary account and role were removed.
- In Music administration a separate temporary role opened the add form. The artist and album requests returned 20 and 8 choices. Arrow Down and Enter selected an artist, an unmatched search returned zero rows and Escape closed the list. The picker had no scoped axe violations or overflow at either width. The temporary account and role were removed.
- The browser pass covered the homepage, Software, Products, Magazine, Music, Forum, Games, Cinema, Feed, Login and Cart at 390 and 1440 pixels. Guest checkout reached Login. Comparisons sampled computed typography and bounding boxes and compared screenshots. Dynamic slides, feed contents and development overlays prevent blanket pixel equality. The pass caught a narrow desktop feed column and an extra 21 pixels in the footer. Restoring the scoped feed rule and extracting the newsletter rules restored the measured widths and footer heights. Products and Feed match the 675 and 1,062 pixel desktop and mobile footer heights on the final source.
- One Feed navigation during development recompilation reported a Next router initialization error. An independent visit after compilation showed the rendered heading, no overflow and no router exception. One local profile image returned 404 and the development browser warned about unused error-page CSS preloads. No user images were replaced. The checks sample shared layouts and do not cover every secondary route or disabled feature combination.
- Independent review found a mismatch for free offers. A second issue surfaced in pixel comparisons when route CSS overrode product tiles. Both were corrected. A broad worktree scan remains advisory and does not authorize removal of branches, backups or overlays.

## Priorities for subsequent work

1. Measure the 500-product fallback with dense variants, active specification groups and a realistic request mix. Track time spent in SQL separately from offer evaluation and rendering. Preserve the same visibility, price and stock checks before expanding the optimized path.
2. Use measurements from the deployed revision to check cold and warm P75 by section and locale. Investigate the slowest groups first. Use the same version, request mix and sample counts when interpreting the 128-entry window.
3. Isolate remaining Admin, Magazine and Forum styles with authenticated responsive coverage. Check cross-route navigation and the iframe preview before moving another shared rule. Give each remaining dependency cycle a separate, owner-scoped change and preserve transactional entry points.

## Rollback

Revert this PR as one unit and rebuild the previous app. No database rollback is required. Existing completed-job retention remains irreversible for rows already expired under the seven-day policy. Browser snapshots can be cleared from Monitoring. Keep local storage, environment, database and unrelated overlays in place when synchronizing a reviewed checkout.
