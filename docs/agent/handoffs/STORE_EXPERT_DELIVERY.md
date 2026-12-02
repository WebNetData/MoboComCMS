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
