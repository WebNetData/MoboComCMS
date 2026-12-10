## Wallet-funded subscription PR 580 closeout — 2026-12-10

Local acceptance passed for the wallet-funded checkout. Independent Qwen QA found no demonstrated blocker in the reviewed source. Semgrep 1.180.0 exited 0 with zero findings and errors over the 11 byte-matched inputs. The existing browser and PostgreSQL evidence applies to the same executable source. Original Docker data and sales-off settings were verified again. The owner retains merge control. Live bank and public sale remain outside this acceptance. [Evidence](../../specs/core-magazine-commercial/funded-checkout-validation-2026-12-09.json).

## Wallet-funded subscription integration — 2026-12-09

Historical checkpoint. The December 10 closeout above supersedes the earlier Draft gates.

Continue `.mobocom/commercial-platform-funding-20261209`, branch
`feat/platform-funded-checkout-2026-12-09`, above merged PR579/main41ba3923.
Executed source `efbf1840`, owned lifecycle `74028b1c`. Only product delta:
an owner's public WALLET_TOPUP invoice links back to canonical Wallet; existing
Cloud/staff/non-top-up guards and paths remain. No financial backend, schema,
provider contract, price, production startup or settings changes.

Zero-balance synthetic accounts now fund through actual Wallet UI/API -> Invoice
-> Mellat application adapter -> real HTTP callback -> atomic PostgreSQL settlement
and canonical Wallet/Payment -> monthly buy/renew and yearly buy/license/receipt.
Only bank is simulated: ephemeral UID1000 loopback SOAP fixture and labelled
intercepted bank form. Existing MELLAT_API_URL override is set only in owned Next.
200m IRT becomes exactly2b IRR. Two paid top-ups yield one Payment/credit each;
cancelled and verification-rejected top-ups remain uncredited. Wrong/unknown refs,
same-key lost-request recovery, committed callback loss/GET recovery, concurrent
and already-paid replays, and controlled verify loss/inquiry are asserted. Caller
amount is ignored in favour of stored amount. No ADMIN_CREDIT seed remains.

61 units/HTTP;3 license suites +5 funding/checkout/callback PG suites;17 checkout,
7 Admin and7 customer-history groups; full types; actual3 subscription commands,
12 retained themed portal views,4 invoice1440/390 light/dark axe views and3 funding
captures passed. Seven new captures visually inspected. Original counts/hashes
(now including Payment), env/mounts/datasource and same container are retained;
controlled recovery/cleanup replay passed and owned fixtures removed. Earlier
journal/navigation/response-body harness failures were restored and cleaned and
are explicitly not full acceptance. Source gates/Gitleaks passed; initial scoped Semgrep passed. Final rescans timed
out despite0 findings/no errors in the last JSON report; final CLI exit is not
verified and final SAST remains an open gate;
Doctor0errors/5 inherited unsuppressed warnings.

Qwen Thinking planned and Agent generated artifacts; Sol corrected/reviewed named
files and independently executed them. Final independent QA is BLOCKED: both
models later returned upstream errors through the existing Bridge. One larger
task had launcher failure without a Cline result. No hidden model substitution,
native OpenAI agents, direct Nexus bypass or Bridge/config/key change. Completed
CLI calls are transport-only, not end-to-end success. Final scoped SAST also lacks a verified CLI exit after two bounded timeouts.
Publish a DRAFT PR only;
obtain independent review before merge. Bank simulation does not establish live
gateway readiness. Commercial launch remains PARTIAL; actual salesOFF8m/80m toman.
Rollback is source/test-only, retaining financial history. Live bank, public sale,
production release/merge/deployment remain separate.

[Executed evidence](../../specs/core-magazine-commercial/funded-checkout-validation-2026-12-09.json).

## Hosted subscription renewal notice — 2026-12-11

Repository sends one inbox warning and expiry notice per purchased period through the existing scheduler. [Scope and executed verification](../../specs/core-magazine-commercial/RENEWAL_NOTICES.md).

## Account license state reliability — 2026-12-09

Owner continued commercial readiness after merged PR578/main61d13137.
Authoritative checkout `.mobocom/commercial-platform-license-state-20261209`,
branch `fix/platform-license-state-2026-12-09`; accepted sourceb38a88a4.
Only `dashboard/licenses/page.tsx` changes product behavior: abort/generation/mount
guards keep older GET data/errors/loading from replacing newer license rows.
Starting a current GET clears stale keys; validated render fields, explicit
read-only refresh and separate errors make failure/recovery truthful. Existing
canonical session-ID remount and purchase/history/nonce behavior remain.
Release-site commands use one synchronous lock, status/ok:true acknowledgment,
generic rejected/unknown messages and a canonical GET without POST replay.
No server/API/schema/price/provider/payment changes; actual salesOFF8m/80m toman.

Real negative run5a6491b1 against original product/test6f5b7958 reproduced old empty
GET arriving after confirmed buy: newest license count1 became0. Original env,
mounts/data hashes were restored and owned fixtures cleaned. Partial positive
2661b1e4 passed the stale race but stopped at an overbroad test alert matching
Next.js's announcer; scoped selector corrected without product changes. It is not
full acceptance. Accepted runf9456504 uses actual HTTP responses, no fabricated
business JSON: distinct successful nonempty GET and fulfilled-or-cancelled older
request are asserted; failed GET hides old keys and explicit GET recovers. Real
Origin403 retains the synthetic activation; real committed200 response loss shows
unknown outcome and reads inactive state. Duplicate DOM clicks produce one POST
per explicit confirmation, with two distinct decisions and no POST replay.
Full financial hashes and activation state are asserted separately.

57units/HTTP,3 license PostgreSQL suites,17 checkout/7 Admin receipt/7 own history
groups/full types passed on synthetic nonroot/no.env PostgreSQL. Existing3 actual
money commands, history/session/auth/nonce recovery,12 themed/responsive views and
whole customer-portal axe passed. Four changed monthly views plus3 error/outcome
images visually inspected. Source/security/Audit/schema/money/Gitleaks passed;
Doctor0errors/3 reviewed unsuppressed warnings. Owned fixtures/PG workspace removed,
original financial hashes/counts/env/mounts/datasource and same container retained;
controlled recovery/cleanup replay passed. Nested helper explicitly synchronized.

Qwen Thinking planned/reviewed; Agent supplied artifacts. All5 completed calls
reported expected models, default reasoning, independent Bridge states and exit0.
QA's private/no-op route sketch was rejected/corrected. Final review found no source
blocker, but incorrectly described in-progress positive release checks as passed;
that statement is excluded from evidence. Sol's later execution is acceptance.
No native OpenAI agents, raw Nexus bypass, provider/config/key changes or fallback.
Serena was used before interruption; its later unanswered edit was handled with
an exact-source guard, preserving unrelated work. Existing clipboard timer remains
outside scope. Rollback reverts presentation/tests only, preserving financial
history and noting the pre-slice stale-read limitation. Commercial launch remains
PARTIAL; live providers/full release/public sale need separate authorization.

[Executed evidence](../../specs/core-magazine-commercial/license-state-validation-2026-12-09.json).

## New customer subscription journey — 2026-12-09

The owner authorized completing subscription discoverability and canonical Wallet
funding navigation after merged PR577/mainc07e7d2f. Authoritative checkout:
`.mobocom/commercial-platform-onboarding-20261209`, branch
`feat/platform-customer-onboarding-2026-12-09`; tested source7f8ce331.
AccountShell now exposes `/dashboard/licenses` whenever Repository is enabled,
including an account with no license, with label «اشتراک و لایسنس‌ها».
The redundant ownership-discovery fetch/state was removed. An available offer
with insufficient balance exposes a fixed `/dashboard/wallet` AppLink and an
instruction to return and review terms. Unavailable sale, pending outcome and
review branches do not expose this funding action. No automatic purchase,
query/redirect target, new gateway, price, schema, API or financial logic change.
Actual-site sales remainOFF; defaults8m monthly/80m yearly **toman**.

57units/HTTP,3 license PostgreSQL suites,17 checkout/7 Admin receipt/7 own history
groups and full types passed on synthetic nonroot/no.env PostgreSQL. Real same-
container HTTP/browser covered a new empty account's menu, saleOFF refusal,
wallet GET200 round-trip and fresh offer GET200 with no financial commands, no new
license/receipt and unchanged financial hashes, plus the existing3 real synthetic
BUY/RENEW commands and receipt/auth/nonce/replay tests.12 theme/width views had
axe0/overflow0/pageErrors0; four new poor-account views visually inspected.
No live gateway top-up was performed. An interrupted earlier run was recovered
from its journal after Docker was started; original hashes/config matched.
The fresh accepted run also passed controlled recovery and cleanup replay.
All original customer financial data/env/mounts remain; only owned fixtures removed.

Qwen Thinking supplied architecture assignments and independent review; Agent
supplied source/test artifacts. All4 completed calls had expected reported models,
independent loopback states, default reasoning and exit0/completed. CLI completion
remains transport-only; Sol corrected/scoped artifacts and independently ran tests.
One earlier launcher attempt returned1 without a model result; one safe smaller-
context retry succeeded. No native OpenAI agents, raw Nexus calls or fallback.
React Doctor0errors/8 existing reviewed warnings; no rule suppression.

Rollback reverts the two presentation files and their test additions; all licenses,
receipts, wallet and identity history remain. Overall commercialization remains
PARTIAL: live funding/provider validation, complete release gates and explicit
sale/production approval remain separate. Owner merges/deploys; no hosted CI run.

[Executed evidence](../../specs/core-magazine-commercial/customer-onboarding-validation-2026-12-09.json).

## Customer subscription history — 2026-12-09

