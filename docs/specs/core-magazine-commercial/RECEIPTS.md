# Receipt tracking and real browser acceptance — 2026-12-09

Owner merged PR575 and authorized completing the next slice without another
approval cycle. Base `79512616`, branch `feat/platform-receipts-real-e2e-2026-12-09`,
worktree `.mobocom/commercial-platform-receipts-20261209`. Continue existing
[checkout](CHECKOUT.md); keep approved8m/80m toman defaults and actual-site salesOFF.

## Scope and invariants

Repository gains a read-only `/admin/repository/purchases` page through its existing
manifest/menu/shell. Current `repository.manage` OR `settings.manage`, canonical
Identity and the Repository module guard apply inside each read transaction.
Vendor/sale switches do not hide history. No new schema, payment gateway, financial
state, identity, balance, repair/refund command or replay is planned.

Existing Admin GET `view=platform-purchases` accepts bounded page/userId/licenseId/
exact requestId/BUY-or-RENEW filters,25rows, deterministic descending IDs and a
consistent Serializable count/page (also compatible with SQLite's supported isolation level). The DTO exposes recorded amount/IRT, term,
old/new cutoff, owner/license/WalletTx IDs and independently labelled CURRENT license
status/cutoff. Later renewal or revocation does not invalidate a historical receipt.
Wallet proof checks exact owner, IRR debit=-storedIRTprice*10, DONE/PURCHASE and the
canonical nonce key. No mutable price recomputation, license material, cryptographic
hashes, auth data, raw Wallet description or customer financial totals are returned.

GET `view=platform-purchase-check` requires canonical positive numeric `userId` and
exact URL-safe8–64-character `requestId`. It returns RECORDED, LEDGER_ONLY or NOT_FOUND.
These are read diagnostics, not persisted payment states. A Wallet key belonging to
a different account refuses409 without returning that account's data. NOT_FOUND only
means no committed record is visible at this instant; it never proves absence of an
in-flight operation or authorizes another debit. Orphan/failed/inconsistent records
require manual review. There is no automatic compensation or issuance.

UI direction: extend the existing wide Persian RTL Repository shell and SDS/MoboCom
forms, table/card spacing, typography, semantic colors and both themes. The primary
task is finding an account/nonce and comparing immutable financial facts with current
license state. Keep amount/unit pairs together and long IDs LTR/wrapping. Show loading,
empty, invalid filter, denied, recorded, orphan, mismatch and not-visible states, with
keyboard-labelled controls, pagination, current results and explicit refresh. No
decorative metrics, public-surface redesign or new design system. Figma frames are
unavailable; checked-in primitives and current approved Admin are authoritative.

## Required acceptance

Connected PostgreSQL checks use owned synthetic records, current permissions,
module-off, sale/vendor-off history, strict filter bounds, stable page/count,
historical-vs-current dates, missing/inconsistent/orphan keys, no sensitive DTO
fields and no financial writes by reads. Deliberately break a new guard/proof and
observe its regression fail before restoring the original bytes. Run relevant
existing checkout and license regressions plus domain units and full types.

Close PR575's browser evidence gap with real browser→HTTP→canonical service→owned
PostgreSQL purchase/renewal, monthly/yearly charges, exact-cutoff claims, nonce replay,
lost-response recovery, stale/insufficient/current-user/Origin/permission refusal,
actual Admin list/filter/tracking and read-only outcomes. Do not fulfill business API
routes with fabricated responses. A lost-response fault may discard an actual server
response after its real commit; record this separately from ordinary transport.

One heavy Next server only: temporarily run the same product bytes on the existing
`mobocom-local / mobocom-app`, loopback3000, using an owned workspace/cache, independent
Prisma client, NOSUPERUSER database, UID1000, no.env, synthetic auth/encryption and
allowlisted environment with supported schedulers disabled. A private temporary Git
startup overlay may control that test; it is NOT part of the feature branch or a
shipped runtime/test backdoor. Retain a recovery receipt before switching. Restore
the normal source/server unconditionally and verify the same container/env/mounts,
original financial hashes/counts, saleOFF and HTTP readiness before dropping only
the owned test DB/role/workspace. Preserve recovery evidence if restoration fails.

Use the approved external Cline/Bridge split execution only; no native OpenAI agents.
Sol applies reviewed Qwen artifacts and independently executes checks. Test/report
actual local evidence, eight representative theme/width views and scoped axe, source/
architecture/security/Audit/money/schema gates and affected React Doctor. Owner
merges the resulting PR to main. No live funds, public-sale activation, production
deployment or complete-release certification is authorized by this slice.
