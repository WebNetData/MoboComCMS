# Platform follow-ups after PR #670

Base `99675da8` on main. The review uses the existing mobocom-local app-current service, mobocom-app on localhost port 3000. No second application server, production deployment, migration, permission change or payment-provider operation.

## Store

The listing query now aggregates active variants for each eligible product. Stock, minimum price, parent availability and attribute fallback use the same snapshot. Nonstandard offers still use the public offer evaluator or the bounded general path. This projection does not price a checkout or reserve stock.

Reproduce on a disposable migrated PostgreSQL database with `node --expose-gc scripts/store-search-intent.connected.cjs --measure-dense`. The opt-in fixture populates 10,000 products and 40,000 variants, refreshes planner statistics and includes disabled, sold out and unlimited stock choices. The ordinary scenario crosses the sparse limit with 150 parents. It checks the listing against the general path, including parent stock, inactive choices, free and promotional exceptions, price ranges and approved reviews.

| Same dense fixture, two warm-ups and 20 reads per implementation | Before | After |
| --- | ---: | ---: |
| Median elapsed, ms | 494.49 | 100.53 |
| p95 elapsed, ms | 583.33 | 137.12 |
| Median Prisma query events | 36 | 9 |
| Median heap delta, KiB | 7,179.67 | 936.89 |

These are local listing reads with a cheapest-first availability filter. Heap deltas are noisy. Neither request latency for a full page nor throughput under simultaneous load follows from this sample.

## Dependency boundaries

`node scripts/check-architecture.mjs` passed. `node docs/agent/audits/platform-inventory.cjs var/follow-accepted-graph.json` found 4,439 source files and 16,887 file edges at `d9757f99`. Cyclic groups of files fell from six to zero. Aggregating all imports by owner still gives a large strongly connected group. Cross-owner architectural independence is a separate question.

- Store order state transitions, service notes and ticket lookup have lower-level owners shared by the existing commands.
- Advanced forms import repair history directly instead of loading the complete repair command module. Pay merchant lookup lives in the transaction context and retains its active-merchant checks.
- Editorial reads, navigation configuration and settings JSON mutation no longer depend on their higher-level history or scheduling entry points.

## Knip file review

All 449 file findings from the previous review were traced with TypeScript import and re-export resolution, Next entry conventions and exact loader, script, test and documentation references. The partition concerns files only. Reachability includes optional integrations and type edges.

| Decision | Count | Evidence |
| --- | ---: | --- |
| Keep Next entries and reachable source | 408 | Framework entry or path from a route, layout, metadata, proxy or instrumentation entry |
| Keep compatibility exports | 31 | Existing `src/lib` addresses, listed below |
| Keep tools and verification inputs | 4 | Pay bank notice, package build input, prompt starters and page-block fixtures |
| Remove disconnected code | 6 | Three superseded UI components and three duplicate builder handlers |

The compatibility set under `src/lib` is `api.ts`, `apikeys.ts`, `auth.ts`, `billing.ts`, `checkout-client.ts`, `clientCookies.ts`, `db.ts`, `gateways.ts`, `happ-protocol.ts`, `page-layout.ts`, `panels.ts`, `plisio.ts`, `provision.ts`, `rbac.ts`, `reseller.ts`, `sanitize.ts`, `seo.ts`, `settings.ts`, `siteUrl.ts`, `submanage.ts`, `subs.ts`, `subscription-content.ts`, `telegram.ts`, `usernames.ts`, `v1.ts`, `wallet.ts`, `site/defaults.ts`, `site/forms.ts`, `site/store.ts`, `site/types.ts`, `site/validation.ts`.

The four script inputs are `src/modules/billing/domain/pay-bank-notice.ts`, `src/modules/packages/domain/build-input.ts`, `src/modules/prompts/domain/starters.ts`, `src/modules/site/server/page-blocks.ts`.

`TicketConversation` was superseded by TicketCenter and `UsernameField` had no remaining consumers. Merchant detail uses MerchantProfile and the shared fee fields, so the detached MerchantFees form was removed. The duplicate draft, post-template and templates files under `src/modules/site/server/http/admin/builder` had no active handlers. The public route files remain with their current owner. The permission inventory assertion follows that owner. Computed paths in external checkouts cannot be ruled out by static analysis.

