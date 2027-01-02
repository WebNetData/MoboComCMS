## Prompt design previews — 2027-01-02

The live prompt route keeps its audience and entitlement checks and native
BuyContent control. The editor selects by public ID and slug with an empty
audience and calls the existing guest paywall projection. Price, entitlement,
financial writes, API shapes and order state transitions are unchanged.
Independent review found no change to purchase authority or money state.

The isolated PostgreSQL digital pricing suite checked redaction of source,
example and defaults for a VIP editor, grant and refund behavior and audited
price updates. It used disposable private storage and synthetic accounts.
Chromium on localhost:3000 verified the locked guest preview and public
response. No external provider, live payment or production deployment ran.
Withdraw the layout rules to revert presentation.

## Software release page design — 2027-01-01

The public release route still owns viewer access, paywall, VIP, BuyContent
and LinkBox. ReleaseView accepts those live controls only outside preview.
The authenticated preview fetches a published public projection without file
handles. No payment states, prices, entitlements or API contracts changed.

Independent QA reviewed these paths on the change over 4ccfc805. On
d268487791f1 the connected fixture checked public visibility and isolation.
Local Chromium checked the preview without file actions, a public link
and a locked member link through publication and withdrawal. Both recorded
zero clicks. See var/studio-version-{pg,browser,guards}.log. No priced
transaction, actual file transfer, active member or gateway test. Withdrawing
the design restores the native view without touching any payment data.

## VIP links and member design recovery — 2026-12-31

On a6342b04 the custom landing swallowed a real public plan selection.
The membership guard still runs before presentation. On a7cfffd3 the
public pricing route reads the plan ID or explicit plans request before
rendering a placed page. Pricing, gateway choices, permissions, rewards
and settlement stay with their existing owners. A fragment alone cannot
signal pricing to the server. Use `/vip?plans=1#plans` on custom CTAs.

Local browser evidence covers guest pricing (10 observations), account
isolation and unavailable panels (12 observations on a6342b04). See the
[studio handoff](VISUAL_SITE_STUDIO.md). No live payment or checkout
was attempted. The isolated vip-memberships regression initially failed
at its club product checkout with STORE_DISABLED. The fixture now creates
a missing storefront opt-in and removes only its own seeded value. It
does not replace an existing switch. Rerun passed on 448166c0, including
synthetic wallet, rewards, membership and refund checks. No production
data changes. Two VIP route tests and two dashboard rendering tests passed.
The quality lead reviewed the owner boundaries and plan selection flow
independently. Its additional final diff review reached the usage limit
and remains pending. Club UI, another selectable price and live gateways
were not tested. Reverting the link and route changes together restores
the previous landing precedence. No schema or money changes.

## Studio field presentation — 2026-12-31

Per-placement width, caption and control classes end at FieldFrame.
Price rows, totals, receipts, payment actions, quote inputs and saved
form definitions are unchanged. The existing picker lists only ID and
label on eligible fields from the selected form. A separate quality
review checked the permission, form identity, public preview boundaries
and payment paths. No payment behavior was added.

The isolated PostgreSQL form-picker check and 90 Forms and builder tests
passed on the parser and picker. In the final a3bf5906 browser run two
copies of a paid form shared a draft preview. Changing one, moving between
steps, retaining the answer, switching layout and resetting sent no
requests to public Forms, checkout or payments. Those routes were guarded
by interception and the recorded attempts list was empty. See
var/studio-form-fields.json. No purchase or provider transaction ran.
For rollback remove the field presentation integration with its inspector.

## Studio form preview isolation — 2026-12-31

In a standalone draft preview, a paid form made two attempted Forms
requests during a local browser probe. Both were intercepted. The old
iframe submit listener did not protect standalone previews or quote effects.
The builder-preview layout now wraps its entire subtree in FormPreviewScope.
PublicForm applies its existing preview mode even for nested designs and
CMS attachments in this scope. Public pages retain their normal mode.
QA independently reviewed the scope and the separate draft-only endpoint.

The local Chromium replay covered a paid form and a single-step appointment
form. No public Forms, checkout or payment request was attempted after the
change. Submitting the appointment preview showed the preview-only message.
The render regression checks both the preview and the regular page paths
for answer storage, quotes and the human check. Isolated PostgreSQL checked
that the new endpoint discarded payment settings, denied unrelated roles
and left published forms unchanged. No money, gateway or settlement test ran.
The change adds no financial state, migration or new checkout permission.

The placement check on c9bda556 duplicated a paid form, changed the second
appearance, entered an amount in preview and navigated forward and back.
Chromium observed zero public Forms, checkout or payment requests and the
reset restored the shared appearance. Independent review found a malformed
accent could throw. Filtering non-string inputs before normalization and a
builder regression address this case. Follow-up review confirmed that
receipts and payment screens fall outside the open-form control selectors.
This checks preview isolation only. No charge or gateway was exercised.

## Account design wrapper — 2026-12-28

The design manager can select an account frame around existing dashboard routes,
including invoice and checkout views. The owner still supplies the body. The
renderer suppresses duplicate and nested slots and falls back for unsafe account
frames. Independent review identified duplicate rendering and a history guard
gap. Both were addressed. No payment API, state, amount, permission or schema
changed. Connected dashboard-service-ordering, site-identity-homepages,
visual-studio and builder-history passed. A temporary authenticated browser
fixture verified account placement and 11 dashboard blocks on port 3000.
No financial transaction, checkout journey or live provider was exercised.
Revert the design changes to restore previous frame behavior without migrating
financial data.

## Platform follow-ups after PR #670 — 2026-12-28

The active-merchant lookup now lives in the existing transaction context. The same actor, ACTIVE check, error and transaction client apply. The obsolete unreferenced MerchantFees component was removed after tracing merchant-detail to MerchantProfile, FeeFields and the terms action. The terms endpoint and monetary state transitions are unchanged. Standard Store listing reads summarize variants in SQL. Checkout still resolves offers independently. Public form quotes retain the server price and discard stale requests.

Independent review covered the transaction boundaries and Store fallback. Non-root isolated PostgreSQL checks passed for mobocom-pay, pay-receiving-readiness, digital-codes, store-line-delivery, store-expert-delivery and store-order-services. Delivery used writable temporary storage. The dense fixture and the [scoped evidence](../audits/2026-12-28-platform-followups.md) concern local synthetic data. No provider, production payment or settlement was exercised. Roll back the source as a unit, with no financial data rewrite.

## Platform performance review after PR #669 — 2026-12-27

Store listing projection and route assets affect the path into checkout. Pricing exceptions still use the same public offer evaluator. No financial model, charge, authorization rule, gateway, balance or callback changed. The checkout, invoice and merchant support routes import their existing styles through local layouts.

The quality lead independently reviewed the SQL scope and queue/cache boundary. A free offer could affect the new quartile calculation. The fix excludes zero prices only from quartiles. The connected comparison now checks one free item with five and six paid items and cross-checks the ordinary evaluator. `store-search-intent.connected.cjs`, `product-extra-categories.connected.cjs`, `store-customer-journey`, `store-checkout-review`, `pay-shared-checkout` and `invoice-logo` passed against scratch PostgreSQL. These checks used synthetic data. No live gateway or real transaction was exercised. See the [scale evidence](../audits/2026-12-27-platform-scale.md) for the UI verification boundary. Roll back the PR together. No schema reversal is required.

## Store listing review — 2026-12-27

[Platform review](AUDIT_PERFORMANCE_CONTINUATION.md#platform-review-2026-12-27) covers public display queries in `d02a1ec5`.
The Store still owns offer, price and availability decisions. No change to payment writes, balance history, provider callbacks or migrations.
The isolated PostgreSQL customer journey, checkout review, inventory expiry and fulfillment recovery checks passed. Independent source review flagged the page limit, fixed with database checks for pages 500, 501 and 1000.
This evidence covers the listing change only. It grants no provider, settlement or release approval.

## Review gate follow-up — 2026-12-14

[Review evidence](ROADMAP_INTEGRATIONS.md#review-infrastructure-follow-up) confirms the UI scan completed. External QA reported a provider quota limit. Independent financial review remains open and required before merge.

## Post-merge prize and paid upgrade checks — 2026-12-14

See [post-merge verification](ROADMAP_INTEGRATIONS.md#post-merge-verification). A changed gift range could leave a visible but unclaimable offer. Prize listing now reads current limits and preserves claimed entries. Pausing the club remains possible. The claim, card and wallet ledger paths retain their previous transaction boundaries. Paid plan synchronization now rechecks the applied add-on before dispatch and reuses the completed operation per order. Independent review remains required before merge and release.

## Prize issuance, SKU allocation and capacity estimates — 2026-12-14

See [roadmap integrations](ROADMAP_INTEGRATIONS.md). Review the club and gift locks, lifetime limits, debit, encrypted issue and PRIZE ledger isolation together. The SKU report allocates before filtering and marks uncertain contribution unknown. The browser-only planning calculator divides remaining permanent capacity by an operator-supplied daily volume. It has no network or financial write path. No payment matching or settlement policy changed. Independent review is outstanding and blocks merge and release.

## SMS ratios and opt-in loyalty changes — 2026-12-14

See [platform growth](PLATFORM_GROWTH.md) on `feat/platform-growth` from `ffaf5021`.
SMS monitoring divides visible confirmed notices by original credit notices for
the selected sources. Rejected notices have a separate denominator. No change
to bank parsing, reconciliation, payment authorization or settlement.

The new daily store bonus is off by default. Use the existing authenticated
club POST, strict per-user throttling and unique Tehran-day ledger entry. It
requires a positive historical order earning. PostgreSQL concurrency testing
verified one bonus and one balance increment from eight simultaneous attempts.
The daily Telegram digest is an opt-in for full administrators with a linked
private account. It uses an at-most-once daily receipt and fixed aggregate text.
Review failed deliveries manually. The 22 isolated Pay checks and the scoped
Edge fixture tests ran. No live payment or message was sent. Independent QA
covered the SMS calculation. Additional bonus/digest review failed upstream,
so keep financial merge and release on hold for that review.

## Merchant dashboard, withdrawals and reports — 2026-12-14

Branch `feat/merchant-dashboard` from `d8eec8f5`. Presentation only. Retain
the existing portal access checks, balances, rails, quotes, review, submission
idempotency and CSV endpoints. No database or API changes.

- The original balance and destination sections pushed withdrawal fields
  below 920 px on desktop. Put the form alongside wallet balances and move
  saved destinations into a disclosure. Use exact available amount strings.
  Require an enabled route matching the quote. A disabled default previously
  let the browser display a different option from the React selection.
  Show expiry, fee and destination before confirmation.
- Match the overview chart count to the displayed days. Place the report
  summary above secondary panels. Tehran date presets retain the selected
  terminal. Caption and exports reflect the returned range and terminal.
  Refresh also reloads the settlement center or active report.
- Scoped Bridge review with public UX context only. Development runs
  c12ff5a5 and 9dd6560d, QA runs 3711e630 and 72166419, managers on
  qwen3.8-max-thinking-agent and workers on qwen3.8-max-agent. All four
  exited 0 with completed run_result, cli_transport_only, task_verified
  false. Launcher initially failed before dispatch, then the existing
  Bridge was started. Independent checks below cover the proposed scenarios.
- Isolated PostgreSQL passed 22 Pay checks. npm run check passed with
  1325 site, 53 connected, 4 backup and 14 billing tests and typecheck.
  React Doctor scanned seven files and flagged two complexity warnings,
  repeated table markup and the form's intentional preventDefault.
- Run `node scripts/pay-merchant-dashboard.browser.cjs` with esbuild 0.28.2
  available as a local tool and MOBOCOM_BROWSER_CHANNEL=msedge for Edge.
  The isolated component test uses intercepted requests, synthetic SDS
  colors, actual panel CSS and mocked session, auxiliary panels and exports.
  It verified 320/390/1360 px layouts, chart count, IRR/USDT max, invalid
  rail and expiry guards, quote reset, one submit and terminal-aware CSV
  links. Additional dark palette smoke at 1280 px. No axe findings in the
  tested main regions after correcting wallet heading order. No signed-in
  live merchant, bank transfer, real CSV contents or provider exercised.
  Roll back by reverting this UI slice. No financial data changes required.

## Receipt review and full bot wallet credit — 2026-12-13

Branch `fix/pay-receipt-review` from `0ff2c84c`. A pending receipt can outlive
automatic approval. The old form gated rechecking on a tracking number and
removed the result on refresh. Keep the server's already-paid response on
the receipt, including the automatic method. Unpaid approvals still require
the reference. Only eligible human full-access reviewers see a decrypted,
verified phone for pending review. Audit the read using payment IDs only.

The existing wallet preview/confirm path now supports `FULL_WALLET` for
purchase, renewal and bot balance requests. Staff enter actual gross in
rial or toman. The same bot customer receives all of it, the merchant bears
the fee and receives the net. Block original delivery. Require whole toman,
positive net, verified recipient, reference, a fresh bound preview, eligible
unpaid state and a compatible bridge. Exact totals use normal approval.
V1 supports shortfalls below principal only. Other differences require V2.
The original resolution modes remain available for eligible orders.
Migration `20270609120000_pay_full_wallet_receipt` extends the ledger check
and proof trigger. For rollback stop new full-credit reviews first, retain
the migration, existing history and delivery idempotency keys. Reconcile
pending deliveries before reverting app code. Never reissue the original.

Local evidence

- Bridge review and test planning ran serially. Development manager/worker
  runs 1849d4ec/7714c962 and QA manager/worker a134aee5/3f940e3b used
  qwen3.8-max-thinking-agent for managers and qwen3.8-max-agent for workers.
  Exit 0, completed, CLI transport only, task_verified false. Authorization,
  customer binding and replay checks were verified locally with synthetic data.
- Eligibility regression failed before the change. All 22 PostgreSQL Pay
  checks and both pay-center and wallet upgrade checks passed. Rechecked
  pay-wallet-resolution including phone redaction, preview tampering,
  concurrent confirmation and mocked delivery replay. Local check stages
  passed in two runs across a Docker outage, including 1325 site, 53
  connected, typecheck, 4 backup and 14 billing tests.
- Backed up development PostgreSQL, checked the archive and applied only
  this migration. After Docker recovery verified 325 overlay files, rebuilt
  the local Prisma client and verified localhost HTTP 200. Temporary test
  containers and network removed. No production tests or live bot credit.
- Edge component fixture with mocked API at 390 and 1360 px verified stale
  approval, amount units, preview invalidation and confirmation, with no
  overflow or axe violations. Authenticated end-to-end review and live bot
  delivery remain unverified. React Doctor reported four complexity,
  one sequential await and two anchor warnings.
- Nova navigation previously scrolled through the footer and settled at
  Y=27 in the local reproduction. Mark document smooth scrolling for Next
  route transitions. `scripts/navigation-scroll.browser.cjs` passed on
  localhost in Edge, with story, magazine and home at Y=0 for 20 frames
  each. A permanent landing at the bottom was not reproduced locally.

## Shared gateway card rotation — 2026-12-13

Branch `feat/pay-card-rotation` from `bd902cfa`, worktree `.mobocom/pay-card-rotation`.
The old invoice hash could choose the same bank repeatedly. A PostgreSQL test
first failed the requested ordering (third destination instead of first).
For a new quote with multiple automatic candidates, collection-create asks
collection-context to reserve the next eligible (sortOrder, id) in this
gateway. Invoice lock → transaction advisory lock (1885432167, Gateway.id)
→ cursor upsert → bank share lock → existing global amount allocator lock
→ frozen quote. Gateway.id is an Int primary key. Locks and cursor writes use
one transaction. Pay retries serialization/unique conflicts with a bounded
budget. A failed transaction rolls back its turn. Contention can still lead
to a retryable checkout failure. Concurrent response order is not guaranteed.
Existing active or under-review quotes, eligibility probes, fixed destinations
and single-candidate requests do not advance the cursor. The existing Date
comparison, eligibility, manual fallback, frozen source version checks and
permanent global collectedRial uniqueness are unchanged. A changed eligible
set can change the next destination. Never route an SMS to another source by
amount. See docs/MOBOCOM_PAY_SMS_FORWARDER.md for per-account setup.

Deploy additive 20270608120000_pay_bank_rotation and generate the client
before updating app instances. No backfill. Mixed old/new instances cannot
guarantee ordering until rollout completes. Roll back the application and
retain the unused cursor table and all financial records. Gateway deletion
cascades only its cursor. No public API, permission or interface changes.

Evidence in ignored var/rotation. Baseline and final `npm run test:pay` passed
22 scenarios each on disposable PostgreSQL 17 as a non-superuser. After the
first ordering failure a synthetic payment correctly hit the pre-acceptance
guard. The test now explicitly accepts checkout before sending. Focused
`npm run test:pg -- pay-bale-collection` passed. Final suite exercises three
Melli accounts and Mellat, tied ordering, four separate wallet owners,
four concurrent invoices, eight distinct totals, wrong source, wrong account,
ambiguous suffix outside the pool, out-of-order receipts, duplicate events,
one exact wallet credit per owner, rollback, reopening, pinned and paused cards.
`npm run test:pg -- pay-center-upgrade` passed separately. Verified PostgreSQL
unique index, cursor FK and cleanup. `npm run check` passed (1,395 tests, zero
skips, typecheck), 68 targeted tests passed and scoped Semgrep had no findings.
Bridge planning, worker test suggestion, QA and final review ran read-only
(qwen3.8-max-thinking-agent and qwen3.8-max-agent, run_result and exit 0).
Only bounded design/snippets went to review. Transport is not test evidence.
Rollback, identity ambiguity and lock ordering were checked locally.

Backed up local development DB, applied only this migration and synced the
two runtime files and schemas to app-current. The previous local context
matched a2d424e7 exactly. Edge anonymous operations shell returned 200 and
both API probes 401. Local home and readiness returned 200. No live SMS,
real money, production configuration or deployment. Phone sender filters,
account suffix uniqueness and the installed configuration need owner verification.

## Bank SMS operations and receipt tracing — 2026-12-13

Branch `feat/pay-intelligence`, base `4ffc34d9`, worktree `.mobocom/pay-intelligence`.
The existing operations page at `/admin/mobocom-pay/operations` shows bank and
account filters, recent and daily rejection warnings, source-specific evidence,
and an exact message lookup. The bank name and internal account ID identify
the account without adding account numbers, message bodies, or credentials.
Daily and recent windows apply the existing minimum of three rejections and
50% of unique receipts on active verified sources with active accounts.
These warnings are evaluated on dashboard reads. No notification sender was added.

The internal GET `/api/admin/mobocom-pay/transfer-operations` accepts an optional
UUID `noticeId`. The usual five-row history then returns only the selected
message within the current source version and last 24 hours. Summary and filter
counts are for the newest 100 sources, with explicit truncation. Exact lookup
can include an older source. Current account, payment window, invoice, receipt,
purchase-time requirements and settlement facts explain the displayed stage.
They cannot reconstruct an old response. Only the matching linked notice on
an AUTO/PAID collection counts as automatic. The monitor never runs settlement.
The existing platform staff gate is mobocom-pay.manage. Without invoices.manage,
invoice projections and automatic counts are limited to PayPayment invoices.
The existing operator guard still controls comparisons.

Before this change retries reused the original receipt and disappeared from
monitoring. The authenticated duplicate paths now append a minimal audit event
keyed by the incoming source version hash. The audit and existing deduplicated
queue intent use the same serializable transaction with conflict retry. There
is no copy of the original notice identifier across sources. The decoder,
financial lock, quote selection and ledger handling are unchanged. Retry counts
start at rollout and use the database clock of AuditLog. Unique receipts use
server receivedAt. Earlier duplicates cannot be reconstructed. No migration.
Rollback is a code revert. Retain all notices, audit events and financial rows.

### Executed checks and limits

- Baseline `npm run test:pay` passed. The new PostgreSQL regression first failed
  because the monitor lacked account insights. Added coverage for four bank
  formats, original vs duplicate, disabled automatic verification, a scoped
  wallet invoice, 403 on lookup, exact lookup through the HTTP handler,
  expiry, source rotation and lookup beyond the 100-source list. An early test
  assumed a specific receipt was in a five-row sample despite tied timestamps.
  Corrected it to request the exact ID. Inactive overflow fixtures use a
  synthetic ciphertext marker to respect the existing database constraint.
- Isolated non-superuser PostgreSQL 17 and Node 22. After `npm run deploy:migrate`,
  `npm run test:pg -- pay-bale-collection` and all 22 `npm run test:pay` checks
  passed. `npm run test:pg -- pay-center-upgrade` passed in another empty DB.
- Final `npm run check` passed including TypeScript and 1,395 tests across four
  suites with zero skips. Compared all 15 changed runtime and test files with
  the isolated test container and all 12 changed runtime files with app-current
  by normalized SHA-256. No differences.
- Local app-current overlays were backed up, verified and synchronized without
  restarting. The older source mount lacked collection-eligibility.ts. Restored
  that file from main into the development overlay after confirming it absent.
  Anonymous Edge on localhost then received 200 for the admin shell and 401
  for both API variants. Edge on real components with synthetic responses
  verified filters, exact and absent receipts, actions, RTL and no horizontal
  overflow at 320 dark, 390 light and 1440 in both themes. Scoped axe WCAG A/AA
  found no violations. This was not a signed-in end-to-end browser session.
- Three local Semgrep rules on 11 TS/TSX files found no issues. React Doctor
  reported no issues on four TSX files after splitting the monitor, with
  an incomplete maintainability pass. The configured read-only NexusBridge
  run-cline roles returned completed run_result and exit 0 for planning,
  worker artifacts and design review (qwen3.8-max-thinking-agent and
  qwen3.8-max-agent). Transport-only evidence, no delegated execution.
  Reviewed transaction scope, version isolation, invoice authorization and
  truncation independently. Corrected proposed boundary examples by checking
  recent denominators locally. Evidence is under ignored var/pay.
- No live provider, production data changes or real-money tests. The original
  rejection cannot be attributed to a specific cause without actual receipt
  comparison. Do not retry by manually submitting a bank message for credit.

## Rejected Forwarder messages and receipt comparison — 2026-12-13

`fix/forwarder-language-settings` from v1.7.44. The operator reported 64 rejections, including generic mismatches, additional text and missing credit labels. EXACT_CANDIDATE means an unbound simulation found an eligible invoice without finding a matching saved receipt. It cannot identify the device payload. No production message, credentials or live transfer were used in testing. The cause of the reported deliveries remains unverified.

The monitor now offers a comparison inside a rejected Forwarder row to source operators. The form pins the row and source, clears the payload on submission and reset, and refuses an invoice simulation result. The existing diagnostic API still validates operator permissions, ownership, token, bank, account and rejection status. Only a digest is compared. Use the complete original phone text locally and share only the WIRE code. Historical rejected rows stay rejected.

The four fixed IRR/Jalali presets recognize additional explicit layout markers and date/time spacing. No general decoding, deletion of unknown text or inference of digits. The full anchored parser and canonical fingerprint share the same transformation. For Mellat and Refah, a failed full parse now distinguishes account, amount, balance, timestamp and conflicting markers. Partial matches only classify rejected messages.

- New synthetic regression cases failed on baseline (19 passed, 2 failed). The focused Linux suite passed 76 tests after the change. All 22 connected Pay checks passed twice on separate disposable PostgreSQL databases, including final first delivery, replay and single credit through HTTP for each of the four presets. Pay center upgrade also passed. No provider or production testing.
- Edge with synthetic data and mocked API responses verified receipt/source binding, read-only hiding, rejection of wrong-mode results, textarea clearing and five diagnostic labels. The live development container was checked anonymously. No shared payment data was modified.
- Read-only NexusBridge reviews via run-cline used qwen3.8-max-thinking-agent for planning and QA and qwen3.8-max-agent for suggestions. Six calls returned run_result and exit 0, transport only. Bounded reviewers flagged numeric boundaries, replay, and source isolation, covered by local tests. Logs in ignored var/verify. No migration. Revert the change for rollback and keep existing notices and financial history.

### Explicit comparison mode

The operator got EXACT_CANDIDATE a second time. No evidence establishes that an ID was transmitted. The main test form now distinguishes simulation and comparison explicitly. In the authenticated Admin dry run, COMPARE requires a valid rejected notice UUID, SIMULATE excludes a notice ID, and unknown modes are rejected. Clients omitting mode retain the original behavior. The SMS Forwarder webhook remains a separate three-field contract.

The pre-change handler reached transaction processing on a synthetic COMPARE request without an ID. The updated validator returned 422 on all eight tested missing, malformed, conflicting or unknown combinations. Edge fixture tests verified both modes, required ID, clearing stale simulation success, authorized receipt pinning and rejection of an unexpected result. The connected pay-bale-collection scenario passed with both explicit modes and legacy callers. Independent review requested source and validation evidence after a description-only review. A follow-up used bounded code and the observed tests. No change to source ownership, amount matching, time windows or approval rules.

## Merchant overview and receipt exploration — 2026-12-13

`feat/pay-cloud-dashboard` from `66608d18` changes the merchant overview and shell styling. The wallet and daily receipts now share the first row. The visual point, native picker and daily table use the same receipt series. Mouse movement selects a day without mutating receipts. Setup guidance precedes shortcuts when receiving is disabled. Balance, settlement, fee and readiness calculations, routes, access and banking contracts are unchanged.

- PostgreSQL 17 with disposable databases, unprivileged application role and synthetic fixtures passed all 22 `npm run test:pay` checks, including access, settlements, bank replacement, receiving readiness and webhooks.
- Edge rendered the real shell and overview with stubbed navigation, account, preference controls and API data. Tested RTL at 320, 390, 768, 1120, 1280 and 1440 px, including long asset values and empty receipts. Both desktop themes passed chart boundary/middle selection, keyboard selection and opening the daily table. Mobile drawer opened and closed with Escape at 390 px. Seven scoped axe rules found no violations in the desktop main content. No authenticated end-to-end payment, live account or transfer was exercised.
- Bounded read-only NexusBridge review via run-cline used qwen3.8-max-thinking-agent for development and QA planning and final interaction review, qwen3.8-max-agent for illustration and QA suggestions. All five exited 0 with run_result, transport only. Review highlighted stale selection, edge mapping and table access. The picker binds the resolved date, and local browser checks covered edges and table access. See ignored var/design/{dplan,art,qplan,designqa,finalreview}.log for the limited input scope and results.
- See workstate for the full check baseline. Roll back by reverting the presentation commit. No migration or financial reconciliation is necessary.

## Compare a rejected Forwarder receipt — 2026-12-12

Branch `fix/forwarder-receipt-comparison` from release 1.7.43 (`41f564d8`). Reproduced a Mellat rejection on double-escaped newlines and a successful simulation on clean phone text. The reported simulation used the current time. No matching saved identity was found for that submission. The actual original wire representation is unknown.

The existing authorized Forwarder dry run accepts an optional rejected notice UUID. With an ID, it authenticates the source, then compares the normalized sample and bounded formatting variants to the saved Forwarder digest. It never simulates or writes a payment in that mode. Checks include bank, account, source and status. Only a full administrator can compare across a source version change. No new storage, logs, raw SMS, publicly accessible endpoints or migrations. A mismatch outside the known transformations cannot reconstruct a message. The normal dry run now explains an unmatched simulation. Fixed IRR/Jalali presets recognize additional line delimiters and preserve canonical replay checks. Unknown or joined numeric fields remain unsafe. No retroactive approvals.

Verification on synthetic data

- Before correction, `node --test scripts/pay-sms-template.cases.cjs` reproduced NO_UNIQUE_MATCH. The new PostgreSQL rejection comparison returned EXACT_CANDIDATE before implementation. After correction, 19 local template cases passed. The focused connected suite passed after fixing a synchronous validation assertion in the new test.
- Linux Node 22, isolated PostgreSQL 17 non-superuser. `npm run test:pay` passed 22 checks including the final HTTP scenarios for first delivery, rejection comparison, permissions, unpaid state and replay. `npm run test:pg -- pay-center-upgrade` passed separately. `node --test scripts/payments-sms.test.cjs scripts/payments-mellat.test.cjs scripts/pay-routing.test.cjs scripts/pay-bot.test.cjs` passed 86/86. Architecture, money schema and UI, security and TypeScript passed there. Windows tsc had stale Prisma types and picked up an ignored partial preview.
- Edge with fixture responses on the real components passed 390 and 1280 px field bounds, comparison response, cleared request body and scoped axe checks. React Doctor could not complete maintainability checks. Confirmed nine SMS files on the older local app overlay by hash and checked parser and comparison there. No signed-in end-to-end administration or live bank test.
- Separate local review covered source constraints, rejection-only queries, immutable exact rejected identities, numeric boundaries and duplicate credit. Rollback by reverting the affected files, preserving notices and settlement history. Review old rejections against bank evidence and replace disclosed source keys.
- 2026-12-13 PR review. The read-only Bridge qa_manager and qa_worker reviewed the synthetic algorithm and risk matrix. Both launcher runs returned exit 0 and completed run_result with qwen3.8-max-thinking-agent and qwen3.8-max-agent respectively (var/receipt43/review-{manager,worker}.log). Transport and design review only. The lead checked the actual source filters and read-only branch and reran 19/19 template cases. The local Windows rerun of the four suites above passed 84, with the two platform-specific TLS cases skipped. The isolated Linux evidence above still applies. Independent code review before release and verification of the original wire format remain outstanding.

## Combined storefront and Telegram verification — 2026-12-12

The new BuyBox quantity wrapper and icons preserve the same limit, disabled state, add-to-cart and direct checkout handlers. Account activity counts are read-only and use the authenticated user. Telegram inline navigation has no checkout callbacks. See [the Telegram handoff](TELEGRAM_MINIAPP.md) for private chat, SEO and browser evidence. The final combined source passed all 22 connected Pay checks and the separate historical pay-center-upgrade check in isolated PostgreSQL after the production build. No live payment or deployment.

## SMS Forwarder bank formatting — 2026-12-12

Branch `fix/bank-sms-patterns` starts at `5f4d7a9a`. The 19:40 Mellat rejection happened before matching. The supplied Mellat, Mehr Iran and Melli layouts all parsed on that baseline with ordinary line breaks. With literal escaped line breaks or direction marks beside the lines, all three returned `NO_UNIQUE_MATCH`. The original received body was unavailable. These reproductions document possible causes, not a reconstruction of that request. Only synthetic identifiers appear in tests.

The shared parser recognizes bounded, full-message variants for the saved IRR/Jalali presets without a custom debit template. Preserve exact custom rules, both Melli transfer spellings, leading account zeros, the credit indicators, balance boundaries, source authentication and unique account checks. A tentative Refah example needs verification against a bank sample before activation. A preset change in the editor clears processing and verification until the operator rechecks them. No configuration or database migration.

Review pass covered the raw identity lookup before parsing, equivalent Forwarder identities in diagnosis and intake, and the receiving account fingerprint. The existing matcher, permanent amount reservation, invoice window and settlement writes are unchanged. Replaying a previously rejected event must not reopen it. New fixed error labels distinguish literal placeholders, encoded text, absent labels and joined fields without capturing a body. For any further mismatch, compare the actual forwarded field with the phone text privately. Review prior rejections manually using bank evidence. Replace previously disclosed source credentials and update the phone configuration.

Executed locally on the changed tree

- `node --test scripts/payments-sms.test.cjs scripts/payments-mellat.test.cjs scripts/pay-routing.test.cjs scripts/pay-bot.test.cjs` passed 83/83 on isolated Linux Node 22, including both TLS tests skipped on Windows.
- PostgreSQL 17 with a non-superuser on an isolated network passed `npm run deploy:migrate`, `npm run test:pg -- pay-bale-collection`, all 22 checks in `npm run test:pay` and `npm run test:pg -- pay-center-upgrade` on a separate database. Synthetic HTTP requests cover all four presets, wrong accounts, additional text, exact candidate checks, replay, one wallet credit and existing race tests.
- TypeScript with the local generated client and `scripts/check-{architecture,money-schema,money-ui,security}.mjs` passed. React Doctor scoped to the two changed TSX files reported complexity and default-array warnings in SmsSources and incomplete maintainability coverage.
- Edge with the actual admin components and fixture API responses passed preset selection, amount preview, Refah warning, placeholder diagnostics and payload clearing. Scoped axe checks and select bounds passed at 390 and 1280 px. The local mobocom-app overlay used just these changes over its older known Git versions, verified by hashes and four parser checks. No live SMS, real funds, production changes or signed-in end-to-end administration test.

Rollback by reverting the source changes and disabling unverified sources. Preserve all notice and settlement rows.

## Merchant destination cards and account removal — 2026-12-12

The merchant detail view starts with terminals. Each terminal can inherit platform routing or select an eligible card. The same gateway allowlists and shared account pool apply to manual transfers. The payment keeps its original bank reference. An unavailable pinned card blocks that transfer method until the operator explicitly switches or clears it. Legacy automatic-only destinations without a card retain their existing separate manual route while active. Manager confirmation and the audit note are collected together.

For a card change, register and activate the new platform account, include it in the appropriate gateway, then select it under the merchant terminal. For a bulk change, preview replacement before removal. Correcting a protected identity creates a separate inactive account and archives the previous one. Existing SMS credentials stay with the original account.

Full-access DELETE with mode=remove marks the account inactive, archived and removed and disables SMS sources in the same transaction. The database guard prevents accidental reactivation. Receipt review, statement comparison, reports, references and wallet credits retain the original records. Removing a card can interrupt pending automatic collection. Check outstanding receipts manually. Archive remains reversible. The older API modes retain their contracts. Keep migration 20270607120000_bank_account_removal when rolling back code. Older clients may list removed accounts in the archive and ignore manual pins, so suspend affected gateways before reverting.

Evidence on fix/pay-merchant-cards based on 01351025
- Applied migrations on an empty disposable PostgreSQL database using a non-superuser. All 22 connected Pay checks passed. Re-ran account lifecycle, gateway access and Bale collection after adding the live pinned removal regression. Verified same payment row, retained approved and pending receipts, no duplicate wallet credit, no silent reassignment, inactive sources, forbidden deletion and concurrent repeated removal.
- TypeScript with a separately generated Prisma client, money schema and UI checks, release manifest and diff checks passed. Pay routing, bot and SMS unit runs had 74 passes and 2 skips. React Doctor ran on six files with warnings and no blocking errors.
- Existing mobocom-local app-current on localhost:3000 received a verified source overlay and incremental migration following a database backup. Local Edge used synthetic accounts and a merchant with real admin APIs. Registration, card correction, deletion from archive, replacement activation, SMS switch and embedded setup, archive, restore, removal, pin, reload, clear, merchant profile update and settings navigation passed. Widths 390 and 1440 had no document overflow on tested merchant screens. Scoped axe checks found no violations in gateway navigation and merchant detail. Development server memory restarts interrupted earlier runs. The final combined Edge run exited 0 and removed its fixtures.
- Separate local review covered routing parity, version checks, authorization and history retention. No external model sign-off, full historical upgrade rehearsal, live payment or production deployment. Require independent payment review before merge.

## Platform bank account controls — 2026-12-12

The platform gateways screen has one account workspace for bank identity, receiving status, shared gateway pool membership, SMS authorization, connection and testing. The original account URL still opens it. Staff who administer Pay without access to gateways retain their existing settings tools. The merchant uses the platform gateway catalog and its existing access rules. Existing fixed terminal destinations remain adjustable under a legacy disclosure.

The account-level switch uses `BankAccount.smsAutoVerify`. The additive migration defaults existing rows to true so existing source and gateway configurations retain their behavior. The normal quote and proof paths both check the switch. An otherwise valid deposit received while paused is recorded without match work and stays ineligible on replay. Receipt review remains available. The switch leaves source tokens and versions intact. Shared pool changes use the existing settings record and are audited. Both changes require the gateway and Pay management permissions.

The main remove action uses the existing drain operation. It deletes an unreferenced row and archives a referenced one, disabling new receiving and its SMS sources while keeping payments and receipts. Explicit archive, restore as inactive, and guarded permanent deletion remain available. No existing financial history is rewritten. To roll back source, retain the compatible additive column and review its stored account settings before re-enabling automatic intake through older code.

The complete 22-case connected Pay suite and historical Pay upgrade passed against isolated PostgreSQL as the application role. The new assertions cover authorization, repeat toggles, settings pool persistence, no credit while paused, no retroactive credit on replay, and archived dependencies. TypeScript, repository architecture/security/source checks, schema parity, migration inventory and scoped React Doctor passed. The existing localhost app received the 28-file overlay after parity checks and a private pg_dump archive was created and inspected with pg_restore --list before applying the one migration.

Edge on localhost verified account registration, persisted SMS toggling, the embedded source panel, archive, inactive restore, deletion and scoped navigation axe at 1440px and 390px. The synthetic administrator and account were removed. The reconciliation of the earlier live Mellat rejection is outside this settings change.

## Bank account correction and archive — 2026-12-12

The bank accounts screen preserves the existing edit and restore operations. Full-access staff can explicitly archive a destination or permanently delete one without receiving or historical references. Deletion checks the bank's receipts, payment and wallet records, SMS and collection records, terminals, replacement schedules, and current gateway and Pay settings. The legacy delete API retains its existing default or retire behavior. New commands use the same permission and Origin guards and record strict audit events without account numbers.

A protected identity correction checks the selected row revision under a lock. It archives the old destination, disables its SMS sources, and creates a new inactive destination in one transaction. Duplicate identity or concurrent edit conflicts leave the original intact. Existing receipts and payment references still point to the original row. Source setup and routing for the new entry use the existing receiving controls. The five-digit minimum migration updates the database trigger to match the server and preserves identity, archive, and open-payment guards. No existing records are backfilled.

The isolated PostgreSQL lifecycle, bank replacement, shared checkout and full Pay suites passed. Their fixtures included the preserved approved receipt, payment in progress, concurrent correction, duplicate registration rollback, permission denial, archive and deletion. The sole pending migration was applied to the existing local Docker PostgreSQL after checking the complete migration inventory and saving the previous trigger definition. Edge on that instance verified five-digit creation, correction to eighteen digits, archived original, inactive replacement, guarded deletion and scoped axe. There were no live service or account changes. To roll back the application, restore the previous files. Keep the compatible trigger widening if any five-digit accounts already exist.

## Mehr Iran SMS rejection investigation — 2026-12-12

The live bank monitor reported two stored `SMS_FORWARDER_NO_UNIQUE_MATCH` notices. The HTTP acknowledgment shows receipt, and both records stopped before amount and invoice matching. The reported text shape and source's saved credit template match the built-in Mehr Iran preset. The older parser required a two-digit hour. Commit `1c85c8f6` added unpadded hours and is already included in current source. The reported template and a synthetic copy of the message passed the current parser and the full Forwarder HTTP and exact-once settlement regression. The live renderer version at receipt and the exact forwarded bytes remain unverified. The local development database has no live SMS source or incident notices. No production settings or transactions were changed.

The connected regression reproduced a separate diagnostic bug. At the exact expiry timestamp, the dry run returned `EXACT_CANDIDATE` while the real matcher already held the payment for manual review. Both now share the same source and server receipt comparisons, with an exclusive upper boundary. The financial matcher still runs its authority checks and retains its locking and writes. The updated diagnostic remains read-only. No schema or public webhook response changes.

All requested Pay PostgreSQL checks passed on a freshly migrated database with a non-superuser owner. The 13 SMS template cases, TypeScript, architecture and security also passed. The application files were synchronized to the existing Docker development container after a base and hash check. External independent review was declined by the approval system because it would transmit payment rules outside the workspace. Rollback restores the three application files without changing notices, quotes or payments.

## Direct MoboCom and merchant bank checkout — 2026-12-11

The shared bank checkout derives its presentation from the canonical invoice relationship. The direct MoboCom flow emphasizes the final transfer in toman, shows its rial equivalent and opens the fee breakdown before consent. The merchant flow displays the verified merchant name, order invoice number and primary rial amount in its own layout. Destination details appear after consent and live eligibility. Settlement elsewhere closes the quote without attributing that payment to this quote. A transient status GET retries up to three times with increasing delays. Acceptance, renewal and receipt submission remain explicit actions.

The automatic matcher in `bale/collection-match.ts` uses an inclusive opening and exclusive expiry. Both the authenticated source time and server receipt time must be in the accepted window. This uses the existing locked invoice, unique immutable quote, account and source binding, receipt review and exact-once settlement. The connected regression reproduced automatic credit on a notice received exactly at expiry before the fix. After the fix it denied a server receipt at expiry, a source timestamp at expiry and a server receipt before customer acceptance. It also checked the merchant projection and a renewed quote whose older quote settled the invoice. Full `test:pay` and the focused collection suite passed on disposable non-superuser PostgreSQL. There is no migration or change to amount reservation semantics.

Local Chromium at 390 px and 1440 px with simulated checkout responses confirmed consent and account visibility, unit labels, transient GET recovery, closed quote, merchant identity and late receipt handling. Scoped axe passed after fixing footer contrast. TypeScript, source, architecture, security and focused Semgrep passed. React Doctor exited successfully with warnings and an incomplete maintainability pass. The local Docker app runs the synchronized source. Independent external review and live-bank commissioning remain pending. Rollback restores the backed-up application files and preserves existing quotes, receipts and financial history.

## Bank account registration and merchant terminal readiness — 2026-12-11

On `fix/pay-account-and-prompt-preview` from `b5e5eee5`, Billing replaces the fixed 13-digit admission rule with the SMS account matcher's existing 5–30 digit range and rejects all-zero identifiers. The write owner normalizes Persian/Arabic digits and common separators, preserves leading zeros, rejects malformed or unsafe numeric input, and validates using the persisted purpose during edits. Existing identity locks on dedicated bank accounts still apply. Account registration is distinct from readiness, which still checks the authorized destination and verified SMS source. The MELLI notice grammar and SMS attribution retain their bank-specific contracts.

The merchant terminal panel calls the existing authenticated gateway catalog lazily. The additive `availability` field identifies which receiving switch or policy blocks an empty list. Payment creation and the catalog still share the canonical gateway eligibility policy. Credentials, bank settings and write permissions are unchanged.

The new bank-account unit test failed before the permission-neutral domain fix. It now passes among 41 payment/SMS/routing unit cases. The connected gateway-access, bank replacement and routing suites passed. Full `test:pay` ran on a migrated disposable PostgreSQL database owned by a non-superuser. A separate empty database passed `test:pg -- pay-center-upgrade`. TypeScript, architecture and security checks passed. The installed local Semgrep config completed with 0 findings over four affected paths. React Doctor finished with warnings and an incomplete maintainability pass. No production service, callback or funds were exercised. Roll back application files and the additive contract together. Preserve account and financial history.

Local Chromium on the byte-matched existing `mobocom-app` submitted test account numbers of 6 and 16 digits through the real admin form and HTTP API. The merchant terminals panel fetched the genuine catalogue, displayed the test site's `INCOMING_DISABLED` state and passed its scoped axe check. The ready list and policy/terminal stops passed in the connected suite. PostgreSQL and browser fixtures were cleaned. Independent external review and live-bank evidence are pending.

Proposed next work in the existing owners: publish per-terminal bank/collector readiness based on authenticated liveness, deliver clear reasons and repair actions for disabled or degraded methods, then expose checkout attempts, webhook delivery and settlement exceptions together in the existing Operations surfaces. Retain the current verified callback, replay and transaction invariants when wiring these views.

## Hosted subscription pilot financial boundary — 2026-12-11

Repository checks the current pilot audience in the Serializable checkout before changing the Wallet. Scoped connected PostgreSQL and same-container browser verification passed with synthetic data. [Scope and executed evidence](../../specs/core-magazine-commercial/PILOT.md).

## Store marketing desk read verification — 2026-12-10

The marketing desks keep gift liabilities and points balances at the existing scope. The PostgreSQL fixture verified masked gift history and separate estimates for each cart currency before checking that card and loyalty state stayed the same. [Evidence](../../specs/commercial-growth/MARKETING_DESKS.md).

## Hosted subscription refund — 2026-12-11

Repository refunds one unused initial checkout to the original owner's Wallet with dual authority, exact debit/credit evidence, same-owner support history and an atomic revocation/Audit. [PostgreSQL and real-browser evidence](../../specs/core-magazine-commercial/REFUNDS.md).

## Shipping simulator read verification — 2026-12-10

On a disposable PostgreSQL database, the simulator returned a 7,000-toman subtotal and an exact 7,100-toman total for the collect option with its fee. The free option returned the subtotal. Stored tariff configuration and counts of orders, invoices, carts, reservations and shipments matched their prior values. [Evidence](../../specs/commercial-growth/SHIPPING_READINESS.md).

## Service delivery desk read verification — 2026-12-10

The two Services desks filter the existing owner projections. A synthetic PostgreSQL fixture confirmed the original price, paid-and-waiting and delivered order counts, and separate unpaid form count. Dashboard service-ordering and Store order-services suites also passed. [Evidence](../../specs/commercial-growth/SERVICE_DELIVERY.md).

The Store feed preview uses the existing item price calculation. The connected fixture verified the preview and provider projection agree on the price in toman. [Evidence](../../specs/commercial-growth/FEED_READINESS.md).

## Advertiser desk read verification — 2026-12-10

The advertiser desk keeps the legacy campaign and spent projections. The connected synthetic fixture compared both responses with a total above 2^53 minor units and verified the stored amounts and statuses after the reads. [Scope and local evidence](../../specs/commercial-growth/DISCOVERY_OPERATIONS.md).

## Paid-order pickup desk — 2026-12-10

The pickup desk filters and counts only orders in the actor's current Store
scope with a paid order and invoice. The list projection contains operational
metadata. The existing commands handle code issuance and collection.
The connected tests verified the exclusion of pickup secrets and
out-of-scope orders from the response. The new suite and Store counter checks
passed on disposable PostgreSQL. [Scope and verification](../../specs/commercial-growth/CUSTOMER_OPERATIONS.md).

## Stock ledger and form webhook reports — 2026-12-10

The existing stock ledger and form webhook history add read-side filters,
result counts and pages. Tests preserved product/variant scope, quantity,
payment event visibility and secret-free payload projections. The connected
stock and forms delivery regressions passed.
[Scope and evidence](../../specs/commercial-growth/CONTENT_OPERATIONS.md).

## Discount admin filters — 2026-12-10

The existing discount listing reports configured channel and nominal validity
using stored fields. The connected checkout and omnichannel checks passed
channel eligibility, shared coupon capacity, amount conversion and reservation
compatibility. Checkout and settlement actions stay with their existing owners.
[Scope and evidence](../../specs/commercial-growth/CAMPAIGN_WORKFLOWS.md).

## Store returns queue verification — 2026-12-10

The staff queue adds read-only filters, counts and pagination under
`orders.manage`. The connected suite verified that filtering preserved return
and order states. The existing PostgreSQL inspection suite passed refund,
exchange, custody and replay checks. [Evidence](../../specs/commercial-growth/SERVICE_QUALITY.md).

## Wallet-funded subscription PR 580 closeout — 2026-12-10

Local acceptance passed for the wallet-funded checkout. Independent Qwen QA found no demonstrated blocker in the reviewed source. Semgrep 1.180.0 exited 0 with zero findings and errors over the 11 byte-matched inputs. The existing browser and PostgreSQL evidence applies to the same executable source. Original Docker data and sales-off settings were verified again. The owner retains merge control. Live bank and public sale remain outside this acceptance. [Evidence](../../specs/core-magazine-commercial/funded-checkout-validation-2026-12-09.json).

## Wallet-funded subscription integration — 2026-12-09

Historical checkpoint. The December 10 closeout above supersedes the earlier Draft gates.

Bounded local Wallet-funded subscription integration executed successfully using actual application HTTP/PostgreSQL and a simulated bank; actual salesOFF. Independent final Qwen review is unavailable (upstream failures), so merge readiness remains BLOCKED and PR must remain DRAFT. No live-bank or release claim. Final SAST CLI exit is also unverified after bounded timeouts; JSON0 is not a passed exit. 61units,5 related PG suites plus license/checkout/history/full types, real top-up->purchase and failed/replayed callbacks passed. Preserve existing atomic settlement and money guards; final review blocks merge. [Acceptance](COMMERCIAL_MODULARITY.md#wallet-funded-subscription-integration--2026-12-09).

## Account license state reliability — 2026-12-09

Client-only license GET sequencing and checked release-site outcomes preserve Repository/Wallet ownership and all server/money contracts. Real negative stale-read regression failed as expected; fixed real HTTP/browser passed without POST replay, with actual Origin403/committed-response-loss and separately asserted activation/financial state.57units/HTTP,31 connected financial/receipt groups,3 license suites/full types passed. Actual salesOFF; full Pay/live funding remains separate. [Acceptance](COMMERCIAL_MODULARITY.md#account-license-state-reliability--2026-12-09).

## New customer subscription journey — 2026-12-09

Presentation-only subscription onboarding composes unchanged Repository and Wallet owners. No funding API, live top-up, charge, schema or provider change. Existing checkout17/receipt14 PG groups,57units/HTTP/full types and same-container real3-command regressions passed; no financial commands in the poor-account wallet navigation, original financial hashes retained. Actual salesOFF. Full Pay release/live funding remains separate. [Full acceptance and limits](COMMERCIAL_MODULARITY.md#new-customer-subscription-journey--2026-12-09).

## Customer subscription receipt history — 2026-12-09

Repository adds an own-account read endpoint and dashboard history over existing
immutable receipts. No Wallet/Pay/schema/payment state change. Current Identity
and module authority precede strict paging; staff sees only own rows, rejected
caller-owner fields cannot select foreign history. Exact stored IRT amount/period
is shown without mutable license/current-price inference or financial actions.
Generic unknown HTTP500/limiter errors are now private/redacted; Vary Cookie is
additive, existing typed payment errors/Origin/nonce behavior remain.
57 unit/HTTP checks,17 existing checkout financial groups,7 Admin receipt and7
new owner-history groups plus3 license suites/full types passed on owned nonroot
PostgreSQL/no.env. Removing the owner predicate in a private copy failed its
regression, then restored source passed. Real browser/HTTP tested monthly2/
yearly1/empty0, foreign query422/anonymous401, GET failure/retry/account-switch,
existing3 canonical commands, lost-response recovery and immutable financial hashes.
Eight themed/responsive views and controlled recovery passed; actual salesOFF,
original financial history retained, synthetic fixtures removed.
[Full acceptance/limits](COMMERCIAL_MODULARITY.md#customer-subscription-history--2026-12-09) ·
[Portable receipt](../../specs/core-magazine-commercial/customer-receipts-validation-2026-12-09.json).
Full Pay release suite/production build/live providers remain separate release gates.

## Repository receipt history and real financial HTTP E2E — 2026-12-09

This bounded continuation closes PR575's mocked-browser gap: the browser's real
monthly buy/manual renewal/yearly buy reached Next, canonical Wallet and an owned
PostgreSQL database, generating3 immutable receipts/2 keys/3 exact IRR debits.
After discarding a real committed renewal response, GET recovered the same nonce
while salesOFF without a second debit; original license key/source/paid basis stayed
unchanged. A fourth synthetic -10IRR orphan remained uncredited and diagnostically
visible only. Replays, insufficient funds, stale quote/cutoff, Origin/current account/
current role/module refusal, readonly history and revoked-license proof passed.
No business API responses were fabricated in this run. No Pay source/schema/gateway
changed. Actual customer data was never used as fixtures or sent to external models.

New `/admin/repository/purchases` only reads immutable Repository/Wallet evidence,
requires current repository.manage OR settings.manage and repository module authority,
and offers no repair/refund/reissue/replay action. Full types,48units,17 checkout PG
and7 new receipt groups plus3 license regressions passed. Private guard removal was
caught, then restored source passed. Same-container recovery/final financial hashes
and counts were verified, owned DB/role/cache/backup removed and sales remainedOFF.
[Portable executed evidence](../../specs/core-magazine-commercial/receipts-validation-2026-12-09.json) ·
[Contract, source and remaining gates](COMMERCIAL_MODULARITY.md#receipt-history-and-real-http-acceptance--2026-12-09).
Full Pay release suite, live provider, production build and public launch stay separate.

## Repository platform wallet checkout — 2026-12-09

Repository's paid Core + Magazine flow composes the unchanged canonical Wallet with
IRT quotes and exactIRR ledger proof, current Identity and strict same-transaction Audit.
Owner prices: monthly8,000,000/yearly80,000,000 toman. Sales defaultoff. New immutable
Repository completion receipts reference DONE/PURCHASE WalletTx; no new Pay gateway,
row type, external crediting, invoice or balance implementation. Nonce/ownership/quote
and exact-cutoff claims, concurrent requests, orphan refusal and complete Audit-fault
rollback passed against real non-superuser PostgreSQL with synthetic money and no.env.
Historical298→299 retained existing user/license/key/account/ledger bytes. UI browser
payment states use explicit transport fixtures; they are not live financial browser
execution. [Full scope, evidence and rollback](COMMERCIAL_MODULARITY.md).

No Pay source was changed. Full Pay release suite, live provider, production build and
production migration remain release gates; they were not run for this bounded local
Repository slice. Never remove receipts or financial rows to retry/roll back a charge.

## Pay landing layout acceptance fixes — 2026-12-08

This supersedes the Draft/unexecuted evidence note below. The proposed six-track grid placed four peer service cards into unequal widths and two rows at 1440px. Restoring four equal tracks and removing per-card spans preserves the existing desktop hierarchy and the two/one-column responsive rules. Preview semantic/dark-theme variables and the intended spacing refinements remain. No payment API, ledger, permissions or database logic changed.

Reproduce with `node scripts/pay-landing.browser.cjs` after `npm ci` and installing the configured Playwright Chromium, against the local running app on `http://localhost:3000` with Pay enabled. The anonymous script never submits login/payment forms. It checks 1440/390 in light/dark via the real theme button/cookie/reload, loaded SDS styles/fonts, four equal peer cards, no clipped controls/document overflow, visible keyboard focus, FAQ Enter toggling, no page errors and scoped WCAG A/AA axe. Timestamped screenshots and JSON are written under ignored `.mobocom/pay-landing-browser/`. `axe-core` 4.14.0 is pinned as a development-only dependency with its lock entry; it adds no production UI code.

Executed: all four viewport/theme cases passed with zero axe violations (and zero incomplete rules), zero overflow/page errors and working FAQ/focus. The maintained test failed on the old CSS specifically at the unequal/two-row desktop grid assertion, then the fixed stylesheet was restored. The initial negative run instead hit a hydration wait timeout; a repeat reached the expected grid assertion. Installed React Doctor scanned the affected `src/app/pay/page.tsx` and returned zero issues. Qwen supplied the CSS/test artifact; Sol reviewed it, independently executed checks and inspected screenshots. The separate Thinking review accepted supplied snapshots/evidence and ran no browser itself. These read-only UI checks do not certify live providers or financial settlement. Revert the presentation/test changes for rollback; no financial data/migrations are involved.

## Pay landing preview publication — 2026-12-08

Owner requested publishing the existing uncommitted CSS checkpoint. Branch `style/pay-landing-preview-2026-12-08` starts at main `4eed6b0c` and carries only the original PayLanding CSS delta plus this tracking. Original `dev` checkout remains modified and untouched. The CSS adds preview semantic variables/dark-theme mapping and adjusts spacing and feature-grid layout. No payment API, ledger, identity or database behavior changes.

This is a Draft checkpoint: browser evidence for this exact stylesheet at 1440/390 in light/dark, scoped accessibility and independent visual review remain unexecuted. Earlier port-3000 screenshots used the unmodified stylesheet and are not validation of this delta. Preserve existing SDS/MoboCom visuals; owner review and the Pay quality gate precede merge. Revert this CSS commit to roll back presentation. No release, live payment or deployment is authorized by this publication.

## Platform gateway owns SMS confirmation — 2026-12-06

A healthy card-transfer gateway could be missing from merchant checkout because
the picker, quote and matcher required older merchant and terminal approval flags.
The shared unique-amount switch also blocked SMS independently of the gateway.
The new readiness assertion reproduced the failure against the base revision
`180d35b8` with a verified bank SMS source and the old flags off.

The `/admin/gateways` checkbox now controls SMS confirmation for site invoices and
permitted merchants. The existing gateway access policy still sets the allowed
gateway order and amount limits for merchants and terminals. The shared checkbox
now controls optional unique amounts for manual merchant card transfers. The
amount range and timing settings are still used by automatic quotes. The merchant
and terminal approval buttons were removed. The old database fields and historical
audit entries remain for compatibility.

Bank matching still needs a verified source and the original exact amount, bank
account and quote. Removing a merchant's gateway assignment stops new bank
instructions and SMS settlement for that scope. Accepted payments can still
submit a receipt for review. Existing direct receipt checkouts keep their invoice
and payment mode when the gateway changes to automatic. SMS and receipt review
use the existing invoice settlement and wallet credit transaction.

The independent review checked current gateway and tenant admission, verified
source bindings, receipt review after revocation, replay and transaction claims.
All 22 suites in `npm run test:pay` passed against PostgreSQL 17 with 297
migrations in a disposable database owned by a non-superuser. The quote suite
verified one principal payment, one adjustment, one wallet credit and one
settlement audit entry when SMS follows manual approval, when staff approve
after SMS, and under concurrent retries. Gateway revocation and verified-source
boundaries were exercised in the same suite. `pay-center-upgrade` passed in a
separate database. Local TypeScript, source, architecture, money, migration,
security and billing checks passed. The broader Linux site suite reproduced eight
existing Magazine and Search test loader failures on `180d35b8`. The cached
Linux dependency image lacks CodeMirror packages for the separate TypeScript
step. TypeScript passed with the worktree's installed dependencies.

Chromium Playwright used the actual Next app and a separate migrated PostgreSQL
fixture. The Admin switched SMS confirmation on, off and back on with the
keyboard and saved the gateway each time. The merchant gateway list reflected
each saved setting. A merchant was denied both Admin writes, and the Admin
paused and restored a terminal using the simplified form. The gateway editor,
merchant administration, Pay settings and merchant terminals passed RTL,
horizontal overflow and axe checks at 390 and 1440 pixels in light and dark
themes. The gateway form uses the existing SDS styles and accessible contrast.
React Doctor reported zero errors and 15 warnings on the eight edited React
files and flagged its maintainability coverage as incomplete. The 14-file
Semgrep scan and redacted Gitleaks scan returned no findings.

The rollback is a code revert. Settings, invoices and wallet history are retained.
After a revert, older software reads the original shared, merchant and terminal
flags again. Deployment and live bank/SMS behavior require their own verification.

## Shared diagnostic boundary regression — 2026-12-06

The shared application logger's redaction is used by existing Billing and
Mellat callbacks. Four Mellat unit cases and the native callback suite passed
with all 297 migrations on an isolated PostgreSQL 17 database as a non-root
Linux user. The SOAP endpoint was substituted in the fixture. The suite
exercised invalid and cancelled returns, inquiry recovery, concurrent and
replayed settlement claims, retryable verification and refused settlement
with an unconfirmed reversal. The patch changes diagnostic output.
[Boundary and evidence](PLATFORM_INTEGRATION.md#contained-appearance-runtime-failures).

## Pay merchant appearance — 2026-12-05

`pay-merchant-lapis` is a bundled presentation assignment in Site Studio.
The merchant layout still requires the Pay module and an active merchant.
An account with settings permission but no merchant record sees the
existing refusal in the preview. The preview loads the active merchant's
overview with pointer and keyboard interaction disabled. The public checkout
retains the terminal's own branding.

- Chromium in both appearances at 390 and 1440 px covered the overview,
  terminals, mobile menu keyboard controls, settings, history and module
  toggling. The preview made zero Pay mutation requests. The browser
  observed the existing API denials for guest, settings-admin without
  merchant access, pending and suspended users. A separate active merchant's
  payment list excluded the fixture payment.
- Before and after PostgreSQL receipts matched the fixture payment's pending
  state, exact amount and fee, terminal branding, preview merchant record,
  wallet, settlement and webhook counts. Four ordinary terminal-page reads
  advanced the owner merchant's revision four times through the existing
  `botIntegrations` fence. The preview merchant's revision stayed equal.
- All 22 `--pay` PostgreSQL suites and the separate `pay-center-upgrade`
  passed under the non-superuser role. The upgraded historical settlements,
  quotes, reservations and balances matched byte for byte. Configuration
  history, owner settings history and Solution Packs v2 passed on another
  database. The Pay and Settings databases used all 294 migrations.

The current theme diff changes no settlement or checkout owner. The new
appearance can be removed with an ordinary unassignment in Site Studio. The
evidence uses synthetic data. Live provider and rollout checks remain open.
[Theme evidence and screenshots location](VISUAL_SITE_STUDIO.md#pay-merchant-dashboard-section-theme--2026-12-05)

## Store/Support notice boundary — 2026-12-04

Source `e96c12a7` changes the Store entrypoint used to queue two ticket notices.
The independent review found the original transaction and paid-source checks
intact. Scoped PostgreSQL verification covered authorization, stale claims,
paid invoices, Wallet and synthetic provider delivery. [Evidence](COMMERCIAL_MODULARITY.md#store-and-support-conversation-events--2026-12-04)

## Browser payment return limits — 2026-12-04

Follow-up to `1bb24d1f`. Mellat and the existing installment provider routes now admit up to 64 KiB before parsing. The shared parser retains the submitted content type and multipart boundary. Valid GET returns and normal browser redirects keep their current destinations. An empty installment POST can still supply its reference in the query. A rejected or interrupted upload does not reach the callback log, the inbox, invoice writes or provider calls.

`npm run test:pg -- billing-browser-callback-admission mellat-callback billing-callback-admission` passed on PostgreSQL 17 with 294 migrations and a non-superuser database role. The new suite failed before the change with a 303 for an over-limit body. It checks declared and streamed size, cancellation, interrupted reads, JSON and both form encodings, the failure/success redirects, actual installment settlement and replay through native PostgreSQL, and a Mellat GET. The maintained Mellat suite used real NextRequest bodies and ran successful bank inquiry/settlement with both URL encoding and multipart. It kept the other verification, claim and reversal cases. Provider responses are synthetic. The independent review found no blocker. TypeScript, source, architecture, the 71 scoped cases and the four-file Semgrep scan passed. No rendered interface was modified. Live bank/provider behavior and deployed gateway limits remain unverified.

Rollback is a revert of this slice with the existing infrastructure limits retained. The next admission work in the platform audit is Community/Forum uploads and newsletter input.

## Billing webhook body limits — 2026-12-04

Phase 1 continuation from `38b8205f`. FrenzyEx and Plisio use Billing's `callback-input.ts` with the platform streaming reader. A declared or measured body above 64 KiB returns 413 and an interrupted read returns 400, before provider credentials, logs, the inbox or financial records are accessed. This is the application's callback limit, chosen to match its existing JSON limit. FrenzyEx hashes and verifies the original bytes. Plisio decodes the bounded bytes with the original content type and still accepts JSON, URL-encoded and multipart input. Existing invoice binding, signature verification, claims and settlement remain the owners of those operations.

The original callback returned 400 to the over-limit admission assertion. The final `npm run test:pg -- billing-callback-admission frenzyex-reconciliation` fixture uses an empty PostgreSQL 17 database with all 294 migrations and a non-superuser role. It checks declared size, streamed size and cancellation, interrupted reads, exact-boundary FrenzyEx signatures, three Plisio encodings and paid settlement/replay through real invoice, payment and inbox rows for both rails. SMS, extension and referral effects are doubled and the final container had only the internal DB/Redis network. No provider or production data was involved. The independent review confirmed isolation after its original finding was addressed.

The 71 connected-unit/billing/Mellat cases, TypeScript, source and architecture checks passed. In a separate fresh database, all 22 suites from `npm run test:pg -- --pay` passed. The historical settlement upgrade passed in its own empty database. The Pay runner completed without a Redis client handle and used a separate database after the first run remained open in receiving readiness with Redis configured. Three local Semgrep rules on the three product source files and the cached Trivy scan of the production npm lockfile reported zero findings in scope. Browser presentation is unaffected by these two server callbacks. No schema or migration change. Roll back by reverting this slice and retaining any already-configured ingress limits. The browser return follow-up above covers Mellat and installment. Live provider replay and deployed-image checks remain outside this evidence.

## Store financial purchase options — 2026-12-04

An accepted alternative uses a supplemental invoice for a positive difference
or an exact partial Wallet refund for a negative difference. The parent
Order lock serializes selection, delivery and closure. An active supplemental
invoice must be resolved before closing the original paid order.

The full-price deposit invoice remains open after the linked wallet debit.
Billing accepts the exact remainder and releases the deposit once on void.
Express places the paid invoice and deadline in the same wallet transaction.
Its exact late-start credit reduces later refund capacity with club points
reversed once. Migration 294 preserves all three histories.

Independent source reviews covered settlement, refund and cancellation. The
direct staff-cancellation gap was corrected and the connected regression
passed. Nine fresh PostgreSQL suites and seven Edge views passed on the
existing local Docker image. See [local verification](../evidence/store-professional-financial-options-2026-12-04.json).

## Store ordinary-SMS coalescing compatibility — 2026-12-03

Store46 groups only explicitly verified ordinary primary-thread TICKET_REPLY SMS
on the existing Notifications/Operations/SMS owners. Inbox/email/push, urgent action/
secure/buyer reply/payment/Forms/generic Support preserve their original contract.
Same-job membership claims freeze against RUNNING; shared SMS reservation preserves
UNKNOWN/replay/opt-out/daily ceilings. No money/delivery or message-read inference.
Native real dispatcher with synthetic provider, fresh279 migrations/seven suites
including invoice-void-settle/checkout review and final group rerun,33 units/types/
gates,10 scoped browser views/post-DB proof/restored freeze mutant/11 hashes passed.
Independent source review caught all-channel suppression; fallback and executable
regression fixed it, final source review no blocker. Reviewer ran no tests.
No full Pay release/upgrade/live-provider/production action. Disable new grouping
with setting0 for rollback; retain group-aware send/metadata/reservations for history
and attempted/UNKNOWN groups. [Scope and limitations](STORE_PROFESSIONAL.md#thirteenth-slice--ordinary-conversation-sms-coalescing-46).

## Store internal-consultation compatibility — 2026-12-03

Store43 adds explicit limited invitations referencing canonical internal Support
messages. Current paid/manual/holder/latest-assignment-event/expiry grants never
authorize full order/ticket/paid inputs/files. Profile lock bounds invites; claims,
exact replay and strict audit protect writes. No buyer acknowledgment, financial,
assignment or work/delivery mutation. Native/private and fresh278 migrations/five
suites,33 units/types/gates,19 actual scoped browser views, post-browser exact
internal counts/original paid2500/no Wallet proof, detected/restored away-back
mutant,15 hashes and independent source-only review passed. Reviewer ran no tests.
No full Pay release/upgrade/provider/production or full erase/refund-race claim.
[Scope, evidence and rollback](STORE_PROFESSIONAL.md#twelfth-slice--scoped-internal-specialist-consultation-43).

## Store manager-review compatibility — 2026-12-03

Store40 records customer requests and manager-only review/canonical expert changes.
Observed request/assignee/work claims plus existing eligibility/profile lock preserve
capacity/skill/lease, HELD/frozen procedure/warranty, primary handoff and secure-value
cancellation; no money/input/physical/delivery change or customer acknowledgment.
Native/private/fresh277 migrations and5 suites,33 units/types/gates,25 scoped browser
views, one real handoff/resume with original paid2500/no Wallet DB proof, restored
stale-work mutant and independent source review passed. Reviewer ran no tests.
Valid31st-candidate projection bug fixed with canonical target validation before FK;
actual queue/roles/replay checked. No full Pay release/upgrade/provider/production action.
[Scope, evidence, limitations and rollback](STORE_PROFESSIONAL.md#eleventh-slice--escalationcustomer-requested-expert-change-40).

## Store followup-link compatibility — 2026-12-03

Store47 explicitly links ordinary same-buyer/order Support followups to canonical
Store conversation through Order/source claims, dual Store/Support held authority
and strict audit. Source history/images remain; shared replies/status/assignment
reject linked rows. No money/input/expert-work/physical/delivery mutation or buyer
acknowledgment. Native/private and fresh276 migrations/5 suites,33 units/types/gates,
12 actual scoped browser views, original image/paid2500/no Wallet DB proof, detected/
restored shared-guard mutant and independent source review passed. Reviewer ran no
tests. No full Pay release/upgrade/live-provider/production action.
[Scope, evidence, limitations and compatible rollback](STORE_PROFESSIONAL.md#tenth-slice--explicit-duplicate-follow-up-links-47).

## Store customer pause compatibility — 2026-12-03

Store39 adds bounded buyer proposals; current exact holder accepts via existing
holdExpertWork in the same claimed Order transaction. Pending does not pause,
accepted replay after resume does not hold again, and held work cannot complete.
No buyer acknowledgment or money/Invoice/input/physical mutation. Native/private
PG, fresh275 migrations/3 suites,33 units/types/gates, actual customer/staff/mixed
browser, post-browser original paid2500/no Wallet/unchanged physical delivery,
detected/restored holder mutant and independent source review passed. Reviewer
ran no tests. No full Pay release/upgrade/live-provider/production action.
[Scope, evidence, limitations and rollback](STORE_PROFESSIONAL.md#ninth-slice--buyer-pause-proposal-and-current-holder-decision-39).

## Store scheduled pricing compatibility — 2026-12-03

Continuation after owner-merged PR562 adds Catalog-owned fixed-price/variant
publication through canonical Product pricing locks/history and Operations jobs.
Creator identity/session/2FA/section permission is rechecked at execution; fresh
basis/target and schedule claims reject edits/revocation, due jobs are durable and
idempotent. Exact old paid Order/Invoice/line/variant facts and Wallet stayed
unchanged in native/browser checks. Native schedule/actual dispatcher, checkout
review/cart snapshot, queue authority/lease and message-receipt suites,274-migration
empty PostgreSQL,33+13 units/types/scoped gates,14 actual scoped browser states and
detected/restored pricing-basis mutant passed. Independent source review found no
blocking53/41 issue and ran no tests. Existing Inbox export now uses its canonical
absolute owner alias, preserving the unchanged legacy cart fixture. No live Pay/
provider/production/release action; full Pay release/upgrade stack not rerun.
[Exact scope, files, evidence, limitations and rollback](STORE_PROFESSIONAL.md#eighth-slice--future-productvariant-prices-and-publication-53).

## Store pre-start amendment compatibility — 2026-12-03

After owner-merged PR562/main babd17fc, accepted nonsecret amendments change only
effective inputs through ciphertext/version/erasure claims; original encrypted
inputs remain in history. Existing invoice/amount/currency and Wallet rows stayed
unchanged in native/browser checks. Pending proposals block actual start/completion
including legacy Catalog; UUID replay precedes fresh quota/start decisions. Explicit
erase shares Order locking; financial cleanup also removes history secrets. New
native and five delivery/expert/service suites, actual buyer/staff browser and DB
verification passed. Source-review gaps fixed; reviewer ran no tests. Production/
provider/full eraseAccount unrun. [Scope/evidence/rollback](STORE_PROFESSIONAL.md#owner-merge-and-fourth-slice-4).

## Store delivery correction compatibility — 2026-12-03

Professional slice3 appends encrypted version history to the existing paid line
receipt. Original amounts/invoice/order state and purchased expiry stay unchanged.
Current-holder, paid/refund/expiry, expert-stage and supplemental-charge guards are
retained; successful request replay wins before fresh stage/charge checks. Parent
version claims are counted. Existing refund/financial-erasure owners now clear
historical ciphertext too; private files require selected published membership.
Native correction and existing line/expert/service suites passed; sampled races
with actual refundReturn/financial cleanup ended inaccessible with one refund
credit. Real browser lost-response correction replay appended once with no Wallet
movement and retained the original paid invoice. Independent source review found
no blocking issue but ran no tests; full eraseAccount/provider/production unrun.
[Scope, receipt and rollback](STORE_PROFESSIONAL.md#third-slice--versioned-delivery-corrections-3).

## Store checkout review compatibility — 2026-12-03

Store #33 binds ready-first shipment groups and integer carrier fees to the
review and recomputes them in Checkout before creating the original invoice.
Fresh PostgreSQL verified discount and free-shipping thresholds, stale
review rejection, one wallet debit, replay and the paid invoice. The
independent reviewer confirmed the added parcel-handoff fence for buyer
and staff cancellation, including stale cancellation refund requests.
The existing returns window starts after the aggregate physical delivery.
Local browser verification used a synthetic wallet.
[Executed evidence](../evidence/store-professional-ready-first-2026-12-04.json).

The direct Billing invoice refund also checks actual parcel handoff under the
Order lock before claiming the invoice or creating a money row. Seven fresh
PostgreSQL suites including order closure passed. A separately reviewed
regression verified refusal with the invoice still paid and no payment or
wallet entry. Fully delivered and legacy orders retain the existing path.

Store professional slice1 extends canonical Checkout with an explicit read-only
preview path and optional expectedReview comparison before placement. Existing
commands and idempotent replay retain their semantics. Prices, promotions,
shipping, Wallet and gateway choice are computed by the same owners; no preview
order/invoice/reservation/debit is written. Native PostgreSQL proves real paid
placement and one debit on replay, rejects stale terms/price/destination/current
address, and detects deliberate removal of the review guard in an isolated copy.
Shipping/quotation/regression suites and actual browser checkout passed. Detailed
scope/evidence: [Store professional handoff](STORE_PROFESSIONAL.md).
Followup independent source review found preview guest-cart writes and retry UI
blocking, followed by key continuity/partial replay/guard retry issues. All were
fixed and bounded rereview found no blocking issue. Private Edge lost-response
tests with storage denied passed cart/direct: same key/body/order/invoice without
fresh review; PostgreSQL verified one order/invoice/Wallet debit each. Partial
order-ID envelopes navigate to the existing order. Native read-only guest/owned
preview and24 client/replay tests passed. Reviewer executed no independent tests;
quotation recovery browser and actual delayed-invoice race remain unrun. See the
second-slice Store receipt. The full requested backlog is still in progress.
No live provider, funds or production action ran.

## Preorder terms in checkout — 2026-12-03

A new preorder requires the existing final-review proof. Placement compares
preorder terms under the Catalog lock before creating the order or invoice.
Existing invoice and Wallet owners continue settlement. Local PostgreSQL and
browser evidence verified the accepted terms, stale-review rejection, one
synthetic Wallet purchase and immutable sold terms.
[Store execution receipt](../evidence/store-professional-preorder-2026-12-03.json).

## Product and device purchase reporting — 2026-12-03

The first accepted web Store order records the server-classified coarse device
when Store and Analytics are enabled. Replays return the original order.
The report counts canonical paid online invoices in their settlement day, once
per distinct purchased product. The device marker is pruned with Analytics.
The local PostgreSQL and actual browser checks verified the purchase, original
Wallet debit and reporting. The lead reviewed the delegated diff. The additional
reviewer failed to start. [Store execution receipt](../evidence/store-professional-funnel-file-integrity-2026-12-03.json).

## Store service sales pauses — 2026-12-03

Before new placement Checkout locks eligible product rows and reads current
pause settings. Exact replay of an already accepted order returns the original
result. PostgreSQL verified purchase of the other plan, one original Wallet
debit and an unchanged paid invoice through a later product-wide pause.
Roll out the upgraded consumers before enabling any rules.
[Store execution receipt](../evidence/store-professional-sale-pauses-2026-12-03.json).

## Store checkout with independent account lines — 2026-12-03

The Store cart now binds repeated manual-product rows to separate account keys.
Checkout revalidates the live cart before pricing and again under its lock
before placement. Purchased account labels and encrypted inputs remain on their
individual lines. Wallet/Invoice settlement uses its existing path. The native
account test and Wallet browser purchase proved one 5000 IRT order and one
debit for two lines with the original paid amount after partial delivery.
Five connected suites on fresh migration 280 and independent source review
passed. Release must coordinate Store writers with the new cart unique key.
See [Store verification](../evidence/store-professional-account-lines-2026-12-03.json).

## Store line delivery compatibility — 2026-12-03

Store purchase promises freeze on canonical OrderLine at Checkout/Counter; manual
receipts are additive delivery data, never a new payment or money row. Existing
invoice PAID and order/refund facts gate result access. Refund owner discards fully
refunded line ciphertext without altering financial history. Existing stage/charge
guards, Order locks, strict audit and canonical all-virtual transitions remain.
Checkout/Counter native regressions verify frozen terms/invoice amounts on replay
after catalog edits; line completion/refund/races/audit rollback and private access
were exercised with synthetic PostgreSQL fixtures. No merchant Pay matching, bank
receipt, provider fee or gateway behavior changed. [Evidence, independent review,
limits and recovery](STORE_EXPERT_DELIVERY.md#purchase-promises-independent-lines-and-virtual-library--2026-12-03).
No live money, provider, production migration or release proof is claimed.

## Store shipping quote compatibility — 2026-12-02

Shipping areas/packages extend current Checkout/Billing/Wallet, not merchant Pay
matching or bank receipt states. Accepted carrier/fee/revision is checked before
money and locked/requoted in placement; discounted physical-only eligibility,
collect extras, exact paid snapshots and replay retain canonical money owners.
Counter and paid-address amendments use the same quote; paid customer amounts
remain fixed after amendment. Native PG money/race/rollback/authorization and
existing invoice/return/SMS suites ran; actual synthetic-wallet browser settlement
matched one invoice/debit and immutable amounts. Independent review corrections,
source hashes, limits and cleanup are recorded in [Store shipping continuation](STORE_ORDER_OPERATIONS.md#delivery-areas-and-independent-packages--2026-12-02).
No real provider/money or production readiness is claimed.

## Store additional-scope compatibility — 2026-12-02

Owner-authorized Store expert operations create a canonical separate child
Order/Invoice on exact-buyer acceptance of immutable new scope/amount. Original paid
invoice/order amounts are preserved. Existing markInvoicePaid/Wallet/gateway/refund
owners remain authoritative; supplemental orders never enqueue original product
fulfilment or ordinary product-paid automation. No merchant Pay matching/state,
provider receipt or bank fee rule changes. Real PG separate settlement/decision races,
invoice void/settle, viewer access, return integrity, shared SMS and erasure checks
passed; source/runtime hashes and independent financial/security review are recorded
in [Store expert delivery continuation](STORE_EXPERT_DELIVERY.md). No live-money,
provider, production migration or release proof is claimed.


## Store expert delivery shared-service compatibility — 2026-12-02

Store expert conversations extend existing Inbox/SMS policy and canonical
Identity financial erasure. No Pay payment/matching/settlement amount or state
is changed. External-service short-lived input is not platform OTP. Shared
provider idempotency, opt-outs, verified phones and UNKNOWN protection remain.
Store native finance-preservation/audit/race checks, existing digital-code,
Support ownership, SMS delivery/workflow/policy and Pay-named account-erasure
checks passed; recording-IPPanel expert notifications passed without live sends.
Independent review findings were fixed. Exact checkout/migration264/evidence and
rollback: [Store expert delivery](STORE_EXPERT_DELIVERY.md). Live provider,
production release, merge and deployment are outside this local implementation.

## Shared outbound SMS compatibility — 2026-12-02

After merged PR556, existing SMS owner adds exact non-OTP provider-variable
mapping, safe rejection/skip diagnostics and guarded Admin synthetic tests.
No inbound bank SMS, matching, money state, OTP template or payment contract is
changed. Existing payment-related alert templates retain their legacy payload
until explicitly mapped; opt-outs/modules/limits/durable UNKNOWN are preserved.
Twenty payments/SMS units and ten scoped connected suites (including identity
OTP, SMS settings/delivery/workflows, Forms and CRM) passed. This is a shared
notification change, not a payment release/full Pay revalidation or live SMS
proof. Independent uncertain-response finding fixed and browser tested.
[Scope, evidence and commissioning](SMS_SETTINGS_RETENTION.md#non-otp-ippanel-control-and-diagnosis--2026-12-02).

## Automatic checkout, USDT source and actual receipt amounts — 2026-12-02

Owner requires exact unique-amount SMS automatic approval; lesser/greater
deposits with receipts are manually bank-verified into the same customer's bot
wallet, plus professional clear informational USDT and discoverable automatic
rate API setup. Continued on dev in .mobocom/pay-sms-fee-share from owner-merged
PR555/main f7fb579e. Implementation6218780c is pushed in
[PR #556](https://github.com/WebNetData/MoboComCMS/pull/556), dev -> main, ready
for owner review.
Existing mobocom-app:3000 + mobocom-postgres only. No live provider/bot/real money,
production migration, build, release or hosted workflow. Unrelated PayLanding CSS
preserved outside this slice. Local screenshots shown before PR.

Implemented with existing owners:

- Canonical FX remains the only API-key/provider/rate/scheduler owner. Pay Admin
  settings now reads sanitized GET fx-readiness: saved source/rate/time, manual/
  lock/held/stale/missing/disabled, interval, last attempted refresh and configured
  background runtime status. Existing Store admin guard decides canConfigure;
  Pay permission cannot proxy Store writes. No source URL/key/custom map exposed
  by readiness. Shared FX_ADMIN_PERMS/FX_LAST_RUN_KEY exports avoid duplicated
  permission/key registries. Link goes to /admin/store/currency, where API key,
  HTTPS custom JSON URL/map.USDT, input IRT versus IRR, source test, refresh,
  active currencies, interval and jump guard already exist. Readiness is not a
  live connectivity guarantee; no provider fetch on public polling or its reads.
- Shared checkout/usdt-equivalent displays approved persisted CurrencyRate next
  to the exact payable amount, including saved bank unique addition; main Pay
  checkout also shows its own exact total. Recomputed by existing polling. All
  display rates, including manual/locked, obey saved Pay max age; stale/missing
  values show no invented conversion. Derived cross/USD approximation is named.
  No BSC/network-payment suggestion in presentation. Existing acquisition locks,
  fees/invoices/unique total are not repriced. Unchanged FX refresh now updates
  provenance only with CAS of previously read rate/source/time/unlocked state,
  preserving a concurrent manual update.
- Shared receipt form adds actual paid Toman field for IRR bot collections.
  Server normalizes digits, validates whole Toman/int64 and persists untrusted
  reportedAmountMinor separately from canonical receipt.amountMinor. Automatic
  quote keeps original due/unique total, stores same report in receiptAmountRial.
  Nonbot/non-IRR/legacy principal admissions preserve existing exact behavior;
  no arbitrary collection settlement introduced. New reported differences stop
  automatic matching/settlement, bank reconcile and ordinary/generic invoice
  credit until explicit financial disposition. Even an exact SMS after a
  conflicting new receipt stays in review. Old unreported principal-receipt
  behavior remains compatible. Rejected reports do not block corrected receipts.
- Existing Admin receipt review defaults a reported difference to wallet-only,
  suggests (never verifies) its reported amount and keeps staff bank reference,
  actual amount, reason, fresh fee preview and explicit acknowledgement. Existing
  SERVICE_SURPLUS is still a separate conscious option, never defaulted. Bank
  review outcome links back to original order/wallet result. Reported field is
  immutable and scoped by SQL; generic invoice credit has both source and
  deferred SQL guards against bypassing discrepancy review.
- New SHORTFALL_WALLET covers principal <= actual < exact payable (missing fee/
  unique addition). V2 ALL_WALLET pending/unclaimed receiver accepts any positive
  gross up to credit bound, including equal/below principal, without service.
  V1 under-principal contract stays unchanged; SURPLUS still strictly requires
  gross>principal and saved paid/native claim. New mode reuses original-cancel/
  child-collection/immutable resolution and actual-gross fee owner. Retained
  accepted unique adjustment is disclosed; all invariants/strict proof updated.

Additive migration263,20270421120000_pay_reported_receipt_amount, registered
unreleased: nullable receipt report, immutable/scoped reported evidence, widened
report admission without relaxing canonical PAID money, discrepancy payment
proof and bounded shortfall mode. Old261/262 SQL untouched. Ship with compatible
app; no destructive rollback. Historical reports default null, never invented.

Executed evidence (sanitized reports ignored in parent
.mobocom/security-release-evidence/automation-*; browser PNG/JSON in
.mobocom/pay-wallet-evidence/automation-*):

- All22 connected Pay PostgreSQL suites on fresh263 migrations, UID1000/
  NOSUPERUSER, passed. Final focused pay-wallet-resolution/pay-bale-collection/
  pay-fx-automation rerun passed after review fixes and localized-principal case.
  Real multipart less/more upload on automatic+manual bot requests, immutable
  original/report, exact SMS cannot bypass differing receipt, wallet once,
  generic markInvoicePaid refusal, rejected report->correct exact approval,
  equal-principal fee-only wallet resolution, existing source/time/auto races.
-72/72 bot/routing/SMS units,0 skips. Exact equivalent Rial/Toman rounding,
  direct/cross/manual/locked/future/stale/rate-age inputs and report money bounds.
- New maintained pay-fx-automation uses synthetic intercepted fetch only:
  encrypted canonical custom API configuration, JSON path IRR->Toman, test without
  saving rates, scheduler interval/refresh, accepted versus held jump, locked/
  stale reporting, read authorization/secrets absent, transaction-amount
  equivalence, concurrent manual update preserves provenance. No real API call.
- Populated pre263 historical upgrade passed with prior paid invoice/journal/
  Wallet and immutable V1 resolution/integration/payload byte-equivalent, null
  historical reports and existing deferred proof accepted after upgrade.
- Receiver worker bot_wallet_receiver ran native --existing-app in same
  mobocom-app: Mirza/Ciro V1/V2 all pass, including V2 equal/below-principal
  ALL_WALLET status/replay/no-service and rejected SURPLUS at those values.
  Private UID1000 MariaDB socket/loopback PHP only; no new container/network.
  Temp processes/trees removed. Synthetic adapters do not certify proprietary
  bot or live provisioning. Actual bot installation/worker reload remains separate.
- Actual Edge: saved Pay FX readiness and canonical API configuration location,
  real rate update changes equivalent while unique gross stays exact; real
  bank-page less-paid receipt POST200; Admin defaults wallet mode/actual amount,
  preview/keyboard/confirm POST200, bank review links back to cancelled original
  and pending wallet. Guest private disposition absent.1440 light/dark +390 dark,
  scoped axe0/no overflow/page errors, screenshots visually inspected.
- TypeScript/source/arch/schema/manifest/money/money-UI/security/audit passed.
  React Doctor10 affected files:0 errors/14 warnings (size, existing effects/
  loading paths, native handled form and shared-label/fragment heuristics).
  No suppression; browser checks verify actual forms/labels/keyboard.
- Scoped redacted Gitleaks45 initial owned files0 findings. Four Opengrep sink
  rules on29 TS/JS files:2 existing informational upload.arrayBuffer sites already
  behind bounded multipart +6MiB checks;2 baseline parser gaps pay.ts and
  pay-bale-collection.ts (latter reproduced on base f7fb579e). Bounded SAST only,
  not whole-site security certification. Final redacted staged Gitleaks52 owned files0 findings.
- Graphify incremental refresh passed,3516 selected source files; static source
  relationships only. Independent wallet_resolution_review identified rejected
  report poisoning, fee-only gap, provenance race and localized principal edge;
  all corrected and final narrow source recheck found no remaining blocker.
  Reviewer ran no tests; executed native/browser evidence above is lead/worker.

Observed failures corrected: first full suite caught nonbot principal/SMS
compatibility regression; gate narrowed to newly reported evidence, no existing
assertion removed. Multipart fixture initially omitted valid payer capability,
then attempted to change immutable attribution; fixed fixture before invoice
binding. Cleanup initially hit source-notice FK; added owned notice/file cleanup.
Disposable DB rebuilt after SQL edits/failure; fresh22 passed. Generic SQL proof
has explicit immediate-constraint exercise plus canonical credit source guard.
First FX browser locator included select option text; use existing label/select
pattern. Initial UI helper ran during app copy after restart; waited for source.
No assertion weakened to accept a financial failure.

Cleanup: all owned test DBs/roles0/0 by native SQL; browser user/bank/merchant/
terminal0/0/0/0; exact synthetic credit checked then removed, original Pay/FX
settings and rate restored via owned fixture/CAS, credential state deleted.
Receiver temporary PHP/MariaDB resources removed and existing localhost remains.
No new live source enabled or real token requested. API must be entered privately
in the existing FX page; actual provider/network readiness still needs that setup.
Rollback disables new intake/profile/display if needed while retaining additive
report history, original financial state and all credited receiver guards.

## Overpayment service and wallet choices — 2026-12-02

Owner authorized recommendation2 after PR554: manual reviewed overpayment may
pay the original service and credit the surplus, or cancel service and allocate
all actual gross to the same external bot customer's wallet after fees. Source
implemented locally on dev in .mobocom/pay-sms-fee-share from owner-merged
PR554/main597a8798. Implementation3af4a263 is pushed in
[PR #555](https://github.com/WebNetData/MoboComCMS/pull/555), dev -> main, ready
for owner review. Not released/deployed. Existing
mobocom-app:3000 and mobocom-postgres used; no new development/test container.
Unrelated PayLanding.module.css is preserved and excluded.

Billing extends existing PayWalletResolution with immutable resolutionMode,
serviceAmountRial and collectionAdjustmentRial. UNDERPAID_WALLET retains V1.
OVERPAID_WALLET cancels/voids original, settles full gross child. SERVICE_SURPLUS
settles unchanged original total/fee/net through canonical markInvoicePaid and
posts only R-originalTotal to a child collection. Aggregate journal/merchant
Wallet credit/fees equal one actual gross, never original plus full gross.
Canonical original PAID/bot verification/webhook contract remains normal;
child never publishes purchase success. Receipt is claimed under its invoice
lock and both documents/Wallet/Audit/resolution/queued delivery commit together.
Old automatic quote moves to REVIEW/no active invoice and retains its tombstone.
No financial evidence is rewritten to simulate a different original payment.

Fee policy/spec: compute selected percentage/flat/cap F once on actual gross R,
customer contractual share C once. Retain the accepted automatic quote's platform
adjustment A; it never becomes customer surplus. For service principal P (0 in
all-wallet), D=(R-C-A-P)%10; customer wallet=R-C-A-P-D; aggregate merchant=R-F-A-D.
Total fee=F+A+D. Original amounts never change; child carries only incremental
fee/net. Reject nonpositive wallet/net or incompatible legacy incremental fees.
New policy is frozen; explicit current-policy acknowledgement remains required
for legacy requests. Preview lists service/actual gross/total fees/adjustment/
dust/customer wallet/merchant net. Same human Pay manage, own-review full-access,
Origin/body/rate guards, bank/reference fences and exact customer/order binding.

Versioned bot contracts: profiles MIRZA_WALLET_V2/CIRO_WALLET_V2 require strict
capability with surplus_after_paid. Credit/status V2 bind ALL_WALLET or SURPLUS,
event/order/user/Rial/amount and exact order_paid proof; no service-delivered
claim. V1 payload/replay remains intact, including old confirm request hash.
ALL_WALLET requires pending/unclaimed bot order and permanently blocks native
service. SURPLUS delivery waits until the original bot operation is SENT, then
the receiver additionally requires saved paid order + durable service attempt;
it increments only wallet and never invokes service/shortfall. Unknown outcomes
remain UNKNOWN/read-only recovery with bounded same-event not-found retry.
Child ordinary refunds remain refused until external reversal proof exists.

Receiver bundle upgrade is explicit --upgrade from the matching V1 profile;
retains source fingerprints/ledger and adds disposition with ALL_WALLET default,
new SQL guards before retiring old guards, staged disabled config and final
activation. Failed DDL remains disabled. Reload workers and review actual bot
entry points/callback completion before live enablement. A paid/native-attempt
record or CMS SENT can precede remote provisioning; after SURPLUS, native guard
blocks further entries. Commissioning must verify complete callback ordering and
operator recovery for unfinished service. Neither local proof nor wallet ACK
certifies actual proprietary MirzaPro/panel service delivery. Ciro still requires
active IRT and original IRT order; USDT conversion unsupported. No live bot call.

Executed evidence, reports in ignored parent .mobocom/security-release-evidence/
overpayment-* and screenshots/JSON in .mobocom/pay-wallet-evidence/:

- All21 Pay connected PostgreSQL suites passed on fresh262 migrations as
  UID1000/NOSUPERUSER. Final focused pay-wallet-resolution rerun passed after
  adding conflicting-disposition race, legacy explicit acceptance and raw SQL
  financial-mutation refusal. V1 assertions retained; V2 covers both choices,
  merchant/customer/split, saved quote adjustment, exact aggregate journals/
  Wallet, same-event duplicate, independent approval claims, late Audit rollback,
  strict bad proof/status, waiting child and wake after original bot SENT.
- node --test scripts/pay-bot.test.cjs scripts/pay-routing.test.cjs
  scripts/payments-sms.test.cjs:71/71 pass, no skips. Matrix checks cap/flat/shares/
  rounding/incompatible legacy allocation and strict V2 request/capability/ACK.
- Maintained pay-wallet-upgrade passed on empty NOSUPERUSER DB: genuine paid
  financial history and immutable V1 wallet resolution/integration/payload are
  populated before262, every existing column compared exactly after upgrade;
  mode/zero defaults and a post-upgrade deferred-proof worker write verified.
- node scripts/pay-bot-wallet-receiver.connected.cjs --existing-app: worker
  bot_wallet_receiver ran and recorded exit0 for MIRZA/CIRO V1/V2, populated
  upgrade, exact credit/replay/conflict/status/bounds, native race and currency/
  capacity/SQL refusals. Same mobocom-app with UID1000 PHP8.2.36 + MariaDB10.11.19
  private Unix socket (--skip-networking), loopback PHP, no new container/network.
  Temporary verification packages were installed in this development container;
  policy-rc.d blocked service autostart, no repository dependency/image changed.
  Synthetic fixture service bodies prove protocol/locking, not live provisioning.
- Actual Edge for BOTH choices: real automatic quote and receipt, fresh preview,
  edited input invalidation, disabled/unconfirmed control, keyboard acknowledgement,
  POST200, saved approved result, payer PAID versus CANCELLED and separate wallet
  state, guest private amounts absent.1440 light/dark +390 dark, scoped axe0,
  no page errors/overflow; screenshots visually inspected. Existing SDS tokens/
  layout retained; no remote Figma tool. Local result shown before PR.
- TypeScript and source/arch/schema/migration-manifest/money/money-UI/security/
  audit gates passed. React Doctor5 components0 errors/7 existing size/effect/
  label heuristic warnings; real labels/keyboard/axe independently checked.
- Scoped redacted Gitleaks35 initial and42 final staged owned files0 findings. Four local Opengrep sink
  rules on19 changed TS/JS files:1 existing informational bounded upload.arrayBuffer
  match in receipts.ts (readReceiptMultipart +6MiB precheck),1 known baseline
  parser gap domain/pay.ts. No new confirmed finding or broad SAST-clean claim.
- Independent wallet_resolution_review: no demonstrated financial/security source
  blocker; receiver execution gap subsequently closed above. Actual bot callback/
  unfinished-service recovery remains a commissioning constraint. Architect
  overpayment_design_review confirmed split accounting/quote adjustment need.

Initial new SQL IF/CASE syntax failed on the disposable migration DB; fixed with
parenthesized CASE, discarded/recreated owned DB, then fresh262/full suite passed.
First browser helper lacked NODE_PATH from /tmp; corrected before fixture creation.
No financial assertion was relaxed. No production migration, build, release or
hosted workflow. New migration262 is additive and must ship with compatible app;
old261 SQL untouched. Dev migration applied only after explicit local host/path
guard. Full Pay run finished before app restart for browser source synchronization.

Cleanup verified: all msec_* roles and mobocom_pay_test_security_* databases0/0;
browser users/banks/merchants/terminals0/0/0/0, exact synthetic one-or-two credits
checked then removed, original settings restored by CAS; local credential state
absent. Receiver worker checked temp trees/backups/PHP/MariaDB processes absent,
existing site still HTTP200. Financial guards disabled only for deleting the
owned synthetic fixture inside a cleanup transaction and immediately restored.

Rollback: disable V2 profile/intake; keep additive fields/defaults, all original
financial states and receiver ledger/service guards. Never delete or reset
credited history or downgrade to unguarded source. Follow explicit receiver
maintenance/recovery notes. No destructive down migration or external reversal.

## Underpaid bot purchase wallet disposition — clarification 2026-12-02

Implementation completed locally on dev in .mobocom/pay-sms-fee-share after
owner-merged PR553/main ec032faa and accepted spec2f1e1b14. Implementation ed0c0181 is pushed in
[PR #554](https://github.com/WebNetData/MoboComCMS/pull/554), dev -> main, ready
for owner review. This is not released or deployed. Unrelated PayLanding.module.css
remains excluded. User supplies Mirzabot and Ciro public sources; reviewed pinned
references and limitations are in examples/integrations/bot-wallet/README.md.

Billing's existing receipt review now offers full-order approval or a distinct
wallet-only underpayment disposition. Human Pay staff verify actual received
toman, bank reference, reason and a fresh server preview. Original purchase stays
CANCELLED/VOID, receipt evidence/unique amount history survives, ordinary service
verification/webhook is suppressed. A linked exact child invoice/journal posts
merchant PAY_CREDIT, and immutable PayWalletResolution records customer bot credit,
fees, actors and all bindings. Existing bot Operations delivers WALLET_ONLY with
strict exact acknowledgement/status and bounded same-event recovery. Verified
payer sees wallet status; guest sees no private amounts. No Telegram bot token
or bank secret was requested/read and no real-money operation was performed.

Fee decision: F=ceil(actualRial*bps/10000)+flat, capped when cap>0;
C=floor(F*customerShareBps/10000); D=(actualRial-C)%10 Rial. Customer credit is
actualRial-C-D; merchant credit actualRial-F-D; total fee F+D. Dust is separate
and visible. New requests freeze rules; legacy current policy requires explicit
acceptance. Example actual740000,2%,50%: customer732600/merchant725200 Rial.
Only IRR underpaid purchase/renewal is supported; excess/USDT stay in review.

Ownership/files: domain/pay-wallet-resolution and pay-bot-wallet; server/pay/
wallet-resolution/{prepare,commands}, canonical receipts/payments/refunds/payer/
checkout-view, bot integration/delivery/recovery and HTTP dispatcher. Existing
Admin receipts, dashboard bot connection/operation detail and Checkout compose
the new views using scoped SDS/MoboCom tokens. No remote Figma tool was available.
Additive migration261,20270419180000_pay_wallet_resolution, adds immutable
resolution/fee snapshot/profile/action fields and strict SQL linkage/fee/refund
proof; registered in unreleased manifest. Apply with the compatible app. Narrow
walletOnlyResolved cancellation exception requires complete deferred proof and
does not relax ordinary financial rows. New receiver lives under examples/
integrations/bot-wallet, not a second CMS gateway or wallet.

Executed evidence (existing mobocom-app:3000 + local mobocom-postgres; PostgreSQL
tests use disposable DBs, UID1000/NOSUPERUSER; reports under ignored parent
.mobocom/security-release-evidence/wallet-*):

- node scripts/run-pg-checks.cjs --pay: all21 suites pass on a fresh261-migration
  database. Covers gross fee/bearer/split/legacy previews, bank/reference/customer
  bindings, ordinary approval races, duplicate confirms, rollback, automatic quote
  hold/tombstone, strict remote proof/recovery, authorization and direct SQL fences.
- node --test scripts/pay-bot.test.cjs scripts/pay-routing.test.cjs
  scripts/payments-sms.test.cjs:68/68 pass, no skips.
- node scripts/run-pg-checks.cjs pay-wallet-upgrade: pass on empty isolated DB,
  seeds paid invoice/journal/approved receipt/withdrawable Wallet before261, then
  applies current migrations and compares every old field exactly. Default
  feePolicyJson empty/walletOnlyResolved false; no invented resolution. An earlier
  private old-client260→261 harness also passed; maintained test supersedes it.
- node scripts/pay-bot-wallet-receiver.connected.cjs: both profiles pass in
  isolated unprivileged PHP8.3 + MariaDB11.4 containers, no public ports. Exact
  credit/replay, changed replay refusal, readonly status, existing large wallet
  without service, parallel duplicates/native service race, currency refusal,
  capacity rollback and installer conflict/no-source-mutation pass. Tiny service
  fixture bodies establish protocol/locking, not full installed bot compatibility.
- TypeScript, source:check, arch:check, schema:check, money:check, security:check,
  release:migrations, money-ui:check and audit:check pass. React Doctor on5 affected
  components:0 errors/7 warnings (existing size/effect/label heuristics); no
  suppression. Real keyboard/getByLabel/axe separately verifies the new form.
- Actual Edge1440 light/dark and390 dark: auto quote→receipt→manual preview→
  confirmation200, original CANCELLED, saved read-only amounts, verified-payer
  pending wallet state, anonymous privacy, stale preview and keyboard acknowledgement;
  scoped axe0, no overflow/page errors. Saved synthetic capability fixture is
  distinct from live receiver proof; reserved example.invalid save correctly409.
- Graphify incremental refresh passed:3511 source files; static relationship
  evidence only. Independent reviewer wallet_resolution_review closed P1 refund
  bypass and P2 installer ordering after fixes, with no remaining scoped blocker;
  reviewer ran no tests. Final reviewer rechecked receipt-before-VOID ordering, maintained upgrade and
manifest: no blockers; reviewer ran no tests. Source/SAST/secrets final results
recorded below.

Root causes/regressions: existing invoice receipt-hold initially blocked VOID in
the new automatic path; executable failing PG case established it, then receipt
claim was moved before VOID, without disabling the guard. Final fresh21+browser
passed. Initial test client/fixture/cwd/opcache/readiness failures were corrected;
an interrupted test DB was discarded and recreated rather than weakening checks.
Final release manifest gate caught object-form unreleased entry; restored the
existing string-list format and reran successfully. First local DB hostname guard
expected mobocom-postgres but the app uses alias postgres; DNS/IP was checked
against the existing container before further work. Both resolve the same local
DB; no production DB was accessed. Docker Desktop was restarted, not replaced.

Rollout limits: install/review the separate bot bridge on the actual MirzaPro/Ciro
variant, reload PHP workers and run a synthetic no-service trial before enabling
its profile. Capability refuses unsupported/unguarded receivers. Public sources
do not prove proprietary custom_payment_verify support. Ciro only active IRT +
IRT original order; no USD/inactive-wallet conversion or Telegram notification.
No live bot/provider call, hosted workflow, build/release or production migration.
Ordinary child refund is intentionally refused pending external reversal proof.

Rollback: before use disable the wallet profile/intake and retain additive schema;
after any accepted resolution keep original cancellation and receiver ledger/
service guards. Never restore an unguarded bot source or delete credit history.
No destructive down migration is provided. Restore source/config only under a
reviewed recovery preserving all money facts. Browser fixtures/settings were
cleaned/restored; ephemeral receiver containers/network removed in finally.
Final SQL/DB-role/credential-file cleanup proof is recorded below.

Final evidence: maintained populated upgrade passed; scoped redacted Gitleaks
found0 secrets across55 owned files (including receiver/schema/docs). Opengrep
4 local sink rules on29 changed TS/JS files found1 pre-existing receipts.ts
arrayBuffer informational match: upload is already bounded by readReceiptMultipart
and6MiB size check before the File read. One parse gap in domain/pay.ts also
reproduces on unchanged main ec032faa; TypeScript independently passed. This is
bounded SAST coverage, not a whole-site or PHP security certification.

Cleanup verified by native SQL: owned test databases/roles0/0; browser user/bank/
merchant/terminal0/0/0/0; original settings restored by compare-and-swap; local
credential-state files absent. No receiver test container/network remains.

## Receiving readiness, staged diagnostics and actionable alerts — 2026-12-02

Delivery: implementation commit `ef8f2c57` pushed on dev in
[PR #553](https://github.com/WebNetData/MoboComCMS/pull/553), targeting main.
Open for owner merge; no release or deployment. This delivery record is a
documentation-only follow-up to the validated implementation.

Owner authorized all three proposed continuations. Continued on dev in
`.mobocom/pay-sms-fee-share` from merged PR552/main8bd45650. Development and
validation used the existing mobocom-app:3000 and mobocom-postgres. Docker Desktop
was stopped at continuation and was started; no replacement stack was created.
Scope/spec: [existing operations diagnostics](../../specs/pay-operations-diagnostics/SPEC.md).

Implemented in the existing Billing owners:

- **Receiving readiness:** Settings embeds a read-only center; the existing setup
  guide links to it. Human `mobocom-pay.manage` staff use the existing source
  operator guard and Admin merchant guard. Same-process GET `receiving-readiness`
  accepts optional positive-int32 gatewayId/bankAccountId and UUID terminalId.
  It reports saved configuration for the selected gateway/account/site-or-terminal
  scope, current blockers and existing settings links. Selector samples are bounded
  at100 gateways/terminals plus an explicitly selected row,200 accounts and20 source
  examples with truncation. It uses canonical collection context, catalogue,
  eligiblePayGateways, gateway policies and manual payCollectionBank. Shared source
  credentials/owner/account and display rules were extracted behind the existing
  collection-context address; financial selection and history remain unchanged.
  Manual flows ignore automatic terminal pins. Policy/gateway/account blocks leave
  dependent source-path assessment unrun, rather than mislabeling a valid source.
  Simple Forwarder sources are explicitly insufficient for locked-USDT time proof.
- **SMS test:** the existing POST sms-forwarder-test retains stage/code/amountRial/
  message and adds seven ordered facts: payload, source, amount, account, quote,
  time and authority. Passed, failed, unrun and unknown are distinct. A lost amount
  on account mismatch stays unknown; it is not guessed. Time explicitly uses the
  saved first receipt or hypothetical first arrival now. Exact/canonical saved
  hashes are checked; a Pay case link is returned only after an exact account-bound
  quote, not for ordinary site invoices or unlinked input. Test body/token are
  cleared from the form after use. This is a dry run of those checks, not admission,
  ingress rate-limit/device delivery proof or cross-source bankFingerprint dedupe.
  It never declares a new financial approval or writes a notice, job or ledger.
- **Action alerts:** the existing endpoint/polling/cards retain SMS_WAIT and both
  bot groups. Add rolling24h current-source-revision rejection patterns (at least3
  rejected/conflicting admissions and at least50%), parsed positive incoming SMS
  without an exact account/amount quote or resolved review, and unpaid Pay review
  older than30 minutes by the saved receipt/evidence/request timestamp. Counts are
  independent of eight displayed examples. Existing SMS_WAIT items are excluded
  from the new review group. Exact quotes are not labelled missing; equal amounts
  on another account remain unlinked. Source failures link account settings,
  unmatched evidence opens the exact notice via reconciliation?notice=, and known
  payments open their existing filtered case. No inferred payer/quote assignment,
  outbound notification service, automatic retry or financial command was added.

Executed evidence:

- All20 Pay PostgreSQL suites passed on a fresh260-migration database owned by a
  non-superuser. Added maintained pay-receiving-readiness and pay-action-alerts
  suites. A final collection rerun passed the added same-account-reserved-quote
  versus wrong-account/equal-amount alert regressions. A final readiness rerun
  passed manual pin parity, USDT simple/timed source and upstream-block reporting.
  All37 scoped routing/payment-SMS unit cases passed. Tests assert read-only
  notice/job/audit/Payment/Wallet counts, original-time replay, source ownership,
  permission/machine/module/scope denials, rejection ratio/revision/caps and review
  age/resolution. No assertion or DB guard was weakened.
- Container TypeScript, source, architecture and security invariants passed.
  Scoped whitespace passed. React Doctor on7 affected React files exited0 with
  no errors and3 nonblocking warnings (two component complexity, one existing
  numeric form parse); no suppression. Scoped Opengrep ran4 local rules on7 server
  files with0 findings; redacted Gitleaks over the owned diff/new source found0.
  These are bounded checks, not whole-site security certification. Existing local
  Graphify was refreshed; its source-policy impact candidates were checked against
  current source and the actual Pay suite, not treated as runtime proof.
- Actual Edge on localhost3000 exercised site/general blocking, merchant readiness,
  the seven diagnostic steps (bad JSON, unknown quote, wrong account, exact Pay
  case/simulated time), all three operational alert groups, exact notice and Pay
  case links, invalid scope422, guest401 and foreign-Origin403.1440 light/dark and
  390 dark screenshots inspected, scoped axe0 violations, keyboard disclosure and
  no overflow/page errors. A separate configuration-only USDT browser fixture
  proved simple Forwarder blocked and a saved timed source configured, in the same
  themes/widths with scoped axe. No payment or Wallet credit occurred; only four
  explicitly admitted synthetic source messages existed in the first fixture.
- Independent read-only review found the manual-terminal-pin parity issue; the
  correction and its regression passed. Final review confirmed source/display
  extraction, exact case linkage, stage consistency and read-only alert links,
  with no remaining blocker in that reviewed scope. Reviewer ran no tests.

Initial failures were in new fixture construction (machine-call assertion form,
permanent-review cleanup, numeric stored notice IDs and verified Pay invoice/
receipt admission), plus the browser harness expecting case data before the
existing explicit reveal button. Fixtures were corrected to use canonical starts
and real DB rules. The isolated first database with incomplete cleanup was removed
and rebuilt. Browser setup needed synthetic HTTPS collection URLs and both native
cookie names; incomplete owned fixtures were removed between attempts. These did
not change production guards. A CLI-only Opengrep metrics flag was unsupported;
the supported local-rule command then ran successfully.

All three owned test DBs/roles and every browser user/bank/source/gateway/merchant/
pending payment/invoice/quote/receipt/job/audit fixture were removed. Original local
Pay settings were restored with a value claim; synthetic cookie/token state was
removed from host/container. Final SQL counts are0. Ignored evidence/scripts:
parent `.mobocom/pay-operations-evidence` and `security-release-evidence/operations-*`.
UI guidance used the existing Premium Design, Unslop, SDS, React and accessibility
standards; no remote Figma frame, live provider, production browser or full
production build/release was claimed. No migration, financial-history rewrite,
hosted workflow, real funds or deployment. Readiness is a saved-settings snapshot
refreshed by its button; it is not a live connectivity guarantee. Source lists and
selector samples retain the stated caps. Rollback reverts read models/UI and the
equivalent source-rule extraction, retaining all financial/source history. The
unrelated PayLanding.module.css change remains excluded.

## Bank receiving setup clarity — 2026-12-01

Owner requested a clear relationship between bank accounts, gateways and automatic
approval. Continued on dev in `.mobocom/pay-sms-fee-share`, base72f749c7, in the
existing mobocom-app:3000 and mobocom-postgres. This slice extends PR552 alongside
the previously reviewed LTR correction; owner merges to main. It is not in the
published1.7.38 assets and has not been deployed.

The account registry, gateway page and Pay settings now share a scoped three-step
guide: receiving account → gateway/destination → SMS connection/test. It explains
merchant terminals separately. General/dedicated purpose, fixed gateway destination
versus shared pool, policy enablement, source operator confirmation and actual
receipt/financial outcome have distinct wording. The stale universal receipt
requirement was removed: eligible Rial transfers can settle from valid SMS without
a receipt; unmatched evidence keeps the existing manual review path. An automatic
gateway's saved settings/readiness replace irrelevant empty API-key fields. Site
readiness remains the existing server `usable` result, not a new client policy.

Sources show their bound bank and internal record identifier. A read-only summary
uses saved pool/policy and source facts; it does not claim delivery, bank settlement
or checkout eligibility. Unsaved pool edits do not change this summary. The account
link opens that account's sources and the single editable existing source when
unambiguous. New-source creation stays within the selected account scope. Existing
source ownership, CAS revision, one-time secret and save contracts remain intact.

Billing's existing authenticated GET sms-sources accepts optional `bankAccountId`
(positive decimal int32), with unchanged sourceOperator authorization before the
query. The response adds `truncated`; no-filter clients still receive at most100
recent items. Filtering happens before that cap, so a bank's older source remains
discoverable behind100 other-bank records. More than100 sources for one bank still
uses the explicit cap; absence or incompleteness is never inferred from a truncated
response. No raw SMS or secrets are added. No money/schema/migration change.

Executed evidence:

- `node scripts/run-pg-checks.cjs --pay`: all18 suites passed in the existing
  container against a fresh260-migration PostgreSQL database owned by a
  non-superuser. The new maintained Forwarder scenario creates101 other-bank
  sources, finds the old target with the filter, retains limited-editor canEdit
  restrictions, redacts the token and rejects invalid IDs. Two initial fixture
  failures (unidentifiable bank and synthetic-clock ordering) were corrected;
  assertions and database guards were retained. A focused rerun and final full
  Pay rerun passed.
- Container TypeScript, source syntax/import, architecture and security invariants
  passed. Scoped diff whitespace passed. React Doctor on7 affected React files
  exited0 with0 errors and13 nonblocking warnings in the existing large form/fetch/
  numeric handling; the new repeated membership lookup was corrected with a Set.
  A separate changed-scope attempt reported incomplete maintainability evidence;
  use the complete final files-scope receipt, not that attempt.
- Actual Edge localhost3000: bank link → scoped existing editor; source off/on
  saved and reread; saved-versus-draft pool state; fixed gateway destination and
  cancelled draft; general/dedicated explanations; HTTP filtered list200,
  invalid filter422 and guest401.1440 light/dark and390 dark scoped screenshots
  inspected; scoped axe returned0 violations and no document overflow/page errors.
  A final keyboard run exercised the native guide disclosure and account/source
  links, and captured the completed guide on desktop/mobile.
  Initial harness locators were corrected for existing implicit select labels,
  the dictionary's cancel label and the established guest401 contract. Product
  guards were not changed to fit tests. No payment or notice was created.
- Independent read-only source review found and resolved manual-mode wording,
  module-off Pay links, bounded-list absence inference and filtered new-source
  scope. Final review reported no remaining blocker. Reviewer ran no tests.

Visual guidance: Premium Design, Unslop, frontend-design, baseline-ui,
fixing-accessibility and selected React derived-state rules, using checked-in
MoboCom/SDS tokens. No remote Figma frame or production browser was available or
claimed. Module-off link conditions were source-reviewed; a live module-disable
browser toggle was not run. No production build or release of this slice ran.
Raw local evidence is in the parent's `.mobocom/pay-setup-evidence` (browser
script/screenshots) and `.mobocom/security-release-evidence/setup-*` receipts.
All owned browser users, sources, banks, gateway and audit fixtures were removed;
cleanup asserted no notices or payments. Synthetic session/token state was
removed from the container and host. The isolated test database/role were removed.
Rollback is an application revert; financial history and source bindings are
preserved. The unrelated PayLanding.module.css is excluded.

## SMS Forwarder LTR presentation compatibility — 2026-12-01

Code/evidence186b666c is in [PR552](https://github.com/WebNetData/MoboComCMS/pull/552), dev → main, awaiting owner merge.

Continue on dev in `.mobocom/pay-sms-fee-share` after published1.7.38/main
`784bb22c`. The owner reported32/32 recent rejects and the bounded diagnostic
`U+202A`/`U+202C`. The current blanket bidi-control ban reproduces
`SMS_FORWARDER_INVALID_MESSAGE` before amount/account matching. This identifies
the cause of this reported rejection, not the raw contents of the older incident.

Billing's existing template parser now accepts balanced, nonempty, flat LRE/PDF
presentation pairs around whole messages, lines or values. Nested/unpaired
controls, numeric/group-separator joining, RLE/overrides/isolates and the existing
ASCII/C1 controls remain rejected. Full-template matching, exact grouping,
direction, account/source authorization and one/two-digit clock checks remain.
Configuration and client/server previews use the same bounded formatter.

The legacy `normalizedSmsText`/`forwardedSmsIdentity` is unchanged. Intake checks
the exact historical wire identity first. A separate canonical lookup can then
find formatting-equivalent Forwarder records, checking the expected payload
hash before using their original timestamps. Only NEW parse-approved Forwarder
records persist canonical event IDs/hash; new rejected messages retain exact
identities. EXTENDED wire semantics are unchanged. General-account bank
fingerprints remove only safe presentation wrappers and stay byte-identical
for previously accepted plain messages. Dedicated Forwarder copies converge
through canonical event IDs. The read-only diagnostic uses the same canonical
lookup so it cannot invent a fresh payment window for a styled retry.

An old rejected exact-wire retry retains its rejection, first reception and
unparsed amount; this patch does not automatically reparse or credit it.
Historically rejected raw SMS was not saved, so differently styled copies cannot
be linked back to that old rejected row. Do not treat this as a historical
reconciliation/recovery feature; outstanding rejected invoices need authorized
review. SMS remains an authenticated forwarding signal, not independent bank
settlement evidence.

Executed evidence:

- New parser regressions failed2 before the correction, then37 scoped unit
  cases passed. The template cases are now included by the maintained routing
  test entry point, so normal site checks exercise them.
- All18 connected Pay suites passed on a new non-superuser PostgreSQL fixture
  after260 migrations. A final focused collection run also passed the added
  first-arrival styled/plain race. Actual HTTP→ledger assertions cover both
  hour widths, account mismatch, dangerous controls, exact-once credit,
  formatting replay, config-change retry, original-window dry run and an
  old-shaped rejected exact retry. No assertions were relaxed.
- Full TypeScript, source, architecture and security invariants passed.
  Scoped Opengrep:4 changed source files,0 findings/errors. Redacted Gitleaks
  on the SMS owner found0 secrets. These are bounded checks, not whole-site
  security certification. A transient TypeScript narrowing error was corrected
  before the passing final run; no type suppression.
- Actual Edge on localhost3000 exercised the unchanged Admin settings page
  with an owned synthetic admin/source: desktop/mobile client sample reports
  CREDIT123450; raw-body server dry run reads123450 and returnsNO_EXACT_QUOTE;
  RLO still fails. Three scoped screenshots inspected. No notice, invoice or
  payment was created. Initial browser-harness session claims/implicit-label
  locators were corrected; no product assertion was weakened.
- Independent read-only review found no new financial-integrity blocker in
  the formatter/intake or shared diagnostic lookup; reviewer ran no tests.
  All database/browser fixtures, synthetic session/token files and owned test
  roles were removed. Ignored receipts/screenshots are in the parent's
  `.mobocom/security-release-evidence`.

No schema, migration, money-history rewrite, new UI styling, provider send,
production data access or deployment. This fix is AFTER1.7.38 and is not in its
immutable published assets. A production build/release of this correction has
not run. Rollback reverts parser/intake/diagnostic changes, retains all money
and notice history, and again rejects formatted messages. The unrelated
PayLanding.module.css change remains excluded.

## Shared dependency security review — 2026-12-01

On dev after merged PR549/main `71bee0ed`, security dependency updates retain
NextAuth4.24.15 and all existing payment contracts/states/migrations. All18
connected Pay suites passed again on a fresh260-migration PostgreSQL database
owned by a non-superuser; fixture database/role removed and SQL absence verified.
No new Pay UI/schema change or real provider action. Shared dependencies are
patched, but callback request-body bounds and deployed-image evidence remain
open; this is not payment release approval. Independent-agent service failed;
lead performed a separate diff/source review. [Full security scope and evidence](../audits/2026-12-01-security-release.md).

## Daily bank reconciliation and action alerts — 2026-11-29

Continue in `.mobocom/pay-followup-impact` on `feat/pay-followup-impact`.
Pay Admin financial reports support selecting a single Tehran day and a
shortcut for yesterday. The daily comparison tracks booked card transfers,
matched bank evidence and matched SMS evidence separately. It surfaces
unmatched deposits, exact target-bound bank attestations still pending
formal reconciliation, missing evidence, amount discrepancies and timing
differences. The totals use exact rial arithmetic. The bank book total
covers Pay's recorded incoming bank events and does not include SMS as an
independent bank ledger. Daily reports do not create any payment or event.

Financial-period review stores a snapshot with comparison totals, up to 15
examples per issue category and a deterministic fingerprint for the full
comparison. Closing rechecks the current source snapshot. A late event after
review requires a new review. Existing snapshots and multi-day reports remain
readable. There is no new migration for this change.

The Pay Admin overview refreshes action alerts once per minute while visible
and on request. It links delayed SMS-dependent receipts and failed/unknown
bot delivery to the relevant payment. The bot queue link preselects the
existing attention filter. Billing does not send external notifications.

All 16 connected Pay checks passed on disposable PostgreSQL. Cases cover the
Tehran day boundary, missing amounts, an exact late attestation, a wrong
amount, immutable snapshots and review invalidation, scoped access and alert
resolution. An independent source review flagged the late exact attestation,
which now has its own class and regression. TypeScript, source, architecture,
security invariants and scoped Gitleaks/OpenGrep checks passed. React Doctor
reported 53 warnings, mostly existing responsive table role diagnostics,
and zero blocking errors. Local Edge exercised report and alert cards, the
payment link and closing, with scoped axe at 1440 px light/dark and 390 px
dark. Synthetic evidence is under `var/daily-ops/`.

## Remove and register bank destinations again — 2026-11-29

Continue in `.mobocom/pay-followup-impact` on `feat/pay-followup-impact`.
A full-access admin can remove even a destination with open work from new
receiving. A destination with dependencies is archived and its SMS source
versions are invalidated. A destination with no references is physically
deleted. Historical receipts and payments stay linked to their original
destination. An already-started Pay manual checkout can accept a receipt
after removal while hiding the account and old transfer instructions.
Existing DELETE clients retain the guarded behavior. New identity registration
does not inherit terminal, Pay pool or SMS settings from the archived entry.
Reassign the replacement in those settings where applicable.

Migration `20270418210000_bank_account_reregistration` excludes archived
accounts from the operational dedicated-alias check. It preserves the
change-purpose trigger, historical rows and all database relationships.
Apply it before the new app. Receipt approval, bank-event replay checking
and statement preview look across related registrations, including chains.
Masks and bank names stay in the operator UI. Known distinct banks keep
independent account-number histories. When bank names cannot be resolved,
historical account-number matches are treated conservatively for duplicate
references. During rollback keep the new duplicate fence until any replacement
records and open payments have been reviewed.

The 16 connected Pay checks and separate historical PostgreSQL upgrade
passed under a disposable non-superuser role. The independent source review
found alias-chain and account-number scoping gaps; both are covered in the
lifecycle regression. TypeScript, source, architecture, security invariants
and the migration manifest passed. Gitleaks and the scoped OpenGrep raw-SQL
rule reported zero findings. React Doctor reported zero errors and five
warnings in the two touched screens. Local Edge verified archive, protection
of a pending receipt, re-registration, physical deletion and the retired
customer checkout at 1440 px light/dark and 390 px dark. Scoped axe covered
the account archive. Synthetic evidence is in `var/bank-retirement/`.

## Pay Admin follow-up and settings impact — 2026-11-29

Continue in `.mobocom/pay-followup-impact` on `feat/pay-followup-impact`.
The payment finder opens the billing-owned case and derives pending reasons,
receipt decisions and linked bank/SMS evidence from the existing records.
The full verified phone finder uses the existing Payment Admin gate plus full
staff access, same-origin POST, a strict rate limit and a strict audit without
the search number. Match by normalized exact phone after a bounded suffix
lookup. Apply date or merchant filters if that suffix has over 500 candidates.

Bank-purpose, terminal destination and SMS edits show read-only impact before
saving. Affected Pay rows link back to the finder. Bank preview shows direct
terminal assignments and pool membership, with Pay identities visible only
to Pay managers. Terminal destination changes apply on new payments. SMS
impact uses the exact frozen source revision. Existing saves independently
validate before writing. The earlier bank-purpose migration in this branch
is required for changing the existing purpose.

PostgreSQL verified on a fresh disposable database with a non-superuser role.
Connected account lifecycle and collection/operations tests passed, including
paid with a pending receipt, SMS linkage, permission boundaries, exact mobile
lookup and an open receipt blocking purpose change. TypeScript, source and
architecture checks and the migration manifest passed. React Doctor scoped
to the nine affected React files reported seven warnings and zero errors.
Local Edge exercised all four panels and invoice/order links at 1440 px
light/dark and 390 px dark, with scoped axe and no page overflow. Evidence
is in `var/followup/`. Bank inputs and SMS payloads were
synthetic. This development slice is local.

## Change bank account purpose in place — 2026-11-29

Continue on `fix/pay-bank-account-purpose` in `.mobocom/pay-bank-account-purpose`
from release main `19dd8475`. Admin can edit the existing bank account between
general/manual and dedicated Pay use. The account ID and its references stay
in place. The settings write records a strict audit event on purpose change.
Dedicated use still requires explicit confirmation and a valid account number.
Existing dedicated bank identifiers and the database's alias guard are retained.

Migration `20270418200000_bank_account_purpose` replaces the guard in place.
It blocks changes while an unpaid receipt, live pinned Pay payment or open
bank collection uses the account. Archived accounts must be restored before
editing. Deploy the migration before the new app. Application rollback restores
the previous edit restriction with bank records and histories preserved.

Verified on upgraded disposable PostgreSQL with a non-superuser account:
`pay-account-lifecycle`, `pay-bale-collection`, `mobocom-pay`. Local Edge
saved both directions on a single account at 1440 px light/dark and 390 px dark,
with scoped axe and no form overflow. TypeScript and architecture checks
passed. React Doctor reported four warnings and zero blocking errors.
Local screenshots: `var/bank-purpose/`.

## Compact workspace menus and complete receipt queue — 2026-11-29

Continue in `.mobocom/pay-cloud-compact` on `feat/pay-cloud-compact` from
released main `19dd8475`. Pay and Cloud share compact desktop typography
and 34 px menu rows without changing the global Admin sidebar. Mobile
drawers retain touch targets of at least 44 px and Escape focus return.
Short viewports retain native navigation scrolling. Icon motion respects
the reduced-motion preference.

Pay's receipt queue now fetches a page filtered by status, starts with the
oldest pending receipts and shows counts across the full queue. The
historical list has 25 rows per page. The existing statement match lookup
continues to request its exact receipt IDs and the review logic is unchanged.
The connected suite verifies a pending receipt behind 101 newer records,
page boundaries, scoped access and statement lookup compatibility.

Edge checked both dashboards with every group open at 1440 x 768 light/dark
and 1920 x 920 dark. No navigation overflow occurred. The 390 px drawer
preserved touch targets and Escape focus. The receipts desk filtered and
paginated real fixture data on desktop and mobile. Scoped axe passed.
Screenshots: `var/pay-cloud-compact/`.

Linux repository release checks passed (1171 site, 53 integration, 4 backup,
14 billing tests) and the native Pay PostgreSQL suite passed 17 checks.
TypeScript, architecture and redacted Gitleaks passed. React Doctor reported
one complexity warning on the receipt desk and zero blocking errors.
The default Linux PostgreSQL run passed all 257 registered checks against a
fresh migrated database under an unprivileged role. The production build and
runtime trace check passed. The subsequent mobile statement header polish and
validation-expression formatting passed source checks and the real browser flow.
A Windows diagnostic run had host-specific failures. Linux is the release
environment, and those named suites passed there. Live provider credentials
and production traffic were outside this test environment.
Rollback is an application revert. The slice adds no database migration.

## Workspace scrolling and Admin overview — 2026-11-28

- Continue in `.mobocom/pay-cloud-workspace-polish` on
  `feat/pay-cloud-workspace-polish`, based on main `450b2a43`.
- The merchant page and navigation use the same native scrollbar treatment
  as Cloud. Menu scrolling remains independent of the account footer.
- Admin orders actions with open items before empty queues. Its overview groups
  the existing destinations by payment and reconciliation, merchant
  connections, and monitoring, reporting and configuration. Configuration
  rows link directly to the corresponding settings. The global Admin menu
  retains its existing owner. The Pay tabs wrap within the content width
  without horizontal scrolling.
- Verified locally against fresh PostgreSQL with an unprivileged fixture role:
  `cloud-workspace` and `pay-merchant-account` passed. TypeScript and
  `git diff --check` passed. React Doctor on the six changed React files
  returned zero errors and two existing warnings, reproduced on the base
  Admin component (complexity and duplicate JSX).
- Edge evidence is in `var/pay-cloud-scroll/`. Admin was checked at 320,
  390, 1440 and 1920 px in light and dark themes, including all local tabs,
  the priority queue with a pending merchant, settings deep link, payments
  destination and scoped axe. Both dashboards passed at 320, 390, 768,
  1024, 1440 and 1920 px, including a measured 8px viewport scrollbar
  on short desktop screens, independent menu scrolling, account email
  visibility, drawer Escape and scoped axe.
- Rollback is a revert of the UI slice. There is no migration or payment contract change.

## Merchant dashboard redesign — 2026-11-28

- Worktree `.mobocom/pay-private-api-access`, branch
  `feat/pay-merchant-dashboard-redesign`, based on `origin/main` at
  `16cfa69a`.
- The merchant shell uses the canonical MoboCom profile portrait in the top
  bar, desktop sidebar and mobile drawer. The sidebar adds a direct link to
  the payment form. The native drawer returns focus when dismissed.
- Merchant headers, form and panel surfaces cover the overview, payments,
  settlements, terminals, bot operations, reports, API guide and webhooks.
  Merchant support keeps the shared TicketCenter and uses the merchant theme.
  Public checkout and Admin keep their existing surfaces.
- Local Edge with a migrated PostgreSQL fixture opened all nine pages at
  1440 px in both themes, 390 px dark and 320 px light. Verified active desktop
  navigation, payment shortcut, profile image, mobile Escape and focus return,
  and no horizontal document overflow. Scoped axe returned zero violations on
  all nine desktop content regions and the mobile drawer.
- TypeScript, architecture and source checks, React Doctor and the connected
  `pay-shared-checkout`, `pay-private-api-access` and `pay-settlement-center`
  checks passed. Browser verification used synthetic records and triggered no
  real transfers. Local screenshots are under `playwright-report/pay-merchant-*`.
- Rollback is a revert of the dashboard commit. The slice has no migration or
  payment/API contract change.

## Statement preview and operations follow-up — 2026-11-28

Continue `.mobocom/pay-private-api-access` on
`feat/pay-statement-receipt-preview` from `9f6a2d47`.
The Admin receipts screen compares an operator-selected destination account's
CSV of deposits with pending IRR receipts. Use the sample header
`reference,amount_irr,occurred_at` and an ISO timestamp with a timezone.
The preview treats repetitions as one row, refuses conflicting entries and
withholds proposals for ambiguous or already used references. Suggestions
respect account, amount, timestamp window and known receipt reference.
The CSV is used only during comparison. Settlement remains the canonical
authorized receipt action with its original financial and audit claims.

Operations shows pending receipt age starting at 30 minutes. The Admin payment
desk shows sanitized delivery status separately from payment and can filter paid
orders with blocked or uncertain bot delivery. The merchant keeps existing
delivery recovery actions. This slice adds no database migration.

Connected coverage exercises manual quotes, duplicate and cross-account CSV,
previously approved references, age thresholds and the admin bot projection.
Edge coverage uses real receipt/statement/operations APIs at desktop and mobile
widths and a synthetic unknown bot-delivery response for the filter rendering.

## Bot checkout, terminal administration and unique transfer amounts — 2026-11-28

Continue `.mobocom/pay-private-api-access` on
`fix/pay-bot-checkout-terminal-controls` from `e2589e82`.
Verified paid bot checkouts omit the return URL even for older website terminals
associated with a bot delivery. The delivery destination stays in the server
snapshot. Ordinary web checkouts keep their return link.

The existing merchant administration permission and version claim now cover
creating, editing and archiving terminals. Archive rejects open payment,
receipt and delivery work, stops the terminal and keeps historical financial
relations. Migration `20270418150000_pay_terminal_archive` adds an optional
archive timestamp and enforces that an archived terminal is inactive.

The smart transfer checkbox enables the existing unique amount reservation for
Pay transfers with an active general bank destination even without a chosen
dedicated destination or an SMS source. The SMS path still requires its
verified current source and receipt. With empty SMS bindings, the same quote
can be settled from the canonical admin receipt workflow.

Connected tests use PostgreSQL for two equal-principal unique reservations, the
manual receipt and the bot result projection. Gateway-admin integration
verifies add/edit/archive, permission denial and refusal for an open payment.
Edge uses the real admin API for terminal changes and settings persistence and
a synthetic paid bot result for presentation. Desktop light/dark and mobile
dark passed scope-level axe and viewport checks.

## Required receipt and invoice deadline — 2026-11-28

Pay merchant card transfers require the canonical uploaded receipt for financial
settlement. Receipt submission, SMS matching and reconciliation use the same
invoice state and journal. A timely SMS can arrive before the receipt; upload
stores durable rematch intent and runs the same matcher after commit. Read-only
notice receipt and replays leave the ledger unchanged until both proofs exist.
The provider-hosted online checkout keeps its verified provider evidence.

The existing Admin payment minutes field now identifies the Pay invoice
deadline. New automatic quotes inherit the issued payment deadline, including
the allotted time already elapsed before choosing a method. A renewal cannot
extend the original Pay deadline. General site invoices retain the separate
SMS deadline. Existing quotes, wallet amounts and audit history need no
migration. [Operator guide](../../MOBOCOM_PAY_SMS_FORWARDER.md) and
[release notes](../../releases/1.7.29.md).

## Receipt fallback when SMS is unavailable — 2026-11-28

Continued `.mobocom/pay-private-api-access` on
`fix/pay-private-api-access-2026-11-28` from `b13dc3bf`.
An accepted, active IRR merchant quote can receive a receipt for an earlier
transfer after the payment deadline, within the existing verified payer
session. The same server predicate drives checkout eligibility and upload.
Checkout withholds bank destination after expiry and separates the receipt
action from creating a fresh quote. Renewed older requests and locked
USDT purchases retain their former receipt rules.

Uploaded evidence enters the existing receipt review queue. The manager
verifies bank receipt and reference through the existing approval command.
Payment, audit, wallet, and duplicate protection continue within the
canonical invoice transaction. There is no migration.

Connected PostgreSQL checks ran as a non-superuser database owner with
automatic matching disabled and an expired quote. They cover verified
payer scope, refusal on the older renewed quote, manual confirmation by
the full-access owner and later SMS replay with stable money. Edge at
390 dark and 1440 light exercised the expired checkout and keyboard receipt
dialog. The desktop run sent a real multipart request to the local preview.
Scoped axe, overflow, TypeScript, architecture and security checks passed.
The work is local, and live bank/phone delivery remains a destination check.

## Percent fee fields and smart transfer switch — 2026-11-28

Continued `.mobocom/pay-private-api-access` on
`fix/pay-private-api-access-2026-11-28` from `b13dc3bf`. The owner asked
for understandable percentage, fixed and maximum fee inputs and an explicit
automatic transfer switch with a zero-ending detection amount.

- Pay defaults, merchant overrides and settlement rails share a labelled
  percentage / fixed / maximum input. Persian decimal input converts to
  integer basis points at submit. Fixed and maximum retain the stated
  currency, zero maximum means no cap, and stored fee contracts and past
  invoices keep their financial semantics.
- The smart transfer panel uses the existing automatic SMS policy checkbox
  with advanced limits behind a disclosure. Initial activation of receiving
  checks the proposed SMS policy against the ready gateway catalogue within
  the settings transaction. A configured automatic gateway can now be the
  only active route when receiving and SMS matching are first enabled together.
- The existing unique amount allocation uses ten-rial steps. Checkout
  discloses the zero-ending random part separately from up to nine rial of
  rounding for a non-aligned principal. The payable bank amount still ends in
  zero. No migration, new API fields or financial-history rewrite are required.

Edge at 1440 light and 390 dark verified invalid percentage feedback, Persian
digits, fixed/cap save and reload, and initial automatic activation with only
one automatic gateway. The merchant override saved through its browser form.
An odd-principal customer checkout displayed the two adjustment parts and
the correct final amount. Scoped axe and overflow checks passed. Five
collection unit cases and connected collection, gateway access and settlement
regressions passed on PostgreSQL 17. TypeScript, architecture and security
checks passed. Deployment and live phone/bank commissioning remain open.

## Single financial posting across SMS and manual approval — 2026-11-28

Continued `.mobocom/pay-private-api-access` on
`fix/pay-private-api-access-2026-11-28` from `b13dc3bf`. The owner requested
verification of both orderings and concurrent receipt/SMS confirmation.

A real four-request race initially returned HTTP 503 from an SMS request.
PostgreSQL reported a serialization failure on the invoice lock. Pay
transactions now retry Prisma's raw SQL representation of serialization and
deadlock conflicts within the existing bounded policy. If attempts are
exhausted, the HTTP adapter returns the existing retryable conflict response.
The existing journal and Wallet state claims remain authoritative.

Connected merchant fixtures use the SMS Forwarder HTTP handler and canonical
receipt review. Manual confirmation followed by late SMS and replay, SMS
followed by manual approval and replay, and a four-request race check the
original confirmation method, one principal, one bank adjustment, one Wallet
credit, one financial audit event, and stable wallet and report totals. Exactly
one request wins the concurrent settlement. In the SMS-first case, manually
reviewing the still-pending receipt changes the receipt review status only.
The expanded collection suite passed three times after the fix.
Shared checkout, bot and webhook regressions passed on an empty PostgreSQL 17
database migrated and exercised as a non-superuser owner. TypeScript,
architecture and security checks passed. No UI change or migration is involved.
Live bank/phone commissioning remains a destination check. This is a local diff.

## Card-transfer reliability and gateway catalogue — 2026-11-28

Continue `.mobocom/pay-private-api-access` on
`fix/pay-private-api-access-2026-11-28` from `b13dc3bf`. The owner requested
review and further implementation of manual and SMS card transfer, and
confirmed that Pay must offer eligible active MoboCom gateways.

- The canonical transfer matcher requires server receipt of bank evidence by
  the original quote deadline. Late exact evidence requires review. A receipt
  held for manual verification remains pending and actionable. Replay keeps
  the first receipt time. Approval and reconciliation retain invoice-first
  locking, canonical journal, Wallet, and audit.
- The reconciliation case projects independent approval and rejection authority
  from the existing Pay guards. A full-access Admin can approve their own
  merchant receipt. Required bank reference is entered directly in the case
  and sent through the canonical receipt command. Other self-review guards
  remain in force.
- The canonical Billing catalogue keeps eligible active gateways available
  when a separate card-transfer configuration is malformed. The existing
  gateway Admin endpoint lists the invalid row as incomplete and supports
  repair through an explicit valid replacement. SMS readiness verifies the
  template bank code against the source before offering the automatic method.
  Merchant / terminal policies, requested method and exact amount checks all
  remain in the existing Pay catalogue owner.

All 233 migrations applied to a fresh PostgreSQL 17 database. The collection
and catalogue suites also passed as a non-superuser database owner.
PostgreSQL connected checks cover late and timely SMS, manual approval,
restricted and full-access review, invalid source and gateway configuration,
and continued active method availability. Shared checkout, terminal keys and
bot regressions also ran. Edge at 390 dark and 1440 light verified the bank
reference field and action states, with scoped axe and viewport checks. The desktop case submitted through the
real browser endpoint and the connected fixture observed the persisted result.
TypeScript and architecture/source/security gates ran. React Doctor showed
one complexity advisory for the case. Scoped Semgrep found zero issues. The
OpenAPI comparison found no breaking schema change. Spectral showed one
existing warning for the retired Bale endpoint.

The implementation is a local diff with no migration. Live phone delivery and
a real deposit through the destination setup remain unverified. Revert this
code slice without changing settled rows or stored evidence.

## Operational workspaces and financial reporting — 2026-11-28

Continue `.mobocom/pay-private-api-access` on
`fix/pay-private-api-access-2026-11-28` from `b13dc3bf`. This local slice
implements the owner's request for professional Admin and merchant
workspaces, integrated guides, and financial reports.

- Admin overview counts the full receipt, merchant and settlement queues
  in PostgreSQL and links to the existing operational desks. Payment search
  filters the full list by payment ID, order ID, merchant name and canonical
  status, with 25 rows per page. Settlement-only staff keep their existing
  settlement permissions. The financial report opens from the overview
  inside the existing Pay workspace. Menu definitions and merchant shell
  are preserved.
- Settings has direct links to its sections, save feedback, and an operator
  guide for merchant setup, SMS Forwarder, reconciliation and settlement.
  The merchant overview shows collection readiness and active terminals.
  The developer guide includes first collection, key scopes, integration,
  Telegram setup, troubleshooting and report access.
- The financial report defaults to 30 days and allows up to 90 inclusive
  Tehran calendar days. Paid totals come from the recorded payment, paid
  bank adjustment and immutable Wallet credit. The report keeps gateway fee,
  bank service fee, rounding, IRR and USDT separate. Settlement cohorts use
  request date, current status and source currency. Daily amounts and
  settlements export the selected range to CSV. The existing merchant
  transaction-list exports remain available.
- The CSS uses checked-in MoboCom SDS tokens and existing RTL typography.
  Scope includes keyboard disclosure, theme contrast, mobile reflow and
  reduced motion. No live Figma file was compared.

All 233 migrations applied to disposable PostgreSQL 17. Native
`pay-bale-collection` verified admin search, queue and receipt permissions,
local-day report totals, bank adjustment, Wallet credit and invalid ranges.
`pay-settlement-center` verified exact settlement cohorts and cross-merchant
isolation. Shared checkout, private API access, terminal keys and bot
regressions passed. TypeScript and repository source, architecture and
security checks passed. React Doctor scanned eleven affected files with
zero errors and four maintainability/performance advisories.

Edge browser runs at 1440 light and dark, 768 light and 390 dark exercised
the queue beyond its old 200-row list, settings save with reload, payment
filter/reset, keyboard guide navigation, both date filters, CSV and restricted
role. Scoped axe and overflow checks passed. An additional connected Edge run
confirmed the chart and day picker with an actual settled fixture of ten
million rial. Form, report, guide and chart captures are in ignored
`playwright-report/`. Prototype dark contrast failures were corrected.

No migration is required for this slice. The work is local. The scoped UI and
read models can be reverted without changing financial rows. Live external
bank and SMS behavior, and reporting capacity on a production-size ledger,
were outside the completed checks.

## Manual own receipt approval and SMS Forwarder save — 2026-11-28

Continue `.mobocom/pay-private-api-access` on
`fix/pay-private-api-access-2026-11-28` from `b13dc3bf`. The owner asked to
approve receipts for their own merchant manually and reported that the SMS
Forwarder source form did not save.

The Pay receipts screen uses one review policy for the merchant card-transfer and
automatic-collection receipt paths. A current full-access Admin can approve
their own merchant receipt with the same verified transfer reference, financial
claims and Audit as an independent reviewer. The Audit entry includes
`selfReview`. Restricted staff cannot approve their own receipt. Own settlement,
own generic invoice or wallet receipt review, own receipt rejection and
own confirmation of bank evidence in reconciliation retain their existing rules.

The source form shows the dedicated bank-account requirement, the validation
error or saved state, and the current version for repeated edits. A full-access
Admin can edit another Admin's source. Concurrent edits claim the stored version.
The source owner, destination and encrypted token stay intact on edit. Saving
identical settings preserves the version used by accepted checkouts. A disabled
bank allows pausing its existing source. An invalid stored template can be listed
and replaced. Creating a source requires the server's `PANEL_CREDENTIAL_KEY`;
missing configuration returns a targeted error and a new token is issued only
on creation. [Operator setup](../../MOBOCOM_PAY_SMS_FORWARDER.md).

All 233 migrations applied to disposable PostgreSQL 17. The shared checkout
and collection suites exercise own approval, denial for restricted staff, bank
reference and exactly-once credit. The collection suite also tests SMS source
ownership, missing encryption key, stale and unchanged edits, disabled bank,
invalid template repair and synthetic automatic settlement. Pay bot, terminal
keys, private API access, and settlement center regressions passed. TypeScript,
architecture, source, and security checks passed. Scoped Semgrep ran one rule on
five files with zero findings.

Edge at 1440 px light and 390 px dark exercised create, invalid template feedback,
update and durable reload. The desktop flow also exercised the missing-bank
state. Both form scopes passed axe and viewport checks. React Doctor returned
zero errors and one complexity advisory for the existing source component.
Local ignored form captures are in `playwright-report/`.

The changes require no migration or production configuration change on an
already-configured instance. Live phone delivery, HTTPS setup on the target
site, and a real bank deposit are still to be verified. Rollback can revert the
policy and form code while retaining saved sources and recorded financial history.

## Private account API access and bank SMS review — 2026-11-28

Continue in `.mobocom/pay-private-api-access` on
`fix/pay-private-api-access-2026-11-28` from merged main `b13dc3bf`. The owner
requested hiding general API surfaces while retaining Pay machine access and
asked about automated bank SMS settlement and the manual self-review refusal.

The general account and public menu omit the API entry. Live personal-key
management is available through the Pay guide for an active, eligible merchant
and by direct URL for staff. The page and key list/issue endpoints share the
eligibility check. Existing key owners retain direct authenticated revocation.
Examples for general REST endpoints are removed from the browser component.
The global `publicApiEnabled` setting controls bot, terminal, legacy machine
and webhook access. On local `dev` from 2026-11-29, bank SMS uses the Pay
module, source credentials and receiving policy independently of this switch.
The three-field forwarder accepts literal CR/LF within the top-level SMS
value. Duplicate keys and malformed credentials still fail intake.

Full-access staff may approve or reject receipts for their own invoice or
merchant payment through the usual review actions. The receipt decision still
requires its usual evidence, state claim and audit record.

The key owner endpoint projects display metadata, emits the new secret once
with private/no-store and requires same-site Origin for issue and revoke.
An atomic owner-scoped claim prevents changes to another account's keys.
Quota checks and insertion share a Serializable transaction. Generic API
authorization uses canonical session authority and rejects inactive and erased
key owners. Existing working key types, namespaces and hashes are preserved.

The later owner decision above allows full-access Admins to approve their own
merchant's Pay receipt manually.
The existing bank SMS intake authenticates the source and the matcher uses
an accepted, exact reserved amount and bank destination, a valid time window
and a single settlement claim. Phone configuration and an actual deposit
remain destination checks. See the
[operator guide](../../MOBOCOM_PAY_SMS_FORWARDER.md).

On an empty disposable PostgreSQL 17 database with 233 migrations,
`pay-private-api-access`, `global-authentication`, `pay-bot`,
`pay-bale-collection`, `pay-terminal-keys` and `pay-shared-checkout` passed.
The SMS suite uses synthetic sources and messages. Scoped Semgrep, TypeScript,
architecture and security gates passed. This is a focused review of API key,
Pay integration and SMS boundaries.

Edge at 1440 px light and 390 px dark confirmed the ordinary account's menu
and direct key endpoints are hidden, an active merchant can follow the Pay
link, and the scoped key form has no axe or overflow finding. The early
browser fixture hit the installer gate before an Admin fixture existed
and the install probe cache expired. The completed run used the ordinary
authenticated routes and captured the form in ignored `playwright-report/`.
React Doctor reported no errors in the key form and one existing advisory
about locale-dependent date formatting.

Rollback reverts the browser and personal-key policy code. Existing keys,
settings, permissions and payment records remain in their current tables.
No schema change or production deployment is involved. The implementation
is a local worktree diff.

## Terminal API credentials and release rehearsal — 2026-11-28

Continue the existing gateway control branch from main `07583c07`. This slice
adds named `mcpterm_` credentials for one terminal. They can discover that
terminal's methods, create its payments and read their status through v2.
Payment replay stays in the same terminal namespace across a rotation.
The separate hash store, route allowlist and owner predicates enforce the
boundary. Administrators with the existing Pay merchant authority issue,
rotate and revoke with a reason, explicit confirmation and revision checks.
Issue and rotate return the secret once. PostgreSQL stores its digest and
display prefix. Audit contains the command and reason.

Migration `20270418140000_pay_terminal_api_keys` adds the credential table.
A disposable PostgreSQL 17 database built from the released `v1.7.27` schema
contained a merchant, a terminal and an unpaid payment. A custom-format dump
restored into a second database and the candidate migrated it through 233.
The original amount, fee, net, status and fingerprint were retained. An
isolated `v1.7.27` checkout owner with its original generated Prisma schema
read that payment afterward. This rehearsal used synthetic records, not a
destination environment, provider or release installer.

Twelve native PostgreSQL suites passed. They include the terminal credential
lifecycle with cross-terminal, revoked, rotated, legacy and settlement denial,
gateway access, checkout, bot, bank collection, webhooks, Mellat and merchant
access. The first release-gate run surfaced three older test expectations from
the merged management, support and stock changes. The corrected tests follow
the current Magazine-only mapping, canonical ticket reply owner and actual
PostgreSQL stock lock.

The final Linux Node 22 gate exited zero. It ran 1,170 site tests, 53 connected
tests, 4 backup tests and 14 billing tests, as well as TypeScript and the
static gates. A separate PostgreSQL 17 on Windows reran the updated credential
case and confirmed that repeating the same request after key rotation returns
the original payment. The changes are in [PR #518](https://github.com/WebNetData/MoboComCMS/pull/518).

Four Playwright runs passed against the local production preview and its
loopback PostgreSQL 17. Light and dark themes were each tested at 1440px
and 390px. Each run covered creation, one-time reveal, rejected requests
for a different terminal and settlement access, payment creation and lookup,
rotation with payment replay, and revocation. The scoped axe and page-error
checks passed. The Windows package trace check flagged paths in existing
routes. The Windows build was used for local browser verification.

Provider commissioning in the destination environment still requires a real
bank SMS, a merchant bot and controlled verification with the destination
provider credentials.

## Merchant and terminal gateway access — 2026-11-27

Continue `.mobocom/pay-terminal-gateway-control` on
`feat/pay-terminal-gateway-control-2026-11-27` from merged main `07583c07`.
Billing enforces the combined merchant and terminal policy at order creation,
hosted checkout and the existing bot flow. The catalogue comes from existing
ready Billing accounts. Administrators can inherit it, limit and order it, or
pause new attempts. The merchant console and v2 API can pin a permitted
account. Scope, order, current readiness and an optional amount are checked by
the same owner. Provider credentials stay in Billing. Gateway pinning is part
of idempotency only when supplied. A policy change preserves started invoices,
proof and callback ownership.

Migration `20270418130000_pay_gateway_access` adds default inheritance and
an immutable optional gateway reference. It preserves historical records.
PostgreSQL 17 passed all 232 migrations on an empty disposable database and
the 231-to-232 upgrade with an existing merchant, terminal and unpaid record.
The upgrade preserved amount, fee, net, status and fingerprint. Eleven suites
passed on the clean database. They cover the new gateway policy, shared
checkout, bot routing and delivery, SMS/Bale collection, base Pay, webhooks,
USDT equivalent, Mellat callback, private merchants and merchant account.
The run used Node 22 as UID 1000 with no repository environment file.

Production webpack build, TypeScript, runtime traces, source, architecture,
security, schema parity and the registered-migration gate passed. OpenAPI
Spectral retained the pre-existing Bale warning, and oasdiff detected no
breaking changes. All eight Hurl requests and 52 targeted unit tests passed.
Edge exercised both the admin and merchant flows at 390 and 1440 pixels in
light and dark themes. The administrator ordered the merchant's catalogue
and narrowed the terminal grant. The merchant created a link pinned to an
eligible gateway. The eight views passed scoped axe, viewport and browser error
checks. Scoped Semgrep and redacted Gitleaks reported no findings. Graphify
verified the calls from payment creation and hosted start to the policy
projection. Provider, SMS and bank calls in scope used disposable fixtures.
Rollback can restore the previous application and keep the additive columns.
Earlier application versions restore catalogue-wide availability for new
initiations. Pause affected terminals through the existing control before a
rollback if a narrowed grant must stay enforced.

## Custom bot numeric fields and SMS checkout — 2026-11-27

Continue `.mobocom/pay-gateway-contract`, branch
`fix/pay-gateway-contract-2026-11-27`, from merged main `0d3332a5`.
The exact reported 422 was reproduced on the base with optional numeric claims
sent as strings. Billing now normalizes numeric and canonical decimal-string
Toman, customer IDs and optional numeric claims. Explicitly empty optional
fields are treated as absent. Invalid optional integers report the field name.
Only normalized counts and days can affect routing. Order identity, exact Rial
conversion, request size, credential scope, receipt evidence and settlement
claims remain governed by the existing owners. No migration is required.

- The existing connected collection suite now creates a bot order through the
  actual HTTP owner and settles it via the three-field Forwarder HTTP owner.
  It checks equal-price orders reserve distinct amounts, the invoice-only
  amount cannot approve a quote, and an exact SMS replay leaves one merchant
  credit and one delivery job. The companion routing suite verifies that
  string claims meet the same thresholds as numbers.
- On a disposable PostgreSQL 17 database with all 230 migrations, the
  `pay-bale-collection`, `pay-bot`, `pay-routing-operations`,
  `pay-shared-checkout`, `mobocom-pay`, `pay-usdt-equivalent` and
  `pay-webhooks` connected suites passed. The non-root Node 22 runner ran
  48 targeted unit tests and TypeScript successfully.
- The local Next runtime returned both URL and LINKS. All ten
  `bot-smoke.hurl` requests passed. oasdiff found no breaking changes.
  Spectral reported the same retired Bale route warning before and after.
  Scoped Semgrep reported zero findings on the two changed product files.
- The webpack production build passed after allocating a 7 GiB V8 heap to
  the isolated build process. Runtime trace checks excluded storage.
  On loopback HTTPS, production returned the bot button URL and handled
  authenticated terminal creation and lookup of a payment via v2.
  Playwright opened the returned link by keyboard at 390 and 1440 px in
  both themes. The checkout showed the matching amount and phone gate;
  bank details were withheld before verification.
- Integration settings and examples are in the existing Pay, external bot
  and SMS Forwarder guides. Operational acceptance requires the customer's
  real bank SMS, phone forwarding and merchant bot acknowledgement. A code
  rollback restores the original integer-only parsing for these inputs.

## Custom bot customer ID compatibility — 2026-11-27

The owner reported HTTP 422 from the external bot's custom gateway and asked for
a payment button under the bot message. The fix is in `.mobocom/pay-bot-string-user-id`,
branch `fix/pay-bot-string-user-id-2026-11-27`, based on main `92133a8d`.

- The Billing bot parser accepts a positive decimal-string `user_id` in the same
  safe-integer range as a numeric ID. Both forms use the existing customer hash.
  A different customer still conflicts. The request shape, amounts, callback
  contract and authentication retain their existing checks. There is no migration.
- The setup guide shows the existing `LINKS` mode. Without a routing rule it
  returns one labeled button URL. The external bot renders the returned links.
  Existing `URL` consumers continue to receive one `url` field.
- The focused test reproduced the original 422 on the base parser. On the fix,
  all 22 tests in `scripts/pay-bot.test.cjs`, TypeScript and the `pay-bot`,
  `pay-routing-operations` and `pay-shared-checkout` PostgreSQL 17 checks passed.
  The local Next.js HTTP run covered both response modes, mixed-form replay,
  changed customer 409 and five invalid IDs returning 422. All eight Hurl
  requests passed. oasdiff found no breaking change. Spectral reported the same
  existing Bale retirement warning on base and fix.
- Playwright activated the returned link with the keyboard at 390 and 1440 px.
  The local checkout opened the matching synthetic order and phone verification.
  Deployment and the external bot's renderer still need the owner's environment.
  The owner should replace credentials that appeared in the support exchange.
  A code rollback needs no database action.

## SMS-only card transfer and manual payout — 2026-11-27

The owner retired the personal Bale connection. The old POST returns 410 with
`PAY_SOURCE_RETIRED`. The connector settings and admin status endpoint were
removed. Queued Bale notices cannot settle and previous confirmations remain
in the ledger. This slice introduces no migration.

Admin activates SMS matching and selects the dedicated bank account in the
gateway. Set up a verified SMS source for that account and enable automatic
collection on the merchant and terminal. Test the template against a sample
in settings before enabling it. The existing Forwarder and timestamped
contracts remain available. Only the stored SMS source and version can
confirm the unique amount. Accepted requests that lose their eligible source
can submit a receipt during their original pending window.

The administrator makes the outbound settlement externally and records the
bank reference or transaction hash in the existing settlement desk. Its
authorization, review thresholds, receipt evidence and balance claims apply.
The phone-to-production forwarding path requires testing with a real message.

Verified in Docker Desktop with a clean PostgreSQL database and a non-root
runner without an `.env` file. The production build and five connected Pay
suites passed. They cover matching, duplicate handling, delayed events,
historical source retirement, manual settlement, and asset and bot flows.
Edge exercised the SMS template tester, HTTP 410, checkout and receipt review,
and the admin settlement page. Scoped axe, architecture, source, schema and
money checks passed. React Doctor reported zero errors and five advisories.

## SMS checkout and fee allocation — 2026-11-27

The customer screenshot showed the manual card path. On new eligible checkouts,
the automatic method is primary unless the link specifies a different method.
Admin controls source, destination and terminal eligibility. A manual
selection remains explicit and keeps its original invoice. The automatic
quote reserves an exact amount and shows its adjustment alongside the
contract fee shares. Existing settlement still claims the invoice once.
Basic SMS Forwarder can confirm a Rial payment. Locked-rate USDT still
requires timestamped evidence or staff review.

The merchant's payment workspace saves the customer share of the contracted
fee or clears it to the contract default. The allocation applies to new Pay
and bot orders. The whole-Rial remainder goes to the merchant's fee share.
Existing total, net and fee columns are the immutable snapshot. Legacy API
feeBearer values remain available with additive exact shares.

Executed on the local Docker Desktop app: clean database migrations,
four connected PostgreSQL suites, architecture/source/schema/money gates,
OpenAPI comparison, React Doctor (zero errors, five advisory findings) and
production build. Connected cases proved a split fee, distinct bank amounts
for equal orders, a principal-only SMS refusal and one net wallet credit on
an exact SMS plus replay. Twelve browser scopes on a synthetic HTTPS preview
verified receipt centering, both submissions, documented mobile dimensions,
receipt permissions and the existing ledgers. A separate mobile browser
check verified saving and reloading the merchant fee preference.
No live provider delivery was exercised.

## Compact checkout and receipt review — 2026-11-26

Owner reported unreadable details in both payment tables, hard-to-open receipt
images, and a long mobile checkout. Continue .mobocom/pay-receipt-checkout,
fix/pay-receipt-checkout-2026-11-26, based on main cd1f6aae (released 1.7.24).
The shared PaymentTable expands a full-width row with grouped amounts and facts.
The Admin projection includes up to 20 recent receipt IDs per payment and counts
pending receipts independently. Merchant projections omit receipt IDs and the
original image route continues to enforce its permission.

Hosted and automatic bank checkout share a compact destination card, exact
Rial clipboard action and a two-field receipt dialog. OTP, exact amount consent,
current account visibility settings and review hold remain in the original
owners. Customers supply the source cardholder name and bounded image. Historic
receipt payloads are still supported. The automatic form uses the exact server
quote when no amount is sent. The reviewer checks the amount against the bank;
upload time is not stored as payment time. Staff records the verified bank
reference when approving an unpaid Pay receipt submitted without one. The
existing approved-reference unique index and invoice claim protect duplicate
credit. The Finance review entry forwards the same reference to Billing.
No migration is added.

Executed local checks in isolated Node 22 and PostgreSQL with no .env:
typecheck, architecture, source, money and money-UI gates; pay-shared-checkout,
pay-bale-collection, pay-assets and pay-bot. Tests covered missing customer
metadata, staff reference requirement and case-insensitive duplicate refusal,
one credit on repeated approval, automatic quote amount, Admin image authorization
and absence of receipt IDs in merchant results. oasdiff reported no breaking
changes. Scoped React Doctor reported zero errors and 63 advisory warnings.

Edge/Playwright verified seven checkout scopes, including 320x568 dark and light
views with no document scroll, real clipboard contents, Escape and focus return,
and actual receipt submission on both payment paths. Five Admin/merchant views
verified the expanded ledger at 390 and 1440, internal width, the guarded image
response, anonymous denial and inline image decoding. The tested scopes passed
axe. Early narrow-view overflow and contrast failures were corrected and rerun.
Owned preview, tunnel, PostgreSQL databases, role and private fixture credentials
were removed. The shared local app returned HTTP 200 after cleanup.
No hosted workflow or release for this slice. Roll back the app and API together
if necessary. Retain all receipt images and payment history.

### Docker Desktop preview — 2026-11-26

The owner asked for build and preview work in the local `mobocom-app` service
on port 3000. The production build of bafe63e9 and `npm run check` passed
inside that container as UID 1000 without a .env file. The built app passed
the seven checkout and five Admin/merchant browser scopes over isolated HTTPS
with synthetic data. The isolated resources were removed afterward.

The local Compose override in `var/pay-receipt-checkout/compose.checkout.json`
points the same app service at this checkout. The existing database and
storage were retained. A local dump was verified before the 16 pending
migrations ran. Pay was enabled for local review, seed was skipped, and
background schedulers were paused. The usual HTTP development preview on
`http://localhost:3000/pay` returned 200 in Edge and the running checkout,
destination card, payments table and receipt owner matched bafe63e9. No real
bank transfer or upstream delivery was exercised.

## Gateway availability and operations alerts — 2026-11-26

Owner requested implementation after the gateway review. Continue in
.mobocom/pay-reliability, fix/pay-gateway-availability-2026-11-26 from main23ce5433
with existing local guidance/audit commits. Billing now commits automatic card
checkout selection, invoice, bank quote and URL together. Pool exhaustion returns
an actionable capacity error and leaves a fresh payment free to choose another
allowed method. A legacy interrupted local start can resume on its own unpaid
invoice. External provider work keeps its existing ambiguity rules. Invoice
authorization, terminal route snapshot, amount history and settlement claims
remain in the existing owners. No new migration.

Transfer monitor uses the allocator's whole-Toman range. The existing Operations
Monitor has an aggregate MoboCom Pay signal for paid bot deliveries requiring
attention and overdue bank reviews. Alert delivery follows the monitor's existing
configuration. These signals are independent of collector connectivity.

Executed in Docker Node22/UID1000 with no .env and owned NOSUPERUSER PostgreSQL:
fresh migration deployment, npm run check, pay-bale-collection, pay-shared-checkout,
pay-bot and pay-routing-operations. The collection test exercises exhaustion
rollback, normal fallback, concurrent quote reuse and legacy recovery. Restoring
the old checkout implementation in the disposable runtime fails the new capacity
assertion; restored the fixed source and reran the four suites. Actual Chromium
390 dark and1440 light verified capacity error → manual fallback, automatic URL
and loaded fee-consent screen. Scoped axe, width and page-error checks passed.
Earlier fixture-only failures were corrected without relaxing database rules.
The disposable preview, tunnel, two databases, role and private session files
were removed. The shared local app responded HTTP200 after cleanup.

Production commissioning remains pending: real owner-side SMS/Bale session,
production queue and merchant response contract. The amount pool is finite by
design; a trusted bank/provider transaction identifier is needed for sustainable
attribution at high volume. Automatic external payouts, independent source
heartbeat and merchant-side order status verification have external dependencies
and are outside this implemented slice. Roll back code and alerts together if
needed. Keep invoices, bank notices, amount reservations and delivery history.

## Gateway launch gap review — 2026-11-26

Owner asks what the actual gateway lacks. Read-only product-source review on
docs/claude-frontend-guidance-2026-11-26, main23ce5433 plus d1017e18; no runtime,
schema, UI or financial behavior changes. Separate existing capabilities from gaps:

- Amount-only attribution has a finite, globally reserved lifetime pool. In
  bale/collection-create.ts the occupancy query includes all historical rows;
  prisma/schema.prisma makes collectedRial globally unique. Default policy10..9990
  Rial, step10, gives999 candidates for a whole-Toman principal; overlapping ranges
  can consume them sooner. Paid/expired requests do not release slots, including
  across different cards. This is the existing late-message safety decision, not
  permission to recycle old amounts. Existing monitor exposes LOW/EXHAUSTED.
  A sustainable capacity/attribution policy is needed for volume; preserve history
  and delayed-message correctness rather than removing the unique constraint.
- transfer-operations/monitor.ts distinguishes configured-ready from a notice
  observed in the last15 minutes. collection-context.ts admits by configuration
  and authority, not an authenticated collector heartbeat. No heartbeat-specific
  admission/alert implementation was found in the inspected Pay/Operations paths.
  Quiet banking activity is not proof of disconnection; add liveness through the
  existing Operations/Notifications owners, independently of financial notices.
- Personal Bale installation/login/verified bank peer and actual recovery remain
  external commissioning, documented in tools/pay-bale-server/README.fa.md; the
  repository's tools folder provides setup documentation, not an installed session.
- Three-field SMS has no independent original-message time. Locked-rate USDT
  acquisition requires trusted timed evidence or review; do not silently loosen it.
- Bot delivery deliberately leaves uncertain post-send results UNKNOWN. Explicit
  reviewed recovery exists; automatic reconciliation additionally needs a merchant
  status/idempotency contract absent from the supplied create/verify-only guide.
- Settlement decisions record external references/tx hashes with review; the
  inspected command does not itself initiate bank/on-chain payout. This does not
  block a consciously manual settlement service.

Evidence is source inspection and existing test inspection only; PostgreSQL,
browser, real bank/Bale/SMS and merchant callbacks were not rerun for this review.
Corrected the operator guide's stale final migration number222 to current223.
Priority: deploy matching code/migration, commission SMS/Bale/worker and the real
merchant ACK, run one controlled exact-once end-to-end payment; then implement
heartbeat/alerts and the capacity policy before increasing traffic. Continue the
same Billing/Operations/Notifications owners. Rollback this documentation slice
only; no data or deployed behavior has changed.

## Shared Claude frontend guidance — 2026-11-26

Owner requests Claude's frontend design skills after preferring its visual work.
Continue .mobocom/pay-reliability on docs/claude-frontend-guidance-2026-11-26,
from main23ce5433 (PR497 merged). Read the installed Anthropic frontend-design
and existing Unslop guidance; canonical ENGINEERING_SKILLS/FRONTEND_QUALITY now
explicitly pair them for new compositions and visual reworking. Existing approved
visual identity, fluid specialist layout, Persian typography and task-specific
OpenDesign/UI Skills remain authoritative. No vendored payload, application UI,
model/client configuration, dependency or database changes.

Executed: offline sync verification17 skills/422 files,0 copies; canonical AI
knowledge regenerated and checked, scoped whitespace reviewed. PostgreSQL,
React Doctor and browser checks are not rerun for this instruction-only change;
their previous Pay evidence below is historical, not new visual verification.
Next frontend slice must inspect its actual approved reference, state/review a
compact direction, implement within existing owners and verify real rendered
desktop/mobile, both themes and accessibility. No site-wide redesign is started.
Rollback: revert this documentation/derived-knowledge slice; runtime is unchanged.

## Integrated payment reliability audit — 2026-11-26

Delivery: [PR497](https://github.com/WebNetData/MoboComCMS/pull/497) targets main;
integrated readiness `1e4d5854`, pending-migration alignment `a75e04b9`, final
repair/evidence `a9a63861`. Open for owner review, not merged or deployed.

Owner asks that the payment service work according to the existing external-bot,
manual/SMS/Bale, fee/net, expiry/review and merchant-ownership requirements, and
that existing Claude skills feed the shared engineering/architecture workflow.
Authoritative checkout .mobocom/pay-reliability, branch
fix/pay-reliability-2026-11-26, base main 595fa493 (merged PR496). Continue the
existing unmerged readiness 7e6b1ae9 as 1e4d5854; do not rebuild those capabilities.
Latest wide Pay/Cloud presentation and initial-terminal repair remain included.
No release, production deployment or live financial/provider call is performed.

Verified findings and changes:
1. The old readiness implementation was not in 1.7.23. Its accepted SMS/Bale
   evidence now commits the existing pay.transfer-match recovery job in the
   same transaction, with immediate matching retained. The job invokes the same
   exact-once settlement; it does not mint another Wallet/payment or credit fees.
   Hosted BOT callbacks, explicit boolean ACK, dedicated Admin-owned Xray purpose
   and fail-closed route selection are integrated from that source.
2. Generic Admin invoice settlement could bypass an automatic collection, and
   Admin360 could repeatedly credit an already-paid WALLET_TOPUP. Billing's
   internal genericManualReview command takes a portable conditional no-op Invoice
   write lock before checking collections; collection creation takes the same
   row lock. Open automatic quotes return 409 with review guidance. Invoice Admin,
   Orders Admin and Admin360 all use settleInvoiceManually. Generic top-ups credit
   exact invoice principal through the canonical Wallet row/stable key inside
   the invoice transaction; failure rolls back, paid replay returns before credit,
   and the old nontransactional Admin360 credit is removed. Platform fee/amount
   distinction remains untouched. Existing qualified receipt/automatic collection
   settlement retains its own path and separate adjustment journal.
3. Bot payment creation/delivery used cached section authority; both now demand
   fresh fail-closed access. A stale open cache or unreadable authority cannot
   create a payment or send an irreversible callback.
4. Direct transport treated even proven pre-POST connection failures as UNKNOWN.
   Both direct and selected-proxy transport now establish pinned public TLS and
   verify the original host before constructing HTTP. The existing bounded
   safe-retry path applies only before POST; lost replies/unknown ACK remain
   UNKNOWN and require review, never automatic replay. Public-IP/DNS/port/redirect
   restrictions and encrypted distinct merchant callback Token remain.
5. Eleven relevant .agents/.claude SKILL.md pairs were byte-identical. Existing
   ENGINEERING_SKILLS and ARCHITECTURE now explicitly route both clients through
   the same audit/develop/conditional-contracts/release owners and evidence.
   File parity does not claim Claude discovery/execution, a live model change or
   a second client-specific architecture. No tool config/dependency was changed.

Migration compatibility: the old, never-published ACK migration sorted before
Cloud's already-shipped 20270409 migration. Rename only that unpublished directory
to 20270410120000_pay_bot_boolean_ack, leaving its SQL and every released migration
unchanged. All 25 released manifests/hashes match main; manifest validation passes
with one unreleased migration. This is migration 223 on the current baseline.
Run it with the matching application on the next rollout; do not edit/reseal the
immutable 1.7.23 release. Older numbered migration 222 references below are the
historical branch evidence, not the current install order. No Prisma column
or financial-state migration is introduced by this audit repair.

Executed local evidence:
- Linux Node 22, UID 1000, no .env and a dedicated NOSUPERUSER role. Full canonical
  npm run check passed in 97s: 1170 site/53 connected-source/4 backup/14 Billing
  tests, generated knowledge/extensions, architecture/source/schema/money/money-UI/
  security/audit/i18n and TypeScript gates. Final 39 Pay/proxy units also passed.
- Eighteen scoped real PostgreSQL suites passed in 77s:
  mobocom-pay, pay-shared-checkout, pay-bot, pay-routing-operations, pay-bale-server, pay-bale-collection, pay-usdt-equivalent, pay-private-merchants, pay-assets, pay-webhooks, pay-settlement-center, pay-merchant-account, pay-public-account, account-control, money-state-rules, invoice-void-settle, mellat-callback, order-closure.
  Final pay-bot/pay-bale-collection reran after fault restoration; the collection
  suite reran again after adding the real quote-creation lock race, passing in 9s.
  Existing scenarios cover manual-first/auto-first/SMS+Bale competition/replays,
  fee vs principal/merchant net, USDT evidence, expiry/receipt review and enqueue
  crash recovery. New tests cover all three Admin surfaces, repeated/concurrent
  Admin360 and ordinary top-ups, overpayment isolated from credited principal,
  current section refusal/read failure, and no duplicated Wallet/journals.
- A deliberately uncommitted quote is invisible to the helper's precheck. The
  regression observes the generic settlement actually waiting on the Invoice
  lock via pg_stat_activity, commits the quote, then verifies 409 with the invoice
  still UNPAID, quote PENDING and zero credit/payment rows.
- Fresh current schema deployed223 migrations. Separately deploy baseline 222,
  populate an existing valid bot integration, prove the old constraint rejects
  JSON_STATUS_TRUE, deploy 223, compare the prior row byte-equivalent through JSON,
  then prove the new ACK is admitted. Remove the owned fixture afterward.
- Real local TLS/CONNECT tests verify exact Host/Token/body, pinned direct and
  proxied paths, certificate/name failure and connection refusal with zero HTTP
  construction/POST, no fallback, no redirect follow, and lost-response uncertainty.
  Deliberate mutations of the generic guard, fresh bot authority and pre-send
  classification each fail the expected behavioral assertion; all restored.
- Actual Chromium/Playwright: four merchant and four unlocked Admin 1440/390
  light/dark captures pass scoped axe, overflow and page-error checks. Real
  merchant integration save and a cookie-free server-to-server creation request
  use the supplied bot body/Toman conversion, stable replay URL and JSON error
  contract. Merchant source/proxy APIs deny 403. Dedicated callback route is
  visible in Admin and disabled for an absent/old helper, without installing or
  applying any root configuration. Screenshots were inspected.
- React Doctor on affected bot form/proxy page: 0 errors, 5 reviewed existing
  state/form/complexity warnings, no suppressions. Scoped Semgrep 0 findings/errors
  and redacted Gitleaks 0 findings. Actual validated runtime matched 34 changed
  source/script/deploy/schema inputs after temporary routing was restored.

Test limitations and corrected setup failures: Docker-copied generated JSON needed
UID 1000 ownership; a preview-only native-control-plane rewrite exception initially
leaked into a concurrent full check (that check correctly failed), then source was
restored and the full canonical check passed. Only after that check, owned browser
Admin calls were routed to this preview's own unchanged guarded API; routing was
restored before final source comparison. The real machine request must omit the
browser session cookie; its first cookie-bound no-Origin probe correctly received
403. The manual browser fixture initially used a dedicated bank purpose; the DB
correctly refused mutating that immutable purpose, so a distinct owned GENERAL
account was added. No financial/source guard was weakened. Installed Node typings
do not admit signal in TLS ConnectionOptions; explicit abort handling is used
and final typecheck passes. A first inner-error mutation was neutralized by the
outer pre-send classifier; mutating the actual classifier then failed as intended.
The inventory reservation preceding manual settlement can still reserve stock
before a concurrent quote causes 409; this is an existing reversible reservation
side effect, not a financial claim or credit. SQLite execution was not rerun;
the new generic lock uses the established portable Wallet no-op-write pattern.
Historical notice backfill and real bank/chain/provider fulfillment are not claimed.

Operational acceptance still required on the owner's server:
- Configure Admin-owned receiving card, per-terminal grant and CARD_TRANSFER
  automatic policy; the merchant never receives SMS/Bale secrets or controls.
- Bind a verified SMS source/phone sender filter and the server's personal Bale
  connector to the immutable owner/account and original bank sender. The guide
  does not install/log in a live collector. Simple sms/bank/token messages lack
  independent payment-time evidence and cannot alone auto-settle locked-rate
  USDT acquisition; use trusted extended/Bale time or canonical receipt review.
- Confirm the actual merchant panel's successful/repeated JSON ACK, configure its
  separate payment Token privately, run the real queue and perform one controlled
  end-to-end canary. If proxy egress is selected, upgrade/configure the installed
  root helper first; direct and selected-proxy transport never silently substitute.

Cleanup verified: owned preview/tunnel stopped, both owned databases/role/private
runtime and synthetic session/TLS/source archives removed, shared app3000 HTTP 200.
Other worktrees, existing schemas/data/keys and released assets are preserved.
Raw safe receipts/screenshots stay ignored under var/pay-reliability.
Rollback as one application slice, deselect pay_callbacks before reverting helper,
retain widened constraints and all payment/UNKNOWN history; never reset balances
or replay an uncertain external financial action.

## External merchant bot and durable bank matching — 2026-11-26

Owner clarifies this is another merchant's Telegram bot; supplied panel is
`bot.webnetdata.ir`. Continue merged PR492/main`c9355792` in
`.mobocom/pay-bot-readiness`, branch`feat/pay-bot-readiness-2026-11-26`.
Local implementation; no new release/PR/deploy or hosted workflow requested.
[Scenario](../../specs/pay-bot-readiness/SPEC.md) and
[Persian operator guide](../../MOBOCOM_PAY_EXTERNAL_BOT.md).

Billing retains terminal-scoped creation keys, Toman conversion, stable order IDs,
canonical settlement and distinct encrypted panel payment Token. BOT destinations
may use a hosted panel on another public origin without requiring a merchant
website; WEBSITE destinations retain their registered-origin restriction.
The integration form distinguishes the two APIs/keys and BotFather. Explicit
JSON_STATUS_TRUE accepts literal boolean status only; explicit negative status
overrides positive fields. Additive migration222 widens the existing integration/
delivery checks, listed unreleased; no existing financial rows or Prisma columns
change. Run it before deploying the corresponding application.

Existing Social egress/Server Panel owns pay_callbacks. Root builder4 adds a
separate loopback10810 inlet in the same Xray service: IP-only public443, private/
reserved denial and catchall drop. Existing10809 domain-scoped rules stay intact.
Billing validates all DNS answers, pins the selected IP, then CONNECT/TLS verifies
the original panel hostname before constructing POST. Redirects are not followed;
Token remains inside TLS. Selected proxy/config failure cannot fall back to direct.
Settings are fresh and fail closed. Old helpers refuse the new purpose until the
owner upgrades through the existing installer. The Admin TLS probe sends no order.
Only guaranteed pre-POST failures use capped five-attempt backoff in existing
delivery/Operations; any possible POST/unknown acknowledgement stays UNKNOWN
without automatic replay. Current identity/merchant/module/permission checks stay.

SMS and Bale intake now enqueue pay.transfer-match in the same transaction as
accepted ORIGINAL_TRANSFER/CREDIT evidence, including valid duplicate intake.
Inline matching remains the immediate path. A worker recovering an interruption
calls the same Billing matcher/claims; it cannot credit fees, add a second Wallet
entry or bypass module-off/time evidence guards. Locked-rate USDT lacking trusted
payment time remains review-required. No new queue, matcher, identity or Wallet.
This closes future intake's commit-to-match gap; historical notice backfill is
not implemented. Existing manual/SMS/Bale once-only settlement remains authoritative.

Executed evidence so far: fresh222 migrations under an owned NOSUPERUSER role and
UID1000, private generated Prisma client; full npm run check passes before the
final durable-match addition (1148 site/53 connected/4 backup/14 Billing tests).
Final source TypeScript and eight scoped architecture/source/schema/money/money-UI/
security/audit/i18n gates pass. Final39 Pay/proxy units pass, including actual
trusted TLS-through-CONNECT, exact Host/Token/body, rejected certificates, redirect,
lost-response uncertainty, CONNECT/config failure before POST and no direct leak.
Final six native suites pass: pay-bot, pay-routing-operations, pay-bale-server,
pay-bale-collection, pay-private-merchants and pay-shared-checkout. They include
both source crash/replay recovery, module-off denial, manual/automatic competition,
principal/fee isolation, explicit boolean ACK, hosted BOT vs WEBSITE origins and
safe callback backoff/exhaustion/recovery. Final types and39 units reran after
aligning application reserved-IP denial with the root callback rules.

Actual Edge/Playwright verifies real merchant save and exact external creation
POST body, replay URL and JSON errors. Merchant bank-source/proxy APIs deny403.
Four merchant and four Admin1440/390 light/dark captures have no overflow, page
error or scoped axe violations; mobile-dark and desktop-light screenshots inspected.
The guarded Admin API exposes the dedicated purpose but rejects old-helper selection.
Owned preview keeps engineering background scheduling suppressed; for the browser
only, its native-control-plane rewrite is disabled in disposable runtime source
so Admin requests reach this preview's own guarded API, never the shared app3000.
No guard was bypassed. A safe temporary runtime-only guard trace was restored.
Initial failures were fixture/setup issues: manual fixture used dedicated instead
of GENERAL account purpose; old native-control-plane routing hit the shared app;
an unselected profile was needed to display the existing route editor; dev memory
restart interrupted a reload. Final Admin capture ran separately after restart.
A browser/native synthetic card collision was isolated without weakening the DB
identity constraint; all six native suites then passed together. Earlier actual
TLS test caught custom socket's wrong default Host/port; explicit443/Host fixed it.

Pinned real Xray26.10.31 archive hash verified; run-test accepts builder4 output.
Running actual Xray with a recording local upstream routes publicIP443 only,
rejects private/metadata/IPv6-reserved/port80/arbitrary-host CONNECT, and keeps the
old inlet from inheriting this capability. No external provider traffic.
Deliberate removal of the recovery enqueue fails the new native crash assertion;
removal of negative-status rejection fails units. Both restored; focused units pass.
Scoped Semgrep (one repo rule) and redacted Gitleaks report0 findings; this is not
a claim of a comprehensive security audit. Doctor two components0 errors and four
reviewed existing form/state/complexity warnings; no rule suppression.

Operational boundary: public GET to the supplied panel returns403 JSON
`status:false,msg:token invalid`; proves reachability only, not successful ACK.
No financial POST, real token, real bank/SMS/Bale account or external fulfillment
was exercised. Actual callback success profile, root helper upgrade, live queue,
phone filter/forwarder, private GoOmni2.4.2 account login and verified original
numeric @bam_bmi identity still require secure server commissioning and a small
real canary. A link to GoOmni is not a bundled live collector/login. Three-field
SMS cannot independently attest sender/time and cannot alone settle locked-USDT
purchase without valid time evidence. First successful shared financial claim
wins; strict upstream chronological arrival ordering is not promised.

Rollback: deselect pay_callbacks before reverting helper; roll back application
as one slice, retain widened222 checks and all payment/unknown-delivery history.
Never re-send UNKNOWN simply because the worker restarted. Safe ignored evidence
and helpers are in var/pay-bot-readiness; no credentials belong in Git.

Cleanup verified: stopped the preview as its own UID after root could not inspect
its /proc/cwd, then removed only the resolved owned runtime, NOSUPERUSER database/
role and named setup/archive helpers. Verified their absence. Verified Windows
tunnel command line before stopping it and deleting private fixture/TLS/archive
files. Safe reports/screenshots remain ignored. Shared app3000 HTTP200; no shared
data, other checkout, production setting or installed root helper was changed.

## Admin-owned bank sources and setup guides — 2026-11-26

Owner asks for an actionable SMS Forwarder POST/URL/body guide, exclusive Admin
control of automatic approval, and a discoverable way to connect their personal
Bale account on the server. Continues7812d969 in `.mobocom/pay-account-domains`,
same feature branch; no new schema, dependency, release or live connection.

- Admin Settings adds source-guide navigation and clarifies platform-owned cards,
  fee terms and once-only shared confirmation. `sms-forwarder-guide` is always
  visible, including empty sources. Selected existing/new sources determine the
  exact HTTPS `/sms-forwarder/{sourceId}` URL and bank code. POST, application/json,
  literal `{msg}`, JSON copying, source selection, sender filtering and phone
  permissions are documented. The existing one-time new secret is reused only in
  memory; existing secrets are never retrieved, stored in browser storage or put
  in URLs. EXTENDED/Bearer remains distinct; its timestamp-free/USDT limitation is
  retained. [Operator guide](../../MOBOCOM_PAY_SMS_FORWARDER.md).
- Merchant terminal UI now shows read-only automatic status. Creating a terminal
  defaults to false; any merchant/machine attempt to send `baleEnabled`, including
  false, is rejected403 `PAY_AUTO_ADMIN_ONLY` on create/update. Terminal active
  control remains available. Existing Admin merchant/terminal commands (current
  permission, exact ownership/version, note and strict audit) alone change those
  flags. Existing persisted settings and financial history are preserved; no
  blanket production disable. Deploy updated clients/server together: cached old
  create payloads containing the removed flag are intentionally refused.
- `bale-setup` explains private GoOmni2.4.2 installation/login, immutable account
  binding, original @bam_bmi numeric sender verification, per-source signed webhook
  destination and server environment template, then Admin gateway/grant setup and
  live acceptance. Admin-only bale-status adds optional safe panel navigation via
  `MOBOCOM_PAY_BALE_PANEL_URL`: HTTPS without credentials/query/fragment. No server
  fetch or management proxy is added. Missing/invalid/unknown panel state is explicit;
  merchant endpoints never expose it. This is a link to an installed private
  connector, not embedded personal login or automatic connector provisioning.
  [Pinned upstream contract](https://github.com/mimalef70/goomni/blob/v2.4.2/README.md)
  and [server guide](../../../tools/pay-bale-server/README.fa.md).

Actual evidence: fresh221 migrations in an owned NOSUPERUSER DB, private generated
Prisma client and nonroot TypeScript pass. Native pay-private-merchants,
pay-bale-server and pay-bale-collection pass, including forged owner toggles,
Admin control, safe panel URL/permission, SMS/Bale/manual races, replay and fee
separation. Restoring the old merchant self-toggle implementation deliberately
fails the new rejection assertion; source restored and all3 suites pass again.
47 related units pass with no .env/DB credentials; eight architecture/source/schema/
money/money-UI/security/audit/i18n gates pass. Semgrep/Gitleaks scoped scans0 findings.
Doctor six React files0errors/five warnings: existing Bale status complexity/
duplicated table, small settings lookup/form semantics and guide conditional state
complexity reviewed, no rule suppression.

Real Edge/Playwright proves empty guide, source creation and one-time JSON clipboard
content, exact existing HTTPS URL/code, no old-secret recovery, configured panel
link and fixture-simulated missing-panel state. Four1440/390 light/dark view pairs
have no overflow/page error and eight scoped axe checks0 violations; screenshots
inspected. Merchant has no automatic controls; forged toggle and direct source/
Bale status GETs all403. Initial exact-label locator and synthetic session claims
were corrected; light surface text/dark badge contrast defects found by axe were
fixed. A browser transport-mock DNS error exposed only a disposable synthetic
cookie in tool output; isolated signing secret/sessions were rotated immediately,
mock changed to a captured safe fixture, final complete flow passed. No real secret
or provider account was involved. A scratch mutation .ts file was removed before
the final generated-client typecheck. Detailed ignored reports: `var/pay-auto-setup/`.

Live phone forwarding, real Bale login/bank identity, signed bank traffic and
outage recovery remain commissioning steps. No hosted workflow, production build,
PR, deployment or provider send was run. Rollback only this slice's UI/server
controls together; keep prior219–221 migration/history. Owned synthetic database,
NOSUPERUSER role, runtime, preview, verified tunnel and private fixture/TLS files
were removed; absence verified. Named source archive cleanup finished separately
after the UID1000 cleanup's archive permission error. Safe reports/screenshots stay
ignored locally; shared app3000 HTTP200, other checkouts/data unchanged.

## Public Pay and account control — 2026-11-26

Continuation after806b8ed0 in `.mobocom/pay-account-domains`, same feature branch.
Owner explicitly supersedes the public-Pay/enrollment closure and empty-only
account deletion. Chosen erasure policy preserves shared financial facts without
personal details. [Scenario and boundaries](../../specs/pay-public-account-control/SPEC.md).

Public `/pay` now composes the existing Site theme header/footer with a scoped
MoboCom/SDS product page, services, process and FAQ. `/pay/apply` accepts an existing
canonical signed-in account's business name, optional HTTPS website and note into
PENDING only. Management still activates; request creation grants no terminal,
key, payment or wallet credit. Existing module settings expose title, description,
SEO and application availability. The existing Site menu editor can add the Pay
preset; saved operator menus are not silently overwritten. Public `/pay` can be
indexed; capability/private subpaths remain private/no-store/noindex. The merchant
layout checks access before rendering the shell: guest, denied, pending and
suspended receive a standalone, responsive access card, not a disabled dashboard.

Identity owns `admin-account`, `account-erasure` and their small domain/erasure
parts. `/admin/users/[id]` adds mobile/name/optional email edits, explicit Admin
phone verification, new/generated password, five per-user login switches and
all-device revocation. Every mutation uses current staff hierarchy/permission,
Origin, strict secret rate limit, reason, exact account revision/CAS and strict
transactional audit. Old/new contact aliases' outstanding OTPs and reset links
are invalidated. Every provider and current session rechecks policy. Recovery
finalization rechecks current global/per-user policy and claims its challenge and
password update together; self lockout is refused. Existing passwords never leave
storage; generated passwords are returned once and never audited.
Existing second-factor verification precedes final recovery commit: a later
policy/conflict refusal may consume that TOTP step/backup code, requiring a fresh
proof; it cannot authorize a refused password reset. No provider delivery was tested.

Explicit deletion is full-access-only, refuses self deletion and requires a fresh
server-authenticated impact preview, exact identifier, reason and acknowledgement.
It terminally erases account PII/credentials/profile and owned private activity,
scrubs retained order/invoice/receipt/form/customer facts and merchant delivery
credentials, deactivates merchant/SMS endpoints, and preserves exact financial
states, amounts, paid proofs, hashes and other customers' balances. A banned,
nonlogin reference User remains for shared FK/provenance; this is intentional,
not physical deletion of financial history. DB guards prevent reactivation,
new owner insertion/rebinding and stale form/order/invoice PII restoration.
Money guards allow only narrowly defined erased-owner redaction, never arbitrary
state/amount changes or no-delete bypass. Files use a committed manifest and the
existing queue; shared references survive, symlinks fail closed and retries keep
the manifest. Local cleanup failure returns `cleanup:QUEUED` after committed erase.

Unreleased additive219–221 are listed in the release manifest and both schemas;
deploy with their writers after a verified coherent backup. No version/1.7.22
seal changed. Roll back presentation/account commands independently only while
retaining these data-safe columns/guards; an erased account needs a coherent
pre-erasure DB/file restore, not an old binary. Pause account/merchant writes and
outbound workers while commissioning these changes. An already dispatched external
request cannot be recalled. Domain/provider resources and operator-provisioned
Bale connection secrets require existing operational decommissioning; historical
unlinked files/backups follow existing retention and are not claimed purged.

Executed local evidence so far (isolated DB/runtime, UID1000/NOSUPERUSER): fresh
219/220 plus221 on populated owned fixtures; generated-client TypeScript; canonical
`npm run check` without `.env` or DB credentials1142/53/4/14; eleven native PG checks
(`account-control`, `account-erasure-files`, `pay-public-account`, `admin-users`,
`global-authentication`, `identity-otp`, `google-login`, `pay-private-merchants`,
`pay-merchant-account`, `pay-settlement-center`, `pay-webhooks`). Audit rollback,
stale/Origin denial, old/new OTP aliases, disabled recovery, terminal/rebinding,
paid merchant/settlement preservation and callback snapshot removal are exercised.
Deliberately broken policy and retained private recipient each fail the native
check; source restored and passing checks repeated. File checks use synthetic
temp files only, including shared reference, symlink refusal and retry.

Actual Edge/Playwright public/access/request tests pass1440/390 light/dark, no
overflow/page errors; eight scoped main axe checks have0 violations/incomplete.
Account profile/policy/password/generation/revoke and stale409/draft recovery pass
in the browser;1440 both themes,390 both themes and768 dark checked. Account and
deletion-preview scoped axe0; Enter/Space/Escape and focus restoration checked.
Native dialog Tab did not focus background controls; full focus-visible probe was
inconclusive, so no blanket accessibility certification. React Doctor eight files
has0 errors/eight warnings: existing loading flag, guarded async-dialog lifecycle,
intentional error-body reads/form preventDefault and component complexity reviewed.
Scoped Semgrep0 findings/errors. Redacted Gitleaks reports the already tracked RFC
6238 Base32 test vector in account-security.test.cjs; no new credential found.
Ignored detailed reports/screenshots: `var/pay-public-accounts/`. Final browser
activation of the pending application returned200 and ACTIVE customer saw the
mobile merchant workspace. Exact deletion preview/acknowledgement of an additional
synthetic customer with Order/Invoice returned200, navigated to users and detail
GET returned404. Initial final-navigation attempt had a preview transport failure
after DELETE200; retained fixtures/owned preview were restarted and the full flow
passed. No production transport claim. Follow-up native check proves stale form
PII restoration is refused and explicitly owned BusinessPurchaseProof rows vanish
without deleting another customer's review; file test proves proof blobs removed.
The existing Admin menu editor's Pay preset adds to its draft in the browser,
with visible feedback and no overflow; it was not published in that probe.
The only new HTTP contracts are same-process: application POST returns the
existing apiOk `{ok:true,data:{status}}` envelope; Admin account GET/PATCH returns
its typed view/revision (generated password only in that password response), and
deletion preview/DELETE uses the existing Admin response envelope. Unknown fields,
stale revisions, permission and Origin failures are covered by native integration
tests. Public/mobile v1/v2 payment contracts and events are unchanged; no second
Identity, Pact/provider or OpenAPI surface is introduced.

Cleanup completed: verified owned synthetic DB/role/runtime absent, task preview
and verified Windows tunnel stopped, named private sessions/TLS/source files
removed. Cleanup used UID1000 to inspect its own process (root lacked /proc read
permission); named archive cleanup was finished separately and absence verified.
Shared app3000 remains HTTP200. Screenshots/redacted reports remain ignored locally.
No production build, release upgrade proof, live send/delete, PR or deployment.

## Merchant account and section hosts — 2026-11-26

Authoritative `.mobocom/pay-account-domains`, branch
`feat/pay-account-section-domains-2026-11-26`, based on merged mainbac9e4aa/PR491.
This is a new local feature slice after stable1.7.22; no released assets/version
were rewritten, hosted workflow dispatched, destination deployed or provider called.

- Existing Billing merchant administration now permits canonical current
  full-access Admin to provision/activate/configure their own PENDING merchant.
  Restricted `mobocom-pay.manage` staff cannot self provision/manage. Notes,
  version claims, strict audit and current Identity/AuthZ checks remain; payment,
  receipt and settlement own-review refusals are unchanged. Enrollment never
  credits a wallet. `merchant-admin/access.ts` owns this narrow membership rule.
- `merchants.ts` accepts exactly one selector: normalized `phone`, `self:true`,
  compatible `userId` or exact `email`. Identity's existing readonly
  `findPhoneCustomer` accepts a transaction reader; missing/ambiguous accounts
  fail409. No user, OTP/verification claim or second identity is created.
- Admin directory/detail DTOs add phone; creation/search/list/detail present
  mobile instead of synthetic phone email. Full Admin receives a server-derived
  self checkbox. Existing Pay/SDS classes, typography and layouts are retained.
- Optional public first-party section hosts compose Site's existing routing
  owner and `/admin/sections`. [Routing details and limits](PERMALINK_MANAGEMENT.md#optional-first-party-section-hosts--2026-11-26).

Executed local evidence on isolated Linux Node22 UID1000, owned PostgreSQL
`mobocom_pay_test_accounts_20261126`/non-superuser role/all218 migrations:
`pay-merchant-account`, `section-hosts`, `pay-private-merchants`, `pay-bot`,
`pay-shared-checkout`, `pay-settlement-center`, `permalink-routing`,
`section-maintenance`, `current-account-consumers` passed. New account suite covers
self setup/activation/BOT integration, Persian/local/E.164 lookup, duplicate/missing
selectors/accounts, legacy lookup, no enrollment credit/new identity, restricted
staff/revocation and real own-settlement approval/completion refusal. Two older
suites initially failed because the private harness forced HTTPS cookie selection
on their HTTP fixtures; unsetting that harness override restored both unchanged
suites. Product assertions and security policy were not weakened.

`npm run check` passed without `.env`/DB credentials:1141 site,53 mock-connected,
4 backup and14 billing tests plus types/source/architecture/money/schema/security/
audit/i18n/migration gates. Seven initial proxy unit failures were missing new
owner exports in test doubles; those mocks were updated without changing assertions.
Scoped Semgrep/local rule and redacted Gitleaks on named changes each exited0,
zero findings. Independent read-only security review found partial host-form
commit and alias auth reachability; dedicated host-only save/auth guard fixed
both and real PG/browser cases exercised them.

Actual Windows Edge/Playwright against private TLS preview3142 and the owned DB:
full Admin self create/activate; Persian phone create; own BOT terminal and saved
integration/API endpoint; hostname syntax disable, foreign-host422/preserved draft,
valid save/reload; real alias root/main paths/private/auth boundaries. Eight views
(merchant form and host settings,1440/390,light/dark) had no horizontal overflow
and zero scoped WCAG A/AA/2.1 axe violations; screenshots were visually inspected.
Restricted Pay staff had the phone form without self toggle; keyboard Tab reached
business name, direct self enrollment and section-host writes both returned403.
Its initial browser fixture incorrectly stored permissions as JSON rather than
canonical CSV; correcting only that synthetic role restored the expected UI.
Page exceptions were zero. Main session absence was checked on the actual browser
request Cookie header: Playwright's `context.cookies(alias)` suffix filter included
the host-only main cookie and was not a valid transmission assertion. Initial
automation also assumed201 creates were200 and exact labels excluded wrapped
select option text; corrected fixtures/locators, not application behavior.
React Doctor on four affected components exited0; new handler-only state warning
was fixed with a ref, and section recheck retained only two pre-existing complexity
warnings (the detail panel retains its existing complexity warning).

Private logs/screenshots/reports are ignored under `var/account-domains`; no real
bank, SMS, Bale, Telegram callback or customer transaction was exercised. DNS/TLS/
same-app virtual host commissioning remains an operator task. No production build
or destination upgrade is claimed for this feature. Rollback removes optional
host assignments and reverts this additive slice; preserve all Identity and money
history. Owner merges/deploys; no PR is implied by local completion.

Final continuation: regenerated/checked the14-document shipped AI knowledge;
AI/navigation/content-controls246/246 passed after that documentation sync.
Final scoped Semgrep and redacted Gitleaks again exited0/zero findings. Verified
owned preview process group/TLS tunnel, synthetic DB/role, runtime and private
credentials were removed; local ignored screenshots/logs retained. Runtime and
DB absence were checked; preserved shared app3000 returned HTTP200. Other root/
worktree changes, released1.7.22 assets and destination data were untouched.

## PR490 publication receipt — 2026-11-25

Owner explicitly requests a PR for all work to this point. Fetched current
origin/main9b345399 and proved it remains an ancestor. No existing open PR for
the branch; pushed feat/pay-webhooks-settlement-center-2026-11-25 and opened
[PR490](https://github.com/WebNetData/MoboComCMS/pull/490) targeting main, ready for
owner review. Product commits are f53945dd,8fc1bf16 and879848b3, followed by this
documentation receipt. The PR body records scope-specific local evidence,
migration217's matching-writer/backup/write-pause requirement, at-least-once
receiver dedupe and unverified live receiver/bank/chain/full-build boundaries.

Publication-only verification: clean aggregate git diff/check, main ancestry and
redacted Gitleaks on77 committed named files; .serena, ignored fixtures and private
artifacts excluded. Existing native/type/browser evidence was inspected, not
rerun or represented as production acceptance. GitHub connector transport failed;
the installed gh CLI created and verified the PR. No source change, hosted workflow
dispatch, merge, deployment, provider action or reviewer message performed.

## Merchant drawer and canonical support — 2026-11-25

Owner requests phone/tablet hamburger-opened side menu like account/Admin,
professional grouped merchant navigation, support tickets and lasting engineering
rules. Continue8fc1bf16 in authoritative .mobocom/pay-bale-verification,
feat/pay-webhooks-settlement-center-2026-11-25. Local implementation only; no
PR/push/deploy/hosted workflow, real financial/provider or notification action.

- MerchantShell retains private presentation and canonical session. Shared
  ShellNav/useShellGroups render the menu from merchant-menu's typed entries;
  flat PayNavigation derives the same entries for compatibility. No copied
  permission resolver or group renderer. Finance/business/integration groups,
  support and account footer use scoped SDS/MoboCom styling, icon tiles, selected
  links, persistent expansion and current-link scrolling. Registered the shared
  menu SVG icon in the existing typed icon catalog (not a second icon system).
- At<=1100px the persistent sidebar hides, header has a44px named hamburger,
  expanded/controls/dialog state and a right-side native modal. Larger screens
  keep the272px sidebar. Drawer supplies independent scrolling/safe-area padding,
  named close/Escape/backdrop handling, page inertness and overflow restoration;
  route/history changes and desktop resize close it. Native focus restoration
  and containment are used, no manual trap. Browser chrome can receive boundary
  Shift+Tab focus; attempts to focus background content remain blocked. Motion
  is finite180ms opacity/transform, disabled under reduced motion; no large blur.
- /pay/merchant/support passes existing MerchantEntry/module/merchant gate,
  then composes canonical TicketCenter. Tickets/messages/UserId/Support APIs and
  department staff permissions are shared with /dashboard/tickets. Copy explains
  shared history and selecting the appropriate configured department. No ticket
  schema, duplicate inbox, login, financial guard or API changed. A MOBOCOM_PAY
  department was created ONLY in the disposable test DB to exercise existing
  configurable departments; no production department was provisioned.
- Actual reuse exposed global CSS collisions: generic admin toggle span flex
  stretched icon tiles; scoped merchant rules fix32px tiles and active glyph
  contrast. Canonical ticket small-ID/selected-filter colors were too weak in
  light mode. Existing dashboard-tidy blanket button.is-active colored selected
  tickets bright blue and obscured their metadata; exclude TicketCenter from
  that generic rule so its owner retains its presentation. Two narrowly scoped
  canonical ticket text rules improve contrast in both entry points. No account/
  Admin shell structure or protected public visual/URL was replaced.
- FRONTEND_QUALITY now records the owner's required hamburger/side-menu pattern,
  complete styling for every affected state, existing menu/permission owners,
  keyboard/focus/resize acceptance and supported native controls. Architecture/
  decisions/map/ledger/spec/workstate updated together; no parallel design guide.

Executed evidence (ignored var/pay-bale-20261124/pay-menu-*; isolated copied
Next3140, synthetic canonical accounts, NOSUPERUSER task PostgreSQL, UID1000 and
own generated Prisma217 client; no project .env):
- Fresh all217 migrations PASS (no new migration). Registered
  pay-private-merchants + support-page-problems native PG checks PASS.
  Final TypeScript PASS;8 scoped architecture/source/schema parity/money schema+
  UI/security/Audit/manifest gates PASS. Seven affected React files: Doctor0
  errors/1 reviewed warning about an onClick on native dialog. It handles only
  the native backdrop; Escape and a named close button provide keyboard access.
  No rule suppressed or interactive role incorrectly added to the dialog.
-41 actual browser captures: closed shell and open drawer at320/390/768/1024/
  1100 light/dark and desktop1440 light/dark; eight additional merchant views at
  1440 light/390 dark, owned Support thread, same ticket in account and return
  navigation. Main or active dialog WCAG2A/AA/2.1AA axe0, no viewport overflow or
  page errors. Desktop/mobile menu and support screenshots visually inspected.
  Existing custom-mobocom presentation SHA remains
  be7ebaf639a6969952b96bf4c30a22957f7556a48e4e654528ac8468543ac1df.
- Real native modal open/close, Escape/backdrop, focus restoration, blocked
  background focus, group persistence across reload, link navigation and desktop
  resize/scroll recovery PASS. Separate normal-motion/browser-history check
  verifies180ms duration, back navigation closes and restores page scrolling.
  Extra desktop probe verifies the active support link and exact32px icon tile.
- Same persisted owned ticket/message read from both Pay and account, other
  user's ticket absent/403-or404, anonymous tickets401 and private Pay support
  guest gate verified. Seeded messages use DB fixture writes, never notification
  commands. Ticket creation/reply delivery not newly certified; owners unchanged.
- Earlier harness assumed boundary Shift+Tab must stay in document; Chromium
  correctly moved focus to its chrome. Corrected the assertion and separately
  proved background inertness. Real CSS collisions/contrast failures were fixed
  and full browser checks rerun, not ignored. Icon registry omission was caught
  by TypeScript and fixed in the canonical catalog.

Rollback: revert this presentation slice while retaining8fc1bf16/f53945dd and
migration217's financial writer. Existing tickets/data/settings are preserved;
Pay support is an additional presentation only. Optional dedicated support team
is configured through current Admin departments/roles. No whole-site rollout,
email/SMS delivery, production verification or new financial capability claimed.
Scoped security PASS: local one-rule Semgrep10 affected TS/TSX files and redacted
Gitleaks21 named feature files, no findings; no whole-repository certification.
Cleanup completed: verified task Next3140 group and TLS tunnel stopped; exact
task DB/role removed, private session/env/body/presentation/TLS fixtures/archive
cleaned and dedicated builder stopped. Shared original app readiness/session200.
Screenshots/redacted reports retained ignored locally; no private fixtures staged.

## Financial data presentation repair — 2026-11-25

Owner supplies the prior settlement screenshot and rejects the flat, apparently
unstyled information grid; requests consistent visual quality across the platform.
Continue local f53945dd, authoritative .mobocom/pay-bale-verification,
feat/pay-webhooks-settlement-center-2026-11-25. Local frontend repair only;
no push/PR/deploy/provider action, API/financial owner or migration change.

Verified audit/direction: the CSS was loaded, but eight unrelated facts shared one
auto-fit grid, tiny same-weight values, no clear destination/review grouping and a
bare receipt link. Merchant settlements lacked PaymentLedger's labelled mobile
rows; separate raw receipt IDs duplicated the list. Prior axe/overflow success
was insufficient aesthetic evidence. Product: merchant settlement operations;
character: precise/calm; world: financial ledger; moments: source/fee/net and the
two independent reviews; signature: distinct net-transfer cell. Existing SDS/
MoboCom tokens, Persian type, public theme and protected presentation retained.

Implementation:
- SettlementDesk retains the existing command/loading/filter/batch owner and
  public address. Its internal card/approval/actions parts show a clear identity/
  status header, three separated money facts with isolated amount+asset, wallet/
  schedule panels, actual approval IDs/times and a distinct action footer.
  Full destination remains visible in its own monospace LTR block. Selected
  requests receive a visible border. Completed/rejected rows cannot be selected
  for an inapplicable batch; server authority and state/version claims unchanged.
- SettlementDesk.module.css replaces the flat grid with scoped semantic surfaces,
  consistent spacing, explicit row/cell borders and 760px/600px layouts. Existing
  finite200ms transform/opacity hero entrance/reduced-motion handling retained;
  no animation library, gradient/theme replacement or financial counter effects.
- Pay.module.css styles only Pay tables/details: readable headers, aligned values,
  44px disclosure controls and grouped dt/dd panels. PaymentLedger.module.css gives
  financial tables a consistent header/edge/row rhythm, value wrappers and mobile
  label/value composition. SettlementTable now uses the same supported responsive
  table pattern. Existing explicit table/row/cell roles preserve semantics when
  CSS switches visual layout; they are not new interactive widgets.
- Merchant receipt/report download is a styled action INSIDE that settlement's
  details, with exact request ID in its accessible name. Removed the duplicate raw
  ID link list and its dead CSS. Existing private GET attachment path unchanged.
- FRONTEND_QUALITY records the owner's platform-wide quality requirement for
  future continuations: a border around a flat grid is not sufficient, expanded/
  selected/error/empty states require visual inspection. No assertion that the
  whole platform has already been audited; this slice reviews all18 Pay routes.

Executed evidence (ignored pay-ui-* under var/pay-bale-20261124; copied private
Next3140, own synthetic identities/data, native NOSUPERUSER PG and UID1000, no .env):
- Fresh217 migration setup PASS; registered pay-settlement-center and
  pay-shared-checkout connected checks PASS. No backend/money edits after these.
- Final types PASS,8 architecture/source/schema parity/money schema+UI/security/
  Audit/manifest gates PASS. React Doctor4 affected files:0 errors/53 reviewed
  warnings. Baseline original tables alone32 role warnings; current tables49
  (same intentional explicit native table semantics extended to the mobile
  settlement table);4 existing settlement form complexity/preventDefault warnings.
  Extracted card/approval/actions and Desk have0 diagnostics. No rule suppression.
- Actual44 final browser captures: Admin settlement and merchant settlement/
  payment expanded-detail pages1440/390 light/dark; remaining15 merchant/Admin
  pages1440 light/390 dark; queue error/retry and empty states. All relevant main
  surfaces axe WCAG2A/AA/2.1AA0 violations, no viewport overflow or page errors.
  Admin card desktop/mobile/light/dark crops and expanded merchant ledger visually
  inspected against owner screenshot. Presentation SHA remains
  be7ebaf639a6969952b96bf4c30a22957f7556a48e4e654528ac8468543ac1df.
- Real synthetic requested/scheduled/awaiting-second/approved/paid/rejected facts
  rendered. Keyboard Tab/Shift+Tab focus and selected border verified; same first
  reviewer denied, independent second approved, recorded reference completed via
  the new card callbacks. Available wallet balances unchanged after completion;
  pending reservation projection correctly decreases by the completed1 USDT.
  Final read-only continuation verifies persisted approver IDs/status/reference;
  financial actions were NOT replayed after a development HMR reload. Merchant
  and denied staff direct Admin calls403. Download links retain per-row context.
- Corrected two real contrast regressions found by axe: muted secondary money
  on a focused gray row, and empty-state secondary text on the page surface.
  Keep text on supported surfaces; no blanket token darkening. Earlier harness
  assumptions about programmatic mouse focus, reserved projection remaining after
  PAID and the global Next route-announcer were corrected. Failed runs were not
  counted as successful full validations; actual successful phases retained.

Rollback: revert only this presentation slice; f53945dd and its migration217/
financial writer remain. No full build, live financial transfer or outside-Pay
visual acceptance claimed. Next continuation follows the same evidence-driven
quality bar on each affected platform owner, preserving protected public designs.
Scoped security PASS: local one-rule Semgrep4 affected TSX files and redacted
Gitleaks13 named feature files, no findings; not a full security certification.
Cleanup completed: verified task Next3140 group/TLS tunnel stopped, exact private
DB/role removed, session/env/body/presentation/TLS fixtures/archive cleaned and
dedicated builder stopped. Shared original app readiness/session both200. Screenshots
and redacted reports remain ignored locally; no fixture credentials are staged.

## Generic webhooks and settlement center — 2026-11-25

Scope: owner accepted recommendations1/2 after PR489. Authoritative checkout
.mobocom/pay-bale-verification, branch feat/pay-webhooks-settlement-center-2026-11-25,
base owner-merged main9b345399. This is local implementation; no push, PR, deploy,
hosted workflow or real provider/chain action. Prior records below remain historical.

Owners and files:
- Billing domain/pay-webhooks and server/pay/webhooks/{admin,delivery}, credit,
  outbound and thin bot transport retain one financial owner. PAID+paidAt+Wallet
  facts are re-read before an immutable payment.paid v1 raw JSON/hash/event ID
  and Operations job intent are committed with credit. Exact stored order/total/
  contract fee/net credit only; no early collection proof or payer private fields.
- Per-terminal encrypted generated key is shown once on creation/rotation; URL
  and version are claimed. Worker uses HMAC-SHA256(timestamp+'.'+raw body), stable
  event/body, unique attempt ID,8 attempts per cycle, exponential delay,120s lease
  and125s durable recovery. UNKNOWN history retains interrupted deliveries;
  an old completion token cannot overwrite a subsequent attempt. No delivery
  command changes money or fulfillment. Receiver MUST deduplicate event ID.
- Current module/API/merchant/User/terminal/global standing/section/maintenance/
  endpoint authority rechecked before each claim. Account's canonical section
  resolver accepts an opt-in fresh read which fails closed on read failure;
  no new AuthZ resolver. DNS all-answer public check and pinned HTTPS/TLS transport
  extracted from bot: no redirect/proxy/query credential,5s DNS/12s request/16KiB
  response bounds. Remote body/errors and credentials never enter history/Audit.
- Changed config pauses old bindings. Explicit redelivery requires current
  delivery AND endpoint versions plus replay acknowledgment. Same immutable event
  rebinds current URL/key; each completed attempt retains its historical target.
  Admin may pause/replay under mobocom-pay.manage, never read a signing secret.
  Independent25-row endpoint pagination and current delivery-binding projection
  avoid losing access past the original100-row directory bound; last20 attempts
  are displayed while all attempt rows remain stored.
- Existing settlements address split into quotes/request/decisions/validation;
  settlement-center parts own profiles, queue/batches and receipts. Profile
  address/asset/network/owner immutable; label/active version-claimed. Requests
  snapshot profile ID/version/label and exact destination. Legacy inline requests
  and idempotency fingerprint are preserved without optional new fields.
- UTC scheduledFor up to30 days reserves the source asset immediately at accepted
  quote/fees. Before due: approve/pay denied, reject releases original asset once.
  New Settings settlementApprovalThresholdRial defaults0 and applies to new
  requests only, freezing threshold/revision/dual flag from quote Rial amount.
  First dual approval stays REQUESTED; a different currently authorized staff
  member moves it APPROVED. No merchant self-review. SQL freezes approval IDs/
  times and schedule/profile/policy facts; state+version claims fence races.
- Admin due/scheduled/second/approved queue, max25 unique per-item approve/reject
  results, individual paid reference, owner/staff-only JSON or escaped HTML
  attachment. Receipt distinguishes unpaid state from recorded transfer; nonce
  CSS, private no-store, sandbox CSP and print styles; it never executes payment.
- Merchant/Admin route/navigation/settings/UI use existing SDS semantic tokens,
  Persian typography, scoped CSS and both themes. Native labelled forms, explicit
  reserve-now/fees/network review, local-time→UTC schedule validation and live
  quote expiry; safe one-time-key clipboard feedback. Finite200ms opacity/transform
  entrances respect reduced motion. Protected public presentation retained.
- Both Prisma schemas + manifest add217, new registered pay-webhooks and
  pay-settlement-center native fixtures; standalone pay-center-upgrade.connected
  requires an EMPTY disposable database. OpenAPI1.10 adds signed callback schema,
  session-only operational routes and existing settlement optional fields.

Executed local evidence (ignored reports under var/pay-bale-20261124/pay-center-*
and pay-webhooks-*; isolated copied Next3140, synthetic canonical users, UID1000,
NOSUPERUSER PostgreSQL, own generated Prisma5.22, no project .env):
- Fresh all217 migrations PASS. Standalone pay-center-upgrade.connected PASS on a
  second exact disposable database: deploy216, seed requested/approved/paid legacy
  settlements and reserved IRR/USDT balances, deploy217. All prior columns/amounts/
  states byte-equivalent; no invented approvals, old approved request completable.
- Registered pay-webhooks PASS: atomic intent/HMAC, private key and remote-body
  exclusion, duplicate paid event, immutable payload and attempt targets,
  acknowledged replay/current-config race,8 retries, fresh cross-client section
  revocation/Admin pause, crash/unknown lease and stale completion fencing;
  deliberate Audit exception after intent proves credit+intent rollback. Final
  added directory pagination verifies nonoverlapping pages/current bindings.
- Registered pay-settlement-center PASS: immediate reserve/schedule/idempotency,
  stale profile/ownership/immutability, direct SQL before-due denial, exact once-only
  rejection release, concurrent first approvals/independent second review in app
  and SQL, changed policy preserves old snapshot, individual completion/reference,
  legacy no-version approval, receipt privacy and batch per-item stale outcomes.
  Final legacy pay-assets/pay-shared-checkout/pay-bot PASS; earlier same-slice
  pay-bale-collection PASS. Existing bot+SMS pure32 tests PASS; no live DNS receiver
  or bank mock result is represented as external acceptance.
- Final TypeScript noEmit and8 architecture/source/schema parity/money schema+UI/
  security/Audit/release-manifest gates PASS. Spectral0 findings, oasdiff reports
  no breaking changes; tracked center-smoke.hurl12 actual HTTPS requests PASS:
  secret-free overview, schedule queue, owner receipt JSON/HTML headers, visitor/
  staff/merchant denial, replay acknowledgment, bad Origin/private URL and no
  bulk-paid command. Browser also verifies one-time key/reload, profile rename,
  real scheduled USDT reserve, independent two-Admin approval and paid receipt.
- Actual19 functional themed/mobile/state captures plus16 final four-route
 1440/390 light/dark captures: main WCAG2A/AA/2.1AA axe0, no viewport overflow or
  page errors. Final screenshots visually inspected. Existing custom-mobocom
  presentation SHA be7ebaf639a6969952b96bf4c30a22957f7556a48e4e654528ac8468543ac1df
  retained. No Storybook project exists; no new preview framework installed.
- React Doctor9 affected components:0 errors,8 reviewed warnings. Existing Admin
  branch complexity/settings array lookup; settlement component complexity and
  intentional client API form preventDefault; incidental metrics/table JSX
  similarity across separate views. New hydration-time/clipboard/selection-loop
  warnings fixed without suppression. One-rule scoped Semgrep and redacted named-
  diff Gitleaks clean; this is not a whole-repository security certification.
- Earlier harness failures corrected: migration IF/CASE syntax, fixture IBAN/
  nonexistent historical paidAt column, Audit fault hook action, API guide YAML
  flow-comma quoting, Hurl expected receipt title/default422, directory synthetic
  channel and coexistence counts. A failed command was not counted as passing.
  Graphify source graph was absent; source/Serena evidence used, no graph proof.

Release/rollback limits:217 adds state guards requiring the matching settlement
writer, so an old application-only rollback is NOT safe for settlement writes.
Owner release must pause settlement writes/workers, take a verified backup, apply
manifest migration and deploy matching source before resuming. Disable webhook
endpoints/new scheduling/dual-threshold to halt new work; retain all money/events/
profiles and the compatible writer. Full downgrade requires coordinated restore
or a separately reviewed forward compatibility migration, never drop money rows.
No real receiving service, Bale/SMS source or chain payout is commissioned here.
An already claimed outbound HTTP request cannot be retracted by later revocation;
at-least-once handling is mandatory. Receipt records staff-entered reference, not
independent bank/chain verification. Next step is owner review/PR, then private
deployment and synthetic receiver/retry/receipt commissioning with real secrets
kept outside Git/chat.

Cleanup completed: verified private Next3140 process group and task TLS tunnel
stopped; exact task DB/role and second upgrade DB removed. Session/env/body/source/
presentation/TLS fixtures and archive cleaned, public SQL scratch removed, dedicated
builder stopped. Shared original app readiness/session both200; shared database
and protected presentation preserved. Scoped security scanned38 source targets and
61 named feature files, no findings. No live credentials or screenshots with keys
are staged.

## Publication receipt — 2026-11-25

Owner explicitly requested a PR for all work to date. Fetched origin/main at
d7f15d6f, confirmed base ancestry and clean aggregate diff, then pushed
feat/pay-approval-workspace-2026-11-25 and opened
[PR489](https://github.com/WebNetData/MoboComCMS/pull/489) targeting main, ready for
owner review. It includes7c85cdfa (approval/fees/multi-Bale),41b8ec46 (SMS Forwarder)
and aa6489b3 (merchant UX), plus this publication record. Scoped executed evidence,
reviewed warnings, migration216 and live commissioning boundaries are in the PR
and the slice records below. No source changed or tests rerun for publication.
No merge, deployment, provider action or hosted workflow dispatch performed.

## Merchant panel visual upgrade — 2026-11-25

Owner explicitly requests a more professional, attractive merchant panel with
advanced styling/motion. Continues local41b8ec46 in .mobocom/pay-bale-verification,
feat/pay-approval-workspace-2026-11-25; local implementation, no PR/push/deploy.

Audit/direction: existing financial owners and visual identity are sound; equal
weight summaries, dense controls and weak balance/action hierarchy limit scanning.
Use the existing MoboCom/SDS semantic tokens and Persian typography: a distinctive
asset balance, quiet precise financial summaries, real daily receipts and accessible
merchant actions. Native controls, existing statuses/URLs and private shell remain.
No theme replacement, financial/business rule, API, dependency or migration change.

- MerchantShell/WorkspaceHeader retain their public addresses; header additions are
  merchant-only. Sidebar gains clearer selected state; mobile has scrollable44px
  navigation targets. Skip-to-content now actually focuses main (tabIndex=-1).
- Dashboard.module.css scopes forms, responsive auto-fit fields, aligned search/
  status/CSV and pagination to the merchant. Loading is a static structural skeleton
  with status; errors offer real retry and never show fabricated balances.
- Overview delegates balance, trend and recent payments to three focused parts.
  The main asset balance preserves separate IRR/USDT values and valuation age,
  prominent create/settle actions and a restrained static ledger-ring texture.
  Gross, pending, actual net and platform fee remain distinct server projections.
  Latest5 payments use actual status, customer collection and net credit; pending
  credit is explicitly estimated. No invented performance percentages or activity.
- Chart selection is local display state with native labelled day select, exact
  Rial values/counts and accessible daily table. SVG is decorative; BigInt scales
  only a bounded quotient to chart coordinates. Zero/empty and single-day shapes
  are guarded. Two finite200ms opacity/translate entrances plus short press/hover
  feedback respect reduced motion; no loops, scroll handlers, blur or money tween.
- Existing Unslop, baseline/accessibility/motion, UI/UX and selected Vercel guidance
  were applied under MoboCom/SDS identity. No Storybook configuration or stories
  exist in this checkout; actual page/state browser evidence is used rather than
  installing a second preview/component framework.

Executed evidence: isolated copied Next preview, synthetic canonical merchants and
NOSUPERUSER disposable PostgreSQL; reports/screenshots ignored under
var/pay-bale-20261124/merchant-style-*.

- Fresh216 migrations and registered pay-assets/pay-shared-checkout native checks
  PASS. UI flow creates a persisted pending payment and copies its actual URL;
  USDT/BSC quote shows fee and requires network acknowledgement. Neither action
  writes another credit: balance and paidCount unchanged before/after UI actions.
- 36 final captures cover all7 merchant routes at1440/390 light/dark, empty active
  IRR merchant, daily table, created-link feedback, quote review and Admin settings;
  plus2 loading/error/retry captures. Relevant main surfaces axe WCAG2A/AA/2.1AA
  zero violations, no viewport overflow or page errors. Theme/layout screenshots
  inspected against4 actual before captures. Original custom-mobocom presentation
  SHA be7ebaf639a6969952b96bf4c30a22957f7556a48e4e654528ac8468543ac1df retained.
  Chart day selection/focus/table, native labels, keyboard skip, reduced-motion
  contexts and finite normal animation verified. Headless native dropdown arrow
  selection was unreliable; only actual focus/Tab and selectOption result are
  claimed, not a fabricated keyboard arrow-selection pass.
- Anonymous overview401 and merchant Admin overview403 verified. Existing guards
  remain owners. Initial harness broad text/heading selectors, unsupported/wrong
  Admin request verbs and native-select assumptions were corrected; the real skip
  target defect was fixed and rerun. Read-only reviewer found no concrete blocker.
- Final TypeScript and8 scoped architecture/source/schema parity/money schema+UI/
  security/Audit/manifest gates PASS. React Doctor10 components:0 errors,39 reviewed
  warnings. Baseline HEAD copies also39: overview complexity warning eliminated;
  form handlers, settlement complexity/Date.now and intentional table roles retained.
  A project-analysis duplicate-table-header candidate matches unchanged existing
  tables across unrelated modules; no cross-domain abstraction or rule suppression.
  New balance/trend/recent parts have no diagnostics. CSV download anchors retained.
- Scoped local one-rule Semgrep10 TS targets and redacted Gitleaks19 final named
  feature files clean. No whole-repository security/build certification claimed.

Cleanup completed: verified private Next group/TLS tunnel stopped, exact task DB
and role dropped, synthetic session/source/body/env/TLS/presentation/private files
and source archive removed, dedicated builder stopped. Shared readiness/session200.
Remaining: owner review/merge/deployment; no production or live-provider acceptance
claimed. Rollback is the UI commit only; existing financial rows, source config,
API contracts, module enablement, migration216 and prior commits are preserved.

## SMS Forwarder three-field intake — 2026-11-25

Continues local7c85cdfa in authoritative `.mobocom/pay-bale-verification`, branch
`feat/pay-approval-workspace-2026-11-25` / owner-merged main d7f15d6f. Owner supplies
exact `{sms:"{msg}",bank:"bankmeli",token:"generated"}` and requests simultaneous
SMS/Bale/manual once-only credit. This slice is local; no push/PR/deploy/workflow.

- Billing owns the additive `POST /api/payment/mobocom-pay/sms-forwarder/{id}`.
  Strict duplicate-key-safe three-field UTF-8/body validation, current per-source
  constant-time encrypted credential, bank/mode/operator/module/availability gates,
  Origin and strict source/IP limits feed the existing durable notice/matcher.
  Source ID plus normalized decoded bank/SMS hash excludes token/version/time;
  retries preserve the first immutable receipt timestamp even after source edits.
- `domain/pay-sms-source` stores explicit FORWARDER_V1 in a version2 wrapper in
  existing templateJson. Plain six-field old storage remains EXTENDED_V1; old
  Bearer/four-field endpoint and create/PATCH callers retain their contract.
  Admin returns a generated token only on creation, plus fixed bank code, HTTPS
  URL and exact JSON copy controls. No token in query, GET list, Audit or storage
  outside existing encryption. Accounts/templates/flags use existing Admin owner.
- No fabricated sender, phone message ID or original bank/device timestamp.
  Immutable SMS_FORWARDER_* notice codes and Audit SERVER_RECEIPT distinguish the
  evidence. Review detail labels server receipt accurately. Delivery/confirmation
  timing excludes forwarder notices, including debit/rejected notices; unavailable
  time is null, never a zero-latency delivery claim.
- SMS/Bale/manual converge on existing invoice lock, state claims, Serializable
  settlement and Wallet idempotency. First valid approval wins; later proof/review
  cannot add another principal, platform fee, top-up, merchant credit or fulfilment.
  Customer top-up is principal only; adjustment and merchant fee remain separate.
- Locked USDT acquisition still requires original-time proof: collection command,
  credit guard and migration216 exclude SMS_FORWARDER_CREDIT alone. Valid simple
  intake ACKs received/reviewRequired/PAY_PURCHASE_TIME_REQUIRED without money.
  Bale/extended SMS or an independently approved timely receipt can resolve it.
  Migration `20270402120000_pay_sms_forwarder` only replaces the existing deferred
  links function; manifest updated, no model/column/data rewrite or history reset.
- Operator must filter exact bank sender in the phone app and forward fresh
  incoming messages only. A previously unseen old SMS has no distinguishable
  original timestamp in this contract; unique amount tombstones cannot prove the
  age of an unrelated historical deposit. This limitation is explicit in UI/docs.

Executed local evidence (task-owned copy, synthetic accounts, NOSUPERUSER isolated
PostgreSQL; ignored reports/screenshots under `var/pay-bale-20261124/smsf-*`):

- Fresh full216 migrations PASS. Registered native `pay-bale-collection
  pay-shared-checkout pay-assets` PASS after final source changes: exact3 auth/bank/
  key/mode/schema, JSON/whitespace retry, version-independent original timestamp,
  preacceptance/expired notices, debit/rejection, time-basis/null latency, SMS-first,
  Bale-first, manual-first and concurrent3-way single principal/fee/top-up; USDT
  exclusion and legacy four-field/multi-Bale/merchant exact-once regressions.
- Pure SMS/template/collection13 tests PASS. Final TypeScript noEmit PASS; scoped
  architecture/source/schema parity/money UI+schema/security/Audit/manifest8 gates
  PASS. Spectral0 findings; oasdiff no breaking changes (OpenAPI1.9 additive).
  Tracked `sms-forwarder-smoke.hurl`6 actual HTTPS requests PASS (first/retry, wrong
  bank/key/schema/Origin). Playwright actual HTTP additionally checks permission,
  no-secret GET, mode preservation and normalized retry.
- Browser6 actual captures: setup light/dark1440/390 plus mobile monitor/review.
  Axe WCAG2A/AA/2.1AA scoped surfaces0 violations, no overflow/page errors. Generated
  URL/token/JSON clipboard checked; screenshots mask token and JSON. Images inspected
  locally; same approved custom-mobocom presentation SHA be7ebaf639a6969952b96bf4c30a22957f7556a48e4e654528ac8468543ac1df.
  Initial harness locator/preset/Windows clipboard-newline failures corrected;
  no product financial behavior was weakened to pass them.
- React Doctor3 affected components:0 errors,1 reviewed existing high-complexity
  TransferReviewCase warning (only time label changed there). Scoped local one-rule
  Semgrep15 TS targets clean and redacted Gitleaks31 final named files clean; this
  is bounded evidence, not comprehensive security certification.
- Deliberate removal of the application USDT notice-code guard in owned runtime:
  migration216 constraint rejects the simple-only proof, transaction rolls back,
  original runtime bytes restored with SHA checks. Prisma5 deferred-COMMIT handling
  did not surface the expected rejection in the first harness; forcing constraints
  IMMEDIATE inside the test exposed SQL23514 and the corrected fault run passed.
  Unmodified app rejects earlier with PAY_PURCHASE_PROOF. Do not describe the first
  failed fault assertion as a production money write.
- Populated215-function→216 migration replay PASS with actual reconciled legacy
  USDT Wallet credit and synthetic invoices/payments/sources/notices/collections:
  byte-identical history, new proof guard installed. This is a function upgrade
  check, not a simulated deployment or whole-schema production upgrade.

Remaining: owner deployment applies migration216; real Android app sender filter,
`{msg}` JSON escaping, foreground/background delivery, actual Bale account login
and live bank receipts have not run. No real provider/chain or shared production
DB changed. Next commissioning uses new source/token copied securely in Admin,
enables both sources on the card-transfer gateway, then controlled fresh SMS/Bale/
manual order and replay checks. Never forward SMS history or share tokens in chat.
Rollback: disable source/auto incoming via existing Admin, preserve all rows/amount
reservations and richer sources; do not reverse216 or downgrade to code that
cannot read version2 templateJson. Feature removal needs a forward compatibility
change. Cleanup completed: verified owned Next process group and loopback TLS
tunnel stopped; exact task DB/NOSUPERUSER role removed; one-time synthetic source
credentials, body/env files, browser/presentation fixtures, TLS keys and source
archive removed; dedicated builder stopped. Shared readiness/session both200.

## Merchant approval workspace and fee isolation — 2026-11-25

Owner requests more professional merchant UX, centrally operated automatic Bale/
SMS confirmation, explicit duplicate-approval feedback and platform-only fees.
PR488 was owner-merged as main d7f15d6f. Current checkout remains
`.mobocom/pay-bale-verification`, new branch `feat/pay-approval-workspace-2026-11-25`.
Local implementation; no new PR/push/deploy or hosted workflow in this slice.

- Existing Billing/Pay invoice lock, Serializable transaction, state claims,
  canonical Wallet and separate adjustment journal remain the financial owner.
  Automatic matching now re-reads the collection after its invoice lock. Receipt
  review/replay returns original confirmation method/source and explicit Persian
  already-paid feedback after current permission/no-self guards. Reviewing a paid
  receipt records its review without another credit; repeating it is idempotent.
- New `pay/payment-view` centralizes the existing projection and held-receipt
  filters. Manual pending receipts remain UNDER_REVIEW after expiry in lists,
  counts and checkout. The actual PAID quote outranks a newer unpaid renewal;
  canonical bank journal proof is labelled BANK, reviewed notice BANK rather than
  automatic staff action, and automatic SMS/Bale preserves its original source.
- Displayed customer amount includes actually collected service fee; principal-only
  manual approval does not invent that fee. Contract fee, collected service fee
  and USDT rounding are separate from merchant credit. Overview shows credited
  Rial cost and platform fee separately, preserving legacy statistics. Native
  cases prove credited amount plus platform fees equals customer collection and
  that only principal reaches customer top-up/merchant proceeds.
- `domain/pay-bale-sources` adds bounded server-owned `MOBOCOM_PAY_BALE_SOURCES`
  (1..32, duplicate-key-safe, <=64KiB) with explicit per-source instance/account/
  numeric bank peer/destination/operator/signing key/flags. Ambiguous IDs/instances/
  alias-account or bank mappings fail closed. New query `?source=ID` selects ONLY a
  configured source; its HMAC and original-message identity are still verified.
  Legacy env/endpoint remains supported. Current authority and frozen quote binding
  are rechecked through context/proof; ingress, gateway readiness, status and
  monitoring use the same registry. Secrets and personal sessions are never exposed
  to merchant UI or stored in Gateway credentials. No new identity/service/table.
- Pay receipt queue gains real bounded counters/filter, gross/fee/net and original
  proof details, paid-review guidance and server feedback. Merchant ledger uses
  readable mobile rows and exact fee/credit breakdown. Overview separates platform
  share; Admin lists each server source safely with its dedicated path/readiness.
  Finance receipts also displays the canonical already-paid message. SDS tokens,
  existing theme/shell/motion and protected public surfaces remain authoritative.
- Versioned machine APIs retain closed PENDING/PAID/EXPIRED statuses. Held payments
  return PENDING plus optional `reviewStatus:UNDER_REVIEW` in v1/v2; native UI keeps
  UNDER_REVIEW. Idempotent payment creation uses authoritative invoice projection;
  CSV encodes structured confirmation as JSON. OpenAPI1.8/Hurl updated additively.
  No schema change or migration beyond existing215.

Executed evidence:

- All215 migrations on an empty disposable NOSUPERUSER PostgreSQL; UID1000 runtime,
  no `.env`. Final registered native suites `pay-bale-server`, `pay-bale-collection`,
  `pay-shared-checkout`, `pay-assets`, `pay-bot` all pass, including after populated
  browser fixtures. Two independent Bale sources, wrong endpoint key, missing ID,
  disabled/malformed registry and source privacy; bound-bank and changed-instance
  denial; old quote approved after renewal; manual/automatic/late/concurrent/replay
  paths; exact principal top-up, USDT rounding, strict Audit rollback and no second
  Wallet/payment. Sixteen scoped pure cases pass in Linux; host lacked
  `typescript-api`, so no dependencies were installed to fake a host pass.
- Full TypeScript and eight architecture/source/schema/money/security/Audit/release
  gates pass. TLS Hurl8 verifies two-source status/privacy, isolated signatures,
  late manual-first notice, repeated auto-first receipt and forbidden reviewer;
  v1/v2 held-state compatibility passes. Spectral0 and flattened oasdiff explicitly
  reports no breaking changes (exit0 alone was not treated as absence of findings).
- Actual Playwright22 responsive light/dark captures at1440/390: overview, ledger,
  held filter, receipt queue/review feedback, two-source configuration and Finance
  receipts. Axe0, horizontal overflow0 and final page errors0. Real Admin review
  and replay leave merchant balances/paid count unchanged. Finance's development
  reload interrupted one capture pass; its remaining four views and interaction
  were completed in a fresh browser context against the warmed route.
- Doctor5 affected components:0 errors/44 reviewed warnings.32 concern explicit
  table/row/cell roles retained for the mobile display:block accessibility tree;
  other warnings cover existing Finance locale/fetch/image-dialog behavior,
  component complexity, repeated financial markup and native CSV anchors. No rule
  suppression; actual browser/a11y checks complement the diagnostic review.

Fixed findings rather than waiving them: receipt-filter contrast, a worker's
encoding-corrupted new Persian strings (restored with UTF8-safe patches), fixture
dedicated-card alias/update refusal, an old connected test's empty-history count
assumption, winning-quote/source/gross display issues, and closed machine-status
enum compatibility. Existing ledger states/amounts were preserved. Graphify has no
local graph; Serena initial-instructions request did not complete, so exact source
and local architecture gates supplied the navigation evidence.

Guidance applied: repo MoboCom audit/spec/develop/contracts, Unslop/UI Skills,
UI/UX Pro Max and selected Vercel rules under SDS/FRONTEND_QUALITY. No new runtime
dependency or independent financial platform. Native logs, screenshots and reports
are ignored under `var/pay-bale-20261124`.

Operational boundary: this is a server-owned GoOmni integration, not an Android
app or a claim that bot tokens can read personal chats. Real card-owner account
login, original numeric @bam_bmi identity, delivery/recovery and SMS Forwarder
payload must still be commissioned privately on the actual server. The updated
operator guide describes multiple connections and distinguishes configuration
readiness from live delivery. No live bank/Bale/SMS or chain transfer was run.
Rollback: disable automatic sources/gateways first, preserve all evidence, quotes,
amount tombstones and credit history; reverting UI/adapter code never deletes or
recredits money. A return to single-source configuration needs explicit mapping.
Final safety evidence: two deliberate runtime-only faults (crediting gross including
service fee, accepting a replaced frozen source instance) were detected by the
connected collection suite. Exact source bytes were restored and its baseline
passed again. Scoped one-rule Semgrep21 source files and redacted Gitleaks41 named
files report no findings; not a whole-product security certification.

Cleanup completed for the verified private Next group, Windows TLS tunnel, exact
disposable DB/NOSUPERUSER role, sessions/API-key env/signed bodies/TLS files and source
archive; dedicated builder stopped. Initial shared readiness/session check hit its
6s warmup timeout; the separately recorded30s retry returned200 for both endpoints.
No production build/live source test or hosted workflow dispatch. Screenshots,
reports and redacted fault logs remain ignored; root/autonomous work is preserved.

## General channels and selected merchant USDT credit — 2026-11-24

Owner authorizes website/Instagram/channel/standalone collection beyond bots and
selected merchants receiving purchased internal USDT, with later Rial or crypto
settlement and independently configurable network fees. Continues local56a0b7a6
in `.mobocom/pay-bale-verification`, `feat/pay-private-merchants-2026-11-24`,
base mainb93879bc. This slice is local; no push/PR/deploy or hosted workflow.

Implemented owners and contracts:

- Billing `domain/pay-channels` and existing merchant/terminal commands add six
  channel types. Instagram/channel/standalone merchants need no artificial website;
  website/bot return-origin guards remain. Standalone checkout has no forced return.
  Existing generic machine API and polling serve all channels. The merchant creates
  a per-order link, sees the amount/credit and copies it without entering checkout.
  This is not an evergreen multi-customer page or an outbound social publishing API.
- Admin `credit-mode` requires current version, reason, acknowledgment and existing
  management/no-self guards; applies to future payments only. Canonical Wallet owns
  both IRR and USDT withdrawable provenance. USDT's existing two-decimal meaning is
  explicit; legacy ordinary USDT is preserved and never becomes withdrawable.
- Billing `pay/assets` uses approved canonical FX only, with configurable age,
  immutable quantity/rate/time/source/beneficiary/rounding/terms snapshots. The
  verified payer explicitly accepts internal credit for the named merchant before
  instructions. Rounding down to0.01 USDT and retained Rial remainder are disclosed.
  Strict canonical credit and DB links require exact currency/amount/provenance and
  consent; Audit rollback and concurrent/repeated proof cannot mint a second credit.
- Acquisition expiry is not renewable. USDT uses bank/manual collection with timely
  attested event/notice or a timely submitted approved receipt; held receipts remain
  under review after expiry. Online methods lacking trusted payment-time evidence
  are not offered for USDT; ordinary IRR provider checkout retains existing methods.
- Existing quote/reserve/review/release flow carries explicit source asset and an
  immutable fee/rate snapshot. Separate Wallet balances/reserves and dated Rial
  valuation appear in merchant/Admin views. Stale valuation is unavailable, never
  another spendable balance. Per-rail fee currency/percentage/flat/cap is explicit.
  BSC (Binance-Peg BSC-USD) and Ethereum routes default off; EVM destinations need
  explicit network acknowledgment. Quote precision6 is separate from ledger2 and
  BSC contract18; no raw-chain decimal reinterpretation, private keys or RPC sender.
- `/api/v2/pay/[...resource]` is a thin adapter to the same owner and key. New
  networks/source assets use v2; v1 keeps its three-rail catalog/closed quote enum,
  returning `PAY_API_V2_REQUIRED` for new quote types. Bot adapter remains v1.
  OpenAPI1.7 and `assets-smoke.hurl` describe the connected contract.
- Migration215 `20270401120000_pay_channels_assets` is listed in the release manifest
  and both Prisma schemas. Locked incremental backfill retains prior payment/quote/
  reservation amounts, legacy writer defaults, money-state constraints and owned
  immutable-row triggers. New immutable credit/source fields and deferred exact
  Wallet/collection links extend the existing financial constraints.
- UI stays within Pay SDS tokens: selected asset balance, source/network/fee quote,
  explicit purchase summary and acceptance, shareable order link, channel forms and
  Admin controls. Protected public themes and compact bank-checkout CSS unchanged.

Executed evidence (disposable PostgreSQL, NOSUPERUSER / runtime UID1000, no `.env`):

- All215 migrations fresh; populated214-to215 upgrade preserves ordinary2.35 USDT,
  IRR proceeds/reservation/quotes and immutability; old-writer default checks pass.
- Registered `pay-assets.connected.cjs`: real canonical sessions/channel guards,
  exact12.34 USDT acquisition and5678 Rial remainder, consent/SQL proof denial,
  settings/rate change snapshot retention, strict Audit rollback, duplicate and
  concurrent credit, BSC fee cap/network/address, competing source reservations,
  idempotent rejection, separated balances and stale FX. Timely manual receipt
  approved after expiry credits exactly once at the agreed quantity.
- Extended `pay-bale-collection.connected.cjs`: USDT consent/expiry cap, SMS notice
  and receipt hold/replay produce exactly200 minor USDT once; previous IRR cases
  remain. Existing `pay-shared-checkout`, `pay-bot`, `pay-private-merchants` pass.
  Twenty-seven routing/bot units pass. Three runtime-only faults (100x USDT amount,
  removed fee cap, bypassed consent) are detected; original bytes restored.
- Full TypeScript and eight architecture/source/schema/money/security/Audit/
  release gates pass after the v2 adapter. Actual TLS Hurl12 requests pass, including
  v1 catalog/rejection, v2 standalone purchase/poll, unauthenticated denial,
  BSC/USDT quote, missing network acknowledgment denial and actual1.00 USDT reserve.
  Spectral0 errors; flattened oasdiff0 breaking changes. Unflattened four allOf
  optionality warnings disappear after merging the response branches.
  JSON Schema examples also validate exact decimal input, required source-specific
  amount and independent quote response fields; an over-escaped v2 amount pattern
  found in final review was corrected before the final contract lint/diff pass.
- Actual Playwright33 responsive captures at1440/390, light/dark: merchant asset
  views, channel creation, BSC quote/reserve, Admin settings and persisted currency
  change, public purchase/acceptance and copied real checkout link. Axe0, document
  overflow0, final page errors0. Final Doctor15 components:0 errors/21 reviewed
  complexity/draft/native-form/CSV warnings; no suppression. Scoped one-rule Semgrep
  (41 source files) and redacted Gitleaks (61 named files) have no findings (not a
  full security audit). Final focused browser check proves editing a destination
  clears network acknowledgment and disables submission; v2 API guide is visible.

Initial test issues were corrected, not waived: migration record-field branch,
populated upgrade's concurrent-index runner, premature collection-proof lookup,
duplicate purchase price presentation, settlement detail's accidental undefined
payment link, browser readiness selectors and v1 enum compatibility. Source-only
Graphify was unavailable in this checkout; source/owner/static gates were used.
An old screenshot was detected during final review; the owned Next preview was
restarted and all33 final captures were rerun against current copied source. The
focused acknowledgment assertion now waits for action completion rather than
reading the still-busy submit button immediately.
Raw logs, Doctor reports and33 captures remain ignored under `var/pay-bale-20261124`.
No production build, live bank/Bale/SMS/bot traffic or real on-chain payout tested.

External transfer still requires staff review and an actual out-of-platform transfer
before its reference is recorded; a reference alone is not chain verification.
Commissioning needs approved FX, per-network configuration and live-source testing.
Rollback before activity may revert this slice; after USDT activity disable new
acquisition and retain the upgraded ledger, obligations and active reservations.
Never downgrade to IRR-only runtime or revalue past USDT at a replacement rate.
Final cleanup passed: verified private Next process group and Windows TLS tunnel
stopped; exact disposable DB/NOSUPERUSER role, private sessions/API-key env/TLS files
and source archive removed; task builder stopped. Existing shared app readiness
and auth-session endpoints both200. Ignored screenshots/reports/helpers remain.

## Merchant workspace visual refinement — 2026-11-24

Owner requests a more professional merchant/Admin appearance using Unslop,
Open Design, Figma SDS, MengTo and Taste guidance. Continues local1e96aa10 in
`.mobocom/pay-bale-verification`, `feat/pay-private-merchants-2026-11-24`,
base mainb93879bc. Local code/documentation commit in Git; no push/PR/deploy.

Direction: a Persian financial workspace; available proceeds lead the page;
neutral SDS surfaces with the existing accent; aligned ledger figures and clear
units; short functional motion. Protected public themes are outside this slice.

- MerchantShell now uses a quieter header, explicit active navigation, compact
  scrollable mobile navigation, sticky desktop sidebar and readable private-area
  note. Existing login/logout/theme/account/skip-link behavior remains. Page
  headings show the actual business name instead of repeating the brand mark.
- Overview uses a primary balance surface, grouped financial ledger, existing
  payment/terminal/report shortcuts, a real-data chart with its accessible daily
  table, useful zero-data state, settlement stages and configuration status.
  Numbers retain exact BigInt formatting; currency is visually separate. Calendar
  formatting explicitly uses Persian locale/Tehran timezone. No synthetic figures
  are inserted into product UI, and configured bank feed is not claimed live.
- Admin merchant directory/detail are parallel on desktop and sequential on mobile;
  selection has an explicit jump link. Provisioning closes its native form after
  success; profile/fee editing uses native progressive disclosure and retains its
  version-keyed reset. Required reason/ack, all existing actions and Audit history
  remain. Corrected statistic-label contrast on the new surface.
- Owned files: `components/pay/{merchant-shell,workspace-header}` plus scoped CSS,
  `dashboard/{index,overview,Overview.module.css}` and
  `admin/{merchants,merchant-detail,Merchants.module.css}`. No server/API/AuthZ/
  financial state/schema/dependency change; same Billing/Wallet owners.

Actually executed: all214 existing migrations on disposable NOSUPERUSER PostgreSQL,
`pay-private-merchants.connected.cjs` with real canonical sessions, full TypeScript,
architecture/source/schema/money/security/Audit/manifest gates and whitespace check
pass. React Doctor6 affected components:0 errors/3 reviewed warnings (existing
detail complexity and two native CSV download anchors; no suppression). Actual TLS
Playwright19 lifecycle/isolation/legacy/public-checkout captures +15 populated/
profile/report/recovery/keyboard captures +4 final authenticated theme/motion
captures: axe0, document overflow0, final page errors0. Viewports1440/1024/768/390/320;
both themes at1440/390. Verified200ms single entrance and no entrance under reduced
motion. Populated fixture used canonical bank reconciliation for3 payments/Wallet
credits and1 reserved settlement, after its explicit synthetic OTP boundary; no
live provider/SMS/Bale/bot traffic. Initial contrast/definition-list/link-affordance
findings were fixed; test selectors were scoped to actual API/render readiness.

Ignored before/after evidence: `var/pay-bale-20261124/private-*.png` (prior slice),
`visual-{browser,detail-browser,final-review}.json`, `visual-final-*.png` and
`visual-admin-selected-*.png`; raw Doctor/type/native logs alongside them. Preview,
verified tunnel, exact DB/role, private session/TLS/config files and source archive
removed; builder stopped. Shared app readiness/session both200 after a first6s
warmup timeout. No production build/live rollout or whole-site certification.

Guidance actually adapted: installed Unslop/UI Skills and selected Vercel render
rules; [Open Design dashboard](https://github.com/nexu-io/open-design/blob/5fdcc3db1e31bd4fa70f673041b78e87977507c3/design-templates/dashboard/SKILL.md)
for region hierarchy; [SDS semantic tokens](https://github.com/figma/sds/blob/05525f75192a3aa5d5690c5e41277ebd19d2efe1/src/theme.css);
[MengTo animation systems](https://github.com/MengTo/Skills/blob/e7df6eb7124095d6c7fbc71c8909f8896d061850/agent-skills/web-design/animation-systems/SKILL.md)
for restrained feedback; [Taste](https://github.com/Leonxlnx/taste-skill/blob/6c0b5c78f5d31776e2210305abaa210cdc0030bf/skills/taste-skill/SKILL.md)
for equal edges, real product data and browser inspection. No upstream app,
marketing-page template, random palette, external scripts or new UI framework was
installed. Local MoboCom architecture and validation override generic demo rules.

Rollback: revert this presentation commit, retaining1e96aa10 private-access and
Admin lifecycle behavior; no database rollback. Next: owner review/PR publication
when requested; live-source commissioning remains the earlier handoff's boundary.

## Private merchant workspace and Admin lifecycle — 2026-11-24

Owner asks to separate/private the merchant experience and retain full Admin
control, with deliberate professional RTL presentation. Continues owner-merged
PR487 (mainb93879bc), `.mobocom/pay-bale-verification`, branch
`feat/pay-private-merchants-2026-11-24`. Local implementation, no push/PR/deploy or
hosted workflow dispatch. The coherent code/documentation commit is recorded in Git.

### Behavior and owners

- `/pay/merchant` and its existing six named views are the canonical independent
  workspace. Scoped MerchantShell has its own header, navigation, responsive body,
  theme controls, account/logout and keyboard skip link; existing Pay components
  retain payment/terminal/report/bot behavior. Same canonical MoboCom login/session,
  no new identity/app/subdomain/database. SDS/MoboCom tokens, native controls and
  brief opacity/transform entry with reduced motion. No public visual redesign.
- Public `/pay` introduction/enrollment is removed and redirects to private entry.
  `/dashboard/pay` and known child URLs redirect to their new equivalent. Next may
  stream a redirect as200/meta; actual browser navigation is verified. Ordinary
  AccountShell no longer advertises Pay. Root menu/footer composition recursively
  removes merchant entry links (including same-origin absolute URLs); saved theme
  configuration is preserved. Payment capability URLs are retained. Robots/private
  headers/no-store include Pay, and the workspace metadata is noindex.
- Billing `merchantPortalAccess` uses current Identity/session/module/section and
  stored PayMerchant status on EACH page. Guests get a safe sign-in link to existing
  `/login?next=/pay/merchant`; ungranted/pending/suspended get safe status screens.
  Only ACTIVE merchants receive dashboard data. Merchant reads/commands and
  machine reads enforce active membership; hiding a menu is not the guard. A failed
  overview refresh clears stale dashboard data and offers retry.
- Public POST `/api/pay/merchant` explicitly refuses403 PAY_ENROLLMENT_CLOSED.
  Existing `enrollMerchant` is now Admin-only provisioning to an exact existing
  UserId/email, creates PENDING, forbids self provisioning, validates current
  active/unrestricted account/section and records strict Audit. No new user or
  money rows. Existing merchants and pending requests are preserved for review.
- Existing Admin merchants tab composes `merchant-admin` behind Billing Pay's
  public address: `merchant-directory` GET(page/q/status or id), POST(provision),
  PATCH(id/version/action/note). It supplies25/page search/status filters, profile,
  activation/suspension, default/override fee terms, auto-source grant, terminal
  active/auto flags, bot key/integration stop and last50 management Audit events.
  Owner UserId stays immutable. Origin/strict rate/body/session and the exact
  `mobocom-pay.manage` permission are canonical; settlement-only staff cannot manage.
- Each Admin mutation requires a reason, exact parent merchant version CAS and
  strict Audit in the transaction; UI additionally asks explicit acknowledgment.
  Source/terminal/bot controls retain original grants and bot version fencing.
  Stopping a bot replaces its old key hash with an undisclosed random capability;
  even reactivation cannot revive the old key. The owner explicitly rotates for
  a usable replacement. No plaintext replacement is returned to Admin or Audit.
  Profile domain edits cannot invalidate existing return/callback origins. No
  delete/purge, secret display, arbitrary callback destination or financial write.
  Parent merchant fencing composes current merchant commands/concurrency. Existing
  payment and fee snapshots/Wallet/settlement/proof remain their canonical owners.
- `src/plugins/mobocom-pay/manifest.json` adds the already-implemented monitor and
  review desk to the existing Finance menu. No new registry/navigation framework.
  No schema/migration/dependency changes. Public checkout/OTP/bank/callback and
  machine API URLs stay unchanged; ungranted overview and public enrollment are
  intentionally closed. OpenAPI description/operator docs reflect provisioning.

### Actual executed acceptance

- Disposable NOSUPERUSER PostgreSQL with all214 existing migrations, no .env:
  new registered `pay-private-merchants` passes with real signed sessions and
  current Identity/permissions: guest/ungranted/pending/suspended/other merchant,
  scoped manager versus settlement-only, self provisioning denial, exact lookup,
  duplicate refusal, stale version, strict Audit rollback, fees/reset, invalid
  domain, terminal scope/auto grant, bot revocation, user suspension/module off and
  zero new Payment/Wallet rows. Pure public navigation filtering is also exercised.
- Existing pay-bot, pay-routing-operations, pay-shared-checkout and
  pay-bale-collection connected checks pass. Legacy mobocom-pay passed separately
  on its required empty-settings disposable DB. Its fixtures now provision through
  Admin rather than self enrollment; financial assertions remain. No actual
  bank/SMS/Bale/outbound bot traffic or production DB touched.
-61 native unit cases pass across Pay bot/routing, navigation and SEO. Full
  TypeScript, architecture/source/schema parity/money-schema/money-UI/security/
  strict Audit/release-manifest gates pass. Extension registry generation verified;
  byte-only/generated unrelated changes were restored, no baseline reset. Final
  `generate-extensions.mjs --check` matches all7 registry files.
- Actual TLS Playwright19 final responsive/axe captures:1440 light/dark and390;
  Admin create→pending→activate, merchant portal, real terminal create, Admin stop
  terminal→suspend, ordinary and guest refusals, old deep-link redirect, no public
  account Pay links, unchanged bank checkout. New merchant shell (including header,
  sidebar/footer) and affected main views have0 axe findings/overflow/page errors.
  Extra390 browser check: failed overview hides stale panel, retry recovers,
  native keyboard skip link and full-shell axe0. Two final mobile captures verify
  guest versus authenticated header controls (logout only for a current session)
  with full-shell axe0. This is local synthetic evidence.
- Hurl private-merchants smoke7 requests pass (guest/section denial, safe/no-store
  directory, closed public enrollment, foreign Origin refusal, private/noindex
  workspace); Spectral0, oasdiff0 breaking schema changes. Enrollment/access policy
  intentionally tightened as requested, not described as unchanged behavior.
- React Doctor9 components0errors/14 reviewed warnings: existing AccountShell
  fetch/complexity, existing Admin complexity/table resemblance, new detail rendering
  complexity and keyed profile draft state. Profile key includes merchant.version,
  so saved/reloaded versions remount fields; no suppression. Final existing
  one-rule Semgrep over34 source targets and redacted Gitleaks over53 named files
  report0 findings; these are scoped checks, not comprehensive certification.
- Browser fixture corrections: proper heading level/terminal label and current
  compact-bank title; waiting for actual activation completion (PENDING already
  offered suspend); streamed legacy redirect asserted by navigation rather than
  assuming307. Initial dev preview restarted at its3GB threshold while compiling
  account routes; only the private preview was restarted with5GB, final run passed.
  Full-shell axe exposed low-contrast sidebar/footer text; scoped tokens corrected
  and rechecked. No global token/theme changes. Custom config hash remains
  be7ebaf639a6969952b96bf4c30a22957f7556a48e4e654528ac8468543ac1df.

### Limits and rollback

No production build/whole-site certification, real bank/Bale/SMS, native mobile
hardware or deployment claimed. Login uses existing Identity; this slice adds no
invitation-email sender or separate credentials. New admin controls do not send
funds, reset a user or reveal bot/provider secrets. Live source activation/recovery
remains the operational continuation after owner merge/deploy.

Rollback is an app revert or existing module disable; all merchant/financial/evidence
data remains. Returning to the old app also restores its public enrollment policy,
so keep that service closed operationally if reverting. Test-only source/runtime,
sessions/DB cleanup status is appended at completion. Root/autonomous work preserved.

Completion cleanup ran: verified private Next process group and host tunnel stopped;
exact test/legacy DBs and NOSUPERUSER role removed; private TLS/session/Hurl files
and source archive removed; builder stopped. Shared app readiness/auth-session
returned200. Synthetic captures/redacted logs remain ignored under
`var/pay-bale-20261124`. No production state was changed.

## PR487 publication — 2026-11-24

Owner requested publication of the completed monitor/reconciliation slice.
[PR487](https://github.com/WebNetData/MoboComCMS/pull/487) is open against `main`,
head `feat/pay-monitor-reconciliation-2026-11-24`, product commit16728f9c.
The following publication record changes documentation only. Local evidence and
live bank/Bale/SMS limits are preserved below; no tests were rerun for this record.
Owner merges/deploys; no merge, deployment or hosted workflow dispatch performed.

## Bank operations monitor and reconciliation desk — 2026-11-24

Owner authorizes recommendations1/2 after owner-merged PR486, verified merged
at main8a84ad1a. Authoritative checkout remains `.mobocom/pay-bale-verification`,
new branch `feat/pay-monitor-reconciliation-2026-11-24` from that main. This is a
local development slice; its resulting commit is in Git. No push/PR, hosted
workflow, production migration or deployment was performed.

### Implemented owners and behavior

- Billing `server/pay/transfer-operations` behind the existing Pay address owns
  the Admin monitor, evidence queue/search/detail and versioned decisions. Existing
  merchant bot-delivery operations/recovery, Settings, Identity, Audit, Gateway,
  Invoice, Wallet, receipt storage and fulfillment retain their authority.
- `/admin/mobocom-pay/operations` shows current SMS/Bale readiness, current binding
  last receipt and15min observed traffic,24h receipt/rejected counts, delivery p95,
  bank-backed confirmation p50/p95, review age/overdue requests and globally occupied
  permanent amount ranges for12 recent principals. Occupancy includes all banks and
  principals; expiry never frees capacity. Remaining capacity<=10% warns; zero
  refuses new allocation through the existing allocator. Manual confirmations
  without a bank notice have no invented latency. Quiet traffic is UNKNOWN live
  connectivity, never an online/offline assertion. No connector heartbeat introduced.
- `/admin/mobocom-pay/reconciliation` has independent25/page evidence/receipt queues,
  closed-case history, exact invoice-number lookup, explicit assignment, exact
  integer under/over difference, canonical receipt image/review and last50 Audit
  events. Client action forms require a reason and explicit financial acknowledgment.
  Admin layout, semantic SDS tokens, RTL, light/dark and scoped short motion are kept;
  no public checkout/theme design or dependency changes.
- Same-process typed Admin GET `transfer-operations`; GET `transfer-reviews` supports
  page/closed/receiptsPage, id, id+invoice, or collection. PATCH accepts exactly
  noticeId/version/action(assign|dismiss|confirm)/note and optional collectionId.
  `mobocom-pay.manage` gates all; ordinary invoice detail/decisions additionally
  require `invoices.manage`. Self confirmation is forbidden. Session/Origin/body/
  strict-rate limits reuse the existing HTTP/Identity policy. No machine/public API.
- Minimal PayTransferReview is an evidence disposition with CAS version, immutable
  terminal decision and restricted notice/collection/reviewer relations. Strict
  canonical Audit records notes/reviewer/time inside the same transaction. Dismiss
  has no money/refund effect. Under/over cannot settle; the operator records and
  pursues correction/refund externally. No guessed payer/partial credit/auto refund.
- A reviewed exact late notice may settle only an accepted, unpaid, eligible invoice
  with the same destination, frozen/current original source, current gateway and
  merchant/terminal grants. Evidence predating the quote/acceptance is refused.
  Existing `collection-proof` is shared by matcher and reviewer, including current
  CARD_TRANSFER auto/source revocation. REVIEWED_NOTICE uses the same invoice-first
  Serializable transaction, markInvoicePaid, principal/adjustment, Wallet/Pay net and
  fulfillment as AUTO/MANUAL. Migration214 widens only that proof and requires a
  confirmed exact non-self review; a deferred SQL constraint requires the review
  and payment to commit together. Migration DDL is transactional. Existing
  journal/time/binding guards remain.
  Existing213 data and global amount tombstones are preserved in both schema mirrors.

### Actual executed evidence

- Empty disposable NOSUPERUSER PostgreSQL applied all214 migrations. A separately
  isolated populated213→214 upgrade compared User/Bank/Gateway/Invoice/immutable
  quote/notice rows unchanged and found no fabricated review. No production DB used.
- Extended `pay-bale-collection.connected.cjs` passes: late admission, repeated
  refusal, Wallet TOPUP once, under/over application AND SQL refusal, immutable
  decisions, orphan-confirmation SQL refusal, stale CAS, source/module revocation, self confirmation, pre-quote
  evidence, pay-only role versus invoices.manage, exact-once receipt/reviewer/auto
  race, pool occupancy/latency/closed projections. Existing pay-shared-checkout,
  pay-bot, pay-routing-operations and pay-bale-server regressions also passed.
- Full TypeScript plus architecture/source/schema-parity/money-schema/money-UI/
  security/Audit/release-manifest gates pass. Doctor six affected components:
  0errors/3 reviewed warnings (existing Admin complexity/table resemblance and case
  rendering complexity). No full build/whole-site suite or live-bank test claimed.
- Real local TLS Playwright:11 responsive/axe captures at1440 light/dark and390;
  zero page errors/overflow/axe findings on final captures. Actual assignment of
  underpayment hides financial approval; dismiss, exact late confirmation and
  receipt approval persist. Scoped permission/foreign-Origin calls refuse. Extra
  browser check covers both SMS/Bale observations, failed refresh hiding stale data,
  retry recovery, empty/closed cases, no repeat financial action, keyboard and axe0.
  Screenshot review corrected stacked selection rows/contrast and meter meaning
  (remaining capacity, not a green full-occupied meter). Existing theme hash remains
  be7ebaf639a6969952b96bf4c30a22957f7556a48e4e654528ac8468543ac1df.
- `operations-smoke.hurl`9 requests pass: guest/section denial, safe/no-store reads,
  persisted confirmed state, cookie-only/foreign Origin denial and stale decision409.
  Scoped existing one-rule Semgrep0 findings and redacted changed-file Gitleaks0;
  no comprehensive security certification or new dependencies.
- Validation fixture corrections: Wallet status is DONE, source IDs must be native
  numeric/hash shapes, and an exhausted-pool fixture needs a one-slot policy. Initial
  browser selector used the wrong Persian thousands separator; corrected. Contrast
  failure on selected receipt text was fixed in scoped styles and rechecked.

### Remaining limits, continuation and rollback

Live personal-account Bale session/peer binding, SMS Forwarder payload/latency,
actual bank deposits/recovery and production rollout remain UNVERIFIED. Observed
traffic/readiness is not a transport heartbeat. This slice does not add partial
settlement, refund transfer or a real USDT collection rail. Operator activation
and live acceptance remain the next work after owner merge/deploy.

Rollback: turn off automatic source/gateway/module, preserve evidence, reviews and
amount tombstones; do not down-migrate or reuse old amounts. Local private runtime
and fixture cleanup is recorded below at completion; redacted logs/synthetic
captures remain ignored under `var/pay-bale-20261124`. Root/autonomous work preserved.

Completion cleanup ran: verified private preview/tunnel stopped; exact test and
upgrade DBs/NOSUPERUSER role removed; private session/TLS/Hurl files and source
archive removed; builder stopped. Shared app readiness and auth/session returned200.

## Pull request handoff — 2026-11-24

Owner requested publication through the current slice. [PR486](https://github.com/WebNetData/MoboComCMS/pull/486)
is open against `main` from `feat/pay-bale-verification-2026-11-24`. Product code
through5a86b7e1 includes the parser, original Bale intake, automatic card transfer,
SMS sources, receipt holds, destination controls and compact mobile/USDT display.
The subsequent handoff commit changes documentation only. Validation and live-source
limits remain as recorded below and in the PR. Owner merges/deploys; no merge,
deployment or hosted workflow dispatch was performed.

## Compact mobile checkout and USDT display — 2026-11-24

Owner asks for a professional exchange-style bank checkout whose normal mobile
view needs no vertical scroll, and a USDT equivalent labeled BSC/BEP20. Continues
local `feat/pay-bale-verification-2026-11-24` from2c9bea6e. No new schema migration.

### Current implementation

- `components/pay/bank-checkout.tsx` remains the address/controller; private
  `bank-checkout/{view,receipt-dialog}.tsx` owns the compact presentation and native
  accessible receipt dialog. Scoped `BankCheckout.module.css` uses existing MoboCom/
  SDS tokens, safe-area spacing, 44px actions and brief opacity/transform effects
  with reduced-motion support. Global theme/routes remain protected.
- One panel contains the exact Rial total, exact Toman equivalent, USDT equivalent,
  countdown/progress and primary destination. Invoice reference truncates, money
  wraps rather than clips. Fee details and optional configured destination details
  expand on demand. Only Rial amount and raw card have copy controls; visible
  "کپی ریال" and copy feedback identify the unit. Customer acceptance is retained.
- Receipt form opens in a native modal with focus containment/Escape/focus return.
  Closing during an upload leaves the request running and prevents another submit;
  successful persistence switches to UNDER_REVIEW and removes the timer. Main
  payment instructions/copy controls hide on a failed status refresh until retry.
- Canonical FX owner adds read-only `currentCurrencyRate`: approved stored USDT
  rate/source timestamp only, excluding held pendingRate; no provider call on the
  checkout path. Billing `domain/pay-usdt-equivalent.ts` converts the full collected
  Rial total using the existing Toman/unit contract and exact BigInt arithmetic,
  four decimal display rounding and a sub-0.0001 marker.
- Checkout DTO adds optional `usdt` (OpenAPI1.6), displayOnly=true, assetUSDT,
  networkBSC, standardBEP20, rateToman/asOf/manual/status. Missing/invalid/future
  rates give UNAVAILABLE; automatic rates over24h give STALE with no invented
  amount. Explicit manual/locked rates retain their timestamp and manual label.
  Existing `/admin/store/currency` remains the rate configuration owner. This is
  informational conversion, not a new crypto collection/settlement rail. Invoice,
  wallet, fee and payment proof amounts are unchanged.

### Executed evidence

- Disposable NOSUPERUSER PostgreSQL with213 existing migrations: new
  `pay-usdt-equivalent` and existing `pay-bale-collection` connected checks pass.
  Approved versus held rate, staleness and exact conversion tested; prior exact-once
  money/receipt/renewal/merchant-net regression remains passing with the new DTO.
- Dedicated USDT cases and aggregate Pay/parser cases pass (29 executions,
  27 distinct cases because the dedicated USDT file was also included by the
  aggregate wrapper). Final full TypeScript and architecture/source/schema-parity/
  money/security/Audit/release-manifest gates pass. No production build/whole-site
  suite or production/live-bank test in this slice.
- Actual TLS Playwright preview:12 scoped axe/responsive captures, no page errors,
  no horizontal overflow and exact viewport-height normal views:360×640,
  320×568,390×844 dark,1440×900. Configured extra destination fields collapsed,
  rate details, stale/missing rates, receipt hold and expiry also fit checked sizes.
  Clipboard values verified exactly; modal Escape returns focus; real receipt
  upload persists; failed status GET hides old payment instructions and retry
  recovers. Additional delayed-upload test verifies close remains available,
  repeat submission disabled, then receipt hold. Final320×568 capture checks both
  Rial/card clipboard values and two copy controls.
- Scoped Doctor0errors/5 reviewed warnings: guarded async/finally heuristics and
  view branching complexity. Spectral0 findings, oasdiff0 breaking changes;8 Bale
  HTTP regression requests plus1 new USDT-display Hurl request pass. Scoped
  existing one-rule Semgrep0 and redacted changed-file Gitleaks0.
- Initial browser findings corrected: grid min-content horizontal overflow, primary
  blue text contrast, narrow card-number wrapping and one-pixel all-fields overflow.
  Final no-scroll assertions compare scrollHeight≤innerHeight without tolerance.

Normal collapsed views were measured, not forced with page overflow:hidden.
Expanded details, the receipt form, keyboard, text enlargement or exceptional long
amounts retain natural scrolling/wrapping for accessibility. Native keyboard/real
mobile hardware and live rate-provider delivery are not claimed verified.
Synthetic source/rate values only; Custom presentation hash remains
be7ebaf639a6969952b96bf4c30a22957f7556a48e4e654528ac8468543ac1df.

Rollback: revert this presentation/read-only FX slice; existing payment/receipt
state and data remain. Owner merges/deploys; no push/PR/hosted workflow/deployment.
Task-only preview, DB/role and private fixtures are cleaned at completion;
ignored screenshots/redacted logs remain in `var/pay-bale-20261124`.

Completion cleanup ran: task preview/tunnel stopped, exact DB/role removed,
private TLS/session/Hurl files removed, builder stopped; original app readiness
and auth/session both returned200. Final diff check passes.

## Automatic card transfer, receipt hold and destination controls — 2026-11-24

Local implementation in `.mobocom/pay-bale-verification`, branch
`feat/pay-bale-verification-2026-11-24`, base main3679200b plus prior local
design/parser/source commits. Continues Billing/Pay/Wallet/Gateway, not a second
financial system. Owner corrections supersede the older source-only notes below.
No push, PR, hosted workflow, production migration or deployment in this slice.

### Implemented behavior and owners

- Existing CARD_TRANSFER has autoVerify, SMS/BALE selection, dedicated destination
  and autoDisplay. Only card is shown by default; bank/holder/account/IBAN are
  independently configurable. Amount is mandatory; only card and amount have copy
  buttons. Disabled destination fields are blanked server-side. A configured
  destination must actually exist before this gateway is offered.
- Billing `domain/auto-transfer.ts`, `pay-bale-collection.ts`, bounded SMS literal
  templates and `pay-bale-amount.ts` own validation. Melli old text dates/accounts
  do not select a payment; authenticated source binding plus exact CREDIT transfer
  amount does. Interest/debits cannot approve. No owner bank values copied into
  source/fixtures. Original strict parser is retained for optional bank dedupe.
- `server/pay/bale/collection-*` owns immutable globally unique amount allocation,
  disclosure acceptance, server deadline (default30, configurable5–120 minutes),
  immediate instructions and explicit fresh-amount renewal. Old tombstones never
  delete/reuse; a bounded amount pool can exhaust and refuses safely. Invoice
  validity can shorten its quote. PayPayment external-feed expiry stays immutable;
  only an already-linked automatic checkout with a valid scoped ticket continues
  through its separate quote deadline. A stored EXPIRED payment is not reopened.
- `server/pay/sms/*` plus existing personal-Bale intake persist immutable minimal
  evidence before matching. SMS has versioned operator-owned encrypted sources,
  stable message IDs, exact sender/template and original phone receipt UTC time;
  first delivery must be within5minutes. Bale checks original protocol time.
  Exact replays are acknowledged later; old first deliveries cannot steal a new
  quote. Source/owner/module/API/merchant/terminal revocation is checked currently.
- Receipt upload uses canonical PaymentReceipt/image storage and invoice-first
  Serializable locks: PENDING→UNDER_REVIEW, countdown and bank instructions hidden.
  Pending receipt holds survive deadlines and atomically block invoice VOID.
  Reject retains history; a new request can be issued. Manual/automatic approval
  share `collection-settle.ts` and markInvoicePaid/Pay credit/Wallet/fulfillment.
  Principal and separate IRR adjustment are journaled exactly once. Manual
  principal-only receipt records no phantom adjustment. Actual receipt Rial lives
  on the collection; canonical PaymentReceipt amount remains invoice principal.
- Gateway/account Admin, Pay settings/source manager, merchant grant and terminal
  opt-in extend current owners. Finance reports separate service-fee totals;
  merchant net remains unchanged. Pay and ordinary invoice views show receipt hold.
  Existing manual card transfer, compatible gateway callbacks and bot delivery
  remain canonical. Legacy MOBOCOM_PAY records remain compatible.
- Migration213 `20270330120000_pay_bale_collection` is registered, mirrored Prisma
  schema includes source/collection relations. SQL guards exact principal/fee/
  notice or reviewed receipt proof, global tombstones, immutable facts, source
  version claims and final receipt holds. Existing defaults remain GENERAL/off.
- OpenAPI1.5, Bale/SMS Hurl scenarios and Persian
  `tools/pay-bale-server/SMS_AND_COLLECTIONS.fa.md` document the operator contract.
  Existing Custom theme config hash stayed
  `be7ebaf639a6969952b96bf4c30a22957f7556a48e4e654528ac8468543ac1df`.

### Actual local evidence

| Check | Executed result |
| --- | --- |
| Native PostgreSQL | Empty212 then populated212→final213 under NOSUPERUSER task role. All preexisting User/Bank/Gateway/Invoice/Merchant/Terminal/Pay fields compared unchanged; new defaults off. No production DB used. |
| Final regression | `node scripts/run-pg-checks.cjs pay-bale-collection pay-shared-checkout pay-bot pay-routing-operations pay-bale-server`: all5 pass on final migration. Includes SMS↔Bale race, manual↔auto ordering/race, Wallet top-up once, principal-only fee waiver, global reservation across banks, late old notice and renewal, Pay scoped-ticket continuation after original deadline, review hold and exact merchant net credit once. |
| Pure/types/static |20 scoped cases pass; final full TypeScript passes. Architecture, source, schema parity, money schema/UI, security, strict Audit and migration-manifest checks pass. No full production build or whole-site suite. |
| HTTP contracts | Spectral0 findings; oasdiff0 breaking changes versus main base; Hurl8 Bale requests and5 SMS requests pass against private TLS preview. SMS source creation via real Admin POST also passes. |
| Browser |16 checkout/SMS settings captures plus3 final card-only light/dark/mobile captures pass overflow and scoped axe checks. Real consent, mm:ss, receipt upload→hold without timer/instructions, expiry→fresh amount, Admin visibility save/reload and API masking verified. Additional ordinary invoice hold and real SMS source create-form/endpoint render pass; secret screenshot masked. No page errors in the main checkout/visibility runs. |
| React/security | Doctor11 affected React files0errors/29 reviewed warnings initially; final focused pass0errors/19 warnings (guarded async/finally heuristics and existing Gateway/Invoice complexity/metadata/key patterns). Scoped existing one-rule Semgrep0 and redacted changed-file Gitleaks0; not comprehensive certification. Independent read-only financial review found no additional blocking duplicate-credit path before final display controls. |

Fixture failures corrected during validation: old next-minute expectations; old
account-text rejection expectation (now duplicate evidence); test fake-clock/DB
receipt-time mismatch; SMS Admin endpoint shape and missing POST route export;
test locator emoji/copy-label mismatches; nullable optional minute-pair SQL check.
Final native checks use the corrected exact migration, not the first draft.

### Remaining operational work and rollback

Live Bale personal-account login/peer identity, SMS Forwarder payload mapping,
live-bank delivery/recovery and server deployment remain UNVERIFIED. No phone app
was built. Operator must configure the current source, destination/card, templates,
trusted sender, original receipt timestamp and secrets privately, then exercise
live deposit/retry/outage behavior. Source settings readiness is not liveness.

Rollback: disable automatic verification/source or module; preserve all data and
amount tombstones. Forward-only migration; never delete payment/notice history.
Task-only preview/DB/role/private fixture cleanup is recorded at handoff completion;
synthetic screenshots and redacted check logs remain ignored under
`var/pay-bale-20261124`. Shared root/autonomous-foundation work is preserved.

Completion cleanup actually ran: verified task preview and tunnel stopped, exact
task DB/NOSUPERUSER role dropped, TLS/session/Hurl/SMS private fixtures removed,
builder stopped. Shared app readiness and auth/session returned200 after a transient
warm-up timeout. Final source-order normalization regression and scoped units pass.

## Server-only Bale intake and dormant shared gateway — 2026-11-24

Owner explicitly rejected the phone application and requested direct SERVER access
to the original bank arm in the personal account, then named `@bam_bmi`. They also
require the method in the canonical platform Gateway registry, eventually usable
both for site payments and merchant Pay checkout. This supersedes the earlier
device-availability assumption; no Android app is delivered or required.

Authoritative checkout remains `.mobocom/pay-bale-verification`, branch
`feat/pay-bale-verification-2026-11-24`, main3679200b + design137689da + parserb53b7332.
The source below is a new LOCAL development slice; Git records the resulting
commit. PR485 is already owner-merged. No new PR/push/deploy/hosted workflow/live
provider action. Root/autonomous-foundation/IDE work is preserved.

The rejected uncommitted phone slice (38files) was copied with exact SHA256
verification to ignored `var/pay-bale-20261124/withdrawn-phone-source`, then only
its tracked edits were restored and its new files removed.26 stale private runtime
files were removed by exact manifest. Old phone test/browser/APK evidence applies
ONLY to that withdrawn experiment; do not cite it as the current deliverable.
The committed pure National Bank parser remains. No device endpoint/model/phone
onboarding or Android project is in the active diff.

Implemented owners and boundaries:

- Billing `domain/pay-bale.ts` pins the dedicated account alias, immutable GoOmni
  instance, logged-in account, original bank peer and canonical site bank/UserId
  from deployment configuration. Exact username→peer verification is an operator
  setup/live acceptance requirement, not a lookup falsely claimed to have run.
  Strict UTF8/unique decoded JSON keys/bounded depth/body and aligned envelope/
  payload/native-content facts reject sender confusion, partial/edit/forward/
  reply/unknown direction. All provider IDs remain exact strings.
- `server/pay/bale/{access,intake,status}.ts` receives a dedicated self-hosted
  GoOmni2.4.2 signed webhook, not a new official bot or a personal-session token
  given to a cloud service. Fresh canonical Identity standing/permission/2FA/
  section policy, module/API switch and active13digit bank account are enforced.
  `currentAdminHasPermission` is extracted from existing requirePerm, preserving
  no-role full access and empty assigned-role denial; no second AuthZ resolver.
- `server/http/pay-bale.ts` + `/api/payment/mobocom-pay/bale-events` apply strict
  IP limit,24000-byte body, exact HMAC/header identity and explicit foreign-Origin
  denial. Source event and message identities dedupe durably before ACK; immutable
  bank reference/minute fingerprint survives source event/instance changes.
  Conflicting signed facts are recorded separately, not overwritten. Raw body,
  balance, description and counterparty are never stored in the notice table.
- Additive212 `20270329120000_pay_bale_server`, both schema mirrors and release
  manifest: minimal `PayBaleNotice` with restricted BankAccount/self FKs, exact
  BigInt IRR, duplicate links, state/minute/privacy constraints, immutable UPDATE
  trigger and source/date/history/bank indexes. No financial states/types/amounts
  are changed. Canonical bank-account save/delete now preserves this history,
  including notice-only accounts; retirement deactivates instead of swallowing FK
  failure and claiming deletion.
- Source-only states are ORIGINAL_TRANSFER/IGNORED/REJECTED/DUPLICATE/CONFLICT.
  Original bank peer is stronger provenance than a phone notification; it still
  does not attest which merchant/invoice owns a deposit. No targetPaymentId is
  fabricated; no reconciliation/Wallet/invoice/fulfillment/bot job is called.
  API explicitly returns `financialApproval:false` and `collectionReady:false`.
- `MOBOCOM_PAY` is registered in the existing Gateway metadata/Admin form as
  Rial/Toman, with no account-token fields and an explicit preparation hint.
  Admin saves its preference through the existing registry. Usability is false;
  even an active/default row is excluded from ordinary checkout and Pay methods.
  Invocation/test fail explicitly instead of falling through to Plisio. Personal
  credentials are rejected/cleared for this provider. This is NOT a finished
  selectable customer payment rail; method-specific reservation/settlement is open.
- Existing Pay settings gains a scoped SDS card with source readiness, safe
  last-received/history,25/page and Tehran times, translated states, loading/error/
  retry and keyboard controls. Off/replaced sources retain historical safe rows.
  Configuration readiness does not claim live session/recovery. Current Custom
  theme, public pages, CSS/tokens/dependencies and existing settings save are kept.
- Operator setup and limits: `tools/pay-bale-server/README.fa.md` and blank
  `server.env.example`; OpenAPI1.4 and `bale-smoke.hurl` extend the existing contract.
  External GoOmni credentials/OTP are never normal Gateway configuration.

Executed current evidence, ignored `var/pay-bale-20261124`:

| Scope | Actual result |
| --- | --- |
| Runtime | Node22.23.3, PostgreSQL17, UID1000/NOSUPERUSER, no .env, private copied source/private Prisma5.22 client; original app/dependencies untouched |
| Database | Final212 migrations on an empty disposable DB pass. New registered `pay-bale-server.connected.cjs` uses real canonical JWT/Identity/permissions and PostgreSQL (only source-independent React cache and late Audit fault injection controlled); original-source/HMAC/replay/conflict/parallel receipt/privacy/history/source+API+module+bank+owner denial/immutable evidence/constraint rejection/audit rollback/unchanged all money rows pass |
| Upgrade | Separate211 DB seeded complete User/Bank/Gateway/Invoice/Merchant/Terminal/PENDING PayPayment;212 preserves every old field, new table starts empty. Source native + existing mobocom-pay/pay-shared-checkout/pay-bot native suites pass there; owned upgrade DB dropped. Subsequent change only adds two indexes; final empty212/native covers final SQL |
| Fault strength | Four deliberate private faults: HMAC bypass, sender pin bypass, current-permission bypass, bank-history bypass each fail a behavior assertion; exact source restored |
| Units/types/static |19 scoped units pass (15 bot/parser/Bale +4routing), final full TypeScript passes. Architecture/source/schema parity/money schema+UI/security/Audit/release manifest gates pass. New index-only schema change gets final parity/native recheck. No full build/site suite |
| Contracts | Spectral0 diagnostics, oasdiff vs3679200b no breaking changes;8 actual Hurl requests pass Admin denial/privacy, signed original/replay/bad signature/bad peer/foreign-Origin denial. No live independent consumer certification |
| Browser |13 accepted current captures: source empty/history/page2 and canonical gateway create/save;1440 light/dark +390RTL. Scoped axe0/document overflow0/page errors0, keyboard refresh/page navigation, real27 signed HTTP events/privacy, anonymous401/staff403, saved dormant provider omitted from customer list. Representative captures visually inspected; old phone screenshots are not current evidence |
| React/security | Doctor0.9.17 over3 affected React files:0 errors/9 reviewed warnings, all existing Gateway complexity/size/response/input branches or Settings lookup; no BaleStatus finding. Scoped existing one-rule Semgrep0, redacted changed-file Gitleaks0; not comprehensive certification. Delegated source-review attempts failed due agent usage limit, so no independent completed review claim |
| Presentation | Original Custom configuration SHA256 stays `be7ebaf639a6969952b96bf4c30a22957f7556a48e4e654528ac8468543ac1df` |

Harness failures corrected before accepted runs: missing required strict Audit actor
was fixed by explicitly binding/rechecking the canonical source owner, not a fake
system user; stale generated Next phone-route types removed only from the stopped
private cache; one duplicate-message test built two millisecond timestamps and was
made deterministic. Spectral found an unquoted YAML comma. Hurl exposed the generic
payment callback proxy exemption; this new adapter now enforces foreign-Origin
denial itself. PostgreSQL nullable CHECK logic was tightened and tested on final
empty212; these are actual corrections, not ignored diagnostics.

Open work / exact continuation:

1. Set up the dedicated server account connector and verify current @bam_bmi
   numeric identity, original event shape (including possible bank templates),
   recovery/gap behavior and stable session lifetime using an authorized real
   account. Current evidence is synthetic, not a live integration. No account
   token/login/phone/OTP was accessed or requested in chat.
2. Define and implement an immutable, atomic distinguishing-amount reservation
   across shared accounts/all merchants; disclose separate base/fee/adjustment/
   collection/net and choose its accounting owner. Preserve minute precision,
   late-history reuse safety, exhaustion, wrong/partial/excess payments and proof
   gating. Source-only evidence must not be promoted just because amount matches.
3. Complete the MOBOCOM_PAY provider's canonical invoice initiation/settlement for
   BOTH platform bills and Pay collections. Do not recursively create a second
   merchant payment, double-credit Wallet, bypass OTP/method snapshots or weaken
   the trusted targetPaymentId contract silently. Only then enable usability and
   test one invoice/Wallet/bot intent under replay/races, upgrade and live source.

Apply212 before code. To pause, disable the server source/module; retain evidence
and bank rows. Financial processing is unchanged. Prefer forward fixes; never drop
history to roll back. Final27 changed source/check/schema/operator-config SHA256 hashes match the
tested private runtime exactly. Exact task preview/tunnel, fresh DB/role and
upgrade DB were removed; task TLS/cookies/setup/Hurl private files/source archives
and rejected host APK were removed. Task Android builder is stopped; its fixture
TLS/session-reference APK/debug signing key were removed. Original localhost3000
readiness/session both200 afterward. Hash-verified withdrawn SOURCE archive and
nonsecret evidence remain ignored. Git records the local product commit; no PR or
deployment. Do not infer production readiness from this source-only slice.

## Melli notice parsing and personal-account clarification — 2026-11-24

Continuation remains `.mobocom/pay-bale-verification`, branch
`feat/pay-bale-verification-2026-11-24`, main3679200b plus design137689da. Owner
supplied eight National Bank shapes, then explicitly confirmed they arrive from
the bank arm in the owner's PERSONAL Bale account. Earlier missing bank/channel
inputs below are now resolved. Reader availability/proof is still unverified;
device availability was asked to choose an appropriate read-only receiving path.
No personal account login/token/session was accessed or requested in chat.

Implemented `src/modules/billing/domain/pay-bank-notice.ts`, synthetic
`scripts/pay-bank-notice.cases.cjs`, included in existing `scripts/pay-bot.test.cjs`.
The parser extracts exact signed IRR/account/reference, normalizes bounded spelling/
digits/Markdown, and returns a Tehran half-open MINUTE interval using shared
Jalali conversion (modern1402..1499). Single National Bank template only; duplicate,
malformed, conflicting/batched/oversized inputs fail closed. Interest, withdrawals,
fees, positive debit-type inconsistencies and unknown types are not transfer
candidates. Other banks require verified templates, never a permissive fallback.

Text is always UNVERIFIED_NOTICE, never a trusted bank event/target attestation.
No live receiving connector, endpoint, adjustment, schema, auto-approval, Wallet
write, UI/theme or setting changed. Raw body/balance/counterparty/description are
not projected. The owner's real values were NOT persisted in source/fixtures/logs;
only constructed structural examples are used. Independent source review found no
actionable issue in this scoped parser and explicitly did not verify original
sample fidelity or run tests. Lead checked all eight supplied kind/sign shapes.

Executed isolated Linux evidence (`var/pay-bale-20261124`, ignored):

- Node22.23.3, UID1000, no `.env`, private copied source/Prisma5.22 generated client;
  no writes to the running original app/dependencies. Host attempt initially failed
  because this fresh worktree has no `typescript-api`; validation moved to the
  existing Linux dependencies without installing/changing them.
- `node --test scripts/pay-bot.test.cjs`:11 pass, including6 notice cases and5
  prior bot parser/ACK/egress checks. Same final suite passes after fault recovery.
- Four deliberate private-source faults (interest as transfer, inverted direction,
  unsafe Number amount conversion, wrong Tehran offset) each fail behavior
  assertions. Exact parser bytes restored; raw reports retained.
- Disposable NOSUPERUSER PostgreSQL17 database migrated all211 existing migrations;
  `scripts/pay-bot.connected.cjs` passes prior current-authority/idempotency/
  uncertain callback/Wallet/Audit/recovery regression. No live Bale/bank inference.
- Full TypeScript and architecture/source gates pass. Existing local one-rule
  Semgrep0 findings and changed-file redacted Gitleaks0; scoped evidence only.
- SHA256 of all3 changed source/check files matches the tested runtime exactly,
  including the restored deliberate-fault parser. Task source archive removed.
- Exact owned database/role removed; original localhost3000 readiness/session200.
  No preview/background receiver was started. No browser/build run because this
  slice changes no UI and has no live connector. No new migration/dependency/PR.

Continuation: implement only after choosing a legitimate read-only personal
receiver that can bind the ORIGINAL bank peer/message identity, handle replay and
recover gaps. Display name/pasted/forwarded text alone cannot authenticate a bank.
The unique-amount quote/financial attribution slice remains specified, unimplemented
and inactive; this parser must not be mistaken for completed automatic payment.

## Bale verification investigation and design — 2026-11-24

Owner asks for automatic bank-transfer recognition using Bale notices and a small
distinguishing amount or better method. PR485 verified MERGED as
`3679200b41a1a05986036318bc8195c54acb8ab1`. Continuation checkout
`.mobocom/pay-bale-verification`, branch `feat/pay-bale-verification-2026-11-24`,
starts from that fresh main; previous Pay/root/autonomous work is preserved.

Read actual payments/reconciliation/credit, schema and fee/expiry contracts.
Existing HMAC bank bridge and canonical invoice/Wallet/job transaction are reused;
unbound deposits intentionally do not credit. [Official Bale docs](https://docs.bale.ai/)
and Context7 `/websites/bale_ai` reviewed: bot updates, native wallet payload/
success/query are documented; personal bank-notice chat access via official bot
API was NOT established. Wallet collection is distinct from card-transfer notices.

The existing [Pay spec](../../specs/mobocom-pay/SPEC.md#bale-bank-notice-verification-design--owner2026-11-24)
records the bounded proposal: durable authenticated ingestion/bank-level dedupe,
optional atomic unique final amounts across merchants, immutable late history,
separate adjustment accounting, proof-gated reconciliation and latency metrics.
Random amount alone never creates trusted targetPaymentId. Native wallet is an
alternative requiring an explicit choice, not an implemented substitute.

Missing integration input: bank name, actual receiving channel and anonymized
template; owner asked asynchronously. Do not invent sender IDs/signatures/parser/
bank APIs. Adjustment range/accounting remains a proposal, not adopted policy.
No product source/schema/runtime changed, provider/account action, PR/deploy or
money movement. Docs-only checks cover whitespace/local reference targets; no
DB/browser/build test run. Next: establish source/proof feasibility from the
answer, then implement the receiver/reconciliation slice with specified tests.

## Routing PR preparation — owner2026-11-24

Owner now explicitly authorizes push and a pull request to `main`, retaining
merge/deploy. This supersedes the local-only status below. Current branch is
`feat/pay-routing-operations-2026-11-24`; unchanged product `b45cfd0f` plus receipt
`6b05817a`. Fresh origin/main is still `bd6a218a` (0 behind/2 ahead before this
publication receipt), working tree was clean and aggregate diff whitespace check
passed. No existing PR for this head was found. Existing native PostgreSQL,
upgrade, scoped units/types/contracts/browser/security evidence below is reused
for unchanged product source; no additional test/build run is implied.

Publication includes additive211 and explicitly records the opt-in response
maxItems1→5 oasdiff diagnostic, preserved Custom theme and unverified live bank/
bot/worker rollout. GitHub is authoritative for the resulting PR URL/state.
No hosted workflow dispatch, automatic merge, deploy or live send is authorized.

## Routing, operations and confirmed platform repairs — 2026-11-24

Local product commit: `b45cfd0f` (`feat(pay): add routing rules and operations with
scoped platform repairs`). The following receipt changes documentation only;
executed evidence covers that product source. Aggregate diff whitespace check
against bd6a218a passed; no publication was requested in this development slice.

Owner authorized development items1+2. Authoritative checkout is
`.mobocom/pay-routing-operations`, branch `feat/pay-routing-operations-2026-11-24`,
from fresh owner-merged PR484/main `bd6a218a469a631cb6129e259d7cb43d19120b7c`.
This section supersedes the older single-button/latest100/no-routing descriptions
below. Product changes are local; no new push/PR, build, hosted workflow, live
financial send, merge or deployment was performed. Root/autonomous-foundation/IDE
work was preserved. Existing canonical owners and Custom presentation remain.

Implemented:

- Existing Livechat CRM snapshot/profile/chat projection now consumes canonical
  Ticket department scope. Missing actor projects no tickets; full staff and
  department managers retain their access. Subjects/status/timeline/counts use
  the same scope. CRM IRR/IRT totals aggregate exactly with BigInt before the old
  numeric Toman DTO boundary; USD is excluded and stored orders are untouched.
  Owners: `livechat/server/livechat.ts` and its existing HTTP facade.
- Existing Music personal-playlist list count and detail recheck current track
  publication/date plus canonical track and parent-album audience for the current
  user. Relationships remain saved so restored access restores visibility. This
  does not invent a new parent-album publication policy or change public styling.
- Billing Pay `domain/pay-routing.ts`, `server/pay/bot/routing.ts` and existing
  creation/checkout owners add up to12 ordered, enabled AND rules for integer
  Toman amount, purchase/renewal/balance type and minimum payment/member history.
  Missing/invalid history cannot satisfy a positive threshold. These are untrusted
  merchant routing claims, never Identity/payment proof. First matching rule
  selects1..5 currently compatible canonical methods. No match keeps legacy
  behavior; matched-with-no-available-method fails rather than bypassing the rule.
- The selected rule and method names/refs freeze in one delivery/payment snapshot.
  Replay never changes financial identity or that snapshot. LINKS returns several
  buttons for that same obligation; URL mode stays one link. Checkout intersects
  with current availability and repeats admission inside the invoice transaction.
  `?method=` is a suggestion, never an automatic charge or OTP bypass. Competing
  methods still claim a single canonical invoice/Wallet effect.
- Rule saves claim independent `routingVersion`; callback/key changes still claim
  `version` and retain exact delivery fencing. A rule-only edit does not revoke a
  previously snapshotted callback. Both saves are strict-Audit transactions.
- Billing Pay `domain/pay-operations.ts`/`bot/operations.ts` provides owner-only
  complete history at25/page, order/payment search, terminal/delivery/payment-state
  filters, review/overdue filters and merchant-wide queue/review/paid-undelivered/
  exact net-Wallet-credit mismatch metrics. Spent balance is not a credit mismatch.
  Details expose only safe job timing/status and allowlisted Audit fields; raw job
  errors/results, callback credentials and foreign records are omitted. New GET
  responses inherit canonical `Cache-Control: no-store`.
- Explicit recovery retains version/status/paid-Wallet guards: stale SENDING can
  become UNKNOWN without sending; stale QUEUED can repair its deduplicated job.
  UNKNOWN/BLOCKED confirmation/retry retains explicit acknowledgment. No recovery
  writes money rows. Age metrics describe persisted work, not worker liveness.
- Existing Pay navigation gains `/dashboard/pay/operations`. Existing terminal
  setup gains compact keyboard-operated rules; shared Pay styles, AccountShell,
  RTL/light/dark/mobile and reduced-motion behavior are retained. Details return
  focus to the current row even after a table refresh. Old latest100 component is
  removed; its compatibility API remains. No dependency or global-theme change.

Migration `20270328120000_pay_routing_operations` is additive, release-registered
and in both schemas: rules/default`[]`, independent routingVersion/default1,
delivery snapshot/defaultempty, bounded JSON checks, snapshot immutability trigger
and history index. No financial amount/state is rewritten. Apply211 before code;
retain all money/delivery history and forward-fix after activity. Disable rules/
integration for new orders to pause; review already claimed outbound attempts.

Executed evidence (ignored `var/pay-routing-20261124`):

| Scope | Actual result |
| --- | --- |
| Environment | Node22.23.3, PostgreSQL17.11, UID1000/NOSUPERUSER, no `.env`, isolated copied source/private generated Prisma5.22 client; all211 migrations on empty DB |
| CRM + Music native | Registered optional `crm-scope-currency` and `playlist-audience` pass two departments/current actors/no actor, chat/profile/count metadata,101IRT+255IRR=126.5Toman, excluded USD/unchanged orders; current track+album group change/restoration, draft/future, foreign ownership and preserved relationships. Final CRM fixtures create real non-hardcoded staff IDs |
| Pay native | Registered optional `pay-routing-operations` passes two active merchants, single-payment2links, immutable replay, OTP/method admission, concurrent one-invoice winner, owner/version denial, late strict-Audit rollback,104-order old-history pagination/search, safe detail despite injected raw job error/result, exact Wallet credit, stale/fresh recovery races and queue dedupe. Rule-only save followed by real synthetic bank settlement and mocked successful callback reaches SENT without changing callback version |
| Upgrade/regressions | Separate DB migrated210, seeded a complete PENDING payment plus callback integration and WAITING delivery, migrated211 and compared every old field unchanged; defaults empty/1/empty. Existing `mobocom-pay`, `pay-shared-checkout` and `pay-bot` native suites then pass on it. No new paid-history upgrade fixture claim |
| Fault strength | Five deliberate private source faults (old CRM scope, old playlist visibility, wrong Rial scale, bypassed method admission, conflated callback/routing versions) each fail a behavior assertion. Source bytes restored and final CRM/Pay routing checks pass; playlist restoration checked by browser and exact source manifest |
| Units/types/static |61 scoped units pass including4 pure routing tests and existing Pay/SMS/Mellat/invoice/Livechat/Music checks. Final complete TypeScript passes after private Next JSX config restored. Architecture/source/schema parity/money schema, UI and primitive/release/security/Audit invariants pass. No full build/site suite rerun |
| Contracts | OpenAPI1.3.0 Spectral0 diagnostics. oasdiff against bd6a218a reports response maxItems1→5 as one breaking diagnostic even though its process exits0; this is explicitly opt-in rules+LINKS, default legacy behavior preserved by native regression. Actual `routing-smoke.hurl`10 requests pass2links/replay/conflict/pre-OTP privacy/direct method denial/owner page+search/foreign active merchant404/anonymous denial. No independent live consumer/Pact certification |
| Browser |36 accepted scoped captures across setup/empty history/phone/methods, operations history/page2/search/explicit UNKNOWN confirmation, paid result, CRM and both playlist audiences. Final compact/expanded rules supersede earlier expanded-editor captures.1440 light/dark and390 RTL, scoped WCAG axe0/document overflow0. Actual keyboard open/close, focus restoration after decision, blank-number validation, draft survival across callback save and persisted confirmation checked. Runtime errors0 in accepted runs; synthetic payer ticket and bank data, no live SMS/bank/bot send |
| Review/security | Independent final source security review found no concrete remaining blocker and verified separate version consumers; it ran no tests. Doctor0.9.17 over12 files:0 errors/15 reviewed warnings (existing AccountShell effects/complexity, bounded Pay branches/table resemblance, cancellation-controlled checkout effect, tiny method-list lookup advice). No suppression. Existing scoped one-rule Semgrep0 and redacted changed-file Gitleaks0, not comprehensive certification |
| Source/presentation/cleanup |4252 source/check/schema/config hashes match runtime exactly; no unexpected source. Original Custom config SHA256 remains `be7ebaf639a6969952b96bf4c30a22957f7556a48e4e654528ac8468543ac1df`. Exact task preview/tunnel, both owned databases and private role removed; private cookies/keys/config copies removed. Original localhost3000 readiness/session both200 afterward |

Earlier harness failures were corrected before the accepted runs: literal synthetic
ciphertext failed the old integration constraint (changed to its valid encrypted
prefix for the upgrade fixture); a wrong regression filename was corrected; CRM
text locator included a ticket prefix; the existing translation prompt was
dismissed normally. Browser testing found and fixed detached-row focus restoration.
An initial YAML indentation error was corrected before final Spectral/Hurl checks.

Remaining: real bank attribution adapter and production-host OTP/provider/worker
checks, and the actual bot's successful/duplicate acknowledgment contract. No real
external bot response was invented. Whole-site Support claim race, CRM global
segment pagination and older failing fixtures remain outside this bounded slice;
the three confirmed read/projection defects above are repaired. Next work follows
those existing owners, not a second queue, wallet, CRM or routing authority.

## Pull request preparation — owner2026-11-24

The owner explicitly requested publishing the completed custom-bot/Pay UI slice
as a PR and retains merge/deploy. Authoritative branch remains
`feat/pay-bot-integration-2026-11-24`; product commit `6b28b406` is clean and fresh
`origin/main` remains `deb80549` (0 behind/1 ahead before this receipt).
Aggregate `git diff --check origin/main...HEAD` passed. The existing PostgreSQL,
upgrade, scoped units/types/contracts/browser and security evidence below is
reused for the unchanged product source; publication does not rerun those tests.
The PR targets `main` and includes the additive migration, preserved Custom theme,
exact implemented bot contract and explicit live-provider/ACK limitations.
This owner-authorized push/PR step supersedes the earlier local-only status;
GitHub is authoritative for the resulting PR URL/state. No hosted workflow,
merge, deployment, provider send or live financial configuration is authorized.

## Custom bot adapter and Pay polish — 2026-11-24

Authoritative checkout `.mobocom/pay-bot-integration`, branch
`feat/pay-bot-integration-2026-11-24`, fresh owner-merged PR483/main `deb80549`.
The owner supplied the custom-gateway JSON protocol, requested advanced Pay and
scoped professional styling, and authorized implementation without an unavailable
bot name/acknowledgment sample. This section supersedes historical statements
below that Pay has no outbound merchant callback. Polling remains compatible.
Root/autonomous-foundation and the IDE configuration were preserved.

Implemented boundary and files:

- Billing Pay owns `domain/pay-bot.ts`, `server/pay/bot/*` and the dedicated
  `POST /api/v1/pay/bot/{integrationId}` route. Integer Toman becomes exact IRR;
  integration/order identity remains stable across key rotation. Concurrent replay
  returns one canonical payment; changed amount/user/type conflicts. Optional
  names/history/balance are validated, discarded and never treated as bank proof
  or canonical Identity. Response is unwrapped `url`/`links` or `ok:false,message`.
  LINKS currently contains one hosted payment button with the existing compatible
  methods inside checkout; no user-history routing engine or multiple obligations.
- Terminal-scoped `mcpbot_` creation keys are shown once, hash-only at rest, with
  browser-only owner configuration/rotation. The separate bot payment API key
  uses existing encrypted provider credentials and requires PANEL_CREDENTIAL_KEY.
  Callback is merchant-origin HTTPS `/api/payment`, Token header, exact
  `order_id`/`actions=custom_payment_verify`; no Telegram client/token. Public API,
  module, maintenance, terminal, merchant and current canonical account restrictions
  still apply. No second AuthZ/Identity/Wallet/settings/queue owner.
- `createPayPayment` can share a supplied transaction with the immutable delivery
  identity/snapshots. `creditPayPayment` claims payment/Wallet and queues delivery
  atomically, before strict Audit/inbox. Operations adds only `pay.bot-delivery`.
  Delivery states WAITING→QUEUED→SENDING→SENT/UNKNOWN use claims/versioning.
  A durable existing-queue reconciliation job turns an interrupted send UNKNOWN;
  no automatic repeat after an uncertain effect. Configuration/restriction changes
  block pending sends. Each attempt/result/block/interruption/recovery is audited.
- Outbound transport resolves once, rejects private/mixed DNS answers, pins the
  chosen address while preserving TLS hostname checks, bypasses proxies and never
  follows redirects. DNS/request deadlines and a 16KiB response bound apply. Raw
  response, credential and transport error are not retained in delivery/Audit.
  Acknowledgment defaults UNCONFIGURED; active setup requires explicit JSON_OK,
  JSON_SUCCESS or operator-accepted HTTP_2XX. Explicit negative JSON is refused.
  Unknown real-bot success/replay semantics are not invented or certified.
- Merchant owner can review UNKNOWN/BLOCKED, explicitly confirm external success
  or accept duplicate risk and resend with current configuration. Foreign active
  merchants, stale versions and unconfirmed actions fail. None recredits Wallet.
  Delivery list is explicitly latest100 and shows expired waiting payments truthfully.
- Pay-only `bot-integration`, `bot-deliveries`, checkout progress/result and API
  guide compose the existing account/Admin/checkout/SDS components. Field guidance,
  persistent errors/statuses, keyboard recovery focus, RTL, light/dark/mobile,
  restrained transform/opacity entry and reduced-motion support are implemented.
  A paid link opened without its payer ticket gives a truthful same-browser notice
  rather than an OTP form that cannot issue a post-payment challenge. Bot result
  remains hidden without payer proof. Existing approved MoboCom Custom is retained;
  no global theme/homepage/public-section replacement or new UI dependency.

Migration `20270327120000_pay_bot_delivery` is additive, registered under unreleased,
and reflected in both schemas. New tables constrain state/encrypted snapshots and
ownership; database triggers reject pre-credit sends and identity replacement.
Existing financial states/amounts are unchanged. Apply the migration before the
new code; after any activity retain schema/history and forward-fix. Disable the
integration/terminal/module to stop new optional effects; inspect already claimed
external attempts before recovery. Never drop money or delivery rows for rollback.

Executed local evidence (ignored raw `var/pay-bot-20261124`):

| Scope | Actual result |
| --- | --- |
| Environment | Linux Node22.23.3, PostgreSQL17.11, UID1000, NOSUPERUSER role, no `.env`, private copied source/client;210 empty-database migrations |
| Native bot | Registered optional `pay-bot` passes exact Toman, concurrent replay, wrong customer/amount/key, foreign active merchant privacy, current authority/module/maintenance blocks, DB pre-credit denial, late Audit rollback, one Wallet credit, ambiguous no-auto-retry, rotation, stale/interrupted claim, explicit resend/confirmation and expired display |
| Upgrade/regression | Separate owned DB migrated209, seeded an existing PENDING payment, then210; entire row/amount/fee/net/total retained and new tables empty. Existing `mobocom-pay` and `pay-shared-checkout` checks then passed on it. Does not claim a new paid-history upgrade fixture |
| Fault strength | Deliberately accepting an unknown ACK in stopped-preview private source failed the native SENT-versus-UNKNOWN assertion. Exact source restored; final native check passed. No shipped fault switch |
| Units/types/static |40 scoped tests pass: bot parser/ACK/transport, payments/SMS/Mellat and invoice rules. Full TypeScript, architecture, source, both-schema parity, money schema/UI/primitive, release manifest, security and Audit checks pass. Unit is in test:site; native remains optional/disposable |
| Contracts | OpenAPI1.2.0 Spectral0 diagnostics; oasdiff versus deb80549 finds no breaking changes; actual Hurl8 requests pass creation/replay/conflict/wrong key/fractional Toman/anonymous proof privacy/config-recovery denial. No external consumer/Pact certification |
| Browser |29 accepted scoped views across setup, pending phone, UNKNOWN recovery, SENT checkout, paid-other-browser notice, API guide, merchant overview and Admin overview/settings.1440 light/dark and390 RTL; scoped WCAG axe0, no document overflow/runtime errors, reduced-motion and actual keyboard/operator confirmation persisted through reload. Original public logo/config used; representative images inspected. Final review also disables switching terminal/order during a save; those two pending-control props received a subsequent TypeScript check, not a new browser run. Phone ticket and bank data are synthetic fixtures; real OTP is covered by the existing native regression, not a live SMS send |
| React/security | Installed Doctor0.9.17 over7 affected components:0 errors/5 reviewed warnings (bounded branching; abort-controlled async effect; generic table-header resemblance; existing JS form submit). No suppression/policy relaxation. Scoped existing local Semgrep dynamic-code rule0 findings/errors and redacted changed-file Gitleaks0; not comprehensive security certification |
| Source/cleanup |4241 source/check/schema/config SHA256 hashes exactly match the verified runtime. Next dev's private JSX config rewrite was inspected, canonical config restored and TypeScript passed. Exact preview trees/tunnel and both owned DBs/role removed; private fixture credentials/config copies removed. Original localhost3000 readiness/session both200 afterward |

Design guidance actually applied: installed Unslop, accessibility/motion guidance,
existing SDS/MoboCom primitives, selected Vercel parallel-fetch rule and OpenDesign
[restrained motion follow-up](https://github.com/nexu-io/open-design/blob/main/skills/emilkowalski-motion/SKILL.md).
No OpenDesign app/provider, source upload or competing visual system was installed.
Serena/Graphify current-checkout discovery was unavailable; bounded exact source
inspection was used, not presented as graph/runtime proof.

Remaining activation dependencies: real merchant/bot credentials and public HTTPS,
operational queue worker, actual bot success/duplicate responses, and a controlled
real provider/SMS/bank checkout on its destination host. No live bot/SMS/bank send,
production build/deployment, hosted workflow or new PR was performed. Refunds/
chargebacks, additional crypto networks, automated market rates, history-based
multi-link routing and delivery history beyond the latest100 UI remain separate.
The unrelated three findings from the whole-site prebuild audit remain open.
[Merchant setup/operations guide](../../MOBOCOM-PAY-FA.md#اتصال-به-ربات-دارای-درگاه-سفارشی),
[scenario](../../specs/mobocom-pay/SPEC.md),
[OpenAPI](../../specs/mobocom-pay/openapi.yaml),
[Hurl](../../specs/mobocom-pay/bot-smoke.hurl).

## Integration with Extensions and Solution Packs — owner2026-11-23

Owner-merged PR481 / main e2b6c51b is combined locally with package lifecycle,
manager polish and Solution Pack tip f6429ce7 in `.mobocom/package-lifecycle`,
`feat/pay-extension-sync-2026-11-23`. Pay source/schema/provider contracts remain
unchanged; default-off Pay is in the shared catalog, explicit pack activation
does not enable incoming or grant financial permissions. Native Pay/shared-checkout
and compound provisioning checks passed; exact integration/browser/final receipts
and rollback limits are in [the shared commercial handoff](COMMERCIAL_MODULARITY.md#mobocompay-synchronization--owner2026-11-23).
This is local branch synchronization, not hosted-main merge or live deployment.

# MoboComPay — merchant collection and reviewed settlements

## Pull request preparation — owner request 2026-11-23

The owner explicitly requested publication of the complete feature as a pull request and retains merge/deploy ownership. The authoritative branch is `feat/mobocom-pay-2026-11-23`; feature tip before this documentation receipt is `db6dcbaa`. Fresh `git fetch origin main` found no missing upstream commits (0 behind / 4 feature commits); the feature tree was clean and aggregate `git diff --check origin/main...HEAD` passed. Publication includes the original merchant/wallet/settlement slice, navigation and verified shared-gateway checkout, with both additive migrations under unreleased. Existing local PostgreSQL/browser/static/contract evidence is recorded below; tests were not rerun for this publication-only step. The PR targets `main`; live-provider configuration, extra crypto networks and production validation remain pending. No hosted workflow, merge or deployment is requested by this step. GitHub is the authoritative record of the resulting PR URL/state.

## Shared gateways and verified-payer checkout — owner continuation 2026-11-23

Authoritative checkout remains `.mobocom/mobocom-pay`, branch `feat/mobocom-pay-2026-11-23`, continued from `e317a80e`. The owner requested reuse of active MoboCom gateways, phone OTP before payment, card instructions/receipt upload with existing approval paths, and delivery through the merchant's own Telegram bot. Clarifications: fee bearer is selectable per merchant; the requested cap applies to the entire fixed-plus-percentage fee, not to payment size. This section supersedes the original bank-feed-only checkout below. Local implementation only; no deployment or live SMS/bank/Telegram certification.

Implemented boundaries:

- Billing's canonical Gateway catalog and `createGatewayInvoice` remain the provider owner. Pay selects active, usable IRR-compatible methods; no copied credentials/configuration registry. A real `Invoice.kind=PAY_COLLECTION` is uniquely linked to PayPayment, with exact total and no User/Order/product/wallet application. Canonical `markInvoicePaid` composes Pay credit inside the same transaction after its journal; manual receipt, signed bank evidence and existing provider callbacks converge there. This is a collection document, not a fabricated customer order/top-up. Mellat/installment browser returns resolve the hosted Pay page; verified callbacks retain their existing bank verification and reversal behavior. FrenzyEx IRR conversion must be exact and its bot fallback is disabled for Pay.
- Merchant contract fields select MERCHANT or CUSTOMER plus percentage bps, fixed IRR and total-fee cap (0 = uncapped). Ceiling percentage+fixed is capped once, then immutable base/fee/net/customer-total/bearer snapshots are stored. Existing payment min/max validation remains, with no new payment/day cap. Reports now distinguish order amount from customer payment and gross=fee+net, including customer-paid fees.
- Canonical SMS OTP/human-check owners supply payment-and-browser-bound challenges; no new User or global login. An opaque HttpOnly path-scoped ticket gates methods, card details, gateway creation and receipt/image submission. Pay stores encrypted phone, last4/time/hash; production requires existing `PANEL_CREDENTIAL_KEY`. Canonical OTP/SMS storage retains its existing retention/phone behavior; do not imply the entire SMS database was encrypted by this change. Failed attempts persist, five failures burn a challenge, and replay/cross-payment/browser claims fail.
- Canonical `PaymentReceipt`/bounded image reader/storage is extended for a guest only on a collection invoice. One pending receipt and unique approved bank/reference proof protect duplicate processing. `mobocom-pay.manage` review is separate from payout `mobocom-pay.settle`; self-review is denied. Review claims receipt, invoice, journal, Wallet and strict audit atomically. Finance receipts share the same owner and hide Pay receipts from staff without Pay management. Direct Admin invoice edits of a collection are refused; receipt images repeat current guards/module state.
- Gateway creation claims STARTING before network I/O, snapshots provider/ref and binds one canonical invoice. Only an unambiguous FAILED can retry that same method. STARTING/UNKNOWN never blindly create another provider charge. Investigate provider status before issuing a replacement link; no automatic reset of an uncertain transaction is shipped. Compatible providers joining the canonical invoice lifecycle can be offered through this boundary; arbitrary unsupported currencies/providers are not claimed operational.
- Guest checkout now provides price/fee disclosure → phone → method → receipt/hosted provider → persisted result. Admin adds receipts and per-merchant fee contracts; existing SDS/Unslop-scoped RTL/themes/responsive primitives remain. Merchant tables/CSV show base, paid total, fee, net and bearer. No protected unrelated page was restyled.
- A merchant bot uses an ordinary HTTPS URL button, or its permitted Web App button, pointing at MoboCom checkout. The merchant backend polls bearer `GET /api/v1/pay/payments/:id`, matches stored ID/terminal/order/base/total/net and schedules idempotent delivery using the payment ID. `examples/integrations/mobocom-pay.mjs` is a tested server-side consumer/button example; it does not send Telegram messages or implement the merchant's product fulfillment. No outbound financial webhook, merchant bot token or MoboCom→Telegram call is present. Official button reference is linked in the Persian guide.

Data/compatibility: additive `20270326120000_pay_shared_checkout`, listed under unreleased, widens canonical Invoice kind/null-customer constraints only for collection documents, adds immutable fee/phone/provider/initiation/link fields and receipt proof/guest checks. Both schema mirrors agree; old shipped migrations remain untouched. Existing paid Pay rows backfill total=base and keep their original bank/Wallet evidence; no phone proof is fabricated. Disabling preserves data. After collection activity keep Wallet/Pay-compatible code/schema and forward-fix; no destructive down migration. Partial refunds/chargebacks and arbitrary manual correction remain outside this slice.

Executed evidence on private copied Linux source, UID1000/no `.env`, private Prisma5.22 client/read-only shared dependencies:

| Scope | Actual result |
| --- | --- |
| Native PostgreSQL | All209 migrations on an empty owned DB; original registered `mobocom-pay` checks and new registered `pay-shared-checkout` pass. Tests exercise fee sides/cap/snapshot, gross=fee+net, real OTP+SMS-record owner with transport double, encrypted Pay phone/no User creation, wrong/replayed/cross-ticket/burned codes, hidden pre-OTP data, active gateways, canonical guest receipt/reject/resubmit, strict-audit rollback, approval races, signed bank auto-match of the same receipt, real Mellat SOAP parser/callback/replay, one journal/Wallet credit, ambiguous no-retry, suspended-merchant reversal and module-off |
| Upgrade | Populated208→209 preserved a paid Pay row, trusted bank proof and exact1,000,000 gross/990,000 net/common Wallet/withdrawable values; total backfilled and payer proof left null. First attempt exposed PostgreSQL pending deferred-trigger events before ALTER; migration now flushes only the existing PayPayment proof events before further DDL, then restores deferred mode. Corrected upgrade passed; failure receipt retained |
| Fault strength | Removing the fee cap or bypassing the payer guard in private stopped-preview source each failed a meaningful native assertion; source restored and the native check passed again. No shipped mutation/test switch |
| Static/regression | Full TypeScript; source/import, architecture, security, audit, money primitives/schema/UI, schema parity and migration manifest passed;180 scoped navigation/payment/account/invoice/Wallet-related tests passed. No full production build claim |
| Browser | Actual PostgreSQL-backed Edge/Playwright, SMS/bank transport boundaries only doubled: per-merchant capped customer fee, phone before card/methods, HttpOnly ticket/no global login, image upload/pending/manual approval/PAID, authenticated merchant query, actual Mellat start/form/provider-only simulated page/callback/PAID. Final29 accepted scopes at1440 light/dark and390 light/dark cover checkout, receipts, fee forms, API guide and base/customer/net report details; all scoped axe0/overflow0/page-errors0 and relevant frames visually reviewed |
| Permissions/HTTP | Real section-only manage/settle roles: receipt list/image allowed only to manager; module-off denied receipt/image/public checkout and was restored. Foreign-Origin mutation and anonymous image read denied. Actual example consumer refused pending/mismatched orders and produced a stable delivery key from authenticated PAID; no service/Telegram send was claimed |
| Contracts/scans | OpenAPI1.1.0 Spectral0 diagnostics; actual Hurl7 requests (create/query/replay/foreign ownership, anonymous privacy and proof-required writes) passed. Installed React Doctor over10 files:0 errors,9 reviewed warnings (abort-controlled fetch, existing/small complexity/JSX/lookup, keyed editable form defaults and native form submission). Scoped local Semgrep dynamic-code rule0 findings/errors and redacted changed-file Gitleaks0; not a comprehensive security certification. No hosted workflows, Pact/live independent bot or breaking-change production gate claim |

Browser harness corrections are recorded as failed attempts, not product successes: duplicate heading/wrapped-select locators, private preview memory/HMR GET retries, missing UTF-8 on the simulated bank page and keyboard focus on overflowed API examples. The real Mellat start-page nonce/form worked; the fake bank encoding problem did not require a production gateway bypass. Bank/SMS network was blocked/doubled only in the ignored private preview preload. No fake OTP/provider flags were added to product source.

Remaining activation: configure real SMS and encryption key, enable compatible canonical gateways/module/incoming, and verify the real host/domain/callback paths. SMS-bank or statement automation still needs the selected trusted adapter to attest payment-specific attribution; a customer reference/receipt alone never credits. Late/ambiguous/restricted cases require operator investigation. Additional crypto networks remain unnamed. Owner merges/deploys; no real bank transaction, SMS, external merchant bot delivery, new hosted workflow, push/PR/merge/deploy occurred. Raw receipts are ignored under root `.mobocom/pay-collection-qa/`; final hashes/cleanup/local commit are recorded there and in the final delivery note.

Final local delivery receipt: 52 changed product/schema/test/example files matched SHA-256 against the verified private runtime. Both Pay native checks are registered as optional isolated checks, not added to the default database suite. Cleanup removed only the task container (ID beginning 802d44ee35ab), its three explicitly owned collection databases and private fixture cookies/keys; shared dependency volumes were retained. Original application readiness and session endpoints returned HTTP200 afterward. Source is retained on the authoritative local branch for owner review/merge/deploy; no remote operation was performed.

## Independent payment gateway navigation — owner continuation 2026-11-23

Continued the same authoritative `.mobocom/mobocom-pay` checkout and local feature branch, from `005f1346`. The owner requested an independent, polished «درگاه پرداخت» menu/submenu experience. This is a presentation/navigation slice; Billing/Wallet financial rules, database schema and provider readiness are unchanged.

- AccountShell now uses the existing ShellNav disclosure group «درگاه پرداخت», separate from Orders/Billing. The canonical Wallet entry stays there. Six exact account links: `/dashboard/pay` (overview), `/payments`, `/settlements`, `/terminals`, `/reports`, `/api` below that prefix. The existing module switch filters the entire group.
- The existing Pay module manifest registers an independent Finance group «درگاه پرداخت»: overview, merchants, settlements, payments, bank events and settings. Existing manage/settle permission keys filter each entry; backend authorization remains authoritative. Settle-only staff see overview/settlements, cannot render settings controls on a direct settings URL, and receive no private bank/config records. Manage-only staff can read settlements but cannot approve them.
- Whitelisted `[view]` pages preserve both old root addresses and require the existing module guard. The page key resets route-local filters/drafts on navigation so a payment status never leaks into settlement filters. No new API or page router was introduced.
- Scoped Pay navigation uses real links, exact `aria-current`, shared Icon primitives and SDS semantic surfaces. Headers describe each selected view. All six links remain visible in a two-column phone layout. Existing ShellNav owns collapse state, mobile closure and Escape/focus return. Pay dashboard/Admin roots are sections inside their existing shell's main landmark.
- Reports use actual existing overview/trend data and CSV endpoints, with the existing 1000-row/page limit stated. Admin overview counts explicitly describe the currently displayed, bounded lists. The overview explains that withdrawable proceeds are part of the same canonical Wallet and links to it. No extra wallet or synthetic production metrics.
- Focusable bank-event overflow, underlined inline wallet link, padded settings fieldsets and two-column rail fields address problems found in real browser/visual checks. Hover/selected feedback remains restrained and respects reduced motion; approved unrelated surfaces are untouched. Unslop and installed baseline/accessibility/motion guidance were applied within MoboCom/SDS constraints.

Executed evidence for this slice: full TypeScript in private Linux source, UID1000/no `.env`; source/import and architecture gates; 45 existing navigation/payment tests passed. React Doctor over eight affected React files exited0 with0 errors and12 reviewed warnings: existing shell fetch/complexity, Admin complexity/repeated JSX, small bank-ID membership lookup, locale formatting and intentional CSV anchors. No suppressions, package upgrades or relaxed baselines.

Actual Edge/Playwright against the isolated PostgreSQL database (all208 migrations applied) exercised signed incoming bank evidence and canonical Wallet read models, both independent shell groups, every submenu link, direct reload, history, current-link selection, CSV download, filter reset, mobile Escape/focus and signed manage-only/settle-only staff. Final26 accepted scopes have axe0, overflow0 and page errors0:1440 light/dark,390 light/dark, all merchant/Admin views plus role-denied/read-only screens. Relevant final mobile/settings frames were replaced after the final polish and visually reviewed. Raw non-secret evidence is ignored at root `.mobocom/pay-nav-qa/browser/evidence.json`.

Earlier attempts are not passing evidence: the initial fixture expected200 for a successful201 create; private dev HMR needed an allowed loopback origin; browser found/fixed the inline-link distinction and scroll-region keyboard issue. Next dev's memory threshold restarted only the private preview, so merchant and Admin phases were split. Unknown/module-off pages use Next's not-found boundary; a streamed response can have HTTP200 with `NEXT_HTTP_ERROR_FALLBACK;404`, so do not claim every HTML response returned404. API module-off is still expected to return404.

No migration, live provider/transfer, production build, hosted workflow, push/PR/merge or deployment belongs to this slice. Existing provider/network limitations and the Wallet-compatible rollback rule below remain. Reverting this presentation slice alone needs no data change; retain the existing financial migration/code.

Final receipt: the routed merchant quote/reserve was persisted and a nonempty settlement was shown to actual reviewer, manage-only and settle-only staff; action visibility matched their permissions. All13 changed product-source hashes matched the tested private runtime. Unknown/deactivated-module deep pages reached the Next not-found boundary and the disabled API returned404; fixture state was restored before cleanup. The exact owned container `96a64322e36844396b0d39808468dbbc5075e5f4ed5601b66295c4ef0172f629`, owned `mobocom_pay_test_20261123_navigation` database and host fixture JWT/key JSON files were removed. Shared dependency volumes and the original SMS/platform app were untouched; original host3000 readiness/session both returned200. Source3054/architecture and final full TypeScript passed after the last product edits. Local evidence/cleanup receipts remain at root ignored `.mobocom/pay-nav-qa/`. Delivery is on the same local feature branch under commit subject `feat(pay): add dedicated payment gateway navigation [skip ci]`; owner merges/deploys.

## Checkout and owner decisions — 2026-11-23

Authoritative checkout: `.mobocom/mobocom-pay`, branch `feat/mobocom-pay-2026-11-23`, from freshly fetched `origin/main` `bcdfbdc7` (1.7.21). The root and `.mobocom/autonomous-foundation` contain unrelated work and were not reset or used as product-edit targets. This handoff records local work, not deployment or a live financial service. Read [the spec](../../specs/mobocom-pay/SPEC.md) and [Persian operation/API guide](../../MOBOCOM-PAY-FA.md).

Owner requested MoboComPay for external stores/services and Telegram bots, card-transfer incoming funds, detailed reports and fiat/crypto settlement. Clarifications: bank provider is not selected; incoming verification should be automatic through a replaceable connection; payouts require administrator approval. Initial rails are IRR/bank, TRX/TRON and USDT/TRON. The owner said other networks are needed but has not named them; no additional network is assumed enabled.

## Implemented ownership and behavior

- Billing owns the domain contract/policies in `src/modules/billing/domain/pay*.ts`, composed commands/read models behind `src/modules/billing/server/pay.ts`, HTTP delivery behind `server/http/pay.ts`, and six typed Pay models. Thin Next routes cover session `/api/pay`, bearer `/api/v1/pay`, admin `/api/admin/mobocom-pay`, signed `/api/payment/mobocom-pay/bank-events`, public `/pay/:id`, merchant `/dashboard/pay` and Admin `/admin/mobocom-pay`.
- The opt-in `src/plugins/mobocom-pay/manifest.json` adds `mobocom-pay.manage` and `mobocom-pay.settle`, Finance navigation, canonical section/maintenance registration and a module-filtered account link. Module off preserves rows and closes Pay; Core Wallet remains usable. Restricting the whole Pay section to groups also restricts guest checkout; machine access evaluates the authenticated canonical user's section access.
- Canonical User/standing/permissions, Public API hashed/revocable keys, Settings exact-value/history owner, strict Audit and Notifications inbox are reused. No new login, shared wallet, queue, general provider registry or Telegram client exists. Bearer endpoints do not accept cookie fallback. User/key/module/public API standing is checked again in financial transactions; merchant changes share a version fence with suspension.
- Enrollment starts PENDING. Another authorized administrator activates it. Active merchants manage terminals on the registered HTTPS return origin. Payment creation and settlement reservations bind request fingerprints to idempotency keys; external order IDs are unique per terminal. Return links are shown after persisted success only; integration fulfills after authenticated verification of ID/order/amount/status.
- Verification requires signed authoritative bank evidence and a trusted payment-specific `targetPaymentId`, exact bank account/IRR amount/reference and occurrence inside the payment window. A customer reference alone cannot assign a deposit. Unbound/mismatched events remain unmatched; either event/hint arrival order is supported. Replays cannot credit twice. Raw body is bounded to 8000 bytes and HMAC-authenticated with a 300-second timestamp window before consuming trusted feed quota. No arbitrary external URL is fetched.
- Verified net proceeds enter canonical Wallet via PAY_CREDIT, canonical Billing Payment journal via provider MOBOCOM_PAY (no top-up invoice/recovery), strict audit and the existing inbox in one transaction. Bank identifiers with Pay history cannot be overwritten; the existing delete action deactivates a used account rather than losing financial history.
- Wallet adds `withdrawableMinor` as an exact IRR subset, plus immutable delta/after provenance and a unique original-purchase reversal link on WalletTx. Every canonical movement locks the account before reading both balances. Ordinary credits do not become withdrawable; purchases consume ordinary funds first and then proceeds. Settlement PAY_RESERVE debits both once; rejected requests PAY_RELEASE both once. Failed/VOID checkout reversals restore exactly the original PURCHASE provenance, and the invoice closes before money is returned, preventing stale callbacks from consuming refunded credit.
- Five-minute settlement quotes snapshot IRR source/fee, manual exact rate, asset/network/decimals and output atoms. No market-rate fallback is invented. Administrator approval and recording an external transfer are separate state claims. No self-approval; bank reference/chain hash and duplicate-proof uniqueness are required. Marking PAID does not send or independently verify an external transfer. Approved-but-not-sent requests can be rejected by the API; an ambiguous sent transfer must be investigated before any reserve release.
- Reports expose exact gross/fee/net, daily trend, settlement state, destination/network/transfer proof and timestamps. Merchant lists are searchable, paginated and CSV-exportable under the same ownership; spreadsheet formula prefixes are neutralized. CSV caps at 1000 rows per export page; Admin overview currently caps at 200 merchants/settlements and 100 payments/events. This is not unlimited forensic reporting.
- Public checkout is noindex, no-referrer, private/no-store and excluded from the existing page-cache/analytics paths. Persian RTL and existing SDS/MoboCom tokens remain; protected public sections were not redesigned. Unslop by Damir Sokolovsky (CC-BY-4.0) guided spacing/hierarchy/visual passes; the requested [OpenDesign](https://github.com/nexu-io/open-design) brief and inspect/refine approach was consulted as a design reference. No OpenDesign application/daemon/account was installed or claimed connected.

## Migration and compatibility

`prisma/migrations/20270325120000_mobocom_pay/migration.sql` is additive and listed under `unreleased`. Both Prisma schemas match. Existing published migration hashes remain unchanged. The migration creates typed/FK/indexed Pay records, widens WalletTx types, enforces withdrawable subset/precision/state rules, immutable financial facts, valid settlement transitions and deferred bank/wallet/quote proof links. Foreign keys preserve financial references.

Legacy accounts/ledger default withdrawable provenance to zero. Telegram placeholder merging refuses source accounts carrying Pay ownership or positive withdrawable funds rather than silently dropping provenance. General Store merchandise refunds remain nonwithdrawable; only a linked full cancellation of a purchase reservation restores its original proceeds. Do not claim arbitrary/partial refund provenance is implemented.

## Executed local evidence

Checks ran against exact copied task source in an isolated Linux runtime, with private generated Prisma 5.22 client, UID1000 and no `.env`. The original `/app` source/dependencies and production database were not migrated. Docker/WSL restarted during initial preview attempts; private source/client/cache damage was detected, recopied and regenerated. A separate loopback-only task container reused the installed image and read-only dependency volume; bounded preview memory and disabling unrelated modules **on the owned fixture database only** stabilized browser validation. Early failed attempts are not counted as passing evidence.

| Scope | Actually executed result |
| --- | --- |
| Fresh PostgreSQL migration | All 208 migrations applied on owned empty test databases; native `scripts/run-pg-checks.cjs mobocom-pay` passed |
| Native financial scenarios | Both bank arrival orders; duplicate/conflicting events; unbound/attacker attribution; no hint-only credit; ownership; PENDING/module-off denial; exactly-once journal/credit/audit rollback; same-key replay/payload conflict; concurrent over-reservation; exact refund/rejection; self-review denial; IRR and TRX/USDT quotes/address/hash checks; immutable quote/ledger/amount/state; expired quote; bank identifier/deactivation preservation; full failed-invoice provenance and stale callback refusal |
| Populated upgrade | 207→208 on separate owned database preserved `1234567890123456` legacy IRR minor units/ledger exactly, set withdrawable fields to0 and allowed ordinary Core spending |
| Deliberate faults | Removing trusted target attribution, skipping invoice closure and accepting a bad HMAC each failed the checks in separate disposable source copies; production source retained. A redundant candidate-filter-only mutation initially survived because deferred DB proof already refused diversion; it was not reported as a detected fault |
| Unit/regression | 180 tests across connected/account-security, payments SMS/Mellat, returns/invoice, invoice rules/subject, navigation, pagecache and scale passed; added exact bigint/fee/rounding and exact-body/HMAC/quota tests run in existing test:site file |
| Static gates | Full private-runtime TypeScript, source/import syntax, architecture, security, audit, money primitive/schema/UI, schema parity and release manifest passed. Generated catalog check passed after staging the new catalog (7 generated outputs match the Git index) |
| HTTP contracts | Spectral6.17.1 OpenAPI lint:0 diagnostics; official SHA256-verified Hurl8.1.0:4 requests passed (create, query, replay, foreign owner404). No oasdiff or external consumer/Pact claim for these new paths |
| Current authority | Actual signed section-only manager/settlement staff showed correct independent permissions; private bank/config fields hidden from settlement-only staff; forbidden cross-permission and foreign-Origin writes returned403 |
| Real browser | PostgreSQL-backed checkout hint→pending→signed bank→PAID; merchant quote→reserved request; administrator approve→record external bank reference→persisted PAID; authenticated enrollment→PENDING, expandable record and CSV. 4 intermediate +11 member/checkout/enrollment +5 admin scopes returned axe0/overflow0 and no page errors at1440 light/dark and390 light/dark with reduced-motion. After final readable component extraction, the actual flow and19 scoped screenshots were rechecked:4 checkout/overview/quote,10 member/checkout/details/pending and5 Admin, all axe0/overflow0/page-errors0 |
| React Doctor | Scoped installed CLI with telemetry/supply-chain off: no errors; reviewed warnings for form preventDefault, controlled async/abort, complexity and repeated form JSX. Final scan over14 Pay component files:0 errors,8 reviewed warnings. No rule suppression or dependency/config baseline relaxation |
| Scoped security scans | Local Semgrep rule over12 financial source files:0 findings/errors (not a whole-program certification). Redacted Gitleaks over changed files found one unchanged public Base32/TOTP known-answer fixture in the preexisting account-security test; verified in base HEAD, no live secret and no suppression added. Do not report the scan as0 findings |

Raw receipts/screenshots/temporary tools: root ignored `.mobocom/pay-qa/`. Native runner is optional/disposable-only: `DATABASE_URL=<owned mobocom_pay_test_*> node scripts/run-pg-checks.cjs mobocom-pay`. Do not aim it at a live database. Canonical source is the maintained worktree; scratch source is not the continuation checkout.

## Remaining integration and safe continuation

1. Choose the actual bank provider and implement its adapter against the existing signed bank-event contract. Demonstrate that `targetPaymentId` comes from bank-attested payment-specific attribution, with real credentials held privately; verify feed replay/clock/availability on the Iran host. Environment variable presence alone is not a verified bank connection. Incoming remains off until this is proven.
2. Obtain the owner's additional USDT network names; add typed rails, address validation/precision, quote contracts and test evidence before enabling them. No private-key custody, automatic bank/chain payout, live FX feed or on-chain receipt verification is present.
3. Before launch, verify operator handling of late/unmatched bank rows, suspended merchants and ambiguous external payouts. Current UI has read-only bank investigation, not an override that credits unproven funds. Any richer reconciliation/manual correction must preserve immutable evidence and explicit financial claims.
4. No production build, live bank/Telegram/chain call, production migration, hosted workflow, PR, merge or deployment was performed for this request. Local implementation/fixtures do not establish provider/legal/production readiness.

Rollback after financial activity: disable incoming/module, keep the upgraded Wallet-compatible code and migration, preserve all history and investigate reserved transfers. An older Wallet binary does not maintain the new subset constraint. Forward-fix; no destructive down migration or automatic clearing of balances/reservations.

## Final local delivery record

Final private runtime matched54 product source/schema/migration SHA256 hashes. Full UID1000/no-env type/source/architecture/security/audit/money/schema/manifest checks,180 tests and the registered native PG runner passed after final extraction. Generated index check passed7 outputs, Spectral returned0 diagnostics, final Hurl4 passed and real section-only authority/Origin/module-off HTTP checks passed. Final browser source received19 clean scopes; the earlier full enrollment produced its own clean eleventh member scope. The source-only review has no outstanding high-confidence financial finding; provider limitations above remain.

The exact owned preview container52d4f922c3a6 and all three named mobocom_pay_test_20261123{,_native,_upgrade} databases were removed. The first private source/client/archives/session helper under original app /tmp were removed; /app/shared dependencies were preserved. Host fixture JWT/key files and the owned3417 tunnel were removed/stopped. Original app readiness and session returned200 inside its container. Windows forwarding on127.0.0.1:3000 initially returned UND_ERR_SOCKET after the earlier Docker/WSL restart. A read-only comparison verified3236 original source files and package/config/start-script bytes identical to the current mounted source; restarting that original local container restored Windows readiness/session both200, with existing data/seed preserved and no Pay code installed into it. Raw non-secret proof remains under ignored root .mobocom/pay-qa. No full build, live provider, PR, merge, hosted workflow or deployment.

Code delivery is local commit 321a1238; this final documentation record updates the completed cleanup/original-port recovery. Owner merges/deploys; branch remains local.

## Pay/Cloud layout and first-terminal repair — 2026-11-26

Owner rejects the narrow specialist frames, scrolling default menus and lifeless
Pay landing, and reports that every website terminal fails with the missing
business-website message. Authoritative checkout .mobocom/pay-cloud-ui, branch
fix/pay-cloud-ui-2026-11-26, base main 44a501be (after the immutable 1.7.23 release).
Existing unrelated/unmerged worktrees are preserved. This is a scoped repair,
not a new theme or provider integration; publication/deployment is not performed.

Implementation:
- MerchantShell and CloudShell fill the viewport with a 276px full-height side
  column and fluid content/header/footer. Remove both the outer 1600px cap and
  the overlooked 1440px Cloud root-div cap. Only the current menu group opens
  by default; existing explicit choices, accessible scrolling, active-link
  marking and native mobile/tablet modal/focus/resize behavior remain. Map SDS
  brand surfaces to MoboCom's approved accent, style nested appearance controls
  and prevent global Admin active-label colors leaking into the dark drawer.
- Pay homepage uses 32px desktop gutters, an asymmetric payment-request
  illustration explicitly labeled as a sample, readable service/process/FAQ
  compositions and restrained existing-theme materials. Settings, routes,
  public theme header/footer and gate/application states remain. Public Cloud
  and protected product pages are untouched. FRONTEND_QUALITY records the
  fluid specialist frame and 1920px/menu-height acceptance; canonical generated
  AI knowledge is refreshed, without a competing design system.
- Root cause of terminal failure: enrollment website is optional, while
  createTerminal required merchant.website before reading the entered returnUrl;
  the form offered no registration path. Active merchants now explicitly send
  initial website only for WEBSITE/BOT when their stored website is empty.
  The existing HTTPS/public-host and same-origin policy validates it. Refuse
  existing origin-dependent terminals or bot callbacks, claim empty website
  against status/version, increment/audit it and insert the terminal inside
  the same serializable transaction. Existing registered websites cannot be
  replaced through terminal creation. No fee, credit, payment or auto-confirmation
  ownership changes; no schema/dependency/version bump. The UI shows the initial
  field or registered-site guidance, with native labels/required/length bounds.
  The optional write-only website request field is documented in the existing
  v1/v2 TerminalCreate OpenAPI schema and MOBOCOM-PAY-FA guide.

Executed evidence (local Linux Node 22 / UID 1000 / no .env, two isolated PostgreSQL
databases owned by a NOSUPERUSER role):
- npm run check passed twice; final run 96s: 1166 site /53 connected-source /4
  backup /14 billing plus configured architecture/source/schema/security/contract/
  type gates. The final browser-only CSS corrections do not change those APIs.
- node scripts/run-pg-checks.cjs pay-assets pay-merchant-account cloud-workspace
  passed in 13s. pay-assets now covers empty initial website, inactive/foreign
  access, invalid HTTP/IP/mismatched callback with unchanged stored data, first
  successful registration and rejection of later replacement. Both databases
  deployed all 222 migrations from empty. No new production migration is required.
- Actual Chromium/Playwright: 12 main views (Pay merchant, Cloud, public Pay at
  390/1440 in both themes), plus 17 wide 1920/mobile 320/tablet 768/1024 and themed
  application/restricted views. Axe and horizontal-overflow checks pass across
  these scopes. Desktop content is measured at viewport minus 276px; landing
  gutters are measured at 32px. Default nav fits 900px viewport, native drawers
  pass Escape, focus restoration, body-scroll and desktop-resize checks.
  Cloud capacity comes from an owned synthetic active service with automation off.
- The actual terminal form first rejects a foreign callback without saving the
  website, then returns 201 and persists exactly one initial website/terminal;
  a subsequent different-domain request returns 409 with no replacement/extra
  terminal. Screenshots and redacted receipts remain ignored in var/pay-cloud-ui.
- React Doctor on page.tsx, terminals.tsx and both navigation components, files
  scope, no telemetry/supply-chain, blocking error: 0 errors, 4 reviewed warnings
  in the existing terminal form (complexity, deliberate JSON onSubmit and two
  custom Field-wrapper label false positives). Actual getByLabel and axe pass;
  no suppression or framework/form-system replacement was introduced.
- Scoped Semgrep: 0 findings/errors; redacted Gitleaks: 0 findings.

Initial runs exposed landing-number and active-drawer contrast, and a Cloud
inner width cap; each was fixed and affected/final browser scopes rerun. The
preview's 4GB dev compiler restarted, so only its own heap was raised to 6GB.
The original private hostname could not be reached by this browser while local
TLS worked; verification uses isolated HTTPS localhost:3161. Harness assumptions
about a numeric child, a section instead of Cloud's div, JSON envelope and a
strict text locator were corrected; final persistence assertions remain.

Cleanup completed: only the verified owned preview/tunnel stopped; both owned
databases, role, runtime, temporary source archives and synthetic session/TLS
files removed. Shared app3000 returns HTTP 200; other worktrees, DBs, keys and
released 1.7.23 assets remain unchanged. No hosted workflow, live payment/provider
call, production build, new release or destination deployment is claimed.
Rollback is the scoped UI/API change revert; no financial/data purge is needed.

Review delivery: [PR496](https://github.com/WebNetData/MoboComCMS/pull/496)
targets main and remains open for owner review. Implementation commit 9857fad8;
9763a43a preserves unrelated historical ledger/map formatting. Subsequent delivery
record changes are documentation only. No merge or destination update was performed.
## Multi-card SMS confirmation — 2026-11-28

Automatic transfer allows saving a gateway with no fixed account. Select the
receiving accounts in Pay settings and register a verified SMS source for
each destination. A gateway with a legacy fixed account keeps using that
account until switched to the pool. Each quote fixes its destination and
globally unique amount. Ready accounts take priority. The merchant flow can
still accept a receipt for manual review.

The SMS parser recognizes the Bank Melli credit marker «انتقالی:» and the
earlier spelling. A general account requires the configured account number
and an account capture in the credit template. In a multi-account pool, a
source needs to identify its account. A wrong or ambiguous account is rejected.
An automatic merchant credit still requires a receipt.

The additive `20270418180000_pay_sms_account_pool` migration updates the
source binding guard. Parser unit tests, the PostgreSQL collection and
shared-checkout checks, and the Edge settings and template flow passed.
The connected fixture covered two general accounts at Bank Melli, routing,
wrong account, receipt requirement and replayed SMS. The existing
`pay-routing-operations` fixture also failed at its delivery status assertion
on untouched `main`. No live bank SMS was sent.

## Payment follow-up and period closing — 2026-11-28

- The Admin reconciliation desk filters accepted quotes awaiting a receipt,
  receipts awaiting a configured SMS source and cases for manual review. A
  validated early SMS can appear as an unlinked candidate. Receipt decisions
  use the existing single-posting path.
- Admin and merchant reports show contractual net amounts and reconcile
  posted credit against completed settlements in the date range, per source
  currency. The result describes period movement. The merchant terminal
  filter scopes payments and the daily CSV. Wallet settlements are
  merchant-level.
- Connected checks cover receipt-before-SMS, SMS-before-receipt, manual
  receipt and replay, terminal filtering and settlement totals. Edge verified
  the staff queue and report, mobile merchant report, terminal selection,
  CSV downloads and scoped accessibility.

## Permanent payment engineering gates — 2026-11-28

Worktree `.mobocom/pay-reliability-engineering`, branch
`chore/pay-reliability-engineering`, base `b1c09c39` on `main`.
The owner made [Pay Reliability](../../../.agents/skills/mobocom-pay-reliability/SKILL.md)
mandatory for direct and indirect payment changes and paired it with Premium
Design for affected payment UI. Both client copies contain the same skill and
regression reference. [Engineering gates](../ENGINEERING_SKILLS.md#payment-quality-gates)
are the source of test commands and delivery rules.

The existing connected runner now exposes all 16 registered Pay regressions
through `npm run test:pay`. It refuses missing, malformed or non-disposable
database URLs before spawning a check. The separate `pay-center-upgrade`
check seeds historical users through old columns and compares all applied
migration names against the current migration directories. Its historical
settlements, quotes and wallet invariants remain asserted. This slice changes
test infrastructure and project policy only.

Executed locally: a full migration and all 16 connected Pay checks on
PostgreSQL 17.11 as a non-superuser, the historical upgrade on a second empty
database, all 67 scoped unit cases in Linux, and architecture, source,
schema, migration-manifest, money and security gates. The original upgrade
fixture used an old migration count and attempted to read the newer
`User.loginPolicy` while seeding. The corrected fixture passed.
Guard tests rejected three invalid database inputs without echoing them.
The Codex app-server reported both skills enabled in repository scope.
Both entrypoints passed the skill validator and both reference files matched
their mirrors. Independent diff review found no blocking issue.

The manual Checks workflow provisions two separate owned databases and fails
when either Pay step fails. YAML routing and offline zizmor passed. The
hosted workflow was not dispatched. The owned synthetic databases and roles
were removed after verification. Payment PR evidence and independent
approval remain review controls. This tooling change required no browser
run, real funds, provider request or production change. Revert this policy
and test-infrastructure commit to roll back. There is no application schema
or financial data rollback.

## Terminal receiving accounts and merchant workspace — 2026-11-28

Worktree `.mobocom/pay-reliability-engineering`, branch
`fix/pay-account-lifecycle-and-workspace`, base `c50f9392` (Pay engineering
gates over `b1c09c39`). The owner requested safe removal with SMS verification,
a configurable receiving card per terminal, a wide merchant ticket surface,
complete account identity and a redesigned Pay home.

Billing's account DELETE previously retried an FK rejection when a verified
SMS source had the only reference. The handler now locks and evaluates the
account before making a claim. Actionable payment or review obligations block
removal. Verified SMS and automatic histories cause an archive in place and
disable the attached sources. Old ordinary accounts with history retain
reversible deactivation. The admin list omits archived accounts and reports the
actual removal action. A receipt still marked pending on an already-paid
invoice remains historical evidence. It no longer blocks archival.

Admin → Pay → Merchants → terminal now offers a destination-card selector.
The writer validates the existing Pay permission, request Origin, merchant
and terminal scope, version and effective gateway policy. Card options require
the existing SMS intake and verified source to be ready. The Admin projection
contains only the last four card digits. Billing snapshots the explicit
destination on a payment before checkout. Archived terminal selections stay
visible as unavailable until reassigned or cleared. Already issued quotes and
ledger rows keep their destination. The additive migration
`20270418190000_pay_terminal_receiving_account` adds archive status, both
nullable relations and the PostgreSQL payment snapshot immutability guard.
No production migration was run.

The Pay landing has a payment preview, capability and onboarding sections
and the primary merchant-dashboard action. The ticket workspace uses the
existing shared ticket API with Pay-specific wide layout and mobile treatment.
The sidebar and drawer wrap the full email next to the profile identity. The
site PWA invitation retains its public behavior and stays clear of merchant
workspace routes. Admin form operations and the landing follow the existing
SDS tokens and focus behavior.

Evidence: PostgreSQL 17 isolated non-superuser tests reproduced the original
400 and exercise concurrent removal, missing Origin/permission denial, policy
scoping, immutable destination, pending retention, automatic single credit,
and archival after settlement. All 17 connected Pay checks passed. The populated
historical settlement upgrade passed and all migrations deployed from empty.
Linux `npm run check` passed with 1171 site, 53 connected source, 4 backup
and 14 billing tests. Final TypeScript, security, schema and release-manifest
checks also passed. The final Linux `npm run build:postgres` completed and
passed the runtime trace check. Local Edge
with an isolated application and actual APIs saved and reloaded assignment
and account deletion. Edge and axe checked public CTA, new Pay
home, merchant identity and ticket interaction across seven desktop, tablet
and phone/theme combinations, including drawer Escape, active email hit
target, native FAQ keyboard action and public/merchant PWA boundary.
The application page returned 200. React Doctor had no blocking errors.
Scoped Opengrep and redacted Gitleaks returned no findings. An independent
review drove the immutability and policy changes and verified their final
source and archive behavior. Screenshots remain local in
`var/pay-lifecycle-browser`.
The synthetic PostgreSQL databases, role and preview session files were removed.

During release, apply the registered migration before upgrading the app.
To roll back the app use its previous build, keeping the additive columns
and constraints and the financial records. Keep assignment configured only
where the receiving bank and the existing SMS source are operational. Local
evidence uses synthetic accounts and SMS. A real bank or production rollout
was outside this slice.

## Pay landing header refinement — 2026-11-28

The public `/pay` landing moves the Pay brand into the introduction and
puts the keyboard-accessible features link beside the hero actions. The
standalone strip illustrated in the owner's screenshot is gone. The features
anchor, merchant and application links keep their existing destinations.
Edge checked keyboard navigation, CTA and overflow at 320, 390, 768, 1440
and 1920 pixels across light and dark configurations, with scoped axe at
390 and 1440. React Doctor and independent source review found no issues.
The change is driven by Pay landing presentation. See the
[Cloud workspace follow-up](CLOUD_WORKSPACE.md#workspace-identity-and-overview-refinement--2026-11-28)
for the paired worktree record.

## Pay Admin visual workspace — 2026-11-28

Continued from `56338fde` in `.mobocom/pay-reliability-engineering` on
`fix/pay-account-lifecycle-and-workspace`. Scope is the content of eleven
Pay Admin views. The navigation and its destinations retain their ownership.
The workspace presents the operation queue and bank readiness clearly and
uses consistent panels, form controls, tables, state badges and focus styles.
Settings group receiving and fees, smart transfer, settlement and SMS
sources. Merchant details and the operational desks keep existing
permission checks, request handlers and success/empty/error flows.

All 17 payment regressions passed on isolated PostgreSQL 17. TypeScript,
source checks and scoped React Doctor completed. The preview uses synthetic
administrator, merchant and bank-event records. It checks all eleven views
in Edge at 1440px dark and 390px light with zero scoped axe violations. It verifies menu routes and persisted invoice expiry after reload. The independent review worker was unavailable; the lead reviewed the final diff.
Screenshots are local in `var/pay-admin-design`. Rollback is a revert of this
presentation commit. No database migration or production rollout is part
of this change.

### Full-width Admin content

The Pay Admin page uses the shared Admin shell for content width and
gutters. That rule covers the loading and populated workspace. Edge
compared the width and horizontal position of all eleven views with
`/admin` at 2560, 1440 and 390 pixels. The matched content widths were
2168, 1048 and 362 pixels. No document overflow or scoped axe violations
were found. Screenshots are local in `var/pay-admin-width`.
`source:check` and the isolated PostgreSQL `pay-financial-period` check
passed. React Doctor reported two maintainability warnings in the
existing Pay Admin component (complexity and duplicate JSX).

## Bank account conflict and archive recovery — 2026-11-28

Continued from released main `7ead0be9` on `fix/pay-bank-account-save-conflict`.
An attempted duplicate of a dedicated bank identifier previously returned
HTTP 400 with the raw Prisma exception. The database remains authoritative
for normalized card, account and Sheba collisions, including concurrent
writes and archived dedicated accounts. The Admin form gets HTTP 409 with
actionable copy and preserves the draft. It lists archived destinations
with only a masked identifier and can restore the original row inactive.
The existing permission, same-origin check and strict audit protect
restoration. Sources remain inactive, and payment evidence and assignments
keep their original links. This change adds no migration.

The connected lifecycle fixture reproduced the original HTTP 400 before
the fix. On PostgreSQL 17 with a disposable non-superuser database,
`pay-account-lifecycle`, `pay-bale-collection` and
`pay-routing-operations` passed. The lifecycle check covers normalized
duplicates, immutable dedicated identity, permission and Origin, concurrent
restoration, one audit record, preserved inactive source and separate
activation. Edge checked a real dedicated archive conflict, persisted
inactive restoration and successful distinct registration at 1440px dark
and 390px light. Scoped axe and viewport checks passed. Local screenshots
are in `var/bank-save`. Source, architecture and security checks passed.

## Bot order contact and receipt image retention — 2026-11-29

The authenticated bot adapter records the first order's `user_id`,
`username`, `first_name` and optional Iranian mobile `phone_number` in
the delivery's encrypted customer contact snapshot. Replays cannot replace
it. Payment details disclose it only to full-access staff and audit each read.
These fields describe the bot's customer. The verified payer mobile remains
separate and comes from checkout OTP. Existing orders have no contact snapshot.

The Pay settings revision records the image retention policy. Full-access staff
can set an interval of 1–3650 days or enter 0 to pause; the default is 90.
The scheduled sweep applies to reviewed Pay receipt images from the review
date (submission date for older finalized rows without a review date). It
preserves pending receipts and all receipt, invoice and payment records.
An interruption after unlink is retried safely. The scheduler requires
background jobs enabled or an hourly external cron calling
`node scripts/run-internal-job.cjs pay-receipt-retention` with the existing
worker secret. Already deleted files can only be recovered from a
backup. Migration 20270418230000 is additive and remains unreleased.

## Receiving continuity without SMS — 2026-11-28

On `fix/pay-bank-account-save-conflict` after `7c8691b9`. An assigned
general card inside the gateway's allowed receiving accounts retains its
fixed destination and unique amount when SMS becomes unavailable. The
checkout requires a receipt and uses the existing manual review path.
New fallback quotes have no frozen SMS bindings. Site checkout and pinned
dedicated accounts still require verified sources. An archived or inactive
destination stays unavailable for new payments.

Pay settings validate newly selected bank accounts. A previously selected
inactive or archived account can remain selected while an unrelated
setting changes. Keeping the explicit selection avoids an implicit
fallback to the general account list. The operator can remove it when
changing receiving policy. This change adds no migration.

The connected fixture reproduced gateway unavailability before the fix. It
now checks the same assigned card through quote creation, an amount divisible
by 10 rial, receipt upload, approved manual settlement and exactly one
wallet credit. It confirms the site and dedicated account guards remain
active, checks settings persistence with an archived selection and rejects
new invalid selections. Edge checked eleven Admin views at 1440px dark
and 390px light, including the card assignment copy and persisting invoice
expiry with an archived account selected. A selected-account contrast
failure was corrected and scoped axe and overflow checks then passed.
Screenshots are local in `var/pay-continuity`. No live bank feed was used.
All 17 connected Pay checks and the historical upgrade passed on isolated
PostgreSQL 17. Architecture, source, TypeScript, security and React Doctor
checks also passed. Scoped Opengrep reported zero findings.

## Receiving activation for public onboarding — 2026-11-28

On `fix/pay-bank-account-save-conflict` after `9f5bf415`. An Admin edit
that enables receiving evaluates the proposed SMS policy and proposed
bank selections together. Manual card transfer readiness respects the
same explicit selection. An active account outside that list no longer
makes the gate pass. The settings PATCH requires an explicit same-site
origin. The existing revision claim and audit remain in the transaction.
No migration or public API revision is required.

The public application form waits for its client handler before it accepts
input. Its native form method is POST, so a submit before initialization
cannot append application fields to the URL. The application still creates
a pending merchant through the authorized endpoint.

All 17 connected Pay checks and the historical upgrade passed on isolated
PostgreSQL 17. The connected gateway regression covers changing the saved
pool and enabling receiving in one request, refusal for the archived-only
manual pool and missing Origin. The Admin settings browser check refuses
the archived-only selection, persists a corrected pool and invoice expiry,
and passes scoped axe at 1440px dark and 390px light.
Edge at 390px also verified the guest gate, the disabled HTML-only form,
submission with JavaScript, no application fields in the URL, one pending
merchant with no terminal, and navigation to the status view. Scoped axe
passed on the application form. TypeScript, architecture, source and
security gates passed. React Doctor found no issues in the application
component, and scoped Opengrep found zero findings.

### Operational evidence before opening receiving

- Verify the deployed version and run a real checkout on each enabled
  receiving path with a dedicated test merchant and a controlled payment.
  Check receipt admission, one wallet credit and one visible settlement
  record. If SMS is configured, verify the approved forwarder, wrong-account
  rejection, receipt/SMS ordering and retry on that path.
- Review terminal policy and its card destination under the actual merchant
  configuration. Check the merchant's delivery acknowledgment where bot
  or webhook delivery is enabled.
- For a higher-volume opening, review unique-amount capacity in the existing
  transfer monitor against the expected per-price demand. Historical amounts
  remain reserved, so the configured range can exhaust even without pending
  payments. Receiving can be paused via Pay settings if commissioning
  finds an issue.

## Pay transaction details in Admin — 2026-11-28

Continued from merged main `45cf3edf`. Admin payment search accepts an
invoice number, confirmed payment number or transfer reference alongside
existing filters. The existing expandable row requests details explicitly.
The private same-origin endpoint projects the invoice and confirmed
principal Payment ID, recorded references, verified payer contact and
timestamps. Full phone requires full Admin access and an audit entry
without the phone in metadata. Pay managers see up to four digits. No
contact was added to the payment list, merchant or machine contracts.
Times are presented in Tehran. A bank-reported minute is presented as an
interval, and customer receipt time is identified separately. No schema
change is required.

PostgreSQL `pay-bale-collection` and `pay-private-api-access` passed.
The connected fixture covers existing bank evidence, invoice and payment
number lookup, masked scoped access, merchant and missing-Origin denial,
and one audit entry for full disclosure. Edge checked the explicit reveal
and its removal on collapse, search, exact timestamp, one-line mobile
number and scoped axe at 1440px dark and 390px light. TypeScript, source,
architecture and security checks passed. React Doctor reported no issues
in the new details component. Screenshots are in `var/pay-payment-details`.

The follow-up adds the effective payment deadline and the persisted receipt
review time in the same Admin detail panel. Exact identifier searches accept
Persian, Arabic and Latin digits. Stored literal values remain searchable.
The connected collection and private API checks passed, along with TypeScript,
source, architecture and scoped React Doctor. Edge verified localized invoice
search, the `فاکتور` label, deadline and scoped axe at 1440px dark and 390px light.

## Advanced transaction search in Admin — 2026-11-28

The same Admin payment list combines identifier search with payment and
receipt status, merchant and terminal, gateway used, the final four digits
of the verified payer phone, inclusive Tehran calendar dates and the
original order amount in rials. Results have deterministic ordering.
Receipt status refers to stored receipts, independently of payment status.
Filtering uses authorized database queries before counting and pagination.
No full phone is needed, and no public API or schema change is involved.

The PostgreSQL collection fixture verified combined filters, mismatches
and invalid inputs. Private API checks, TypeScript, source, architecture
and security checks passed. Edge verified the combined filters, Jalali
calendar, empty results, reset, payment details and scoped axe at 1440px
dark and 390px light. React Doctor found no issues in the payment desk.

## Customer evidence, ticket context and payment-link lifecycle — 2026-11-29

Continued on `dev` in the Pay worktree. The existing Billing and Support
owners now cover receipt image feedback, exact duplicate-file and bank
reference signals, a public verifier for payer-issued paid receipts, an
audited Admin dossier, receipt appeals and two-way ticket/payment links.
Signals remain advisory and old image hashes are left empty. Customers view
their own linked payments. Staff must have Pay access to open the linked
Pay dossier from Support. Staff linking also requires ticket handling scope.

The merchant finance report can export paid transaction rows and actual
wallet credits for its selected period and terminal. A merchant can cancel or
atomically replace an unstarted standalone link. Payments with an invoice,
gateway attempt or bank signal stay under the existing review path. The
three additive migrations have entries in the release manifest.

All 18 connected Pay checks passed on a fresh migrated PostgreSQL database
owned by a temporary non-superuser. Coverage includes competing replacements,
started and other-merchant denial, receipt duplication, paid receipt
verification, scoped ticket links and merchant finance rows. TypeScript,
architecture, security, schema parity, money schema and the release manifest
checks passed. Scoped React Doctor finished without errors and reported
seven warnings. The dossier revokes its object URL after the download.
Independent review identified missing links in ticket threads and stale
context when opening a generic ticket after an appeal. Both were fixed.

Edge on the existing `mobocom-app` at port 3000 exercised merchant
cancellation, the resulting customer screen at 390px and the two-way
payment link in the customer ticket. Scoped axe found no violations in
the merchant confirmation. The mobile public receipt-verification form
also showed the expected error for an invalid receipt code.

The versioned merchant API projects cancelled links as `EXPIRED` in
the existing closed status enum. The expired filter includes those links
for API callers and the native panel keeps its explicit cancelled status.
The connected terminal-key regression, parsed OpenAPI status checks and
independent follow-up review passed for this projection.

Open roadmap work includes refunds, payment-message history, checkout
branding and funnel reporting, operational reference fields, routing and
capacity policies, the full reconciliation report and period closure.
Refund effects are pending in the CSV and settlement views. Single-step
identity onboarding and merchant fulfilment events also remain open.

## Refund review queue — 2026-11-29

Continued on `dev` from `517ce25a` in the Pay worktree. The verified
MoboCom account can submit one refund request for a paid linked payment
from My Invoices. Operations can open the paginated refund queue from
the existing payments panel or its overview count. Staff claim status and
revision before recording a decision and a customer-facing note. Review
events appear in the payment dossier, and the final decision creates one
account inbox event without dispatching external channels.

Migration `20270419040000_pay_refund_queue` adds a unique payment relation
and checks required fields per state. It leaves paid financial histories
intact. Roll back the local app to the previous revision if necessary and
retain the additive table and any cases already recorded. Applied to the
existing `mobocom-app` local database only.

Independent review found stale responses could overwrite the active filter.
All loads now use the same abortable effect. The connected suite covers
customer ownership, same-site writes, concurrent submissions and decisions,
the live queue count, customer-visible decision and one inbox event. Wallet
row count and payment status remain constant through review.

`npm run test:pay` passed all 18 suites on migrated PostgreSQL. The final
queue-count and Inbox additions passed a rerun of `pay-shared-checkout`.
Edge verified submission and the final customer-visible decision at 390px,
plus the overview link, staff review and final-status filter at 1440px.
Scoped axe checks passed for the customer form and admin queue.

The READY decision tells the customer coordination can begin. Transfer
confirmation, provider reversals, wallet settlement effects and completed
refund exports remain open.

## Merchant settlement calendar — 2026-11-29

The existing private settlement center now returns active scheduled requests
for that merchant only. The UI groups them by Tehran calendar date, marks when
the scheduled time has arrived and links to the existing request report.
Display is capped at 100 active scheduled requests with a visible notice.
The calendar and balances refresh from the same endpoint. The Wallet account
continues to own the available balance and open settlements own the reserve.
There is no worker, funding change or migration for this feature.

Connected `pay-settlement-center` checked the calendar projection, tenant
isolation, available balance after reservation and disappearing cancelled
requests. The calendar UI can roll back without changing settlement records.
Independent review identified a stale refresh that could overwrite a fresh
calendar or available balance. The settlement center now cancels superseded
reads, including refreshes started before a settlement request. Edge checked
the mobile empty state and refresh using the existing local app, with scoped
axe and no horizontal overflow. PostgreSQL verified populated calendar rows.
TypeScript, architecture, security, schema and release-manifest checks
passed. Scoped React Doctor reported the existing settlement component
complexity warning and an incomplete maintainability pass.

## Rial refund execution — 2026-11-29

Follow-up from `b4452186` on `dev`. The queue now supports explicit
`READY → FUNDED → COMPLETED` actions. Pay management and settlement
permissions are both required. Funding reserves the exact invoice total in
the merchant's withdrawable IRR wallet. The funding relation, amount,
source wallet owner and canonical movement are checked in PostgreSQL.
Completion records a staff-attested external bank transfer with a unique
reference and creates one account Inbox event. Replaying completion leaves
the reserve debit unchanged. The original payment remains a paid history
record. Completed refunds have a dedicated period- and terminal-scoped CSV.

Independent review identified funder-unavailability and owner access issues.
Full Admin can now record a verified handover, with the original funder
preserved and the completing actor in Audit. A full-admin merchant-owner
override is also audited. Ordinary staff remain under the original scope.

Additive migration `20270419050000_pay_refund_execution` ran on local
`mobocom-app`. Retain the migration and records if rolling back the UI.
Do not operate the prior review application against funded work in progress.
Current limits are manual bank transfer, IRR funding only, and no automatic
release of a pending reserve. The report uses the recorded confirmation
time and the invoice total rather than any separate collection adjustment.

The connected shared checkout scenario covers conflicting approvals,
concurrent reservation replay, reservation ownership, completion before
funding denial, different-reference replay denial, full-admin handover audit
and merchant-scoped CSV facts. Edge exercised request, approval, funding,
transfer recording, completed CSV and customer status at 390/1440px with
scoped axe. The scoped React Doctor run reported a pre-existing report
component complexity warning and incomplete maintainability coverage.
All 18 connected Pay suites passed, along with TypeScript, architecture,
security, schema parity, money schema and migration manifest checks.

## Refund reserve release and ledger comparison — 2026-11-29

Continued on `dev` from `00fcc6bb`. Staff can close a funded Rial refund
without a transfer after checking the bank and recording a customer-visible
reason. The amount returns to the same merchant wallet via an exact linked
`PAY_RELEASE` movement. The original reserve and approval note remain in
history. The release competes on the same status/version as the bank
transfer confirmation. The customer sees the reason and receives an Inbox
event. Released requests are excluded from the completed-transfer export.
USDT refund execution was excluded by the owner.

The financial report now compares paid order totals with invoice status
and amounts, collection evidence and posted wallet credit. The same Tehran
date and terminal filters drive the merchant/Admin result and CSV. The
independent review found a false positive for legacy invoice-less bank
payments. The comparison now accepts the original exact matched bank proof.

Migration `20270419060000_pay_refund_reserve_release` is additive. Retain
the released facts and ledger links if rolling back the application. Do
not use older queue code to operate on requests after this migration.

Native PostgreSQL fixtures check replay, exact restored wallet balance,
competing release/transfer completion, valid legacy bank proof and a
missing journal on an invoice-backed payment. Edge verified the reset
of confirmations when changing operations, the customer outcome, the
completed-only refund CSV and the merchant ledger disclosure and CSV.
Scoped axe passed. TypeScript, architecture, security, schema parity and
migration manifest checks passed. React Doctor reported incomplete
maintainability coverage and two complexity warnings.
The full final `npm run test:pay` run passed all 18 connected suites with
the fixture and disposable database cleanup completed.

## Merchant order follow-up and invoice messages — 2026-11-29

Continued on `dev` from `4c34f033`. Billing adds a merchant-only order
reference and private note behind a dedicated session endpoint. The prior
revision protects concurrent browser edits; Audit records only the revision.
The reference participates in exact merchant panel search, while machine and
CSV results retain their previous projections and lookup rules. The order
facts and hosted checkout remain independent of the private note.

The linked customer can open an invoice's account Inbox messages. Billing
emits payment confirmation and receipt rejection events through the
canonical Inbox inside the current transaction, and reads refund decisions
from the existing events. All message keys are exact and scoped to the
linked customer. The view shows up to 50 actual stored messages, with no
historical backfill and no OTP or SMS transport detail.

Migration `20270419070000_pay_internal_order` adds only the optional order
record. Retain saved private fields if rolling back the application.

All 18 connected Pay suites passed after migration; the final rejection
events were then checked with connected shared checkout and Bale collection.
Those assertions cover isolation, revision races, exact private reference
search, the public/CSV exclusion and invoice-scoped message chronology.
Edge verified private edit and search, the linked customer's message
history and scoped axe on the existing local app. TypeScript, architecture,
security, schema parity and manifest checks passed. React Doctor reported
the existing merchant payment component complexity warning and incomplete
maintainability coverage. Independent source review found no concrete issue.

## Checkout identity and funnel reporting — 2026-11-29

Continued on `dev` from `f58bee70`. The merchant terminal panel exposes a
version-claimed presentation form for a preset accent and short public
label. Public checkout shows the configured accent/label alongside the
stored merchant name. Versioned terminal APIs retain their prior shape.
The display updates from live terminal settings, including existing links.

The existing Admin and merchant reports expose a checkout funnel and
CSV scoped by Tehran creation date and terminal. One first-open record
per live pending payment is written from the browser. It contains only
payment ID and opening time. Independent IP rate-limit and same-origin
validation protect its write without sharing the payment-action budget.
The browser continues checkout if telemetry fails. Older progressed
links can contribute inferred counts, which are disclosed in the report.

Migration `20270419080000_pay_checkout_brand_funnel` adds checkout settings
and the first-open relation. Rolling back the app can leave both additive
data sources in place. The feature accepts text labels and approved accent
presets. Logo uploads and pixel-based visitor tracking were not added.

PostgreSQL checked stale and cross-merchant branding changes, rejection
of unsupported accent input, canonical name retention, Origin enforcement,
concurrent first-open replay and monotonic cohort conversion. Edge verified
editing the terminal, branded guest checkout at 390px, and the funnel and
CSV in the desktop merchant report, with scoped axe passing. The existing
local payment intake was disabled; first-open recording was verified in
the disposable connected PostgreSQL fixture. TypeScript, architecture,
security, schema and migration checks passed. React Doctor reported five
warnings in the touched surfaces and incomplete maintainability coverage.
Independent source review had no concrete finding.
All 18 connected Pay suites passed. The focused shared checkout suite also
passed as operating-system UID 1000 with a fresh non-superuser database.

## Merchant financial-period close — 2026-11-29

Continued on `dev` from `e6fdc227`. Merchants can close finished Tehran
date ranges, inspect saved revisions, download their saved JSON and append
reasoned corrections. The snapshot uses the existing financial report
plus the exact completed Rial refund sum and count. Closing records a
snapshot and does not stop later collections, reversals or settlements.
Each merchant's dates, closed records and overlaps are independent of the
platform review book. The same revision table keeps old versions immutable.

Migrations `20270419090000_pay_merchant_financial_period` and
`20270419100000_pay_merchant_period_snapshot_scope` add ownership and
scope-bound snapshots. Old-format platform writes cannot be stored under
a merchant book. Older binaries still use unscoped reads against the
underlying table. Replace all older readers before opening merchant periods,
and keep the scope-aware service in rollback deployments once merchant
periods exist. The local app uses the updated single instance on port 3000.

Independent review found a stale GET could overwrite a completed POST
and identified mixed-version compatibility. The component now aborts
pending reads before saving and reads again afterward. Scope-bound
revision insertion and guarded reading reject unscoped merchant data.

The 18 connected Pay suites passed after the scope migration. Focused
`pay-financial-period` passed after the scope guard and export changes.
It covered a competing close, merchant isolation, dated overlap checks,
past-day gating, prior revision export and rejection of a legacy unscoped
write. Edge verified the mobile form and completed-day selection, rejection
of a current-day close and scoped axe. TypeScript, architecture, security,
schema and manifest checks passed. React Doctor identified three warnings
and incomplete maintainability coverage.

## Gateway amount eligibility

Continued on `dev` from `d460072f`. Existing Admin gateway policies now
accept optional inclusive IRR bounds per gateway. The editor displays
explicit units and inherits the current authorization, reason, version
claim and audit. Bounds at merchant and terminal scope intersect. The
existing common eligibility filter applies them to amount previews, issuing
payments and hosted checkout choices. Completed and started attempts retain
their existing proof/settlement paths.

PostgreSQL checked exact boundaries, Persian numeral normalization,
out-of-band payment creation denial and terminal isolation. Focused
`pay-gateway-access` and `pay-financial-period` passed as UID 1000 against
a fresh isolated non-superuser database. Edge on the existing `mobocom-app`
tested the admin editor, persisted normalized values, 390px width and
scoped axe. Independent source review found no concrete issue.
All 18 connected Pay suites passed. A final focused rerun also checked
the intersection of merchant and terminal bounds and legacy write
preservation. TypeScript, security, architecture, schema and manifest
checks passed.

No migration is required for the amount settings. Keep a policy-aware
application while these bounds are configured, or clear the bounds first
through the existing Admin form if rolling back to a version that does not
interpret them. Remaining operations include the daily receiving quota,
its consumption report, and automated scheduled destination cutover.


## Daily receiving capacity and scheduled destination replacement

Continued on local `dev` from `4970e6b2`. A full-access administrator can
set or clear an exact Rial cap per merchant, with a reason. The Pay finance
report and Admin merchant detail show current Tehran-day collections,
reservations and remaining capacity and export CSV. Issuance uses the
existing serialized merchant claim and protects idempotent replays.
Pending, untouched links release capacity on expiry. Started attempts or
unresolved bank and receipt evidence retain their reservation when needed.
The limit controls new issuance and keeps existing confirmations available.

Bank Accounts supports future execution of the existing replacement preview.
The Operations queue starts eligible jobs when the worker polls. Each job
rechecks the approving administrator's current standing, permissions and
login method and requires the approved preview to match. The schedule
records cancellation, completion or a block reason. The transaction claims
the schedule and applies the replacement together. Previously pinned
payments retain their destination.

All 18 connected Pay suites passed against a fresh non-superuser PostgreSQL
database as app UID 1000, including concurrent issuance and replacement,
cancellation, stale previews, changed login policy and retained payment
history. TypeScript, security, architecture, schema, migration manifest and
whitespace checks passed. An independent source review confirmed the login
method recheck and found no further material issue. Edge on the existing
`mobocom-app` at port 3000 saved a cap, downloaded CSV and opened the
schedule list. Scoped axe passed on both controls and the cap fit 390px.
Schedule execution and cancellation were exercised in the connected
fixture. React Doctor reported two existing component complexity warnings
and two sequential transaction awaits, with no blocking diagnostics. Its
maintainability scan was incomplete.

Keep a cap-aware runtime while limits are enabled. Before rolling back to
an older application, cancel pending schedules or keep a compatible worker
servicing the queue. The migrations are additive. Verification used local
synthetic fixtures. A production worker and live money were outside this run.


## SMS Forwarder intake outcomes

Continued on local dev from MoboCom v1.7.36 at `0a3651f9` following a
report that the forwarder received HTTP 200, the payer later uploaded
a receipt, and retransmission still produced no automatic approval.
No matching production notice, payment currency, or response body was
available. The local app database contained no SMS notice in the prior day.

The matcher now returns a reason on common unchanged non-approval paths.
Rejected and debit notices retain their immutable codes, including on
retry. Unmatched amount and destination, a notice before the payment
window, a missing payer receipt and a previously flagged review return
distinct reasons. HTTP 200 still acknowledges intake, and payment
confirmation still comes from `financialApproval`. Account checks,
timing, source authority, exactly-once settlement and durable receipt
rechecks use the same logic. No schema or financial rule changed.

The regression first reproduced an HTTP 200 response without a
`NO_EXACT_QUOTE` reason. The 18 connected Pay suites then passed
against migrated disposable PostgreSQL. Existing connected scenarios
cover SMS before receipt, automatic settlement on upload, retry after
settlement, and wrong-account rejection without credit. Added assertions
cover actionable reasons and immutable replay. Independent review of
selection, authority, locking, settlement and replay found no issue.
No production data was modified.


## SMS settlement without a receipt and payer display

The owner approved settling eligible merchant transfers through a
verified bank SMS without requiring the payer to upload a receipt.
Authorization, frozen source identity, amount, bank destination, window
and locked-rate proof checks still apply. A pending accepted IRR
checkout retains its late-receipt path when a notification arrives
after its deadline. The checkout offers receipt upload for unresolved
payments and closes the receipt dialog when polling reports payment.

The full-access Admin dossier now leads with readable contact details.
It includes the OTP-verified phone, existing bot-supplied contact, and
the linked MoboCom profile name and Telegram identifiers if available.
Verified mobile is stored before settlement and survives pending and
rejected receipts. Existing encrypted fields, scoped views and exports
keep their protections. Access to linked profile data is audited.

All 18 connected Pay checks passed with a non-superuser disposable
PostgreSQL database. The assertions cover settlement without a receipt,
no duplicate credit, actual OTP persistence before settlement and after
rejection, same-account profile data, export privacy, and manual
recovery after late SMS. Edge verified the checkout polling and closing
a receipt dialog at 390px with simulated status responses and scoped
axe. TypeScript, security invariants and independent source review
passed. No schema change or production verification.

## Iranian wallet balance and SMS Forwarder replay

The Cloud and member wallet display the same Iranian account in rial or
toman. Checkout, top-ups, hourly Cloud billing and wallet reservations
use a single IRR balance. The PostgreSQL migration merges existing IRT
and TMN balances at 10 rial per toman. Historical ledger entries and
invoice units are preserved. Legacy pending top-ups and purchase
reversals are converted at settlement. Keep the migration and compatible
application together, and use the standard backup and restore runbook
before a production rollout. No production migration was run.

HTTP 200 confirms SMS intake. The diagnostic now reuses the saved notice
timestamps for retries and reports the original before-window or
late-transfer reason, along with stored review reasons. A repeated
notice cannot change its observation time. Verified SMS can settle
eligible rial payments without a receipt. The reported production notice
was unavailable in the local database, so its specific rejection reason
remains unverified.

Local evidence includes a seeded PostgreSQL upgrade covering IRR, IRT,
TMN, USD and an unchanged historical ledger row, connected wallet and
Pay checks, and independent source review. Edge checked the actual
Cloud wallet at 1440px in both themes and 390px in dark mode. Both units
showed the same balance and transaction count, including a sub-toman
remainder, with no scoped axe violations.

## SMS rejection diagnostics and hour compatibility — 2026-12-01

Continued on `dev` from `e6027851` in `.mobocom/pay-sms-fee-share` after
confirming PR #546 merged into `main`. The same `mobocom-app` serves port
3000; unrelated `PayLanding.module.css` remains outside this slice.
Before recording the slice, `dev` fast-forwarded to merged main `1b7f228e`.
Code and evidence commit: `1c85c8f6`; delivered via
[PR #547](https://github.com/WebNetData/MoboComCMS/pull/547), `dev` → `main`,
merged as `5fbc30ee` (verified 2026-12-01).
The original incident remains open; this change is diagnostic support and
the independently reproduced unpadded-hour correction, not live resolution.

Read-only live Admin inspection showed 11 rejected SMS notices labeled
`INVALID_MESSAGE`, no valid notice for the active source, and a manually
approved reported invoice. Its exact original control character is not
recoverable from the retained hashes. The owner confirmed `"sms":"{msg}"`;
copied text passed the live template test. The full-body diagnostic first
returned `NO_EXACT_QUOTE` for a different deposit, then the owner reported
`ALREADY_PAID` for the reported amount. That proves the authorized dry run
can parse and locate the paid invoice, not that its original intake was
successful. No live settings, payment or production data was changed.

Billing's existing owners now provide two bounded changes:

- `pay-sms-template.ts` accepts one- and two-digit hours in 0–23 with
  minutes 00–59. The unpadded-hour bug is separate from the originally
  failing two-digit-hour SMS; it does not explain that live failure.
- Newly rejected `INVALID_MESSAGE` notices record at most 50 distinct
  `U+XXXX` character codes in the existing same-transaction
  `mobocom-pay.sms.received` audit metadata. The authorized read-only
  Forwarder diagnostic displays those codes through its existing optional
  message field. Neither output stores or returns raw SMS, account,
  balance or token. `/admin/audit` retains its existing `audit.view` guard.

Forbidden characters remain rejected. Exact amount/account/direction,
source authority, frozen bindings, replay identity, notice timestamps and
exactly-once settlement rules are unchanged. Existing rejected notices
and their audit history are not rewritten or backfilled. No schema change.

Executed in `mobocom-app` as UID 1000: the hour regression first failed
with `NO_UNIQUE_MATCH`; the connected audit regression first failed on
missing character codes. Final template/collection unit tests passed
16/16, focused `pay-bale-collection` passed, and all 18
`node scripts/run-pg-checks.cjs --pay` suites passed on freshly migrated
disposable PostgreSQL owned by a non-superuser. TypeScript
`--noEmit --incremental false`, architecture, source/import, security,
audit and whitespace checks passed. The ordinary incremental typecheck
first lacked write permission for root-owned `tsconfig.tsbuildinfo`;
an initial `/src` unit invocation lacked container-only dependencies.
Tests were then executed from `/app`. Independent source review found no
actionable issue; the reviewer did not execute tests.

Actual local Edge tested the existing diagnostic form against the real
HTTP endpoint at 1440 and 390: `INVALID_MESSAGE` displayed `U+202B`, the
secret-bearing input cleared after submission, and the page did not
overflow. Screenshots were inspected. No React/CSS controls changed.
The first browser fixture omitted the normal session role claim and
redirected to Dashboard; the fixture was corrected to mirror login
claims without changing app policy. One attempt during restart found
the source copy incomplete; the final ready-runtime run passed. Browser
fixtures were removed, with zero notices/invoices/wallet rows created.
Both owned disposable test databases and roles were removed; the older,
unrelated Pay test database was preserved. Ignored local browser proof:
`.mobocom/sms-diagnostic-evidence` in the parent checkout.

The original live failure remains unresolved: inspect the exact code
points on the next normally received rejection after an authorized
deployment. Do not remove unknown controls, reclassify old rejected
notices as credit, or credit the manually settled invoice again. Local
diagnostic improvements are not live settlement proof. No deployment,
real-money test or historical-upgrade release gate was run in this slice.
Rollback is a code revert; no data rollback is needed.

## Recent SMS monitor — 2026-12-01

Owner requested more development before their build. Continued on `dev`
in `.mobocom/pay-sms-fee-share`, fast-forwarded to merged main `5fbc30ee`.
Same `mobocom-app` on port 3000; unrelated `PayLanding.module.css` stays out.
Code/evidence commit `3a874c51`; [PR #548](https://github.com/WebNetData/MoboComCMS/pull/548),
`dev` → `main`, open for owner review/merge. No automatic merge or deployment.

Billing's existing transfer monitor now returns `recentMessages` per SMS
source (same-process typed additive contract). The private server projection
`transfer-operations/sms-activity.ts` selects at most five notices per source,
current source instance only, last 24 hours. It returns saved notice ID/time,
parsed amount, analysis code, filtered forbidden Unicode code points and
current visible quote status. It reads no raw SMS or source token and returns
no account/balance/audit metadata. The existing `mobocom-pay.manage` guard
and invoice scope remain authoritative; quotes require exact account and
globally reserved amount. Only PAID + the exact notice ID + AUTO is labelled
automatic approval by that message. Manual/other evidence is a separate
outcome; no visible quote, review, pending, debit and rejected text are distinct.
This is a current saved-state projection, not a reconstruction of the original
HTTP response. There are no matcher calls, queue writes or financial decisions
on the read path. No migration or public/forwarder contract change.

The existing `/admin/mobocom-pay/operations` source cards gained a native,
keyboard-accessible disclosure with outcome, amount, code and safe character
facts. Older rejections without character facts explicitly say so. Existing
SDS/MoboCom styles and layouts were retained; touched source-card secondary
labels/timestamps now meet the scoped contrast check. No live Figma frame was
available; design used checked-in tokens with Premium Design, Unslop,
accessibility and selected React guidance. Label mapping stays in a plain
`components/pay/sms-labels.ts`, not a mixed component export.

Executed evidence:

- Regression first failed on missing `recentMessages`; final focused
  `node scripts/pay-bale-collection.connected.cjs` passed. Assertions cover
  manual versus same-notice auto payment, no exact quote, source rotation,
  five-message/24-hour bounds, invoice visibility, code-point sanitization,
  raw-data privacy and no wallet mutation while reading.
- All 18 `node scripts/run-pg-checks.cjs --pay` suites passed in `/app` as
  UID 1000 against fresh `mobocom_pay_test_sms_monitor_20261201`, all 257
  migrations applied, owning role NOSUPERUSER/NOCREATEDB/NOCREATEROLE.
  The final 24-hour assertion was added afterward and passed in the focused
  rerun. `node --test scripts/pay-sms-template.cases.cjs
  scripts/pay-bale-collection.cases.cjs` passed 16/16.
- TypeScript `--noEmit --incremental false`, `arch:check`, `source:check`
  (3493 files), `security:check`, `audit:check`, whitespace check passed.
  Installed React Doctor scanned both affected components with telemetry
  and supply-chain disabled; final `--no-cache` pass had no findings.
  Its initial mixed-export warning was fixed, not suppressed.
- Actual Edge ran the real local monitor endpoint at 1440 light/dark and
  390 dark; theme cookie and rendered theme were asserted. Rejected U+202B,
  legacy missing facts, no-quote and debit states rendered; Enter opened the
  disclosure, no horizontal overflow, scoped WCAG A/AA axe had zero violations.
  All three screenshots were inspected. First fixture insert failed a normal
  hash constraint and rolled back; the fixture was corrected. First axe run
  found contrast issues, fixed in source-card styles before the passing rerun.
- Independent read-only payment/UI review reported no actionable finding;
  reviewer ran no tests. Source-instance/time/count/invoice scope checks were
  added/executed by the lead. No load benchmark or query-plan claim.

Ignored browser fixtures/evidence: parent checkout `.mobocom/sms-monitor-evidence`.
Browser notices/source/admin/audits were removed with zero invoices/wallet rows
created; final SQL verified zero browser users/sources. Owned disposable test
database and role removed; unrelated test databases preserved. Docker initially
was stopped and was started; first migration read raced the startup copy, then
the ready-runtime PostgreSQL-schema migration succeeded. No hosted workflows,
production deployment/data change, real-money test, release build or historical
upgrade gate ran. Rollback: code revert, no data/schema rollback.

Original live `INVALID_MESSAGE` cause remains unresolved. After an owner-authorized
rollout, inspect the next normally received rejection in this monitor; do not
infer original intake success from a manually settled quote or remove unknown
characters to force approval. Owner builds/merges/deploys separately.

## Payment case, collector liveness and delivery recovery — 2026-12-01

Owner authorized recommendations 1/2/3, then requested continuation. Checkout
`.mobocom/pay-sms-fee-share`, `dev`, base merged main `0c742e87` (PR548 verified
merged); existing `mobocom-app` port 3000. Existing PayLanding CSS remains excluded.
Code/evidence commit `c0f7ecd7`; [PR #549](https://github.com/WebNetData/MoboComCMS/pull/549),
`dev` → `main`, open for owner review/merge. No automatic merge/deployment.
Scenario/compatibility contract is the first section of `docs/specs/mobocom-pay/SPEC.md`.

- **Payment case:** existing `adminPayPaymentDetails`/`paymentFollowup` now return
  a deterministic bounded timeline via `payment-followup/timeline.ts` and typed
  `pay-payment-timeline.ts`. Creation, invoice, bank/SMS evidence, receipts,
  decisions, exact merchant Wallet posting, bot audits and webhook attempts are
  composed from saved owners. Wallet POSTED requires the linked DONE PAY_CREDIT
  with exact owner/currency/credit and withdrawable delta. No free-text metadata,
  secrets, endpoints or customer contact are copied. The existing session/manage
  and sensitive-field guards remain. UI keeps confirmed money separate from
  order delivery; webhook 2xx is explicitly a receiver acknowledgment.
- **Source connection:** existing source authority was factored into `sms/authority.ts`
  and reused by version1 `sms/{id}/heartbeat`. Both source formats work with the
  same bearer credential, bounded strict JSON, no cookie auth, strict limits,
  fresh sentAt and current source/config revision. Monotonic sequence and receipt
  time CAS prevent replay refresh; exact replay returns the original server time.
  No bank notice, queue or money is created. Monitoring defaults unmonitored;
  configured sources show awaiting/online/stale after three missed periods.
  Source owner/full-access Admin config uses an independent revision and never
  rotates frozen financial source versions. A compatible collector is required;
  ordinary SMS Forwarder setup is not claimed to emit periodic health messages.
- **Bot recovery:** default-false integration flag is copied immutably to new
  deliveries. The opted-in receiver must support durable Idempotency-Key UUID
  deduplication and `custom_payment_status_v1`; exact order_id + delivery_id +
  delivered is required. Existing Operations jobs probe UNKNOWN outcomes under
  current authority/exact frozen configuration; result CAS changes delivery only.
  Unknown/malformed/lost/mismatched responses never trigger verify resend or
  financial/fulfilment mutations. Merchant recheck uses the existing recovery
  endpoint and queue. Legacy explicit reviewed recovery remains compatible.
  External protocol/activation is documented in `docs/MOBOCOM_PAY_EXTERNAL_BOT.md`.

Three additive, manifest-listed migrations (both Prisma schemas in parity):
`20270419150000_pay_followup_liveness_recovery` adds source observations/config and
false bot flags with immutable delivery snapshot; `20270419160000_pay_heartbeat_operational_guard`
preserves financial source identity/version/bank locks while allowing only the
five operational fields plus updatedAt in a same-version claim;
`20270419170000_pay_heartbeat_finite_receipt_time` excludes infinite/out-of-application-range
observations. The pre-existing unreleased wallet migration is untouched.
Deploy with compatible code. Before rolling back an activated bot contract,
pause opted-in integrations/jobs and retain compatible recovery for uncertain
deliveries; an older binary does not implement the new recovery contract.
Keep additive columns/history; never down-migrate financial evidence.

Executed evidence:

- All 18 `node scripts/run-pg-checks.cjs --pay` suites passed in `/app` as UID1000
  on owned non-superuser `mobocom_pay_test_case_liveness_20261201` after the source
  guard fix. The final finite-clock hardening was followed by another passing
  `node scripts/pay-bale-collection.connected.cjs`, including 14 rejected SQL
  guard combinations, forged INSERT/infinity, explicit clock rollback, config/
  source rotation, strict limits, duplicate/out-of-order/concurrent pings,
  authorization/origin/module/bank refusal and zero financial/queue side effects.
  Timeline helpers ran in collection, bot and webhook suites, including metadata
  canaries/bounds and masked-contact viewers. Bot cases cover lost ACK, stable key,
  automatic intent, exact status proof, retries/CAS and authority/config races.
- `node --test scripts/pay-bot.test.cjs scripts/pay-sms-template.cases.cjs scripts/pay-bale-collection.cases.cjs`
  passed 42/42. Container TypeScript `--noEmit --incremental false`, architecture,
  source/import (3502 files), schema/money parity, migration manifest, security,
  audit and whitespace checks passed. Host worker tsc was not usable because
  parent dependencies/Prisma were stale; container check is authoritative.
- `node scripts/pay-center-upgrade.connected.cjs` passed on a separate empty owned
  non-superuser DB through all 260 migrations: historical requested/approved/paid
  settlements, quotes, reservations and IRR/USDT balances remained byte-equivalent.
  First attempt lacked UID1000 write access to `/app/var`; only that ephemeral
  directory ownership was corrected, then the empty-DB run passed. No application
  source or test assertion was weakened.
- Spectral official OAS rules passed with zero errors and the existing retired
  Bale endpoint success-response warning. A structural YAML comparison retained
  every previous operation/request/response/component shape; heartbeat is additive.
  Hurl smoke fixture was added; Hurl binary was unavailable. Real heartbeat HTTP
  success/replay/invalid/authority cases ran via connected handler and Playwright.
- Independent read-only broad payment review found no money/access/secret bypass.
  The original reviewer hit a client usage limit before SQL review; a separate
  independent guard review completed and identified the special timestamp/clock
  issue, addressed by the finite constraint and typed clock failure/regressions.
  Reviewers ran no runtime tests. Scoped Opengrep (19 files, four local rules)
  had zero findings; redacted Gitleaks bot/SMS/timeline directories had no leaks.
  Trivy config scan had no applicable config files and supplies no validation.
- Installed React Doctor: timeline and heartbeat/monitor had zero findings;
  bot UI had zero blocking/new diagnostics, with three identical baseline warnings.
  Telemetry/supply-chain disabled. Actual Edge used isolated synthetic Admin and
  merchant sessions against local HTTP, 1440 light/dark and 390 dark. Saved heartbeat
  settings, replay time immutability, current timeline, bot opt-in, absence of an
  unsafe resend button, queued status recheck and opt-in save/reload all passed.
  Keyboard disclosures, no document overflow and scoped WCAG A/AA axe passed;
  12 screenshots inspected. First browser attempt omitted the existing explicit
  case-open button; corrected test. Initial axe found one existing eyebrow contrast
  failure in the touched integration header, fixed only under that header selector.

Ignored proof is parent `.mobocom/pay-ops-evidence/`. All browser fixtures and
their pending status intent were removed; no live callback was used. Owned test
DBs/roles were removed; final SQL verified zero owned test DBs and zero synthetic
browser users, sources and payments. Unrelated databases/fixtures were preserved.
Local graph was created, used for static owner/dependency discovery and refreshed
incrementally after staging (3494 selected source files); it does not prove runtime health.
No hosted workflows, release build, real-money/provider test, production migration
or deployment. Live collector/merchant adoption of the optional protocols remains
unverified. Original historical SMS rejection is still open; use its new safe
facts after an owner-authorized rollout, never credit it again from copied text.
