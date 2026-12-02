## Purchase promises, independent lines and virtual library — 2026-12-03

**Authoritative checkout:** `.mobocom/store-purchase-library`, branch
`feat/store-purchase-library-2026-12-02`, from owner-merged PR560/main
`b7e8ea69bfd0bdba1f23d8aa18ce4bc3ac818acc`. Owner requested proposals3/4/5.
Published on explicit owner request in
[PR561](https://github.com/WebNetData/MoboComCMS/pull/561) to `main`.
Verified implementation commit: `183a59d62b67b7f0523d4f8a1e83008fca0ef6d9`.
The publication receipt changes documentation only; no hosted workflow was
dispatched. The owner merges and deploys. No production migration or deployment
has run. [Accepted spec](../../specs/store-purchase-library/SPEC.md).

- Catalog's optional `purchaseInfo` explains output, preparation estimate,
  prerequisites, support, validity and guide near the existing purchase controls.
  AUTO uses configuration labels, never stored template values or buyer secrets.
  Admin can add/edit/remove rows, including a new empty editing row. Checkout and
  Counter freeze validated terms and the execution mode on each OrderLine.
- Store's canonical `server/line-delivery` projects physical logistics, existing
  automatic files/codes and the new encrypted manual receipt independently.
  Managers/current holders complete one virtual line with fields, a note, private
  files or their combination. No customer receipt acknowledgment. Existing stage,
  charge, paid invoice, holder, strict audit and Order lock guards still apply.
  Unique completion keys and immutable receipts protect replay/concurrent writes.
  All-virtual completion uses the existing parent transition; physical shipment
  completion never finishes a virtual sibling. Counter's explicit handoff remains.
- Existing `/dashboard/purchases` composes Store purchases and Paywall purchases,
  with search, type/status, bounded cursor scans and safe legacy order links.
  No arbitrary500-history cap, secret search fields, copied grants or new identity.
  Details are fetched fresh; secret fields require reveal; files use private byte
  serving and current exact-buyer checks. New filter/navigation context clears
  old results before a delayed fetch, preventing a click on stale search results.
- Partial quantity refunds preserve access for remaining units. Full line refund
  wipes encrypted manual results, while receipts and finance history remain.
  Known expiry and account erasure close access; malformed refund history fails
  closed. Product-file direct downloads honor frozen known validity. No guessed
  expiry/SLA, historical credential-to-line mapping or provider integration.
- Mixed manual orders use the same protected Support conversation and secure
  request owner, even after physical delivery. Expertise routing resolves the
  eligible virtual product; global VIRTUAL_ORDER financial meaning stays intact.
  An order-scoped secure request remains while sibling work is pending, then is
  cancelled/wiped after the last eligible completion. Delayed notices recheck that
  source. Legacy shared results remain only in the original guarded order view.

### Data and recovery

Additive `20270425120000_store_line_delivery` is registered in the release manifest:
Product/OrderLine purchaseInfo, frozen OrderLine.deliveryMode, OrderLineDelivery,
nullable OrderDeliveryFile.lineId and same-order composite foreign keys. Historical
rows remain unfrozen; ambiguous shared results are not duplicated. Both schemas
match. The migration applied to the isolated empty PostgreSQL database.

Retain the additive columns/receipts on rollback. Hide the new UI and restore the
prior application only after draining unfinished new multi-line work; the prior
application cannot read new per-line receipts. Do not drop data or rewrite money.
Core Billing/Wallet/Pay amounts and provider behavior are unchanged.

### Verification and limits

Executed evidence and source/runtime hashes are recorded in
[`store-purchase-library-2026-12-03.json`](../evidence/store-purchase-library-2026-12-03.json).
Fourteen native PostgreSQL suites and111 units passed; TS7, source/import,
architecture, schema/money, release manifest, audit/security and diff gates passed.
All267 migrations applied to the empty private database. Edge exercised four main
flows and error/retry/filter/keyboard/copy states:18 scoped axe-clean views at1440,
768 and390 in both themes, no overflow or page errors.73 changed runtime files
matched their canonical source hashes. Semgrep's three scoped rules reported0;
redacted Gitleaks reported0. Doctor scanned15 TSX files, exit0 with52 advisories.
Native checks run as UID1000 with a disposable PostgreSQL role and no `.env`.
They cover actual locks, Support, audit, invoice/refund, private file bytes,
same-order constraints, races, replay, erasure, expiry and505-entry pagination.
Checkout/Counter regressions preserve paid terms and amounts after catalog edits.
The independent review found no remaining concrete secret/money blocker; its
file-mode mismatch was resolved by refusing automatic-mode staff attachments.
An isolated-copy buyer-guard mutation was detected by the foreign-buyer assertion;
the canonical source was untouched. Browser checks use synthetic accounts and no
external destinations. Scoped contrast defects found in the dark file badge and
library token fallbacks were fixed with existing MoboCom/SDS semantic tokens.
The private container/database/role and local private session files were removed;
the original app's bind remained unchanged and its readiness/session endpoints
on3000 returned200. No shared dependency volume was modified.

React Doctor exits0 with advisories; its maintainability subcheck remains incomplete.
Live gateways, carrier booking, SMS delivery, real money, production data and
deployment are unverified. No hosted workflows were dispatched. This is bounded
Store evidence, not a whole-site or production-readiness claim.

## Expert operations continuation — 2026-12-02

Published on explicit owner request in
[PR559](https://github.com/WebNetData/MoboComCMS/pull/559),
`feat/store-expert-operations-2026-12-02` → `main`. Verified OPEN/non-draft and
MERGEABLE/CLEAN with published head `85e1cfd15e134796157beb0df17278a62d8f457e`;
this following receipt is documentation only. No hosted checks were dispatched;
the owner merges and deploys.

Verified implementation commit: `e530ba16` (`feat(store): add expert routing stages
charges and digital aftercare`). The following receipt updates documentation only.
Private test container, database, role and cookie file were removed. The original
owner app's source bind is intact; `/api/health/ready` and `/api/auth/session` on3000
both returned200 after cleanup. Exact sanitized cleanup results are in the evidence
JSON. Root `main` and its unrelated untracked skill directory were left untouched.

**Authoritative checkout:** `.mobocom/store-expert-operations`, branch
`feat/store-expert-operations-2026-12-02`, base
`498847c4e9af3b4a5fab44da0edc136d4d59096d`. Previous PR558 was owner-merged
at2026-12-02T16:00:43Z. Continue this checkout, not the preceding delivery branch.
This slice implements the owner's requested expertise/presence/capacity assignment
and five follow-ons: stages/handoff, additional cost, holds/follow-up, digital
warranty and bulk common messages. Implementation is published in PR559; no deployment claimed.
[Acceptance contract](../specs/STORE_EXPERT_OPERATIONS.md) and
[durable local evidence/source hashes](../evidence/store-expert-operations-2026-12-02.json).

### Implemented owners and rules

- `store/server/expert-operations` owns typed operational profile, frozen workflow
  and safe buyer projection. `Order.assigneeId` and current canonical staff guards
  remain authoritative. Profile presence expires within24h; capacity1–50, product
  restrictions and stage skills filter candidates. Ranking is workload/capacity,
  last assignment and UserId. Order→profile locking fences competing assignments;
  physical assignment keeps its existing behavior. Current holders can work offline.
- Auto assignment defaults off. Settings/history store the enabling manager's
  canonical UserId server-side, revalidated every scheduled run. There is no
  invented system/root principal. Stage handoff changes canonical assignee, linked
  thread and frozen step in one transaction. Nonsecret handoff summaries are staff
  timeline entries. Existing confidential request values are cancelled on transfer.
- Work states are ACTIVE/HELD/READY_TO_DELIVER/COMPLETED. Canonical delivery checks
  every required stage and pending additional cost, then claims fulfilment and Work
  completion together. Buyer acknowledgment is never required. Legacy unconfigured
  work can explicitly start a default single stage; warranty-only templates freeze
  automatically during canonical auto delivery without interrupting code delivery.
- Holds require a reason and follow-up date within30days. Due work appears in the
  existing Support work queue's Store-only follow-up filter and overdue view. Shared
  worker queues a deduplicated safe notice; it never resumes/completes work. Resume,
  reassignment, completion and Store disable invalidate stale deliveries. Held
  reassignment resets the notice claim and increments Work version for the new holder.
- `store/server/order-services` owns immutable cost proposals and warranty cases.
  Buyer acceptance creates a separately payable canonical child Order+Invoice,
  never edits the original paid invoice/amount, and never queues product inventory
  or duplicate product fulfilment. Settlement, gateway/wallet, invoice history and
  refunds stay with Billing. Accepted unpaid scope blocks final delivery; rejection
  or expiry of an untouched proposal leaves original scope. **Only unaccepted
  proposals can be cancelled**; accepted invoices remain separately payable.
- Warranty defaults0/off. Days/terms freeze in Work; database trigger prevents later
  rewriting. Buyer opens a case within deliveredAt+days. Staff delay does not expire
  a timely case. Invalid-code replacement composes existing same-variant code pool
  allocation, old-code retirement, case CAS, safe message and strict audit in one
  transaction. Original delivery/payment/history remain. FILE/ACTIVATION/OTHER
  discussions and resolutions use the existing protected order conversation.
- `expert-bulk` previews up to20 selected held paid active virtual orders. Signed
  five-minute tokens bind actor/text/recipients/Order versions. Per-recipient source
  claims, strict audit and durable idempotency allow partial results and retries.
  Reassignment/stale versions refuse that recipient; unexpected failures return a
  safe per-order failure. No bulk delivery/financial mutation/shared secret channel.
- Existing orders list/detail and buyer conversation own the UI integrations;
  `components/store/expert-operations` contains scoped SDS-token parts. No protected
  storefront redesign, address change, parallel menu, identity, queue or billing.

### Migration and executed evidence

- Additive migration265 `20270423120000_store_expert_operations`, listed unreleased
  in the existing manifest, applied successfully twice to an empty isolated
  PostgreSQL17 database. SQLite/PostgreSQL parity passes. Original tables/data are
  retained; new state/amount checks, FK relationships and frozen-term triggers apply.
- Non-root uid1000 Node22 Linux runtime, no `.env`, private dependency copy and
  synthetic fixtures. The existing owner's3000 app/source/database were preserved.
  Source/runtime SHA256 comparison:43 affected source files, zero mismatches.
- `node scripts/run-pg-checks.cjs` with the16 named suites in the evidence receipt:
  all passed. New suites cover real PostgreSQL decision/capacity races, exact buyer
  and holder/Origin/role denials, offline holder continuation, atomic handoff, holds,
  existing queue follow-up, frozen/automatic warranty, code replacement/replay,
  separate canonical settlement and bulk partial/stale/idempotent results. Additional
  deterministic fee settlement and buyer GET authorization assertions pass.
- A private runtime fault removed the exact-buyer read predicate: the new regression
  failed200-vs404. The source was restored byte-for-byte; the regression passed.
-122 scoped unit tests passed (Store, Store-v2, Payments/SMS, Forms, returns/invoice,
  worker step isolation and invoice subject/rules). Official installed TypeScript7,
  source imports, architecture, schema/money schema, release manifest, money UI,
  security and audit checks passed. Initial legacy typescript-api5.9 diagnostics/OOM
  were not credited; the repository's actual compiler passed with the proper heap.
- Real Edge UI:6 flows passed (manager profile; hold/resume/stage transfer; extra fee
  acceptance/invoice; warranty code replacement; due queue; bulk preview/send).
 12 views at1440/390 in light/dark: scoped WCAG2A/AA/2.1A/AA axe0, document overflow0,
  page errors0. Expanded roster and mobile screenshots were inspected. Browser first
  exposed the UTC/local default hold date bug; corrected and the complete flow reran.
- Scoped Semgrep3 rules and repository security check: no findings. Redacted
  Gitleaks:0. React Doctor ran8 affected components, exit0 with27 advisories; its
  maintainability subcheck remains incomplete. No suppression/install was introduced.
- Independent read-only financial/security review by `workflow_map` reported no
  concrete P0/P1/P2 in the proposed source/charge/settlement/warranty composition.
  Later core corrections were independently exercised by the actual PG/browser
  checks; do not treat that review as live-provider or full-release proof.

### Limits, rollout and continuation

No live SMS/gateway/foreign-site provider, full production build, hosted workflow,
production migration, merge or deployment ran. New SMS kinds remain configurable
through existing settings/preferences/limits. Production rollout needs the normal
owner-controlled release and migration path; auto assignment stays off until a
manager configures profiles, presence and per-product stages. Keep guarantee terms
explicit. Code rollback disables new UI/worker behavior while retaining additive
tables and all money/delivery/case history; never rewind a production database.

No required implementation item remains in this bounded slice. Future enhancements
such as cancelling an already accepted supplemental invoice or case-specific new
private delivery artifacts require their own explicit Billing/Media composition.


# Store expert conversation and combined delivery — 2026-12-02

## Authoritative checkout and owner decisions

Continue `.mobocom/store-expert-delivery`, branch
`feat/store-expert-delivery-2026-12-02`, based on owner-merged main `de2fc68e`
(PR557). This is a local implementation, not a production deployment.
[Executable scope](../../specs/store-expert-delivery/SPEC.md).

The owner requires customer/expert communication during paid virtual orders,
action-needed SMS, and delivery inside the same conversation. Delivery may
combine files, arbitrary labelled account fields/passwords/2FA information,
gift-card/license codes, notes, and an external-payment receipt. A foreign-site
payment may finish with an explanation alone. Explicit specialist completion
immediately marks fulfillment delivered; **no customer acknowledgment is needed**.
Ordinary messages never complete fulfillment. Aftercare remains in the thread.

## Owners and implemented behavior

- Store `server/order-conversation.ts` is the public address for exact-buyer
  projections, transactional completion and notice policy. Its read/command/notice
  parts remain private. Canonical ProductDelivery encryption and OrderDeliveryFile
  private storage hold the result; credentials are never copied into TicketMessage.
- Existing Support `expertRequestKey` thread owns message history, attachments,
  response state and wait events. Store's holder/Order claim gates both directions
  and serializes reassignment/replies/completion. Ordinary staff updates and
  explicit response requests are separate actions. Store conversations allow
  image attachments; Forms retain their prior restrictions.
- `complete` locks the Order, claims the existing ProductDelivery transition,
  commits result/reference message/audit/notification together, and freezes files.
  `completionKey` and keyed payload fingerprint support lost-response replay and
  reject a changed result. Existing automatic inventory-code allocation remains;
  current allocated codes appear as individually copyable secret rows alongside
  manual results. Replacement does not overwrite a specialist's combined payload.
- Store `secure-requests.ts` owns short-lived external-service CODE/TEXT input.
  Only exact buyer/current assigned requester can answer/consume. Ciphertext is
  cleared on one-time consume, expiry, reassignment, virtual completion/cancellation
  and canonical account erasure. This does not change platform OTP/authentication.
- Notifications/SMS retain their durable queue, settings, verified phone,
  preferences, daily/repeat limits and UNKNOWN-delivery rules. New configurable
  events are `STORE_ACTION_REQUIRED` and `STORE_CUSTOMER_REPLY`. Messages contain
  fixed safe text and authenticated links, never chat bodies or secrets. The
  worker suppresses stale requests after a reply/completion/handoff/module-off.
  `expertReminderMinutes` defaults to10, 0 disables, max1440; one reminder per new
  request. Selection excludes previously reminded intents and expires stale ones
  so historic pending tickets cannot starve the next batch.
- Existing product order fields and per-variant delivery templates remain Admin
  configuration. Specialist completion starts from that product template. Account
  order details and linked ticket result view compose the same canonical delivery.
  Staff gets a holder-scoped file download, customers retain existing private URLs.
- New controls reuse Mobocom/SDS tokens and scoped CSS, RTL, mixed LTR values,
  44px actions, visible focus, masked secrets and preserved failed-send drafts.
  Polling is visible-tab-only and fenced against stale reads. Consumed plaintext
  clears from the staff view on blur, expiry, navigation or at most30seconds.

Key UI files: `components/support/ExpertOrderTicket`, `components/store/OrderConversation`,
`components/store/order-conversation/SecureRequests`, existing DeliveredDetails,
Admin Store order/settings pages, buyer my-orders and TicketCenter.
Identity erasure, canonical order transitions and shared SMS/Inbox policy were
extended in their existing owners. No second billing, queue, identity or media
system was introduced. Stored financial states/amounts are unchanged.

## Migration and contracts

Additive migration `20270422120000_store_expert_delivery`, registered unreleased
in `prisma/release-manifest.json`, adds completion key/hash and OrderSecureRequest.
Both Prisma schemas match. PostgreSQL constrains request kind/state/ciphertext
shape and foreign keys. All264 migrations applied to fresh disposable databases
as a non-superuser. No owner database was migrated.

Same-process additive routes (typed in the owning modules, native route checks):

- buyer GET/POST `/api/store/orders/:id/conversation`
- holder GET/POST existing `/api/admin/store/orders/:id/expert-ticket`
- holder POST `/api/admin/store/orders/:id/complete`
- buyer/holder GET/POST their respective `secure-requests` endpoints
- holder GET `/api/admin/store/orders/:id/files/:fileId`

Writes enforce Origin/auth/permissions/current source ownership and strict limits;
private responses are no-store. Delivery requires at least notes/fields/files.
Closed/changed/foreign work is refused; a failed write preserves UI drafts.
Legacy free-text deliveries, Forms conversations and existing automatic code
fulfillment remain supported. Public versioned payment contracts are unchanged.

## Executed evidence

All native checks below ran in private Linux Node22/UID1000, no `.env`, private
generated Prisma5.22 client, PostgreSQL17 with a non-superuser owner. Databases
`mobocom_expert_test_20261202` and `mobocom_pay_test_expert_20261202` are synthetic
and isolated from the owner's database. App/browser fixtures used loopback3124,
synthetic sessions, no enabled live providers, and blocked external browser requests.

- `node scripts/run-pg-checks.cjs store-expert-delivery store-secure-requests
  expert-order-ticket support-ticket-claim digital-codes sms-delivery sms-workflows
  notification-policy`: all8 passed. New scenarios cover structured/note/file
  delivery, encrypted storage, customer/support-only/colleague denials, image
  attachments, holder downloads, unchanged amounts/state, lost-response replay,
  completion/answer/consume races, reminder dedupe/stale suppression, erasure and
  injected audit rollback.
- `store-expert-sms` passed through the real SMS/Inbox/queue owners with only
  IPPanel replaced by a recording transport: customer action SMS and specialist
  reply SMS, no send in request transaction, no message-content leakage, replay
  dedupe, suppression after reply and opt-out. This is not handset/provider proof.
- `account-erasure-files sms-delivery sms-workflows notification-policy` passed
  on the separate Pay-named disposable database; the existing guard was retained.
- Six scoped unit files passed108/108: store, store-v2, payments-sms, forms,
  returns-invoice and job-step-isolation. Existing assertions remain; new worker
  boundaries are mocked explicitly, and new cleanup/reminder failures cannot
  block paid delivery. Security keyword and ordinary-text cases are covered.
- Maintained `scripts/store-expert-delivery.browser.cjs` + guarded fixture passed
  in actual local Edge: take, question/reply, failed503 reply with draft retained,
  secure request/answer/one-time consumption, combined account+license+file
  delivery, real private buyer download, note-only service completion, gift-card
  fields, file-only completion, aftercare without fulfillment reset and foreign
  buyer denial. Eight final1440/390 light/dark screenshots have scoped axe0,
  overflow0 and pageerrors0. Screenshots were visually inspected.
- The first webpack preview restarted for memory; the task preview was restarted
  using the existing default Next dev/Turbopack path with a larger private heap.
  Browser findings corrected a post-completion secure-panel403, missing Admin
  delivery styles and error contrast. Harness locator/fixture issues were fixed;
  only the final passing run is acceptance evidence.
- Independent read-only review identified Support-only conversation/attachment
  access, labeled-secret ingestion and erasure omissions; fixed and regression
  checked. Final review reported no demonstrated remaining blocker in scope.
- Private fault copy: removed exact buyer predicate; native regression failed.
  Restored identical bytes and the check passed. The live preview was not mutated.
- Scoped Semgrep3 local rules/42 production targets:0 findings/0 parser errors;
  redacted Gitleaks reviewed source:0 findings. These are bounded scans, not a
  general security certification. Actual gate receipts are in ignored task var.
- Architecture, source/import, schema parity, release migrations, money schema,
  security/audit, TypeScript and diff gates are recorded by the final receipt.
- Host React Doctor inspected8 affected React files, exit0, no blocking error,
  36 advisory warnings. Existing index keys/settings parsing/TicketCenter findings
  and bounded composer complexity/async-reset/locale warnings were reviewed.
  The tool reported incomplete maintainability checks; Linux runtime has no
  React Doctor package, so that subcheck is explicitly unverified. No rule was
  suppressed or dependencies installed to hide it.
- Graphify code-only local extraction succeeded:3537 selected source files,
  22615nodes/91198edges,0semantic tokens at extraction. Final freshness is checked
  separately; these are static relationships, not runtime proof.

Safe local evidence: ignored `var/store-expert-delivery/` contains screenshots,
axe JSON, redacted scanner results and native/unit receipts. Private session and
runtime files must be removed after verification; do not commit them.

## Limits, recovery and continuation

Live IPPanel acceptance, delivery to a handset and real foreign-site payments
were not exercised. Real delivery depends on the existing configured SMS panel,
enabled event, verified mobile and recipient preferences. No real SMS/payment,
hosted workflow, production build/release, push/merge/deployment was performed.
Text-secret detection catches known labelled/common forms; arbitrary unlabelled
credentials in prose cannot be reliably classified. Keep the dedicated secure
input and explicit guidance as the supported credential path.

Rollback is a compatible software revert retaining additive columns, completion
history and financial rows. Stop new secure requests and clear outstanding
ciphertext through the owning application before an older worker is used. Do
not reset orders, invoices, balances or past deliveries; never drop the new table
as a routine rollback. The owner merges and deploys after normal review.

## Final local receipt

Final native evidence comprises10 distinct scoped PostgreSQL checks (the8-suite
batch, expert SMS recording transport, and account-erasure-files),108/108 units,
and the final Edge6-flow/8-view run. Final TypeScript, source/import3545files,
architecture, schema parity, money schema, release manifest, security/audit and
diff gates passed. Semgrep42production targets/3local rules and redacted Gitleaks
64reviewed files reported0 findings. Independent final review found no further
demonstrated blocker. React Doctor's incomplete maintainability subcheck remains
explicitly outside those passing gates.

Forty-four affected production source/style hashes matched the tested preview.
A final compatibility pass restored Forms' existing verification action and hid
its unsupported attachment picker; it leaves Store branches unchanged. Linux
UID1000/no-env TypeScript and source parsing reran on the final source afterward.
Graphify's final incremental extraction has22604nodes/91166edges for3537 selected
files and reports current=true; this is static source evidence only.

Cleanup verified the exact task container ID and source mount before removing
it, dropped only the two named disposable databases and their task role, and
deleted private synthetic session/runtime setup files. Original localhost3000
readiness and anonymous auth-session endpoints both returned200. The private
final-source verification container was also removed. Screenshot, axe, source
hash and redacted verification receipts remain in ignored task var. No original
working-tree changes, provider configuration, production data or financial
history were adopted or rewritten by this task.

## PR publication — owner request, 2026-12-02

Published [PR558](https://github.com/WebNetData/MoboComCMS/pull/558),
`feat/store-expert-delivery-2026-12-02` -> `main`. GitHub verified OPEN/non-draft,
MERGEABLE/CLEAN, implementation head `866661416e09cfd73009c7731096c827ca5d0832`,
with no status-check jobs at publication. Fresh `origin/main` remained `de2fc68e`;
the reviewed range is exactly the one implementation commit/64files. The body
includes the recorded local PostgreSQL/unit/browser evidence, migration264,
provider/Doctor limitations and rollback instructions. Existing executed checks
were inspected, not represented as newly rerun for PR publication. No hosted
workflow was dispatched and no merge/deployment was performed. This following
receipt changes documentation only; earlier local-only/no-push notes describe
the implementation stage. The owner merges and deploys.