## Verification

- 194 focused local tests passed before the additional scheduler regression across the affected business, authorization and rendering suites. React Doctor 0.9.17 found zero errors and zero warnings on 26 files, including all 18 files with the original 91 warnings. No diagnostic rule was disabled. This scoped check does not imply a clean scan of every component.
- Twelve non-root PostgreSQL scenarios passed on isolated fixtures. They covered mobocom-pay, pay-receiving-readiness, digital-codes, store-line-delivery, store-expert-delivery, store-order-services, repair-approval, editorial-collections, section-settings-history, configuration-history, navigation-control and database-insert-compat. The two delivery scenarios needed writable temporary storage. Navigation required a fresh schema-only database because four existing categories invalidated an exact-count assertion on the shared scratch fixture.
- The player provides a timed text label containing track and artist. Full lyrics remain on the access-checked track page when available. The label is not a synchronized transcript.

## Production route assets

The isolated non-root build of `0efef420` passed in 596.345 seconds on Node 22.23.3, Next 16.4.6 and PostgreSQL. It ran the actual production build, TypeScript, all 146 generated pages and the runtime storage trace check (1,085 manifests and 641,391 entries). The subsequent change in `d9757f99` only affects monitoring date display and its regression test. Both monitoring files passed scoped TypeScript checks with the installed compiler API and the browser scenario below. The full build and the asset table predate that final display fix. Use `node scripts/measure-route-assets.cjs` from the built checkout. The baseline uses the retained successful PR #670 build of `1f36e97d`. Values are manifest bytes before and after the change. They do not measure actual transfer under a warm browser cache.

| Route | CSS raw before | CSS raw after | CSS gzip before | CSS gzip after | JS gzip before | JS gzip after |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| `/` | 1,105,720 | 1,106,311 | 212,205 | 212,289 | 304,949 | 307,412 |
| `/software` | 1,127,361 | 1,127,952 | 216,816 | 216,900 | 311,147 | 313,610 |
| `/products` | 1,236,645 | 1,237,236 | 240,185 | 240,269 | 320,726 | 323,187 |
| `/music` | 1,105,720 | 1,106,311 | 212,205 | 212,289 | 310,905 | 313,368 |
| `/blog` | 1,272,091 | 1,220,550 | 241,503 | 235,516 | 310,318 | 312,774 |
| `/forum` | 1,304,223 | 1,242,539 | 249,396 | 237,136 | 314,378 | 316,839 |
| `/games` | 1,105,720 | 1,106,311 | 212,205 | 212,289 | 316,301 | 318,764 |
| `/cinema` | 1,105,720 | 1,106,311 | 212,205 | 212,289 | 311,665 | 314,127 |
| `/login` | 1,156,166 | 1,156,757 | 223,355 | 223,439 | 314,345 | 316,807 |
| `/admin/monitoring` | 1,901,448 | 1,767,552 | 366,504 | 344,459 | 381,271 | 379,122 |

Post styles now load with article detail and the Admin thumbnail. The section menu preview and advanced form pages load their own sheets. Forum uses the shared form controls and board-specific spacing. Compressed CSS fell by 22,045 bytes on monitoring, 5,987 on the magazine index and 12,260 on forum. Other sampled routes added 84 compressed CSS bytes. The public JavaScript increase is about 2.46 KB gzip per route. The monitoring route also saved 2,149 JS bytes gzip in this build.

## Browser evidence

Chromium ran against the existing development server on port 3000. Home, cheapest available products, magazine, forum, feed and login returned HTTP 200 in RTL at 390 and 1,440 px with no horizontal overflow, uncaught exception or captured hydration warning. The product route needed retries during the discarded cache experiment and the deliberate config reload. All six routes loaded without retries on the final pass. Screenshots differed from the retained baseline by 0–1.28% using a per-pixel absolute RGB sum threshold of 30. Sampled header, main and heading geometry matched. The magazine and forum matched the retained screenshots at both widths. The sampled footer was 21 px shorter on products and feed at both widths. These are spot checks against live local content, not a proof of pixel identity.