Published [PR577](https://github.com/WebNetData/MoboComCMS/pull/577) to `main`,
initial head3d39d43c. GitHub verified OPEN/non-draft and MERGEABLE/CLEAN with no
hosted checks dispatched. Owner merges; this publication note is documentation
only and accepted customer/payment/UI code remains9643f58b.

Owner requested continuing after merging PR576/main35d72a63. Authoritative source
`.mobocom/commercial-platform-customer-20261209`, branch
`feat/platform-customer-receipts-2026-12-09`; final tested source9643f58b.
[Contract](../../specs/core-magazine-commercial/CUSTOMER_RECEIPTS.md) ·
[Sanitized executed receipt](../../specs/core-magazine-commercial/customer-receipts-validation-2026-12-09.json).

New Repository `domain/platform-history.ts` validates bounded query/exact success
DTOs, `server/platform-commerce/history.ts` composes current platformUser/Identity/
module authority with one Serializable own-user count/page transaction, and the
existing HTTP owner exports GET_purchases at `/api/repo/platform/purchases`.
Only optional single page1..10000,25 rows descendingID; caller owner/license/nonce
filters and duplicates refuse422 after auth/module checks. No staff bypass.
Selected public receipt columns feed the unchanged serializer implementation via
a narrowed Pick. No Wallet ID, key/hash, email, owner/private metadata, current
price/license state or new schema is exposed. Sale/vendorOFF retains history.

`PlatformHistory.tsx` adds styled RTL account-native receipt rows, exact Toman
amounts, operation/term, date/historical cutoff, keyboard nonce details and GET-only
refresh/paging. Decoder binds the expected page and checks shape/order/count/dates/
amount/currency before formatting. Abort/request keys hide stale results. Canonical
session-ID keys remount history and the existing dashboard state on account/auth
change; existing actions and per-account unknown-purchase storage remain intact.
Confirmed purchase callbacks refresh history. Unknown HTTP/limiter failures become
generic private500, Vary Cookie preserves prior values/*, typed Origin/command/
nonce errors retain their contracts. No automatic charge/retry/refund/reissue/export.

Executed:57 units/HTTP passed0fail0skip;3 existing license PG suites,17 checkout,
7 Admin receipt and7 new owner-history groups passed on fresh299 migrations as
LinuxUID1000/NOSUPERUSER/no.env.26 buyer rows plus foreign/staff receipts verify
count/page/order/privacy/no staff bypass, current session/suspension before malformed
query, sale/vendorOFF, moduleOFF, historical cutoff after revoke and unchanged full
financial/Audit hashes for reads. Private owner-predicate removal produced an
AssertionError; exact restoration passed. Full TypeScript and source/import3853,
release manifest41releases/5unreleased, architecture/security/Audit/schema/money
checks passed. Gitleaks0, bounded host-operations Semgrep3rules/16targets0findings;
this is not full financial SAST. Doctor0errors/6 reviewed warnings, no suppression.

Real maintained same-container lifecycle passed twice with no business-response
fixtures. Final b92e26b0 tests own monthly2/yearly1/poor0/staff0, unknown-owner422,
anonymous401, explicit GET failure hides old rows, GET retry, keyboard details and
real in-place cookie/NextAuth session change. Existing monthly buy/renew/yearly
commands, exact IRR, concurrent nonce and lost-response GET recovery still pass.
Eight1440/390 light/dark scoped axe0/overflow0/pageerrors0. Four changed customer
views were inspected; existing SDS/account styles preserved, Figma unavailable.
First ed748490 functional evidence passed, but full-page scroll/mask artifacts were
rejected and8images removed. Final capture resets scroll and hides license code
text as well as masking it, with caret initial. Synthetic fixtures only; no actual
API/customer credentials were captured or exported. Full receipt binds final hashes.

Same containerID/env/mounts/datasource/PID/readiness200 restored and verified.
Original user17/role11/product23/order45/invoice68/page6/license0/receipt0/WalletTx19/
accounts2 and six financial hashes stayed unchanged; migration299, price row absent,
salesOFF approved monthly8m/yearly80m **toman**.5427 inputs matched (110 EOL-only,
0content mismatch). Owned DB/role/workspace/backup and separate PG snapshot removed;
earlier owner backups and all unrelated root/worktree edits preserved. Later docs/
derived engineering knowledge change no accepted financial/UI code.

Six actual Qwen Thinking/Agent runs through the unchanged validated Cline Bridge
used independent State and default reasoning; exit0/completed actual model/usage
records are in the receipt. An initial pre-model failure was the stopped Bridge;
existing start.cjs was temporarily started on loopback, no provider/key/service/
startup change. Sol corrected artifacts, rejected fictional PG models/skips and
executed real canonical tests. Final independent Thinking review found no scoped
blocker. No native OpenAI agents/fallback or direct Cline execution claim. Serena
initialization did not respond; targeted local reads/patches preserved scope.

Remaining non-blocking observations: existing same-account license-card load()
does not abort/sequence overlapping requests; new history is sequenced and account
remounts clear prior-account state. History shows a privacy-safe generic retry for
422/429/5xx. Doctor's component complexity/fixed small-array and inherited date/fetch/
advisory sequencing warnings were reviewed. No broad release readiness claim.
Rollback reverts compatible read/UI source while retaining receipts, Wallet history,
license keys/cutoffs and migration299. No production build/full Pay release suite,
live funds/providers, public sale/distribution, hosted CI, merge or deployment.
Owner merges the new PR.

## Receipt history and real HTTP acceptance — 2026-12-09

Published [PR576](https://github.com/WebNetData/MoboComCMS/pull/576) to `main` from
this branch, initial publication head `7c1c2d9`. GitHub verified OPEN/non-draft,
MERGEABLE/CLEAN with no hosted checks dispatched. The owner merges. This publication
note changes documentation only; accepted financial/UI code remains `2c511668`.

Owner merged PR575/main `79512616` and authorized completing the next slice.
Authoritative branch `feat/platform-receipts-real-e2e-2026-12-09`, worktree
`.mobocom/commercial-platform-receipts-20261209`; accepted product/test commit
`2c511668`. Later commits update documentation and its generated engineering-knowledge text;
accepted financial/UI code remains unchanged.
[Typed scope and recovery](../../specs/core-magazine-commercial/RECEIPTS.md) ·
[Sanitized executed receipt](../../specs/core-magazine-commercial/receipts-validation-2026-12-09.json).

Repository owns new `domain/platform-purchases.ts`, `server/platform-commerce/
{purchases,purchase-view}.ts`, existing Admin GET views and the manifest/menu/shell
entry for `/admin/repository/purchases`. Canonical current Identity/permission and
module authority precede each Serializable read transaction. Exact AND filters,
25-row deterministic pages/count, account+nonce tracking and minimal private/no-store
DTOs expose immutable financial facts separately from current license status/cutoff.
RECORDED/LEDGER_ONLY/NOT_FOUND are diagnostics only. Foreign-key ownership conflicts
refuse without disclosure; no write, credit/refund/reissue/replay command was added.
The shared nonce validator also rejects trailing-newline/noncanonical values.

Executed local acceptance:
-48 scoped units passed;3 existing platform/vendor/owner PostgreSQL suites and17
checkout financial groups passed.7 new receipt groups cover paging, AND filters,
authority/revocation/module-off, history with sale/vendorOFF, strict raw input,
minimal DTOs, proof mismatch, orphan/foreign ledger and no financial writes by reads.
A fresh authority check was deliberately removed ONLY from a disposable source copy;
its regression failed with Missing expected rejection, exact bytes restored and the
positive suite/full TypeScript passed. Fresh299 migrations, UID1000/NOSUPERUSER/no.env.
Host unit invocation lacked typescript-api; installed Docker dependencies ran the units.
- `node scripts/repository-platform-real.lifecycle.cjs` exited0. Real Chromium→Next
HTTP→canonical Identity/Wallet/Audit→owned PostgreSQL monthly buy/manual renewal/yearly
buy created3 immutable receipts/2 keys/3 exact IRR debits. Original key/source/paid basis
survived renewal. Concurrent/exact nonce replay did not debit again. A real committed
renewal HTTP response was discarded; reload/GET receipt recovery while saleOFF made
no fresh payment POST. No business API response fixtures were used. Insufficient402,
missing/foreignOrigin403, cross-account/stale quote/stale cutoff409, current-role403,
suspended-account401 and module404 all ran against the actual server. Admin list,
AND filters, Enter tracking, NOT_FOUND caution, synthetic orphan diagnostic, historical
MATCH after current revocation and sale/vendorOFF history passed without money writes.
-8 actual1440/390 light/dark views passed scoped WCAG A/AA axe0, no document overflow
or page errors. All8 screenshots were inspected; generated keys were masked. Existing
SDS/MoboCom layout/colors/RTL were retained; Figma frames unavailable. Mobile tables
remain in the existing focusable horizontal scroll wrapper. Doctor:0errors/10 reviewed
warnings (error-body/status/finally heuristics, modest table complexity/markup reuse,
pre-existing shared FastRefresh exports and intentionally ordered authorization).
-Architecture/security/Audit/schema/money UI invariants and Gitleaks0 passed. Existing
bounded Semgrep host-operations config ran3rules/29targets,0findings/errors; this is
not a comprehensive financial SAST certification. No suppression or hosted workflow.
-The same container ID/environment/mounts/loopback3000 were verified after restoration.
Actual Next process UID/cwd/datasource hash was inspected with the appropriate UID.
Original user17/role11/product23/order45/invoice68/page6/license0/receipt0/WalletTx19/
accounts2, six full financial hashes and299 migrations stayed unchanged. Pricing row
remained absent, default monthly8m/yearly80m **toman**, salesOFF.5419 source inputs
matched;112 CRLF/LF-only and0 content mismatches. New nested test helpers were explicitly
synchronized because startup copies root scripts only. Original code is intentionally
updated to accepted source; original configuration/data are preserved, not rewound.

The247361ms successful lifecycle created an owned synthetic-only env/cache/client/PG
role/database and private one-file startup Git overlay, never a shipped test bypass.
Its controlled post-browser exception proved unconditional restoration; replaying
cleanup with already-removed owned resources also passed. Atomic fsynced journal,
pre-switch intent, ownership markers and nonce-labeled backup cleanup address the
independent QA findings. Owned DB/role/workspace/backup and active lock were removed;
original backups remain. Three earlier attempts were not accepted: wrong UID for
process proof, premature default hydration assertion and an exact-label selector
including option text. Each restored/cleaned before a fresh owned run; no automatic
replay of a customer payment occurred. Private evidence: root `.mobocom/platform-real-e2e/`
and `.mobocom/commercial-receipts-20261209/`; portable JSON excludes keys/cookies/URLs.

External Qwen used9 actual completed runs through the unchanged validated Cline Bridge:
Thinking managers/reviews and Agent implementation/UI/unit/browser artifacts, each
with independent State, default reasoning, expected reported model and exit0/completed.
Sol corrected/rejected inaccurate artifacts and independently applied/executed checks;
CLI transport success alone is never task acceptance. Three launcher failures had no
completed model run and are recorded separately. Total reported Qwen input54987/output29785
tokens; no native OpenAI subagents or model fallback. Final Thinking review found no
demonstrated scoped blocker; unchecked client casts of canonical successful DTO rows
remain a non-blocking malformed-response robustness gap, not payment authorization.

Rollback removes compatible read/UI source or disables sales while retaining receipts,
Wallet history/balances, license keys/cutoffs and migration299. Never auto-refund/reissue,
create a fresh nonce for an unknown outcome or restore old customer data automatically.
Production build/full Pay release suite, live provider, public distribution/launch and
real-money sale activation remain separate gates. Owner merges the PR; no deployment.

Final bounded acceptance2026-12-09: [sanitized executed receipt](../../specs/core-magazine-commercial/checkout-validation-2026-12-09.json).
The final Persian-input/license-row browser regression passed14 observations/eight
scopes after a transient Next dev memory restart; contexts now close serially and
unrelated Chat requests are blocked only in the harness. Final17 financial cases,
full types, source/import3843, release manifest and scoped gates passed. The same
container matched5400 source inputs (94 CRLF/LF-only differences,0 content mismatches).
Counts stayed user17/product23/order45/invoice68/page6/repoLicense0, WalletTx19/
WalletAccount2. Financial hashes stayed identical, sales remained off and no price
row was seeded. Nested scripts were explicitly synchronized; startup copies script
root files only. The receipt records the accepted source commit; later acceptance
prose/JSON commits do not change product source. No live financial browser or
production-readiness claim.

## Wallet subscription checkout — 2026-12-09

Authoritative branch `feat/commercial-platform-checkout-2026-12-09` in
`.mobocom/commercial-platform-checkout-20261209`, based on merged main157ad0df/PR574.
Owner confirmed monthly8,000,000 and yearly80,000,000 **toman**. Prices are editable in
existing `/admin/repository/settings`; the local actual configuration remains absent,
therefore sales OFF with approved defaults. New customer review/receipt flow lives at
`/dashboard/licenses`. [Contract and recovery](../../specs/core-magazine-commercial/CHECKOUT.md).

Repository owns shared private SKU provisioning, licensed periods and immutable
successful-operation receipts. Existing Settings, current Identity, canonical Wallet
and strict Audit compose one Serializable transaction. Wallet debits are exactIRR
80m/800m; never interpret toman as rial. No public catalog/ZIP/Core redistribution,
automatic renewal, second ledger/order/payment system or provider integration. Source,
original price/key and history stay unchanged during renewal; exact cutoff is claimed.
Prices and nonsecret nonce/review metadata are per-account; generated keys are never
persisted in browser state. Explicit unknown-outcome recovery retains the same nonce.
A changed policy/quote after unknown outcome can require operator-assisted review;
no automatic replay, fresh nonce or hidden OpenAI fallback.

Executed evidence so far for this source slice:
-31 scoped units passed; real Repository grant/vendor-license/owner PostgreSQL
regressions passed. The new financial fixture passed17 scenarios with real Identity
JWT/current-user checks, Wallet conversion/ledger, strict Audit, nonce and renewal
races, insufficient-funds/Audit rollback, orphan refusal, immutable/ownership SQL
checks, account switching, stale quotes, revocation/module-off and corrupt prices.
- Fresh299 migrations and historical298→299 rehearsal passed as UID1000,
NOSUPERUSER, no.env. Original synthetic user/license/key/account/ledger hashes stayed
identical and no paid receipts or price settings were invented. Owned DB/role dropped.
Full TypeScript passed; final UI/helper changes receive scoped final checks below.
- Actual same-container Playwright passed reviewed buy/cancel/manual renewal,
exact-cutoff payload, lost-response reload/receipt lookup without POST replay, known
rejection and explicit refresh. Payment actions use **explicit page transport contract
fixtures**, not fake claims of real wallet mutations. Real HTTP default-price/off,
Origin403 and current-role403 probes ran against the application server separately.
- Eight scoped1440/390 light/dark views had axe0, no document overflow/page errors;
screenshots inspected. Figma frames were unavailable; existing SDS/MoboCom styles
were retained. Final fixture now includes the synthetic license row and Persian
price-input regression; final acceptance is recorded in the portable receipt.
- Scoped Gitleaks0 and existing bounded Semgrep host-operation rules0; the latter
is not a comprehensive financial SAST certification. Architecture/security/Audit/
schema/money UI invariants passed. Doctor reported0errors, reviewed maintainability/
performance warnings; no suppression. Final source and scanner receipts below bind
accepted evidence to hashes rather than claiming whole-site release readiness.

External Qwen Thinking supplied manager/independent reviews; Qwen Agent supplied
schema/code/test/UI artifacts. Sol rejected incorrect signatures, duplicate source,
wrong currency assumptions and other regressions, applied bounded corrections and
executed tests independently. Launcher exit0/completed is transport evidence only;
no direct Cline shell execution is claimed. Native OpenAI subagents were not used.
Private raw records: root `.mobocom/commercial-checkout-20261209/`; portable sanitized
acceptance is linked below. No hosted workflow, merge, production rollout or live sale.

Rollback disables sales while retaining migration299, receipts, Wallet history,
license keys/cutoffs and Audit; compatible source can roll back. Never delete money
history or auto-compensate an ambiguous payment. Complete Pay release/build/live
provider and redistribution approvals remain separate launch gates.

## Private subscription operator interface — verified2026-12-09

Owner requested commercial continuation after merging PRs #571–573. This slice is
on `feat/commercial-platform-operator-2026-12-08`, based on main `b163b7ca`, in
`.mobocom/commercial-platform-operator-20261208`. It connects the existing private
Core + Magazine grant/renew commands to `/admin/repository/licenses`.

The operator enters a canonical active numeric UserId, one/twelve-month term and
reason. Generated keys remain in page state and are never logged. Stored use
deadline/period and update-window extension are separate. Renewal acknowledges
the exact rendered cutoff; changed-row keys invalidate old review. Synchronous
locks and visible blocked/error states require an explicit successful read/review
after a failed write; no automatic replay or close/reopen bypass. Existing gift,
revocation/reactivation and site-release controls remain. Legacy missing claims
are displayed as unspecified. Platform revoke copy preserves installed code/data.
No server/API/schema/dependency, payment, pricing or public visual changes.

Source owners: existing Repository license page and its new page-local
`PlatformSubscription.tsx`; canonical Identity and vendor transaction/Audit remain.
UI inherits the existing RTL Admin/SDS card/form/table tokens in both themes.
Figma frames were unavailable; no new palette or shared design system was added.

Executed evidence:

- 18 tests in `repository.test.cjs` and `release-distribution-audit.test.cjs`;
  registered `repository-platform-plan`, `repository-vendor-licenses` and
  `repository-license-owner` all passed on fresh PostgreSQL 17 through 298
  migrations, without .env as UID1000 and a non-superuser DB owner. Owned DB/role
  removed. Full TypeScript passed again after final loading/lock corrections.
- `node scripts/repository-platform-operator.browser.cjs` passed against the one
  existing localhost:3000 server with owned synthetic fixtures. Actual monthly
  and annual issuance, legacy gift, separate update-window extension, two-context
  real409/exact-cutoff renewal, explicit re-review, missing-Origin/permission403,
  revoked and legacy rows, expired annual restart and keyboard acknowledgment
  passed. One controlled POST abort and failed GET simulate transport failure;
  those fault cases are distinguished from real successful server mutations.
- Four real1440/390 light/dark cases passed with actual cookie-driven theme
  switching, zero scoped WCAG A/AA axe violations, no document overflow/page
  errors and inspected screenshots. The existing table scrolls horizontally on
  mobile. Generated keys are masked in screenshots; synthetic auth files are
  deleted and subjects removed in finally. The test intentionally failed the old
  page at `UI_OPERATOR_ACTION_MISSING` before source synchronization.
- Fixture cleanup preserved a separately owned reference/license/user and its
  referenced product. Product reference checks/deletion use Serializable; no
  automatic replay. Only exact owned fixture IDs/prefixes are removed. A failed
  cleanup retains its state for review instead of falsely reporting success.
- Installed React Doctor, no-cache/telemetry/supply-chain disabled: no bug/error
  diagnostics on two files, one reviewed maintainability complexity warning in
  the renewal component. No suppression. Source/import3832, architecture and
  security invariants passed. Host source-check first lacked typescript-api;
  the authoritative check passed inside the existing container as node.

External Qwen Agent produced UI/fixture artifacts, Thinking supplied manager and
independent QA review. Malformed/regressing proposals were rejected; Sol applied
bounded corrections and independently executed verification. Static QA accepted
the supplied source, not a claim that Qwen ran tests. Direct Cline shell execution
remains unverified. Private raw receipts: root `.mobocom/commercial-operator-20261208/`;
portable browser receipts: this checkout `.mobocom/repository-platform-operator/`.
Initial browser selectors included option text in an exact label and were fixed;
the expired fixture initially violated end>createdAt and was made coherent. No
product constraint or assertion was weakened.

Local runtime remains `mobocom-local / mobocom-app` (service `app-current`), same
container/network/env/storage/database. Its `/app` UI files match this worktree;
the read-only `/src` binding still points at the previous commercial checkout.
Resolve the authoritative source before restart and reapply the two named UI
files until this PR is owner-merged and the bound source is updated. Do not start
the historical Compose `app` or another development server. Rollback reverts the
two UI files; issued licenses/keys/Audit are retained. The private SKU remains
unpublished; prices, billing, auto-renewal, public delivery and rights review are
subsequent contracts. No hosted workflow, production or owner merge performed.

## Private Core + Magazine subscription acceptance — 2026-12-08

The private subscription continues the existing Repository owner and reserved SKU. Its operator grant/renew entrypoints now fail closed without request context; renewal rejects a different PLATFORM SKU. Existing current-permission checks, Serializable claims/retry and strict transactional Audit remain canonical. No migration or parallel license/transaction system was added.

The maintained legacy regression preserves the schema-default blank license email and searches the fixture's unique note. The earlier description of SQL NULL was incorrect. The suite is now registered in `run-pg-checks.cjs`. Six connected Repository suites and 18 focused unit tests passed on an empty PostgreSQL 17 database through 298 migrations with no .env, Linux UID1000 and a non-superuser owner. Full TypeScript passed. Races, current-role revocation, Audit rollback and cross-SKU refusal are asserted; the foreign-SKU case and context-removal fault demonstrated genuine failures before restoration. All owned DB fixtures/roles were removed.

See [source acceptance](../../specs/core-magazine-commercial/SPEC.md#source-acceptance-fixes--2026-12-08) for commands, evidence limits and rollback. External Qwen supplied review/artifacts; Sol independently ran the tests. The private SKU remains unpublished: distribution/BOM legal approval, prices, collection, auto-renewal and public delivery are still launch prerequisites, not claims made by these source tests. No production operation, customer data or merge.

# Commercial module isolation — owner2026-11-15

## Scheduled episode announcements while modules are optional

The Cinema producer checks current effective Cinema and Reviews state
at admission and before changing an airing. Each recipient uses a fresh
state read and the existing Inbox transaction. The announcement and
its delivery jobs commit with the advance of the same airing cursor.
An unavailable dependency leaves the remaining recipients for the
next pass. A recipient already admitted may finish its transaction.

The cursor claim requires the original airing date and a still-pending
row. A concurrent worker can only advance the cursor. An Inbox failure
rolls the claim back. Date changes, removed episodes, existing notice keys
and bounded pages still use the same Cinema and Inbox owners. Source revert
keeps scheduled rows, notification rows and delivery keys usable.

On branch `feat/cinema-episode-worker-boundary-2026-12-06` based on
`c70f3ef6`, native PostgreSQL 17 applied 297 migrations. The previous
producer sent an episode notice with Cinema disabled. The repaired test
retained the original airing with either module disabled, paused after the
first eligible recipient when Reviews changed, and rolled back the Inbox
write and cursor during an injected failure. Two concurrent resumes
delivered the remaining recipients once each and retained nine channel
jobs for the three recipients. An airing moved after follower selection
remained pending until its new time. The existing 50-plus-5 paging scenario
also passed.

The Cinema producer queue and downstream delivery suites passed on the same
isolated PostgreSQL fixture. Thirty-seven focused unit tests, TypeScript,
source, architecture and security checks passed. The native run used a
non-root Linux user with isolated local database and synthetic transport
boundaries.

## Cinema notification delivery with optional modules

The Inbox delivery worker recognizes existing person-publication and
episode-airing notices by the saved `FOLLOWED_UPDATE` kind and their
dedupe namespaces. It checks Cinema and Reviews through the effective
Extensions state. While either is unavailable, the existing copy
deferral keeps each SMS, email or push job for a later pass. A copy
already admitted to a provider may finish.

The digest uses the same notice scope when it selects recipients and
again when it counts and renders an already-queued summary. Other
followed notices stay eligible through the normal delivery rules.
The existing daily window and Inbox retention remain authoritative.
When both modules return, a copy can resume and a summary still in
its delivery path can include eligible Cinema notices. Earlier daily
windows follow the existing digest schedule.

The Operations, Inbox and digest owners keep the existing notification
rows and keys. Rollback reverts the delivery predicate and digest
filter in source. [The scheduled episode producer](#scheduled-episode-announcements-while-modules-are-optional)
checks the same dependencies before it creates fresh Inbox events.

On branch `feat/cinema-notification-delivery-boundaries-2026-12-06`
based on `6b26bc1c`, fresh PostgreSQL 17 applied 297 migrations. The old
Inbox dispatcher called each transport three times while Cinema was off.
The fixed dispatcher called each transport only for Music and deferred
the six Cinema jobs. Tests confirmed retention through both Cinema and
Reviews disablement and successful delivery of the original jobs after
reactivation. The digest recomputed recipients, titles and totals from
the current effective state before sending. Core + Magazine first-owner
install, notification policy and the Cinema producer queue suites also
passed. The real queue and PostgreSQL ran as UID 1000 with a synthetic
email, SMS and push boundary. Eighteen focused unit tests, TypeScript,
architecture and security checks passed.

## Cinema queue lifecycle with optional modules

The existing Operations dispatcher reads one current extension state
snapshot at each checkpoint for jobs that declare module requirements.
Cinema people naming requires Cinema. Publication notifications require
Cinema and Reviews. When a required module is unavailable, the dispatcher
releases the claimed row back to the queue and restores its attempt count.
The schedule, payload and previous result stay available for the next pass.
The dispatcher continues running unrelated job kinds.

The publication worker rechecks the dependencies before writing to Inbox.
People naming checks before a title's provider work and again before
persisting the result. Provider work already admitted may finish. The next
checkpoint controls further writes. Existing per-notice deduplication
applies when retrying a publication. The adjustment is confined to the
dispatcher and the two Cinema owners. It can be reverted in source while
retaining the queue rows and their historical fields.

On branch `feat/optional-module-worker-boundaries-2026-12-06` based on
`5beb35cf`, a fresh PostgreSQL 17 run applied 297 migrations. The previous
dispatcher ran both Cinema jobs with Cinema off, in addition to the Core
job. The same test with the fix retained both exact rows, let Core progress
and completed the original jobs as their required modules returned. It
also disabled Reviews during the claimed title read, confirmed retention
before the Inbox write and checked one Inbox entry after resumption and
replay. Test delivery and naming used isolated fixtures.

The Cinema names, profile merges, Journal intents and generic queue suites
also passed against PostgreSQL. Thirty-four focused unit tests, TypeScript,
source, architecture and security checks passed. The Journal fixture scopes
its drain to the exact job kind, and the queue regression loader now resolves
the registry's JSON manifests while keeping its historical source override.
The [next boundary](#cinema-notification-delivery-with-optional-modules)
covers transport copies and digests for existing Cinema Inbox notices.

## Signed Section palettes — 2026-12-05

The existing Repository publishes Section palette archives declared with
`design.distribution: repository`. The additive release column records one
target across surviving versions. The existing reservation and recovery
claims compare that target against validated ZIP contents. The vendor
negotiates support on the catalogue, product and download endpoints and
signs the target, core range, entitlement mode and artifact identity.
Existing clients continue to receive their supported release formats.

The installed site verifies the pinned key, release claim, archive and
current license before committing a package and Repository receipt.
Direct upload and the package editor cannot convert a signed package
into a locally admitted palette. Public rendering checks persisted
entitlement without a vendor request. An unexpired certificate survives
temporary transport failure. Confirmed revocation, expired proof, changed
site, disconnection or disabled Repository returns the affected section to
inheritance while preserving the choice, file and audit history. The
existing update cutoff still controls newer downloads. The underlying
certificate verifier now rejects malformed active date windows before
acquisition and keeps the last valid certificate on malformed refresh.

- Isolated PostgreSQL 17 applied migration
  `20270523120000_repository_section_palette` both after the previous
  release on the browser database and in a new 295-migration database
  owned by the non-superuser test role. Nine connected suites passed
  for signed Section publication and acquisition, local ZIP compatibility,
  paid entitlement, release reservation, recovery and archive integrity.
  The separate license-map run exercised invalid dates, accepted date
  expiry and confirmed revocation. Fifty-four scoped unit tests passed.
- The production build passed in 358.5 seconds, including TypeScript and
  1,043 runtime manifests. Schema parity, required release-manifest checks,
  source imports, architecture, security and audit checks passed.
  Spectral accepted the [negotiation contract](../../specs/section-theme-assignments/repository-palette.openapi.yaml).
  Scoped React Doctor found zero errors and five warnings on the selected
  components.
- Chromium used a real local vendor and installed-site HTTP boundary.
  The old download returned 404. The synthetic grant activated and the
  repository card installed the palette through the keyboard. Studio
  previewed it, then applied it to a populated Persian RTL article at
  390 px. The vendor revoked it and refresh returned the article to its
  original colors. The saved assignment and signed package remained.
  The tested Repository card and article had zero scoped axe violations.
  Inspected captures and the receipt are under
  `var/platform-phase-0/repository-section-browser`.

To roll back appearance, select inheritance in Studio. To withdraw a
commercial version, unpublish it through Repository, retaining the release
row, certificate history and archive. Unpublish Section releases before
running an older vendor build that predates format negotiation. This
slice verifies local signing, grants and acquisition. New subscription
billing terms and live rollout remain open.

## First-owner install and Magazine lifecycle — 2026-12-04

The first-owner install put brand and module settings through independent database
writes and treated a rejected module choice as a warning. A disposable install
proved that choosing Resellers with VPN disabled still created the first owner
and closed setup. Setup now commits the chosen states, brand, system roles and
first owner in one transaction through the existing Settings and Extensions
owners. A rejected selection rolls back and the wizard stays open for correction.
The installed lock and cache invalidation follow commit. Host-listener cleanup
can still report a warning after a successful install.

A production build reproduced a 500 on the installer with no schema because the
proxy tried to read ordinary routing and section-access settings. The existing
setup gate now hands the installer and necessary assets through with the same
request nonce and headers before loading site policy. The main-origin guard and
the install route's token, strict limits and origin checks still apply. The
wizard reads effective defaults from the canonical extension runtime, so it
does not preselect Resellers when its VPN dependency is off.

Magazine's shared CMS article/category endpoints, public CMS list/detail and
staff comment moderation now use its existing module guard. Core CMS page
operations use their existing permissions. Operations pauses both Magazine
notification intents while the module is disabled, preserves their queue rows,
and resumes them on a later pass after reactivation. Other work can advance in
the same scheduler pass. Rows and permissions have the same schema and owners.

Local PostgreSQL 17 applied all 294 migrations to fresh databases, with the
application and migration commands running as UID 1000 and without a `.env`.
`core-magazine-install.connected` proved rollback and retry, only Magazine
enabled among selectable modules, unchanged article/comment rows, preservation
of both queued intents and delivery once after reactivation.
`web-operations.connected` and `journal-notification-intents.connected` passed
separately. The 37 scoped installer, Inbox, scheduling and job tests and 128
content/navigation checks passed. Source syntax, types, architecture, security,
audit and diff checks passed at their scoped snapshots.

Build `9124c08c` passed production webpack, TypeScript and runtime traces in
326.3 seconds on the isolated Linux UID 1000 runtime. Chromium at 390 px used
the actual wizard over local HTTPS. It started with no tables, created the
schema, rejected the incompatible selection with 409 and recovered in the same
wizard. The first owner signed in with the normal login form. `/install` and its
API closed. Magazine and Core opened in Persian RTL without horizontal overflow
on the assessed pages. A real CMS publish supplied the article. Store, Music,
Forum and Software returned 404 when unselected. Magazine pages, the public CMS
list/detail, staff categories/comments and article read/write/bulk returned 404
when it was disabled. Core Admin and readiness still answered. Reactivating
through the audited extensions API restored the same article ID, slug, body,
status and author. PostgreSQL confirmed 294 migrations, one administrator, one
published fixture article, zero refused creations and both module audit rows.
The scenario lives in `scripts/core-magazine-install.browser.cjs`. A dev-mode
run proved setup but did not complete login. The result above is the production
browser run, with visible controls selected after hydration.

In follow-up `77a424dd`, the Inbox dispatcher defers email,
SMS and push while the module is disabled and leaves their queue rows and
attempt counts intact. In a separate disposable PostgreSQL run, all six
pre-existing copies remained queued while Magazine was off. The scheduler tried
them again after reactivation and each reached its synthetic transport once.
Running that same assertion on the previous dispatcher reached all six synthetic
transports while Magazine was off, which reproduced the fault.

After the checks, removed the three disposable containers, their volumes, the
private test network and generated fixture credentials. The existing local app
on port 3000 still returned readiness 200.

The daily Inbox digest previously sent Magazine titles after deactivation,
including titles in mixed digests and complete Magazine-only messages. It now
uses the same three event kinds as direct delivery and reads the effective
module state both when finding recipients and when processing a queued digest.
The row selection updates the digest count and titles together. Other eligible
notices still reach their recipients, and Inbox rows remain available as history.
Daily scheduling retains its existing window, cursor and dedupe key. Reactivation
makes notices eligible for subsequent runs within the existing schedule.

On fresh isolated PostgreSQL, the same test failed on the previous digest policy
and passed with the new one. It covered a mixed recipient, a Magazine-only
recipient, deactivation after queueing, the next day's admission and unchanged
Inbox rows. Only the email transport was synthetic. The existing notification
policy and portable insert/dedupe suites, nine focused units, TypeScript, source
syntax, architecture and diff checks passed.

Remaining module boundary work includes other optional owners' jobs. Rollback is
a source reversion with normal module-state controls and no schema downgrade.

## Store and Support conversation events — 2026-12-04

Source `e96c12a7` removes the synchronous cycle in the order conversation.
The baseline had `store/server/order-conversation.ts` reach Support's expert
ticket through its read model, and the expert ticket imported that same Store
facade to write a notice. The two notice producers now share Store's focused
`server/order-conversation-events.ts` entrypoint. The existing facade still
exports both functions for Store callers. The writer deliberately uses the
caller's ticket transaction and keeps the same recipient, message, expiration,
link and dedupe key. The surrounding authority, order claims and send-time
validation follow their existing owners.

Before/after traversal of the TypeScript import and reexport graph confirmed
that neither Support writer now has a synchronous path to the Store conversation
facade. The facade still reaches the Support reader. Graphify was refreshed and
the independent reviewer confirmed the exact moved bodies and the remaining
deferred delivery-validation path. Other Store/Support dependencies are tracked
separately.

Fresh isolated PostgreSQL passed `store-expert-delivery`, `store-message-receipts`,
`store-sms-coalescing` and `store-mixed-secure` on the baseline and the resulting
source. `store-expert-sms` and `store-secure-requests` also passed afterward.
They cover current ownership, synthetic transports, replay, stale suppression,
provider-copy privacy, audit rollback, and preserved paid invoice and Wallet
behavior. TypeScript, source syntax/import, architecture and diff checks passed.
The production build and runtime traces passed in 370.2 seconds. On that build,
Chromium at 390 px exercised an assigned expert's request and the buyer's reply
through the Persian RTL forms. The private staff note stayed out of the buyer's
view. A separate PostgreSQL check found one notice for each correct recipient,
all three channel jobs for each notice, and the original paid order and invoice
amount, pending delivery, and zero Wallet entries. The initial browser wait
matched the request text exactly and timed out because the existing UI appends
the ticket security guidance. The resumed check reused the persisted request
and sent the buyer reply once.
The rollback is a source reversion; the database and queue envelope shapes are
the existing ones.

## Original commercial-isolation scope — 2026-11-15

Owner reiterates that MoboCom is a commercial modular platform: customer-specific
capabilities are optional modules/plugins; inactive contributions must disappear
from ordinary Admin/public settings and direct server/worker entry points, retaining
data. This reinforces the existing architecture, not a new shared system.

Current Pay synchronization is `.mobocom/package-lifecycle`, branch
`feat/pay-extension-sync-2026-11-23`, combining Solution Pack tip `f6429ce7`
with owner-merged main `e2b6c51b` / PR481. Prior branches/commits are retained.
Use the2026-11-23 package compatibility/source-apply section below. The original
2026-11-15 isolation implementation used `.mobocom/sms-platform`, branch
`fix/modular-capability-isolation-2026-11-15`, base main274ada62 after owner merge
of PR477; those receipts remain history. Other checkouts/private configuration
remain untouched. [Scenario/inventory/roadmap](../../specs/commercial-modularity/SPEC.md).

## Evidence-based audit and implemented boundary

The inspected base has42 manifests:37 modules and5 plugins. The existing generated
catalog, extension Setting state, dependency resolver, packages aggregate/index,
typed Admin paths, Identity and Audit are canonical. Actual source gaps were Forms
and Automation without manifests, unguarded Forms routes/effects, direct AI client
pages, inactive settings shown in the manager, and destructive active-package
deletion. Other domains' complete disabled journeys remain unassessed, not certified.

- New `plugins/forms` owns the optional Forms/services capability, including repair
  intake/receipts/tracking/estimates/decision OTP/history. `plugins/automation` owns
  rules and CRM engagement. Both default on to preserve existing installations.
  Domain logic stays in the existing Forms/Automation owners; Store/Billing still
  own money. The generated catalog now has44 entries. `instore` remains a separate
  composition: counter intake needs both Forms and instore; counter sales do not
  depend on Forms.
- Forms HTTP/page/domain guards cover ordinary read/write/files, public forms,
  checkout admission, repair/tracking and account requests. Current transactional
  availability checks protect submission, correction, work, estimate, consent and
  invoice admission. Delayed save/duplicate/bulk/upload writes recheck before DB
  effects; a newly created upload is removed if registration fails. Existing
  financial settlement and privacy/temporary-upload retention remain available.
  `fulfillFormOrder` can claim an already-paid request while off, then skips optional
  communications. No estimate/consent/data reset or new schema migration.
- Forms contributions disappear from account ordering/navigation, embeds, Studio,
  service/CRM/warranty compositions and active editor registry. Existing
  `content.form` retains its type/version/document data and gains its owner;
  inactive editor blocks remain stored. Public Site config hides Forms home sections
  without rewriting the saved document. Server layouts gate Forms, counter, account
  requests, AI and Automation trees. Shared services remain when another owner runs.
- Automation gates admission, scans, execution and individual outward effects.
  Pending events belonging to an inactive target remain pending; no new events are
  admitted while their owner or Automation is off. Disabled scans/actions leave
  choices/recipes; stored rules/history remain. CRM enqueue checks state in its
  transaction; delivery policy blocks already queued marketing. Forms stage SMS
  jobs reconcile to a skipped no-send result. Shared SMS rechecks the optional
  event owner before reservation and immediately before provider dispatch; login,
  verify and reset transport stay Core. An effect already dispatched externally
  cannot be retroactively cancelled.
- Extension manager reports requested versus effective availability, dependency
  blockers and unreadable configuration from a consistent transaction snapshot.
  Inactive ordinary settings/history/manage links are withdrawn; Core lifecycle
  recovery controls remain. Built-in versus uploaded/staged code is explicit.
  Generic extension PATCH uses bounded JSON, current transactional settings.manage
  and strict Audit; businesses keeps its existing specialized owner. Dependency
  cycles fail catalog validation. No parallel permission or settings resolver.
- Uploaded inactive uninstall is a retained `uninstalledAt` field in the same
  package aggregate, with revision invalidation in the existing index. Enabled
  plugins and selected themes must first be deactivated/replaced. Applied code
  receipts cannot be removed through staging-package deletion. All ordinary readers
  (runtime, pages, assets, editor, export, activation, source and file writes) reject
  retained-uninstalled rows. Repeated uninstall is idempotent; validated reupload
  restores current manifest-defined settings and revision history, staying inactive.
  There is no purge operation. Built-in code removal and trusted source changes
  still require a reviewed compatible build/deploy, not a pretend runtime installer.

## Executed local verification

Fresh disposable PostgreSQL206 migrations, Linux UID1000, no `.env`, isolated source
and schema-compatible existing generated client. `modular-capabilities.connected`
passed actual off-route/domain denials, current authority/audit rollback, no-send
effects, pending-event retention, Core paid reconciliation, editor withdrawal,
retained uninstall/runtime/asset/editor refusal and inactive reinstall. It also
pauses save validation, recipient delivery and DNS while disabling Forms and proves
later writes/effects stop. Deliberately replacing Forms domain availability with
true makes the check fail; isolated source was restored byte-for-byte, never applied
to the running app.

Repair approval, tracking, counter, invoice; extension state/integrity, module
availability, editor module blocks; package integrity/CRUD/command and CRM engagement
connected regressions passed as recorded in ignored receipts. TypeScript, source,
architecture, security and Audit checks passed at the recorded source snapshots.
76 scoped Forms/payment/package/routes units passed. No automation connected script
exists under the guessed name; that attempted command is not a pass. Existing
Automation pure suite passed17/17 separately.

Initial checks exposed fixture/loader issues: paid fixture needed positive stored
amount; package examples were missing from the isolated runtime; the route loader
did not resolve relative SMS template imports; two preexisting source assertions
assumed pre-guard/direct-db syntax. These were corrected without removing the
permission/concurrency assertions. Package regressions now assert active-uninstall
refusal and retained index semantics instead of destructive deletion.

Read-only independent review found delayed preflight writes and post-DNS/recipient
effects, fixed and exercised above. No additional introduced retained-reader bypass
was found; this is source review, not separate runtime evidence. Graphify refresh
failed its existing out-of-corpus CredentialPools.tsx; exact source supplied mapping.
Lead Serena manual/activation succeeded; some delegated calls timed out. Two bounded
implementation workers could not run due to model usage limits; lead implemented
the source. No unavailable worker output is represented as implementation evidence.

React Doctor0.9.17 reviewed12 changed client components:0 errors,36 reviewed warnings
(existing complexity/fetch/index/parser/Studio iframe patterns and bounded state
forms; no suppression/dependency upgrade). Scoped one-rule Semgrep31 server targets
found0. Redacted changed-file Gitleaks initial74-file snapshot found0. These are
bounded checks, not a general security or whole-platform certification.

Private source/database backups preceded adoption on existing `mobocom-app` image
and127.0.0.1:3000. No schema migration, real SMS/mail/provider call, hosted workflow,
production build/release, PR, merge or deployment. Local continuation below.

## Continuation and rollback

Next: actual-core compatibility and consumed version/capability dependencies for
all installation channels; recoverable idempotent code-apply effects; remaining
domain/module-off coverage and commercial Solution Packs/distribution/entitlements.
Shared SMS authentication transport is Core; optional messaging features still need
their own scoped commercial boundary. Unknown `support` module literals and the
broader dynamic module mappings require reconciliation before making every unknown
module id fail closed. No claim that all platform development is now independently
installable, or that trusted uploaded source is sandboxed.

Keep all canonical data and existing business keys. Do not downgrade to readers
that republish/edit retained-uninstalled rows, or bypass active repair consent.
Retain guards or freeze affected writes until compatible code returns. Reactivation
and reinstall are explicit. Never reset historical money or purge retained data.

## Final browser and cleanup receipt —2026-11-15

Actual Edge/Playwright at localhost3000 accepted26 views:1440/390, light/dark,
manager on/off, SMS without Forms, Automation off, customer ordering and restored
public form, plus active/retained-uninstalled uploaded package. Each scoped axe
report has0 violations and horizontal overflow is false; captured runtime errors0.
Actual UI PATCH toggles, direct page withdrawal/API404, absent disabled repair OTP
choices, AI off/API denial, preserved Core/session/settings, inactive settings
withdrawal, active uninstall refusal, exact uploaded public page/editor withdrawal,
retained content/settings and validated inactive reinstall were exercised. Screenshots
and nonsecret receipts remain ignored under var/modular-isolation. Three final
captures were inspected visually; this is scoped evidence, not whole-site WCAG proof.

The initial light active filters/counts and warning chip failed contrast; scoped
extensions.css fixes passed the final run. A Next development-worker memory
threshold restart interrupted an earlier browser run; local-dev-start.sh now uses
a6GB default only when NODE_OPTIONS is absent, preserving explicit operator values.
The final26-view run completed after the same existing container restarted. No
Docker image, port, mount, persisted configuration or data volume was replaced.
Earlier harness failures (controlled-checkbox timing, unsupported fixture template,
Next streaming not-found HTTP200 and selector scope) are not counted as passes.
Off-page checks inspect rendered unavailable content; guarded API checks require404.
External provider origins were blocked and no real provider send occurred.

The final manager-only Doctor rerun passed0 errors/5 reviewed existing warnings
(fetch error-payload parsing, bounded array lookups and existing numeric settings
inputs); the earlier12-component0-error/36-warning report remains. No suppression.
Browser fixture cleanup used a serializable transaction and current-value claims
for the three module switches, removed only its own uploaded package from the
current index and advanced its revision, retaining unrelated entries. Exact owned
users/form/submission/audit rows were removed. The exact disposable PostgreSQL
mobocom_modular_test_20261115 was dropped and its private environment/cookies removed;
44 named nonsecret connected-check receipts were preserved. Private before-source
and populated-database recovery backups remain ignored. No customer rows purged.

Final freeze passed76 named normalized source/check hashes against /app after the
same image/port restart; readiness/session/repair-status/home200, anonymous Forms
Admin403,206 completed migrations, task fixture counts0 and task DB absent.
Source syntax/import3009 files, architecture boundaries and14-document AI knowledge
integrity passed again. Final redacted Gitleaks scanned83 named changed files with0
leaks (the preliminary repeated scan used the older staging copy and is not the
final-source receipt). Nonsecret var/modular-isolation/final-runtime.json records
runtime evidence. This checkpoint is
local development; the owner still merges and deploys. Do not infer commercial
distribution/version compatibility completion from this first corrected slice.

## PR publication — owner request2026-11-15

[PR478](https://github.com/WebNetData/MoboComCMS/pull/478) was opened non-draft to
main from fix/modular-capability-isolation-2026-11-15, implementation c2d82426 based
on freshly fetched main274ada62 (0 behind/1 implementation commit ahead at opening).
The body records scope, previously executed PostgreSQL/browser/security evidence,
retained data/rollback rules and outstanding commercial lifecycle work. This
following documentation-only receipt records publication; no application code or
runtime configuration changed and no test rerun is claimed. The existing local
Docker preview remains on3000. No hosted workflow dispatch, merge or production
deployment was performed; owner merges and deploys. Earlier no-PR notes describe
the pre-publication checkpoint.

## Package compatibility and recoverable source apply — 2026-11-23

Owner authorized the proposed compatibility/recovery slice and asked to complete
it. Authoritative checkout is `.mobocom/package-lifecycle`, branch
`feat/package-lifecycle-recovery-2026-11-23`, from freshly fetched main `bcdfbdc7`.
The earlier sms-platform/PR478 routing is history. This slice is locally implemented
and verified within the contracts below; no PR/push/merge/deployment/provider send
or hosted workflow was performed. Root and autonomous-foundation local work remain
untouched. [Scenario/change envelope](../../specs/commercial-modularity/SPEC.md).

### Owners, implemented contracts and recovery

- Existing Platform Extension contracts own a bounded stable exact/caret version
  comparison, including caret zero-major bounds. Packages format preserves and
  validates `requires`, optional `dependencyVersions` and `requiresCapabilities`.
  Server compatibility compares the actual artifact core and installed module
  contracts. Upload/source/repository install, manifest editing, activation and
  apply consume it; source generator and example installer validate before source
  publication. Repository incompatibility retains its HTTP409 contract; ordinary
  package validation retains HTTP400. No semver dependency or registry was added.
- Existing effective extension state withdraws incompatible/missing/cyclic
  dependencies without changing requested state. Admin displays compatibility
  reasons. Package pages/assets/editor components/slots enforce the same contract;
  runtime cache keys and filtering use one dependency snapshot. Active theme edits
  check SiteConfig selection, not the plugin enabled flag. Disable/data retention,
  canonical Identity, permission keys and Core financial settlement stay intact.
- Packages retains `codeApply` in its existing aggregate, with operation ID,
  immutable file/target fingerprints, plan, phase and nonsecret deployment receipt.
  The existing Setting store holds one source-writer claim. Prepare/each step/final
  receipt recheck current `extensions.code` and strict transactional Audit; external
  effects never run inside a retried database callback. Pending operations refuse
  edits/upgrade/uninstall. Terminal receipt, Audit and claim release commit together.
- Git saves one prepared commit before a non-force ref update; an uncertain reply
  resumes by commit/ancestry observation. An unclaimed deploy request can resume;
  claimed/unknown dispatch never repeats. A commit/webhook acceptance is not proof
  of deployment. Explicit cancellation cannot revert a published commit or guess
  an ambiguous original-head outcome; only prepared/no-change or demonstrably
  diverged plans can be cancelled. New reviewed apply is then possible.
- Local apply prepares a whole directory on the same filesystem, retains the old
  directory under `var/package-code-apply/<operation>/previous`, verifies ordinary
  paths/bytes and regenerates registries. Both rename boundaries resume. Explicit
  cancellation retains withdrawn bytes and restores only the recorded original;
  durable cancellation intent survives interruption/Audit failure. A normal resume
  finishes the prior cancellation instead of applying replacement bytes again.
- A database lease alone cannot revoke a paused filesystem rename. Expired local
  runner takeover requires matching Linux boot/PID namespace and hostname plus
  proven process death. A live process, unknown namespace or unavailable proof
  fails closed; an operator must establish shutdown in cross-host/container-restart
  recovery. No automatic kill, lease-only takeover or unrestricted recovery bypass.
  Ordinary Windows local operation remains supported; automatic proof across a
  crashed Windows process/unknown namespace is not certified by this Linux test.

### Executed local evidence and earlier failures

- Prepared a fresh task-only PostgreSQL database with all206 migrations and a
  NOSUPERUSER role; native checks ran on Linux Node22 as UID1000 without `.env`.
  `package-apply.connected.cjs` is registered in the existing PG runner. It passed
  prepare/final/cancel audit rollback, current authority revoke, interrupted apply
  and compensation renames, stale receipt and stale runner races, pending mutation
  refusal, live/unknown/dead-process claims, single history/final claim release,
  Git lost reply/drift/ambiguity/divergence/cancel/ancestor paths, deployment-claim
  failure/unknown no-resend, core/dependency capabilities and active-theme rejection.
- Deliberately removed the pending-mutation guard only in private source: the
  connected acceptance failed with a missing expected rejection. Restored the
  original bytes/SHA256 and the full connected acceptance passed again.
- Existing package command, source import, integrity, CRUD, authority, repository
  install, extension-state integrity and module-availability checks passed on the
  task database. Focused package/repository/examples/builder/content/routes units,
  full TypeScript, source/import, architecture, security and Audit checks passed;
  final count/freeze receipts follow after the last bounded parser unit and docs.
- Actual Edge/Playwright accepted8 scoped views: pending/applied at1440 light/dark
  and390 dark, cancelled at1440 light/390 dark. Real UI upload/refusal/resume/cancel,
  persisted once-only apply/cancel, original source retention, replay and guest/
  wrong-permission/foreign-Origin/invalid-action denials passed. All accepted scoped
  axe reports had0 violations, overflow false and0 page errors. Four desktop/mobile
  screenshots were visually inspected. This is not whole-site WCAG certification.
- React Doctor0.9.17 reviewed the two affected client components:0 blocking errors,
  8 reviewed warnings (existing fetch error-payload parsing, bounded array/numeric
  controls, client-only settings form and PackageManager complexity). No suppression
  or dependency change. Initial Linux Doctor command had no installed CLI; initial
  host invocation returned EINVAL under resource pressure. Serial host execution
  with telemetry/supply-chain calls off succeeded; failed runs are not passes.
- Initial native wrappers failed resolving relative JSON imports; loaders were
  corrected without removing authority/concurrency assertions. The running version
  now uses the artifact package file once, matching existing updater semantics.
  Earlier repository incompatibility incorrectly became400 before its existing
  callback; a typed compatibility conflict restores409 and native acceptance passed.
- Browser found a real empty-POST regression after bounded-body admission. The
  shared parser's explicit `allowEmpty` option preserves strict defaults elsewhere;
  malformed/oversized JSON still refuses. That actual route then passed browser
  resume/replay. Preview/tunnel interruptions and a host allocator failure were
  environmental failures, retained separately; final8 views completed in resumed
  phases. Only the exact-cwd task preview was restarted with a smaller heap. The
  original app3000 was independently rechecked200 and was not replaced/restarted.
- Scoped existing local Semgrep rule over23 source targets and redacted Gitleaks
  over39 changed/new files initially reported0 findings. Final scans include the
  final source/docs below; no whole-security or production build claim.

### Limits, continuation and rollback

There is no schema migration, live GitHub commit/webhook/provider send, production
build/release or deployment proof. External Git behavior is a controlled service
double plus actual database owners; multi-host process-death proof needs operator
evidence. Source apply is trusted build preparation, not arbitrary runtime install.
The wider commercial distribution/entitlement and customer Solution Packs roadmap
remains separate; this does not promote the whole platform to ProductionVerified.

Rollback must retain operation/claim guards or freeze source writes until all
pending work is reconciled. Do not downgrade to readers that discard codeApply,
republish retained-uninstalled packages or bypass active repair consent. Use the
explicit guarded cancellation before withdrawing pending local work; published
Git source needs its normal reviewed revert/build/deploy. Retain original/withdrawn
directories, settings, package revisions and historical money; no purge is added.

Task helpers, synthetic sessions, screenshots and logs remain ignored under
`var/package-lifecycle-20261123`. Final source comparison and identity-checked
cleanup receipts are appended below only after they execute.

### Final freeze and cleanup — 2026-11-23

- Final selected unit suites:181 passed/0 failed/0 skipped. Recovery connected
  acceptance passed again after final source corrections, including stale receipt
  cancellation and active-theme off-dependency editing; repository install retained
  all current-authority/receipt/audit/signed-identity cases and original409 conflict.
  Full TypeScript,3022-source syntax/import, architecture, security and Audit gates
  passed; generated44 extensions/4 code themes and seven registry outputs checked.
- Matched4056 source/check/schema/config inputs before runtime removal:0 content
  mismatches and0 unexpected source files. Exactly seven generated registry/CSS
  files differed only by CRLF/LF; both raw and LF-normalized hashes were recorded.
  Manifest SHA256 is `49e887471f0be482e3a97d5cec17f6255a8e67825611bf68fd10561f29d4b508`.
  This is source/check parity, not a production-build/artifact receipt.
- The first freeze failed because `docker cp` made generated files root-owned,
  Next dev had amended only the private tsconfig, and Git-less registry checks saw
  Windows CRLF. Corrected ownership of exact task files, restored the checkout
  tsconfig, generated/checked registries normally, and reran recovery/hash acceptance.
  Failed freeze and transport logs are retained; no checker was weakened.
- Only after successful source/browser/guard receipt checks, stopped exact-cwd
  task preview/bridge, removed `/tmp/mobocom-package-lifecycle-20261123`, dropped
  only `mobocom_package_lifecycle_test_20261123` and its NOSUPERUSER role, verified
  task DB absent, and removed host private session/DB files and the owned archive.
  Original app3000 readiness and session endpoints were actually rechecked200.
  Nonsecret screenshots/logs/receipts remain; no owner content/settings were purged.
- Final existing local Semgrep rule scanned24 source targets:0 findings/0 errors.
  Redacted Gitleaks scanned49 named changed/new files:0 findings. No baseline or
  suppression was changed. Local Git records this bounded implementation only;
  there is no full production build, live provider/commit/deploy or hosted workflow.


## Extension management visual polish — 2026-11-23

Owner said the appearance was disordered and explicitly selected **extension and
theme management** for refinement, requesting Unslop/OpenDesign guidance. Current
checkout `.mobocom/package-lifecycle`, branch
`fix/extensions-manager-polish-2026-11-23`, base `1f25d3a7`. Preserve that prior
compatibility/recovery implementation, canonical owners, module switches and the
protected public/Studio identity. No package/backend/schema/business-rule change.

### Observed problems and direction

Actual before captures at1440 light/dark and390 dark showed densely packed
route/capability/dependency pills, variable card action heights, tall upload chrome,
a cramped source selector and full technical receipts wrapping through the card.
Source confirmed that the shared global xm grid uses300px minimum tracks; its
selectors are also used by Studio themes and the package editor. The previous
manager stylesheet supplied only six overrides, not a coherent layout.

Product: staff configure installed site capabilities. Character: calm, precise,
operational. World: a workspace of understandable sections and reliable controls.
Moments: selected filter/action and actionable recovery state carry the accent.
Signature: concise effective state with keyboard-accessible dependency/receipt
disclosure. Keep the existing MoboCom purple accent, Persian typography/RTL,
SDS semantic surfaces, wide Admin shell and current light/dark themes.

### Implemented surface

- Compact overview, real installed/effective counts and an in-page package anchor.
  Search, module-category select, state filter and result count have a clear
  hierarchy; no-results state provides reset. Counts reflect the filters' actual
  scope instead of counting only modules while filtering plugins too.
- Built-in cards have aligned40px icons, readable names/version, balanced padding
  and consistent footers. Dependency/compatibility/recovery warnings remain visible;
  full paths/capabilities/dependent names move into native keyboard disclosures.
  Requested/effective state, dependency locks and section-only settings remain.
- Uploaded cards have separated primary/secondary actions, full non-truncated
  technical receipts inside native details, visible pending/uncertain/failed deploy
  feedback and retained confirmations. Package settings, activation, export,
  uninstall and recovery use the same endpoints/guards as before.
- The uploader has a real keyboard file-chooser button and compact drag feedback;
  pending/initial-load/error states explain unavailable actions. Internal source
  selection is a labelled full-width control in a disclosure. Editor access and
  receipts stay available according to existing authority/state.
- Internal card/receipt/type files split presentation behind the same public
  ExtensionManager/PackageManager addresses; PackageRow export stays compatible
  with the existing editor consumer. All CSS is rooted in
  `.admin-shell .extension-manager`, including embedded Studio management, leaving
  Studio theme cards/public consumers untouched.
- Functional motion uses only short transform feedback (160ms card/action hover
  and switch thumb). No decorative loop, layout animation or new motion library.
  `prefers-reduced-motion` disables transitions; keyboard focus remains visible.

### Applied guidance and attribution

Used the repository-pinned [Unslop](https://github.com/heydamir/unslop), by
Damir Sokolovsky, CC-BY-4.0, plus installed baseline-ui, fixing-accessibility,
fixing-motion-performance, UI/UX Pro Max and selected Vercel render rules under
MoboCom engineering constraints. Reviewed OpenDesign's original
[motion follow-up](https://github.com/nexu-io/open-design/blob/main/skills/emilkowalski-motion/SKILL.md)
and [design-review catalogue](https://github.com/nexu-io/open-design/blob/main/skills/design-review/SKILL.md):
restrained meaningful motion, reduced-motion fallback and before/after evidence.
The catalogue is not a claim of executing/installing the full gstack workflow.
OpenDesign skills list identifies its own licensing; no app/CLI/provider was
installed, no source uploaded and no replacement design system/dependency added.
Owner's ongoing preference is recorded in ENGINEERING_SKILLS, not global config.

### Actual acceptance and limits

Private source/database and synthetic manager/settings-only sessions were prepared
from immutable before source1f25d3a7, then current files were copied into the same
task runtime. PostgreSQL206 migrations, Linux UID1000/NOSUPERUSER/no.env; original
app3000 and root/autonomous work remain untouched.

Actual Edge/Playwright accepted13 scoped views covering1440 light/dark,390 dark,
receipt, search/empty, settings, cancelled, embedded Studio and the fixed-Persian
language policy. Scoped axe0, overflow false, page errors0 in every accepted view.
Keyboard disclosure/chooser, current server toggle, package settings persistence,
native cancellation, state/category/search/reset, guest and foreign-Origin refusal
passed. Hover and reduced-motion computed behavior passed. The deployed language
policy is Persian-only, so English-cookie refusal preserves RTL; English locale
rendering is not claimed. Before/after screenshots and actual final desktop/mobile
views were inspected; automatic axe alone was not treated as visual approval.

Earlier harness failures remain failures: exact text-label matching included
select option text; controlled checkbox `setChecked` checked before the async
server result; a test incorrectly expected English in a single-language install.
Corrected observed selectors/waits/acceptance expectation without weakening
server or visual checks. Native toggle/settings/cancel checks remained real writes
on the disposable database. No provider/network effect was sent externally.

React Doctor0.9.17 reviewed five affected components:0 blocking errors/9 reviewed
warnings (component complexity, preserved numeric-input semantics, error-payload
parsing and existing client form). No suppression or framework upgrade. Full
TypeScript,3027 source/import, architecture and33 selected routes/package units
passed. Further native/maintained-browser/freeze/security/cleanup receipts follow
only after they execute. Storybook is absent in this checkout; actual browser
states supply the visual proof rather than claiming an unrun story.

This is a bounded Admin visual refinement, not whole-site redesign, build/release,
production deployment or broad accessibility certification. Application rollback
to1f25d3a7 restores the previous presentation without schema/data reversal. Root
owner work and the existing provider/release limits remain intact. Next commercial
Solution Packs/distribution stays separate. Nonsecret proof lives ignored under
`var/extensions-polish-20261123`; private sessions are removed during final cleanup.

### Visual polish final freeze and cleanup

- Maintained Playwright regression in `e2e/tests/admin-presentation.spec.ts`
  passed1/failed0/retries0 in Edge (22.8s): keyboard search/reset/disclosure,
  reduced motion, no overflow, actual same-document AppLink navigation and equal
  computed public styles after leaving Admin. The first390px attempt could not
  click the desktop-only navigation link; the final regression uses1440px and
  mobile remains covered by the separate accepted390px views. No failed run is
  counted as a pass.
- Actual PostgreSQL package-command and extension-state-integrity checks passed;
  full TypeScript passed again after removing synthetic source and generating
  the canonical44 extension/4 theme registries. The first post-fixture checks
  failed on a stale generated browser-recovery import; normal regeneration fixed
  it. The first final hash also detected a stale runtime documentation input to
  AI knowledge; copied the current canonical map, regenerated and matched all4135
  source/check/schema/config inputs:0 content mismatches/0 unexpected source files,
  seven generated files differing only by CRLF/LF. Manifest SHA256:
  `7153d5f147b719a79ad1afb598a5c505bbcf88e8e266ee18c7e71d3ad10625ba`.
- After source/browser/E2E receipts passed, stopped the exact-cwd preview, verified
  realpath and no owned active preview, removed only
  `/tmp/mobocom-extensions-polish-20261123` and its exact bridge. Dropped only the
  task database `mobocom_extensions_polish_test_20261123` and its NOSUPERUSER role.
  Removed host DB/session files, synthetic E2E state/traces and source archive.
  Original app3000 readiness/session were actually rechecked200; no owner work,
  content, settings, Docker volume or original process was removed/restarted.
- Existing local Semgrep rule over7 source targets and redacted Gitleaks over15
  named changed/new files reported0 findings/0 errors. The sandboxed Semgrep
  attempt failed initializing the Windows certificate store; the same local rule
  succeeded outside that restriction with metrics/version checks off. No rule,
  suppression or baseline was weakened. This remains a scoped scan.
- Machine-readable evidence is
  [visual-validation-2026-11-23.json](../../specs/commercial-modularity/visual-validation-2026-11-23.json).
  Nonsecret screenshots/logs remain ignored in the task proof directory. Local Git
  records only this bounded UI slice; no PR/push/merge/deploy or hosted workflow.

- Final staged whitespace check found one extra blank line at EOF in the new
  `package-types.ts`; removed only that blank line. Before/after hashes are in
  the visual receipt. All other source remains the verified content; no semantic
  source change followed validation. Final scoped scans and staged diff check pass.

## Solution Packs and signed commercial distribution — 2026-11-23

Owner explicitly selected “architecture: Solution Pack and commercial
distribution” as phase2, distinct from additional editor styling. Checkout and
base above preserve both previous lifecycle and visual work. The open IDE config
in autonomous-foundation is not this feature's source; it remains untouched.

### Inventory and implemented boundary

Architecture §13 described the target but no executable Solution Pack was found
in source or matching all-branch commit history. Packages already owns upload,
strict parser, ZIP, revisions, retained uninstall and current transactional
commands. Repository already owns products, signed releases, archive hashes,
paid/free acquisition and licensing. Graphify refresh failed the preexisting
out-of-corpus CredentialPools.tsx; exact source/Serena and existing checks supplied
the map. This was not evidence that the unrelated AI source needs changing.

- Added version1 `solutionPack` on an existing declarative plugin. Strict bounded
  parser rejects unknown/prototype fields, duplicate targets, invalid versions,
  unsafe values and mixed rendered contributions. No product kind, registry,
  service, dependency or schema migration. Example editorial and shop/services
  manifests are customer configurations, not MoboCom source forks.
- Existing Extension state owns typed missing-only defaults and a transaction
  option on its existing writer. Unknown/secret defaults and Businesses policy
  defaults refuse. Explicit saved values survive. Shared auth/settings/mirrors,
  canonical Identity, strict Audit and compatibility remain owners.
- Packages owns `previewSolutionPack`/`applySolutionPack` and the guarded internal
  GET/POST `/api/admin/packages/:id/solution`. Preview lists declared capabilities,
  defaults, preserved keys and advisory recommendations. Dependency ordering never
  silently enables an undeclared disabled prerequisite. A hash binds current raw
  state, source and catalog; explicit apply refuses a stale plan409. One serializable
  transaction commits all module changes, mirrors, receipt/index and strict Audit;
  retry callbacks have no filesystem/network/provider effects.
- Additive strictly validated `solutionApply` receipt stays in the package
  aggregate and survives upgrade, retained uninstall and reinstall. Canonical
  Audit keeps history. Matching-artifact retries return the historical receipt
  before replanning current module state, preserving later owner decisions.
  Changing a plain plugin into a pack via upload/editor makes it inert, so its
  hidden runtime switch cannot leave an active uninstall lock.
- Same signed free/paid Repository acquisition accepts the pack. Integrity,
  signed identity/version/runtime, current site/key/config/entitlement, canonical
  actor and atomic strict Audit admission remain unchanged. False/no-op disable
  stays available to license revocation; no direct activation switch for packs.
  License means acquisition/update entitlement, not continuous DRM of built-in
  modules. Pack purchase never grants recommended products' separate licenses.
- The scoped manager has an inline review, visible defaults/preservation,
  confirmation, stale/error/retry/busy states and keyboard receipt disclosure.
  Installing/downloading alone is inert. Same SDS/MoboCom surfaces and RTL,
  light/dark/mobile identity; no public or Studio stylesheet replacement.

### Actual local acceptance

Fresh private PostgreSQL with206 existing migrations, NOSUPERUSER role, Linux
Node22.23.3/UID1000/no.env. New registered solution-packs native acceptance passed
inert install/preview, dependency ordering, current Identity/Origin, typed/secret/
special-owner refusal, stale config/source, strict Audit full rollback, competing
apply with one receipt/audit, mirrors, preserved settings, lifecycle transitions,
receipt retention/corruption and replay after later module/dependency changes.
The existing signed free install, signed paid entitlement, all50 license-map
scenarios (including pack revoke retaining unrelated license/configuration),
package-command and extension-state integrity checks passed. Provider answers are
controlled doubles; database, owner functions, signatures and archive bytes are real.

Deliberately removed only the stale-plan guard in private source; the connected
acceptance rejected the now-accepted changed-artifact request. Restored original
bytes/SHA256 and the complete acceptance passed again. The fixture did not weaken
production guards or silently count the deliberate failure as a pass.

Actual Edge/Playwright accepted11 views: review1440 light/dark and390 dark,
defaults/confirmation/stale/applied mobile, applied1440 light/dark, keyboard receipt
and retained reinstall. Every scoped axe report has0 violations, overflow false,
page errors0. Real chooser ZIP upload, preview, stale409, current settings/defaults,
apply, replay, uninstall/reinstall and guest/section-only/foreign-Origin denials
passed. A settings-only actor can preview without extensions.code. Desktop and
mobile screenshots were visually inspected. One initial harness assertion read
enabled at the wrong response level; corrected it to the actual state.enabled
contract. This failure is not counted as an accepted view.

Two maintained local E2E tests passed (0 failures/retries,37.7s): the new pack
review/confirmation/receipt replay and existing same-document public-style
isolation after leaving Admin. The new maintained scenario selects an already-on
capability to avoid changing host module switches; the separate native/browser
fixtures prove actual activation/default changes on the disposable database.
React Doctor0.9.17 over3 affected components:0 blocking errors/5 reviewed warnings
(bounded component complexity and existing client form/error-payload handling),
no suppression. Types,3033 source/import and architecture checks passed; final
example/unit/static/freeze/scanner/cleanup receipts follow after execution.

### Limits, continuation and rollback

Version1 intentionally provisions built-in capabilities and missing typed defaults;
recommendations are advisory. It does not auto-install dependent paid products,
grant roles/permissions, change theme/navigation or publish starter content. Those
remain explicit existing owner commands and later versioned composition work.
The architecture's broader role/theme/navigation/templates target is not claimed
implemented by this slice. The host must contain Solution Pack v1 support; the
core range alone is not a feature-support certificate for historical hosts.

No real purchase, live vendor download/publish, provider send, production build,
hosted workflow, PR/push/merge or deployment ran. Withdraw UI/commands to roll
back while retaining configured modules/settings and package receipts; do not
downgrade to a writer that discards receipts on upgrade. Revocation/uninstall
never reverses customer configuration or purges data. Task evidence stays ignored
in `var/solution-packs-20261123`; private state is removed during final cleanup.

### Solution Pack final freeze and cleanup

- Final selected package/repository/example/route units48 passed/0 failed/0 skipped;
  both real customer configurations retained their v1 contribution through ZIP
  export/import. Existing CLI actually built both sample archives. Full TypeScript,
  architecture,3033-source syntax/import, security and Audit invariants passed.
  Generated44 extensions/4 code themes and14 canonical AI documents matched.
- Source/test/schema/config/example parity covered4156 inputs:0 content mismatches,
  0 unexpected source files. Seven generated registry/CSS files differed only by
  Windows CRLF versus Linux LF; both hashes were recorded. Manifest SHA256:
  `008fb188d43c46b1c2ef2b19f8acb24e979e1cc447b866125f718286953a7636`.
  This is source/check parity, not a production build or release artifact receipt.
- After successful source,11-view browser,2-test maintained E2E and deliberate-fault
  restoration receipts, stopped the exact-cwd preview, killed only its exact bridge,
  verified realpath/no active owned preview and removed only
  `/tmp/mobocom-solution-packs-20261123`. Dropped only task database
  `mobocom_solution_packs_test_20261123` and its NOSUPERUSER role; original app3000
  readiness/session actually rechecked200. Removed host private DB/session/E2E
  state/traces and source archive. Only task-created Serena configuration/cache
  files were removed after checking their exact inventory; owner/root/IDE config,
  original app process and Docker data volumes stayed intact.
- Final scoped local Semgrep rule over16 source targets and redacted Gitleaks
  over38 named changed/new files:0 findings/0 errors; no suppression/rule/baseline
  change. No dependency or schema change, production build, live provider or
  hosted workflow. Local Git records this implementation, not deployment.
- Machine-readable receipt:
  [solution-validation-2026-11-23.json](../../specs/commercial-modularity/solution-validation-2026-11-23.json).
  Nonsecret sample ZIPs, screenshots/logs and hash/fault receipts remain ignored
  under `var/solution-packs-20261123`. Broader role/theme/navigation/starter content
  composition still needs its later versioned contract and explicit owner commands.

## MoboComPay synchronization — owner2026-11-23

Owner reported adding/merging MoboComPay and explicitly requested synchronizing
all prior package/lifecycle/manager/Solution Pack work. Fresh fetch confirmed
origin/main e2b6c51b (PR481),6 upstream commits versus3 local feature commits.
The resolved checkout is `.mobocom/package-lifecycle`, integration branch
`feat/pay-extension-sync-2026-11-23` from f6429ce7. Local merge brings the owner’s
Pay implementation into the feature branch; it is not a merge/push to hosted main.
Root/autonomous-foundation and the open private IDE config remain untouched.

### Preserved owners and compatibility fixes

- Source merged without conflicts; five canonical document prefixes conflicted
  because both branches added independent history. Preserved both full histories
  and regenerated the existing14-document AI bundle. Regenerated45 extension/module
  entries plus4 code themes: Pay remains default-off, ordinary module/version/API1,
  with the canonical Finance menu and independent manage/settle permissions.
- Original Pay source, two schema mirrors and additive migration/manifest bytes
  remain the owner-merged implementation. Billing/Wallet/shared Gateway/receipt/
  OTP/Identity owners and withdrawable provenance stay intact. No new money state,
  wallet, gateway, permission resolver, schema or migration was invented.
- Added native Pay integration to the existing Solution Pack acceptance. Actual
  manifest/catalog verifies inert upload/preview, explicit module activation,
  rejection of financial defaults, unchanged Pay settings/incoming=false/provider
  unset, no new merchant or role grants, current Pay-only role denied provisioning,
  later disable and historical replay without reactivation/new Audit. Existing
  atomicity/concurrency/lifecycle assertions and fixture cleanup remain.
- Corrected two stale regression assumptions exposed by the merged catalog:
  package money vocabulary now compares code against the final migration-defined
  constraint (still exact equality), including additive PAY_CREDIT/RESERVE/RELEASE.
  The menu test verifies Pay’s actual dedicated settings route and manage permission
  instead of demanding a generic content-section editor. Other sections retain
  their original settings-link checks. No historic SQL or baseline was weakened.

### Executed evidence and limitations

Docker Desktop was stopped; started it hidden and reused the original app/image.
Prepared a new private source/runtime and a NOSUPERUSER disposable PostgreSQL DB.
Generated a private Prisma5.22 client for the Pay schema without changing /app
dependencies or migrating the original site database. Linux UID1000/no.env.
Actual final migration count/environment/source parity and cleanup follow below.

Registered mobocom-pay and pay-shared-checkout native checks passed on the merged
source, as did compound solution-packs, package-command, extension-state-integrity
and signed repository-install checks. Native bank/SMS/provider boundaries remain
controlled doubles; no real financial/provider call. The first new negative
fixture tried camelCase incomingEnabled, rejected by the strict parser before
the expected preview stage; asserted that parser refusal and added an allowed-form
undeclared key to prove host-schema refusal too. Corrected acceptance passed.

145 selected package/repository/example/routes/payments/returns/navigation/account
units passed after correcting the two stale assumptions; initial143/145 is retained
as a failure. Full TypeScript,3085-source syntax/import, architecture, schema parity,
money primitives/schema/UI, migration manifest (two unreleased), security and
Audit invariant gates passed. No production build or full-platform pass claim.

Actual Edge/Playwright accepted10 scopes at1440 light/dark and390 dark: Pay card
off/on in the polished manager, real Solution Pack review/apply and unchanged Pay
financial settings. All scoped axe0/overflow0/page-errors0; screenshots inspected.
Current settings-only, Pay-manage-only and settle-only accounts retain independent
server permissions; module-off returns404; receipt replay leaves it off. The
settlement projection intentionally returns settings with bank IDs/provider
redacted; the initial test expected complete omission and was corrected to that
existing contract, not by changing Pay source. Browser acceptance completed in
resumed phases with the accepted screenshot matrix retained.

React Doctor on3 manager components returned0 blocking errors/5 reviewed inherited
warnings with no suppression. No React component changed in this sync; the actual
merged views and isolation regression supply UI proof. Initial maintained E2E had
an unrelated concurrent Next dev manifest-read500 during parallel browser/compiler
activity; final serialized rerun is recorded below, never counted as an initial
pass. No product retry/bypass was added for that dev failure.

Pay incoming/bank readiness stays default-off and requires the original provider,
SMS/encryption/callback/live-host validation. Existing Pay settlement and older
Wallet rollback constraints apply: after financial activity retain compatible
code/schema/history and forward-fix, never downgrade the withdrawable-aware Wallet.
The prior package UI, compatibility, trusted source recovery, Solution Pack signed
acquisition and retained provisioning contracts remain. Broader role/theme/content
composition and live commercial distribution remain separate.

### Pay synchronization final receipt

- Exact environment verified Node22.23.3, PostgreSQL17.11,209 migrations, UID1000,
  no.env and NOSUPERUSER. Private Prisma5.22 generation matched the merged schema;
  /app dependencies and original site database were not regenerated/migrated.
- Final maintained E2E serialized run passed2/failed0/skipped0/retries0 (24.3s).
  The earlier Next dev manifest-read failure is not a pass. All10 accepted browser
  scopes remain axe0/no overflow/no page errors. Doctor0 errors/5 inherited warnings.
- Matched4215 source/check/schema/config/example inputs:0 content mismatches,
  0 unexpected files and0 line-ending-only differences. Manifest SHA256
  `133d022c22d5ab3c7bf014c7c8b7f224b1acebe671e1c6eb668d4d7c4b793ceb`.
  Pay/Billing/Wallet/components/routes and both schema/migration trees remain
  byte-identical to owner-merged origin/main. This is source parity, not a build.
- Scoped Semgrep over74 source targets:0 findings/errors. Redacted Gitleaks over103
  changed/new files exits1 with one unchanged public Base32/TOTP known-answer
  fixture in account-security.test.cjs line147. The entire test matches merged
  main after line-ending normalization, and the fixture matches its RFC6238
  derivation/assertion; verified line hash is in the receipt. This is the same
  preexisting fixture documented by Pay’s handoff, not a live key. No suppression
  or baseline change; do not describe Gitleaks as0 findings.
- Verified source/browser/E2E receipts before stopping the exact-cwd preview and
  exact bridge. Removed only /tmp/mobocom-pay-sync-20261123, its private client,
  mobocom_pay_test_sync_20261123 and its owned role. Removed host private DB/session/
  E2E state/traces and source archive. Original readiness/session rechecked200.
  Nonsecret screenshots/logs remain ignored under var/pay-sync-20261123.
- [Machine-readable receipt](../../specs/commercial-modularity/pay-sync-validation-2026-11-23.json).
  Local integration only; no remote-main merge, push, PR, provider call, original
  DB migration or deployment. Keep Pay-compatible Wallet after financial activity.

## PR482 publication — owner request2026-11-23

Owner explicitly requested a pull request and retained merge ownership. Fresh
fetch confirmed main e2b6c51b; source tip f83b5864 was clean,4 local commits ahead
and0 behind. Aggregate diff/whitespace check passed. Pushed
`feat/pay-extension-sync-2026-11-23` normally (no force) and opened non-draft
[PR482](https://github.com/WebNetData/MoboComCMS/pull/482) targeting main.

The PR includes package compatibility/recoverable trusted source apply, manager
polish, bounded Solution Pack v1 and integration with owner-merged Pay PR481.
Description links the source-bound acceptance receipt and records current/prior
executed local checks, known public TOTP scanner fixture, provider/build/rollback
limits and retained data. This publication receipt changes documents only; no
product test rerun is claimed. No hosted workflow dispatch, merge, financial
configuration, original database migration or deployment. Owner reviews/merges.

## Solution Pack v2 composition — completed2026-11-24

Owner selected roadmap item2 (theme/menu/roles/starter content) after PR482 was
merged. Authoritative checkout `.mobocom/package-lifecycle`, branch
`feat/solution-packs-v2-2026-11-23`, based on freshly fetched main
`78fe059cde2189f5408eebbcaf2be575d28b947c` (owner-merged PR482). This is a new local
engineering slice; no push/PR/merge/deployment is implied. Root, autonomous
foundation and IDE configuration were preserved. Read-only owner mapping preceded
implementation; Graphify refresh hit the existing out-of-corpus CredentialPools
source, so exact source/Serena supplied the bounded inventory.

### Implemented contract and owners

- `packages/domain/solution-composition.ts` and `solution-pack.ts` strictly parse
  bounded version2 installed theme,20 menu nodes/four levels,20 canonical role
  templates and10 canonical document draft templates. At least one composition
  must be nonempty. Version1 behavior remains unchanged. No arbitrary UserId,
  permissions, full-access role, HTML payload or local synced-template identity.
- Existing Packages still owns install/export/revisions and the reviewed artifact
  fingerprint. `packages/server/solution-composition.ts` coordinates existing
  owners; `solution-packs.ts` binds owner revisions into the stale-review token
  and commits module/default writes, all owner history/Audit and receipt together.
  The additive strict receipt retains owned role/page IDs across rename, upgrade,
  temporary omission (including a v1 interim version) and deliberate deletion.
  Collisions are preserved and never adopted; retained mappings have a hard100
  per-resource bound, never silent trimming. Uninstall/revocation never reverses
  configuration or deletes the resources.
- `site/config/provision.ts` uses installed theme registry and the existing
  navigation/config validator, writer, CAS claim, history and strict Audit. Only
  an uninitialized site's theme/menu defaults are filled; explicit valid existing
  settings, including an empty menu, are preserved. Public links to unpublished
  local pages refuse for relative and absolute same-host URLs. External HTTPS
  page paths remain external; request host participates in preview revision.
- `identity/server/role-provision.ts` uses canonical staff templates/ROLE_PRESETS,
  current roles.manage and the exact shared anti-escalation policy extracted into
  `role-policy.ts`. It creates missing definitions only; no existing role or User
  row is updated and no user is assigned. Module-linked templates need actual
  enabled modules; only validated declared modules may be simulated in preview.
- `site/server/starter-content.ts` composes canonical Editor prepare/relations,
  page create/layout/strict first revision/Audit through the same transaction.
  New pages are DRAFT, showInNav=false, blocks-v1 canonical JSON plus derived HTML.
  Unsupported blocks, local synced-pattern references and invalid documents refuse.
  Existing pages, edits, publication decisions and deleted bound pages are retained.
  Optional transaction support in page/config/settings writers preserves their
  existing standalone behavior; shared cache invalidation follows outer commit.
- Existing current Identity guards require settings.manage plus roles.manage and
  cms.pages for the contributions present, including same-artifact replay. HTTP
  errors distinguish owner permissions, invalid contribution and stale review.
  No new auth/permission resolver, registry, schema, migration or provider policy.
- Admin `SolutionPackPanel.tsx` / `SolutionComposition.tsx` show ordered review,
  created/preserved/deleted states, keyboard disclosures, explicit confirmation,
  stale refusal and historical receipt. Links use existing Admin routes/AppLink.
  Scope remains the existing extension manager under SDS/MoboCom tokens. A real
  dark-theme contrast failure in the upload button was fixed with the SDS brand
  background/text pair and scoped specificity; public layouts/styles remain.
- New `examples/packages/solution-business-starter` is a real distributable v2
  example. Existing v1 examples and signed Repository acquisition remain. The
  PACKAGES guide documents host compatibility, permissions, preservation, draft
  publication and manual rollback. This creates draft pages from portable
  templates; it does not add EditorPattern library rows or per-module themes.

### Executed acceptance and corrections

Private task runtime `/tmp/mobocom-solution-v2-20261123` used a separately generated
Prisma5.22 PostgreSQL client and disposable database
`mobocom_pay_test_solution_v2_20261123`/NOSUPERUSER role. Verified Node22.23.3,
PostgreSQL17.11,209 applied migrations, UID1000, no.env/.env.local and no database
superuser. Original `/app` dependency/client tree and site database were untouched.

- Registered `solution-packs-v2.connected.cjs` passed on actual PostgreSQL: all
  four owners, read-only preview, current permission/privilege refusal, stale role/
  page/site/source, concurrent replay, complete late strict-Audit rollback,
  revision/layout rollback, no User assignment, DRAFT document, collision handling,
  preservation of existing theme/empty menu, same-host/relative draft denial and
  external links, stable renamed/deleted/omitted/interim-v1 bindings and reinstall.
  The expanded fixture initially supplied an invalid partial SiteConfig; corrected
  it to canonical complete defaults rather than weakening production validation.
- Actual PostgreSQL regressions passed: solution-packs, package-command,
  extension-state, repository-install, editor-page-documents, editor-module-blocks,
  configuration-history and page-lifecycle. Legacy state/editor test loaders first
  failed on relative compatibility/catalog JSON imports; corrected resolver and
  JSON default interop in those two fixtures, retained all assertions, reran/pass.
- Deliberately removed the private source's stale-token guard. The v2 PostgreSQL
  test failed on concurrent role creation as expected. Original bytes were restored
  exactly and the complete native acceptance passed; no mutated source was shipped.
-138 units passed/0 failed/0 skipped across packages, editor, site, navigation,
  account-security, examples and repository. The example ZIP assertion was made
  version-aware and checks round-trip composition equality for the new v2 example.
- Full TypeScript passed; source syntax/import check passed3092 TS/TSX files;
  architecture, security invariants, strict Audit invariants, generated extension
  registry parity and14 canonical AI document generation/check passed. No full
  production build or whole release-stack result is claimed.
- Actual local Playwright/Edge run passed3/failed0/skipped0/retries0 (26.2s):
  extension manager/public-style isolation, v1 one-time configuration/replay,
  v2 four-owner review/stale/apply/replay and guest refusal. No hosted workflow.
- A separate real ZIP chooser/keyboard/confirmation/apply/stale/replay journey
  captured9 views at1440/390, light/dark. Every accepted view has scoped axe0,
  no horizontal overflow and no page errors. Settings-only/guest/foreign-Origin
  refusals and public404 for the created draft were exercised. Screenshots were
  visually inspected. Initial dark upload contrast failed before the scoped fix;
  the final accepted run replaced that failure, not a waiver.
- React Doctor0.9.17 reviewed both affected components:0 errors,1 reviewed inherited
  SolutionPackPanel complexity warning; new component branches were split and
  internal links use canonical AppLink. No suppression. Local scoped Semgrep and
  redacted Gitleaks results are in the final freeze receipt below; the rule is a
  bounded source check, not a comprehensive security certification.

### Continuation and rollback

Roadmap item2 is implemented locally with the scope above. Next independent work
is production build/upgrade rehearsal and complete independent commercial
distribution validation; live Pay/provider onboarding remains a separate owner
action. No live sale, payment, publisher upload, provider/SMS call, hosted workflow,
main merge or deployment was performed. No whole-site accessibility or Storybook
execution is claimed.

Rollback freezes/removes pack commands while retaining canonical resources and
exporting receipts. Use existing site settings history for manual restoration and
the existing page/role managers for deliberate changes. Never downgrade to an older
receipt writer that discards bindings, automatically republish drafts, recreate
deleted resources or remove customer data. Keep Pay-compatible money schema/code.
The final source parity and owned-fixture cleanup are recorded below before handoff.

### V2 final freeze and cleanup

-4226 exact source/check/schema/config/example inputs matched the private runtime:
  0 content mismatches,0 unexpected source files,0 line-ending-only differences.
  Manifest SHA256
  `f8d1ad44ab5a181fd4e2d3c3c0ee3354ea2368ed663fe58c1fee476b4ccd7c56`.
  This identifies tested source; it is not a full production-build claim.
- Scoped local Semgrep over20 changed/new source targets:0 findings/errors.
  Redacted Gitleaks over38 named files:0 findings. No suppression/baseline change.
  The scanner configuration is the existing bounded local source rule.
- Verified parity,9 browser scopes,3 maintained E2E and restored deliberate-fault
  receipts before removing the exact-cwd runtime/private Prisma client. Stopped
  only its preview tree and bridge/tunnel. Dropped only the named disposable
  database and NOSUPERUSER role; host private sessions/traces/archive and task-created
  Serena metadata were removed. Original readiness/session rechecked200/200.
  Nonsecret evidence stays ignored under `var/solution-v2-20261123`.
- [Machine-readable acceptance](../../specs/commercial-modularity/solution-v2-validation-2026-11-24.json)
  records environment, executed checks, screenshot hashes, fault restoration,
  source parity, cleanup and explicit unrun work. Local commit on the branch above
  is the handoff boundary; no push/PR/merge or deployment was performed.

## Whole-site prebuild audit and PR preparation — owner2026-11-24

Owner requested a whole-site gap review before build, then explicitly requested
publication of work through this point for owner merge. Audited product source
eafa47f7 over merged main78fe059c in the existing package-lifecycle checkout.
The [current audit](../audits/2026-11-24-whole-site-prebuild.md) and
[machine-readable receipt](../audits/2026-11-24-whole-site-prebuild.json) record
inventory, domain matrix, blueprint, priorities, actual checks and limitations.
Existing workstate/map/ledger/matrix/roadmap were reconciled without removing history.

Source inspection found existing major owners, not a platform needing a rewrite.
Three isolated PostgreSQL probes reproduced CRM ticket-department metadata scope,
CRM IRR/Toman projection and restricted playlist metadata. Support ownership
concurrency, Software CAS, Games version and general delivery durability remain
source-backed follow-ups. Full units1109/1111 passed; two stale fixture cases and
five connected loader/publication fixture failures remain open. Both Pay checks
passed on the correctly named separate disposable database. The relevant failed
unit fixture/owner sources match main; no product fix is included in this audit.

75 browser page-load observations are not75 complete UI acceptances: most Admin/
account captures were loading shells, discovered during visual review; explicit
ready-card checks covered Extensions. Three Next dev restart navigation failures
were rerun successfully. Original MoboCom Custom presentation was retained.
4225/4226 runtime inputs matched; Next dev alone changed tsconfig JSX mode.
Both owned DBs/role, private source/client, sessions/presentation/archive and
preview/tunnel were removed; original health/session rechecked200.

This addition is audit documentation/generated canonical AI knowledge only.
Solution Pack v2's earlier bounded acceptance remains separately recorded.
No new feature fix, build, live provider, hosted workflow, merge or deploy.
PR publication status is recorded after the remote request is verified.

## PR483 publication — owner2026-11-24

Owner explicitly requested publication through the current completed work and
prebuild audit, retaining merge ownership. Fresh origin/main remained78fe059c.
Normally pushed feat/solution-packs-v2-2026-11-23 (no force) and opened non-draft
[PR483](https://github.com/WebNetData/MoboComCMS/pull/483) targeting main, initially
with source eafa47f7 and audit documentation f1bcb885. Description records scoped
v2 acceptance separately from full-audit fixture failures, three native reproduced
open findings and loading-shell browser limitations; it does not certify release.

Current publication record is documentation only. No product-test rerun, build,
hosted workflow, provider call, merge, auto-merge or deployment. Owner reviews and
merges; original theme/data and other checkouts remain preserved.

## Distribution inventory preflight — 2026-12-10

The owner continued commercial preparation while the wallet-funded checkout
PR 580 remained open. This independent slice starts at merged main
`41ba39234344e65af0832850fd56079f15229c7c` in
`.mobocom/commercial-distribution-20261210` on
`fix/distribution-notice-inventory-2026-12-10`.

The existing publisher-side audit counted JavaScript and TypeScript files such
as `license-command.ts` as notices. Both archive and installed-package scans
now exclude those script extensions and their source maps from filename-based
notice discovery. Existing explicit attributions and document naming behavior
remain in place. The regression test failed before the change. All seven tests
passed afterward with `node --test scripts/release-distribution-audit.test.cjs`.

The same local public-download copy of signed 1.7.38 passed package verification
using its recorded release public key. The archive has 5,560 files. Five source
files were removed from the notice list, leaving five attributed documents.
All 22 fonts and 23 flags still reference included documents. A disposable
installed-tree fixture kept `LICENSE-MIT` and `NOTICE.xml` and excluded a
similarly named script.

Qwen Thinking reviewed the source twice through the existing Bridge. The
final call reported `qwen3.8-max-thinking-agent`, exit 0 and
`run_result: completed`. It found no correctness blocker for the reported
misclassifications and asked for evidence on the installed-tree call site and
explicit attributions. The executed fixture and the test's `docs/map-data.md`
and `public/core/licenses/source-editor.txt` assertions cover those paths.
File names remain a heuristic. Nonstandard names may require manual review.

The committed 1.7.39 lock has 581 production paths. Of 74 paths flagged for
follow-up, 63 were installed at matching versions on the existing Linux x64
`mobocom-app` (read as UID 1000), and 11 were absent. Five installed manifests
omit a license declaration and TinyMCE points to `license.md`. This is a review
queue based on package and lock metadata. The next verification requires an
exact current candidate archive and the notices and assets included with that
candidate. Findings for the historical archive and installed local packages
do not establish redistribution permission. The commercial launch remains
partial, with sales off and live provider acceptance outstanding.

Rollback reverts the inventory script and its regression test. The scope is a
publisher report, with no product, database, release artifact or runtime
configuration changes.

## Signed distribution baseline and current payload — 2026-12-10

PR 580 merged as `578e6888` and PR 581 as `07b34ddb`. The current
audit targets merged main `07b34ddb408038b19faae209cb42db0711b10114`.
The existing GitHub v1.7.39 package has a signed manifest for
`5fe90db239b61de4888dbe19b869a3abd1257c07`. Its envelope SHA-256
`049ff339fbdf7d6346327ab5e2fcf602511e75076ed8068db04f75b4a9439b8f`
matched the published digest and checksums. Ed25519 verification used the
public-key fingerprint already recorded for 1.7.38.

Built an unsigned local payload from the current merged commit using
`git archive` and the existing `deploy/ubuntu/release-extract.py pack`
filter. Inventoried both payloads without installing them. The signed release
has 6,082 files. The current payload has 6,310 files, including 228 additions
and 313 changed files compared with the signed release. Both report version
1.7.39. The current payload is a distinct source snapshot and its file evidence
cannot be attributed to the published release. Both passed the checked archive
boundaries for runtime data, environment files, private-key file extensions,
development metadata, and installed npm trees.

| Evidence | Signed 1.7.39 | Current unsigned payload |
| --- | ---: | ---: |
| Notice candidates after classification | 5 | 6 |
| Fonts linked to included notices | 22/22 | 22/22 |
| Flags linked to included notices | 23/23 | 23/23 |
| Production lock paths | 560 | 581 |
| Production paths flagged for review | 74 | 74 |

The sixth notice in the current payload covers the source editor. The first
audit counted a dated app license-state validation report as a seventh notice.
The regression reproduced it and the audit now excludes dated validation JSON
under spec directories, including nested specs, from notice discovery. The
actual report remains in the payload. JSON notice names, explicit attributions,
installed-package scanning and release packing are unchanged. All 14 focused
inventory and release-envelope tests passed on Windows and as UID 1000 in the
existing `mobocom-app`. Qwen Thinking reported exit 0 and
`run_result: completed` with no confirmed functional blocker in the diff.

In the existing local Docker, the lock matches the current payload. The five
installed packages whose manifests omit a license declaration have a regular
`LICENSE` file: buildcheck, cpu-features, gradient-parser, png-js and ssh2.
TinyMCE 8.9.3 contains both its referenced `license.md` and `notices.txt`.
The file names and SHA-256 were read as UID 1000. Their presence does not
resolve terms, license options or obligations. The npm tree is installed
separately from both audited source payloads.

Commercial approval remains pending for the dependency terms and notices on
the exact final distribution, rights for other assets, and the live payment
boundary. Sales remain off. This slice changes the publisher-side report
only. Reverting the script and test restores the earlier discovery behavior.

## Installed dependency notice evidence — 2026-12-10

PR 582 merged as `3db1f048596a4ca9166398a73e50bbf0e859f7c2`. This
slice extends the existing publisher audit in
`.mobocom/commercial-notices-20261210` on
`feat/distribution-notice-evidence-2026-12-10`. Installed rows retain the
existing notice filename list and add per-file observations with byte counts
and SHA-256 for readable files. Files over 1 MiB, empty files, and nonregular
entries have distinct statuses. `SEE LICENSE IN` reports the status of the
exact, case-sensitive package-root name, including a nonstandard document
filename. Nested or unsupported references are left unresolved. The scanner
is for a quiescent publisher tree. It detects ordinary file changes through
identity and timestamp checks. It is not a filesystem isolation boundary.

Executed 15 inventory and verifier tests on Windows and as UID 1000 in the
existing Linux x64 `mobocom-app`. The observation verified the committed
1.7.39 lock SHA-256
`e991ac117375bd1014343b6b3ffdf14a9a3a4011522301362ddc846032561323`.
All 63 installed paths among the 74 flagged production lock entries matched
their locked versions. Eleven paths were absent. Sixty-one installed paths
had at least one hashed notice. This is evidence from the local npm install.
The previously verified source payload does not contain its node_modules.

| Group | Verified observation | Remaining review |
| --- | --- | --- |
| buildcheck, cpu-features, gradient-parser, png-js, ssh2 | Each installed version has a hashed root LICENSE despite the missing manifest declaration | Confirm terms from each file and decide which notices the final distribution includes |
| TinyMCE 8.9.3 | Exact license.md reference resolved and hashed. The file refers to GPL. The product uses GPL mode. | Owner's self-hosted versus closed-source distribution decision. Check terms against the intended delivery. [TinyMCE license documentation](https://www.tiny.cloud/docs/tinymce/latest/license-key/) |
| Gutenberg | 50 flagged WordPress paths in the lock. The editor imports the WordPress packages through its existing adapter boundary. | Review the versions actually delivered, including their license and notice files. Disabling the editor changes product behavior but does not remove lock entries. [Upstream license](https://github.com/WordPress/gutenberg/blob/trunk/LICENSE.md) |
| Sharp libvips Linux x64 and Linux musl x64, both 1.3.5 | Both declare LGPL-3.0-or-later and provide a component table in README. Neither yields a standalone root notice under the current scan. | Review notices, sources and binary composition for the target image. Do not equate root-name absence with absence of licensing information. |

Qwen Thinking reviewed the code through the existing Bridge. The final
source review returned exit 0 and `run_result: completed`. The review's
boundary notes are captured above. The reported byte counts are intentionally
part of the reproducibility evidence. The exact-name behavior and nonregular
handling have local tests. Document bodies are excluded from the report.
The observed rows and exact notice hashes remain in the local ignored
`release-notice-docker-observation.json` evidence next to the previous
distribution preflight. Compatibility is additive to the publisher-side
JSON and rollback reverts only the audit script and its tests.

This improves the evidence for the owner and license review. Commercial
distribution and live payment acceptance remain pending.

## Hosted commercial acceptance — 2026-12-10

The owner selected hosting by MoboCom for the first single-site Core + Magazine
offer. Its operating procedure, matching and sales stop are in
[Hosted Launch](../../specs/core-magazine-commercial/HOSTED_LAUNCH.md).
The local acceptance source is merged main
`12e5d2aa419eaadef678f851a37e7631596fc302` after PR 583.
The branch is `docs/hosted-commercial-acceptance-2026-12-10` in
`.mobocom/commercial-hosted-20261210`.

- `node scripts/run-pg-checks.cjs --pay` passed all 22 suites after the
  299 committed migrations on a fresh PostgreSQL 17 database. The separate
  `pay-center-upgrade.connected.cjs` check passed with populated old settlement
  history, retained totals and a prior approval that remained completable.
  Both ran in the existing Docker as UID 1000 on disposable non-superuser
  database roles. Temporary workspaces, databases and roles were removed.
- Architecture, security, migration manifest and 15 package/inventory checks
  passed. The manifest has five unreleased migrations. No release seal or target
  migration was performed.
- Comparison to `efbf1840`, the source of the funded-checkout browser run,
  found only docs, derived AI knowledge and publisher audit changes. The
  existing browser and PostgreSQL evidence still covers the same purchase
  and callback source. The bank used for that run was simulated.
- Qwen Thinking reviewed the hosted acceptance sequence through the existing
  Bridge, with exit 0 and `run_result: completed`. It called out target
  configuration, operator handoff, bank acceptance, reconciliation and
  shutdown. The runbook addresses these as distinct steps. The model
  did not execute the checks.

Preflight accepted the synthetic production-shaped configuration and rejected
the fixture's localhost HTTP URL. That command checks environment shape, not
production configuration or provider authentication. An initial build
preparation attempt stopped before running the build and cleaned up. The
4 GiB Node heap run exhausted its heap and returned exit 1. Its private
build workspace was removed. The bounded second run used a 6 GiB Node heap
in a fresh copy of the exact source, UID 1000 and a minimal synthetic build
environment. `npm run build:postgres` exited 0 after TypeScript, 136 static
pages and runtime tracing. The trace check reported 1,052 manifests and
excluded runtime storage. Build elapsed 337.9 seconds including preparation
and cleanup. The expected warning about the fixture database at loopback
port 1 is recorded because the build had no production datasource. No package
was signed, distributed or deployed.

Actual sale remains off. The remaining verification requires the selected
hosted destination and controlled provider acceptance with the owner. The
operator keeps the sale disabled on any financial mismatch and retains
previous entitlements and transaction history. No customer installer is part
of this offer. The branch records an operating decision and local evidence,
with no purchase, provisioning, API, schema or financial changes.

The owner supplied `https://mobocom.net/` as the hosted destination.
Unauthenticated HTTPS GETs validated the certificate and observed HSTS.
The readiness endpoint returned 200 with `ok: true`. The homepage,
`/dashboard/licenses` and `/api/repo/platform` returned 503. The platform API
returned the explicit site-maintenance error. The customer flow is therefore
unavailable on the target while maintenance is active. The check used no
session or credentials. Destination configuration, deployed revision and the
live gateway still need separate acceptance.
