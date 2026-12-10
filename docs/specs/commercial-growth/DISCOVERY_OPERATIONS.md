# Commercial discovery operations

The four administrator lists use their existing Ads, Cinema and Music owners. The existing permission checks protect the results and the existing edit actions still own all writes.

| Desk | Operator improvements |
| --- | --- |
| Ad placements | Search by name or placement key, filter active state, filter configured device, filter placement kind, and sort by lowest fill or highest impressions. Twenty-five rows per page and the filtered count make long lists navigable. |
| Advertisers | Search literal name, company or email, or an exact numeric ID. Filter account status, linked identity or recorded campaigns, and navigate stable results in 25-row pages. |
| Cinema people | Find a canonical profile by its ID, an alias ID or an IMDb ID. Find missing photos or biographies, filter photo protection, filter public credit availability and sort by recorded credit count. |
| Music artists | Look up an exact artist ID, find missing covers, find missing biographies, distinguish publicly credited contributors from artists with their own public works, and sort by last edit. |

Ads placement metrics use the existing 30-day report. Unmeasured rows sort after all measured fill rates. Device filtering refers to the placement's configured device. The advertiser extension uses `view=advertisers&desk=1`; the legacy advertiser list keeps its original response shape and the same financial projection. Campaign filters use stored records and statuses. The view sums stored paid minor units as integers and formats them with the existing currency helper.

Cinema public credits use titles published by the current time without audience restrictions. The list and the detail panel use the same test. In Music, own works means a live public track or a live public album. Contributor-only requires a qualifying credited track and excludes profiles with own public works. Restricted albums exclude their tracks, even when the track's own access is public. Edits continue to follow the current staff and author scope.

## Local verification

`scripts/commercial-discovery-operations.connected.cjs` ran against a fresh PostgreSQL database with a non-root application role. It checked the four lists, monetary precision above 2^53 minor units, stable page boundaries, canonical Cinema aliases, restricted credits, Music author scope, and forbidden reads. The existing Cinema people and profiles suites, Music profiles suite, commercial campaign suite, 13 Ads unit tests, TypeScript, source, architecture and security checks passed.

Chromium used the existing `mobocom-local / mobocom-app` on port 3000 with disposable fixtures. All four desks were exercised at 1440 px light and 390 px dark. The eight scoped axe scans had zero violations after the profile search hover contrast fix. Both viewports had no page-width overflow. The fixtures were removed.

## Rollback

Revert this change and resynchronize the affected source paths from the prior Git revision in the existing local container. The batch has no database migration or backfill.