The authenticated music library returned 20 artist choices, eight album choices and zero hits for a unique query. Keyboard selection, Escape and the empty state worked. The scoped axe checks at both widths had no violations. A separate Chromium session restored a synthetic 90-second item with special characters. Its WebVTT track contained exactly one escaped identification cue, with no audio URL or playback. The flip-card CSS fixture verified keyboard toggling and link hit testing with ordinary and reduced motion.

Authenticated monitoring had a real render failure. One of 30 local scheduler expiry values was invalid. The page now shows a Persian fallback in that cell and retains valid dates. The stored value and scheduler semantics are unchanged. The new regression in `scripts/scale.test.cjs` passed. The browser loaded all 13 timing groups and saved, compared and cleared the local baseline. Scoped axe checks found no violations in the timing section at both widths. The dashboard returned HTTP 200 without overflow. Temporary limited staff fixtures were removed, including a verified cleanup retry after PostgreSQL timed out during the build.

## Local checkout maintenance

All 228 registered worktrees were indexed locally. Of 49 clean merged candidates, 24 older unreferenced directories moved under `.mobocom/archive-merged-20261227` with `git worktree move`. The process excluded paths with local or ignored files, locks, unmerged history, container mounts, nested worktrees and indexed references. Each move retained its directory identity, branch and HEAD and was followed by another clean status check. No branches were deleted. The other 204 paths stayed in place, including the review checkout and the runtime source mount.

The local `.mobocom/WORKTREE_INDEX.md` lists the five groups. The move log is `var/follow-archive-moves.jsonl` in the review worktree. To reverse an eligible move, use `git worktree move .mobocom/archive-merged-20261227/<name> .mobocom/<name>` from the root after confirming the old name is free and the worktree remains clean. Keep local evidence out of the PR.

## Local development

The app remains on the existing Docker service at port 3000 with its original 6,144 MiB Node heap setting. No memory safeguard, source map or type check was disabled. The Webpack development hook limits concurrent work to 24 and skips the persistent server filesystem cache. Next retains its in-process generation cache. The compressed browser build cache remains enabled. Inactive page entries have a 65-second lifetime and a three-page buffer. Selected Node SDKs and server utilities use Node module loading in development. Production and Turbopack do not use this Webpack override.

A discarded uncompressed-cache experiment pushed total Webpack cache usage to about 11 GiB and caused heavy disk activity. Only 20 generated uncompressed pack files from the experiment (7,519 MiB) were removed after the process exited. Re-enabling compression alone did not prevent Next from restarting under mixed media and Admin traffic. The final change removed server pack serialization in development. It trades reuse after process exit for lower pressure during a working session.

The local reference and final runs used separate fresh Next processes without a concurrent production build during the measured laps. They requested `/`, `/blog`, `/forum`, `/products`, `/music`, `/admin/monitoring`, `/login`, `/feed` and `/` twice. Compare response status, process ID, RSS from procfs and elapsed time including response consumption. The retained local receipts are `var/follow-compile-reference.json` and `var/follow-compile-bounded.json`.

| Observation | Main config | Final config |
| --- | ---: | ---: |
| HTTP 200 | 18/18 | 18/18 |
| First lap total | 84.695 s | 59.532 s |
| Second lap total | 2.975 s | 2.372 s |
| Second lap median | 307 ms | 234 ms |
| Last sampled RSS | 5,960 MiB | 5,542 MiB |
| Unexpected PID changes during the two laps | 0 | 0 |

Next's first logged framework time for monitoring went from 5.6 s to 1.938 s and music from 3.4 s to 2.1 s. Products rose from 2.2 s to 3.9 s. The same Next process (PID 5028) stayed up through the 18 reads, the authenticated monitoring comparison and dashboard, the six final browser routes and a further authenticated music-library check in that order. RSS after the last check was 4,383 MiB. The earlier threshold restart did not recur. These samples include dispatch. They are not isolated compiler timings. Browser traffic was present, including authenticated library activity during the final run. Startup cache state and initial RSS differed. This evidence does not establish a general percentage improvement, a hard memory cap or an absence of future restarts.

## Rollback

Revert the PR as a unit and resynchronize the reviewed checkout. A dev-only rollback can restore the prior `next.config.js` without modifying PostgreSQL or storage. Reverting the application does not undo the local directory moves described above.
