# Store professional backlog — 2026-12-03

Owner authorized all38 selected features with polished MoboCom styling. Exact
original IDs and acceptance are in [the spec](../../specs/store-professional/SPEC.md).
Authoritative checkout `.mobocom/store-professional`, branch
`feat/store-professional-continuation-2026-12-03`, continuing the published
`feat/store-professional-2026-12-03` batch, based on PR561/main `66cc2f5f`.
Owner follow-up authorizes publishing the completed eight-feature batch as a PR
against main, then continuing the remaining30. Owner merges and deploys.
The entries below record the verified scope of the 38 selected features.

## Final financial options — 2026-12-04

The continuation follows owner-merged PR #563. Store now supports optional,
buyer-approved alternative terms (#13), wallet deposits with an exact remaining
invoice balance (#29), and prepaid express specialist capacity (#36). See the
[alternative](../../specs/store-professional/ORDER_ALTERNATIVES.md),
[deposit](../../specs/store-professional/DEPOSIT_PLAN.md), and
[express](../../specs/store-professional/EXPRESS_SERVICE.md) specifications.

The existing local Docker Desktop container at port 3000 applied migrations
293 and 294 after a verified local backup. Fresh PostgreSQL migrated all 294
migrations and passed nine suites as UID1000 without a .env. Native coverage
includes the only eligible express-slot race, exact wallet debits and credits,
deposit settlement racing void, deadline compensation racing itself, timed
start, immutable alternative terms, independently reviewed cancellation/refund
guards, and the original standard checkout.

Edge covered staff proposal and buyer acceptance of a cheaper alternative,
deposit review and the pending/paid balance, and express purchase and its
deadline. Seven inspected views passed scoped axe and viewport checks.
Synthetic data is used for all payment checks. The local Compose
preview has background jobs disabled. The connected suite invokes the real
deadline processor against a disposable database.
[Executed evidence](../evidence/store-professional-financial-options-2026-12-04.json).

All 38 selected features now have a locally verified implementation within
their documented scope.

## Twenty-ninth slice — ready-first physical shipment (#33)

The final cart review compares one shipment with two groups for a
first-party ready item and a physical preorder. The carrier prices each
group with its own weight and eligible subtotal. Checkout binds that
selection and both charges into the reviewed fingerprint and the original
paid order. Packing, tracking and handoff identify the exact goods in
each parcel. The first handoff fences cancellation of the whole order.
The existing return window starts when the entire order is delivered.

The existing Docker Desktop app at port 3000 ran the split flow with one
synthetic wallet debit and one paid invoice. Six fresh PostgreSQL suites,
16 unit cases and three Edge views passed. An independent reviewer found
the whole-order cancellation gap after partial handoff. The source fence
and stale-approval and refund regressions passed, and the reviewer
confirmed the correction. Synthetic records and tariff settings were removed.
[Executed evidence](../evidence/store-professional-ready-first-2026-12-04.json).

The follow-up extends the same handoff fence to Billing's direct invoice
refund. The independent re-review and seven fresh PostgreSQL suites passed.

Thirty-five of 38 features are locally verified. Remaining IDs are
13, 29 and 36.

Express service (#36) has an isolated candidate for capacity. Migration 293
and four native suites passed along with terms units and typecheck. The
same expert lock fences competing holds and standard assignments. The buyer's
checkout option, settlement claim, manager terms and deadline flow are still
in progress. The main local database remains at migration 292.
[Express service specification](../../specs/store-professional/EXPRESS_SERVICE.md).

## Twenty-eighth slice — one waybill for compatible paid orders (#15)

The buyer can select two to five of their unshipped first-party physical
orders for one prepaid or free shipment when the destination, recipient,
carrier, currency and delivery window match. A manager can reject the
request or issue one waybill after all selected orders pass packing and
shipping checks. Each paid invoice and order retains its original amount.
All grouped orders show the shared waybill, tracking code and parcel status.

The existing Docker Desktop app at port 3000 applied migration 292, and a
fresh database passed five checks as UID1000 without .env. Four Edge views
verified buyer request and withdrawal, manager issuance and handoff, and
the same tracking on both buyer pages. The link contrast issue was fixed
and rechecked. Synthetic orders, shared shipment and temporary local
carrier settings were removed. The original image remains in use.
[Executed evidence](../evidence/store-professional-shipment-consolidation-2026-12-04.json).

Thirty-four of 38 features are locally verified. Remaining IDs are
13, 29, 33 and 36.

## Twenty-seventh slice — scheduled digital gifts (#19)

The buyer schedules a delivered first-party automatic code or purchased file
from its order line using Tehran time and the recipient's MoboCom username.
Entitlement is bound to the exact recipient account. The buyer keeps their
purchase and can cancel the schedule before release. The recipient opens the
gift in Purchases. The Inbox notice carries a dashboard link and no code.
Order, refund, recall and availability checks apply to display and download.

The original main container applied migration 291. Five checks passed on a
fresh local PostgreSQL as UID1000 without .env. Edge on port 3000 verified
buyer scheduling, pre-release absence and opening the released gift. The
buyer and recipient panels passed scoped axe and had no viewport overflow.
The local background scheduler stays disabled. The queue dispatcher and the
synthetic recipient's Inbox event ran explicitly. Synthetic rows were removed.
[Executed evidence](../evidence/store-professional-digital-gifts-2026-12-03.json).

Thirty-three of 38 features are locally verified. Remaining IDs are
13, 15, 29, 33 and 36.

## Twenty-sixth slice — order and catalog file recalls (#38 complete)

Managers can recall the exact private attachment in the product or order
panel. The original delivery version stays recorded, and its file no longer
appears as a downloadable result. For catalog downloads, the paid order
relationship is recorded after an authorized file open only when an explicit
order matches or the active purchase is unambiguous. The existing worker
posts catalog notices in small claimed batches. It does not infer a list of
older downloads. Buyers keep their original paid order.

The original main container applied migration 290. Fresh PostgreSQL passed
four targeted suites as UID1000 with no .env. The recall projection fault was
detected and restored. Three Edge views verified catalog and manual recall
and buyer order history. Both previously working file URLs returned 404.
Scoped contrast, runtime source parity, typecheck and security gates passed.
The synthetic rows and private blobs were removed. The main scheduler
remains disabled for local development. The dispatcher ran explicitly.
[Executed evidence](../evidence/store-professional-file-recall-2026-12-03.json).

Thirty-two of 38 features are locally verified. Remaining IDs are
13, 15, 19, 29, 33 and 36.

## Twenty-fifth slice — code batch recall (part of #38)

New inventory codes retain their actual import and variant context. Recall
claims a product's exact batch under its stock lock. Quarantined codes leave
available stock and buyer projections, while exact paid order references and
the replacement action remain. The Admin lists older batches in pages and can
replace a key using the existing product and variant inventory. Each affected
buyer receives one Inbox event. Paid facts remain intact.

The existing Docker Desktop image at port 3000 applied migration 289. The
same container ran four scoped suites after all 289 migrations on an empty
local database. The intentionally missing replacement selection fence failed
its assertion. Restored source passed. Edge covered recall, replacement and the
buyer order with a new code. Scoped axe checks found no violations. Synthetic
fixtures and accounts were removed. The covered scope is inventory codes.
Exact private-file attribution and recall are still pending in #38.
[Executed evidence](../evidence/store-professional-code-batches-2026-12-03.json).

## Twenty-fourth slice — prerequisites for line delivery (#48)

Managers configure a particular frozen step, an earlier same-order manual line,
or both from the existing line delivery panel. The current holder sees blockers.
The transaction rechecks the exact earlier line, return eligibility and frozen
step before releasing the dependent line. The final virtual delivery still
requires the complete procedure. Legacy lines keep the existing completion
rules. No financial or invoice state migration was required.

Migration 288 passed when applied to the existing main PostgreSQL and to a
fresh local database. Four scoped native suites passed. Removing the earlier
line check triggered its connected assertion and the original source passed
again. Edge verified manager save, blocked delivery, and the same panel after
the prerequisite was fulfilled. Both scoped views passed axe without overflow.
Two synthetic accounts and the order were removed after verification.
[Executed evidence](../evidence/store-professional-line-prerequisites-2026-12-03.json).

Thirty-one of 38 features are locally verified. Remaining IDs are
13, 15, 19, 29, 33, 36 and 38.

## Twenty-third slice — protected requested documents and retention (#14 and #52)

The secure-request owner supports PDF, PNG and JPEG submitted by the exact
buyer. The current assigned expert can download the exact pending revision,
accept it or request a correction with a predefined reason. Requests allow
three versions in 24 hours, with a 2 MiB limit per file. Closed revisions retain
status and correction history. Secure bytes use existing Store encryption.

Correction, acceptance and explicit cancellation erase the bytes transactionally.
The existing cleanup erases expired and closed document responses. The open
request and each correction use the existing action-required notification
policy with a send-time check of the exact request, revision and assigned actor.

The original Docker Desktop image at port 3000 applied migration 287. All 287
migrations also applied on a fresh isolated database from the same existing
container. Four PostgreSQL suites passed. Removing the exact upload revision
check was detected and the restored check passed. Worker isolation has seven
passing cases. No outside SMS delivery was invoked.

Six Edge views on port 3000 verified opening, upload, download, returning,
replacement, acceptance and buyer history. Development compiler restarts
interrupted first runs. Bounded follow-up views checked persisted responses and
excluded unrelated requests. Scoped axe checks found no violations. The
synthetic order, accounts and notification records were removed after confirming
the paid invoice and both erased revisions. React Doctor reported advisory
warnings and zero errors.
[Executed evidence](../evidence/store-professional-requested-documents-2026-12-03.json).

Thirty of 38 features are locally verified. Remaining IDs are
13, 15, 19, 29, 33, 36, 38 and 48.

## Twenty-second slice — failed parcel delivery and another attempt (#35)

The scoped Shipping command records a failed attempt against the exact
out-for-delivery parcel and lets the manager enter an estimated retry day.
Independent parcel versions, idempotency, events and existing buyer
notifications preserve the original carrier and amounts. Buyers see their
reason and date. Public tracking shows the event without those details.

The existing Docker Desktop app at port 3000 applied migration 286 with its
original image. The continuation source is mounted through the local preview
overlay. Connected tests ran as UID1000 in the isolated local database.
The staff, buyer and public Edge flows passed scoped axe and overflow checks.
The browser fixture and its order and users were removed after verification.
[Executed evidence](../evidence/store-professional-redelivery-2026-12-03.json).

Twenty-eight of 38 features are locally verified. Remaining IDs are
13, 14, 15, 19, 29, 33, 36, 38, 48 and 52.

## Twenty-first slice — capacity on the main local runtime (#9 and part of #52)

Store has an opt-in product capacity indicator in the existing
expert workflow editor. Its public response is only available, queued or
unknown. It uses live presence leases, the first step skill, the expert's
product scope and the existing assignment workload. The connected fixture
adds full-capacity and lease-expiry assertions. The browser harness covers
manager save, open capacity and a filled workload.

The retention worker separates a completed parcel from the unfinished virtual
line in mixed orders and rechecks eligibility when overwriting saved inputs.
The existing seven-day retention window remains. The connected mixed-order
fixture covers delivered and returned parcel states, a completed virtual
sibling and preserved amendment history on the active virtual line.

The owner requested Docker Desktop main on port 3000 using the existing image.
The stopped Linux engine was recovered. The existing `mobocom-app` was
recreated on its original image and port with the authoritative continuation
checkout mounted as its source. Its existing storage and PostgreSQL volume
were reused, and a local database backup passed a catalog read before the
migration. Existing data was preserved by skipping the seed. Local scheduled
jobs were disabled during verification. The local Compose overlay lives at
`var/professional/main-port3000.compose.yml` in the continuation checkout.

At migration 285, a fresh disposable database on the existing PostgreSQL
passed four native suites from `mobocom-app` as UID1000 without an .env.
Actual Edge on port 3000 verified manager configuration, available capacity
and full capacity. Three scoped views passed axe without overflow. The
synthetic main database fixture was cleaned after browser verification.
Removing the first-step skill check or the mixed-order retention guard
failed its connected assertion. Restored source passed both suites.
TypeScript, source/import, architecture, 37 units and scoped security gates
passed. React Doctor reported zero errors and advisory warnings.

Twenty-seven of the 38 selected features are verified locally. #52 still
needs the requested-document retention path after #14.
[Capacity evidence](../evidence/store-professional-service-capacity-2026-12-03.json)
and [retention scope](../../specs/store-professional/INPUT_RETENTION.md).

## Twentieth slice — preorder terms through purchase and fulfillment (#5)

The existing product editor accepts an estimated readiness day and terms for
delays or cancellation. The product and final review show them before payment.
A preorder uses the original payment and fulfillment flow. Checkout requires
the final review for a new preorder, rechecks its terms under the Catalog row
lock, rejects an expired date and preserves the sold terms on the order line.
The existing buyer and staff order views read the stored terms.

Four connected suites passed on the private PostgreSQL at migration 285.
Actual Edge verified manager save, mobile product and final review, one
synthetic wallet purchase and original terms on the buyer and manager order
pages after a catalog change. Five scoped views had zero axe violations and no
overflow. TypeScript, architecture, money UI and scoped security gates passed.
React Doctor reported 12 warnings and zero errors. The independent source
review prompted effective-row validation of automatic delivery and confirmed
the Catalog fix. No additional database migration is needed for the purchase
information JSON. Twenty-six of the 38 selected features are verified locally.
[Execution receipt](../evidence/store-professional-preorder-2026-12-03.json).

## Nineteenth slice — simulate shipping with a catalog basket (#21)

The existing shipping settings calculator accepts a hypothetical basket
of public first-party fixed-price physical products. It resolves saved
variants and current ordinary online prices, and calls the same live
carrier quote owner. It displays the cost due at checkout, applicable free
shipping and collect status. The existing manual calculator remains
available for previewing unsaved tariff edits.

The expanded PostgreSQL checkout suite compared the simulator to the
buyer carrier quote. It verified the radius, minimum free threshold, collect
surcharge, weight differences, staff access, and unchanged counts for orders,
invoices, carts, reservations and shipments. Actual Edge verified selected
variant pricing and both carrier outcomes in desktop light and mobile dark.
Both scoped views had zero axe violations and no overflow. The fixture
restored the original private test tariff configuration. TypeScript,
architecture, source/import and scoped security gates passed. React Doctor
reported one inherited warning and an incomplete maintainability pass.
Twenty-five of the 38 selected features are verified locally.
[Acceptance and ownership](../../specs/store-professional/SHIPPING_SIMULATOR.md).

## Eighteenth slice — buyer availability for secure requests (#31)

The buyer can signal their availability for five minutes in the existing
order conversation. The current assigned expert sees the deadline and
receives one inbox notice. Withdrawal retires the notice immediately.
Reassignment invalidates the window. An earlier notice can remain visible
until its original expiry and leads to the current scope check. A repeat
submission during the active window returns the current deadline.

The private upgrade and fresh PostgreSQL reached migration 285. The
readiness, account lines, expert ticket and line-delivery suites passed.
The final connected check also rejected a banned assignee. Actual Edge
verified the buyer declaration, expert display and buyer withdrawal with
three clean axe views. The database verified one expired inbox notice,
zero secure requests and the original invoice and delivery states.

The buyer conversation is visible while a paid manual virtual line
is active, including before the first staff message. The time shown uses
Tehran time. TypeScript, repository gates and scoped security checks passed.
React Doctor reported advisory warnings and an incomplete maintainability
pass. Twenty-four of the 38 selected features are verified locally.
[Acceptance and ownership](../../specs/store-professional/LIVE_INPUT_READINESS.md).

## Seventeenth slice — checkout reporting and file checks (#20 and #37)

Analytics shows daily product views, cart adds, completed checkout reviews
and paid online invoices across its existing date ranges. Device is a
coarse category retained under the existing analytics period. A paid invoice
counts once for each distinct purchased product. Older purchases without a
device can be included using the unknown filter. The report requires
`analytics.view` or full staff access.

The Operations scheduler checks active product files and retained order
attachments through private Media storage. Both size and SHA-256 must match.
The worker claims limited batches, fences late results and retries failures.
Catalog managers and authorized order staff see the latest result and time.

Twenty-three of the 38 selected features are verified locally. Private upgrade
and fresh PostgreSQL reached migration 284. The checkout regression verified
first placement, replay, one wallet debit, module-off behavior, per-product
invoice counts, counter exclusions and retention. The file suite verified
actual queue dispatch, missing, unreadable and same-size changed bytes,
restoration, concurrent claims and late or interrupted workers. Eight Edge
views passed axe with no document overflow. The browser test checked a
synthetic wallet purchase and report filters in light and dark themes. It also
checked healthy catalog and changed delivery file states. TypeScript,
architecture, source/import, migration, money UI and scoped security gates
passed. React Doctor scanned eight components with zero errors and four
reviewed warnings. Its maintainability pass was incomplete. The lead reviewed
the delegated analytics implementation. The additional reviewer did not start
because the agent tool returned errors. See the [execution receipt](../evidence/store-professional-funnel-file-integrity-2026-12-03.json).

## Sixteenth slice — optional fulfillment quality scores (#6)

The buyer can rate each fully fulfilled first-party online order line from
the order page. The 1–5 score is optional, private and associated with the
exact line. Order managers read the score from the existing order page.
The evaluation does not change order, delivery or payment state.

The private upgrade and a fresh PostgreSQL database reached migration 282.
The new evaluation suite and the line delivery, delivery revision and account
line suites passed. Source/import, architecture and TypeScript checks passed
for this isolated slice. Edge verified two buyer writes, keyboard selection,
focus after confirmation and the manager read on desktop and mobile. Seven
scoped views had zero axe violations and no overflow. A database check
confirmed both exact scores and the original invoice and delivery states.
The buyer harness's final reload assertion was updated to wait for the
persisted rows after its immediate DOM count ran too early. The manager
read and separate database read passed.

Twenty-one of the 38 selected features are verified locally. See
[acceptance and ownership](../../specs/store-professional/FULFILLMENT_QUALITY.md).

## Fifteenth slice — pause sales of a service or plan (#12)

Twenty of the 38 selected features are verified locally. Catalog managers can
pause a first-party manual service or a saved plan, give buyers the reason and
set an optional reopening time. The existing cart retains interrupted selections.
Store checkout rechecks the rule under the same product lock as the editor.
The original paid order replays without another debit. No scheduled job is
needed to reopen a plan when the server clock reaches its deadline.

The task database and a fresh database reached migration 281. Four connected
suites, 57 unit tests, TypeScript, repository gates and independent source
review passed. Removing the placement lock broke the concurrency assertion.
After restoring the lock the suite passed again. Actual Edge checks covered
the manager write, both buyer layouts, adding the unaffected option and manual
reopening. All five scoped views had zero axe violations and no document
overflow. Two audit records and both original cart selections were verified in
PostgreSQL. React Doctor reported 16 advisories and an incomplete maintainability
scan. Upgrade all cart and checkout writers before setting active pauses.
Clear active rules before reverting consumers to a version that ignores them.
[Execution receipt](../evidence/store-professional-sale-pauses-2026-12-03.json).

## Fourteenth slice — independent account destinations (#11)

Local on the same continuation branch, based on 15fc943b and merged PR562/main.
Nineteen of 38 locally implemented. A first-party manual product with declared
order fields can be added twice with different encrypted answers. The explicit
account option uses a request UUID and keyed fingerprint, so exact replay cannot
replace answers or undo a quantity edit. The sign-in merge preserves both
accounts. Checkout compares the selected cart rows and their current contents
again under the cart lock, applies aggregate stock and per-order limits, and
freezes account labels on the purchased lines. Original Billing/Wallet and
inventory owners remain authoritative. The buyer and staff distinguish the
accounts during review, conversation, delivery and library use. Secure requests
on these orders bind to an eligible line through the same-order foreign key.
Completing an account erases its unconsumed secure responses in the same
transaction. The buyer can access that account's result immediately.

Executed private database upgrade to migration 280 and the five registered
PostgreSQL suites on a freshly migrated database as UID1000. The scoped unit run
passed 59 tests. TypeScript, repository gates, source checks and independent
source review ran. Browser evidence covers the same-request recovery after a
committed cart write, two account additions, review in desktop light/dark and
mobile light, Wallet payment, both staff requests, both buyer secure replies,
and independent delivery. Eight scoped views passed axe without document
overflow after correcting the delivered badge with paired SDS tokens. Browser
database inspection verified a single original debit, an emptied cart and
different secure-response states on the two lines. Removal of the line erase
was detected by the new suite, restored and rerun. The retained local browser
fixtures use synthetic users only, and the previous Store setting was restored.
See [executed evidence](../evidence/store-professional-account-lines-2026-12-03.json).

Creation is off by default. Migration 280 replaces the legacy triple unique key
on CartLine. Coordinate release by stopping old cart/checkout writers and
workers before migration, then starting the app with its matching generated
Prisma client. Enable accounts after the upgraded checkout has been checked.
Rollback within compatible code sets independentAccountsEnabled=false. It
continues to read and complete existing carts and paid orders. An old binary
cannot safely write against the expanded cart. No production cutover rehearsed.

#12 audit starts from the existing global online gate, already reused by
direct and cart checkout including a fresh placement check. Keep its global
semantics. Add targeted availability for the affected manual service/variant,
preserve the product page and paid work, and use the same gate in review and
placement. Resume this before prerequisite dependencies (#48). Pending IDs
5,6,9,12,13,14,15,19,20,21,29,31,33,35,36,37,38,48,52.

## Publication checkpoint — 2026-12-03

Owner requested a PR for the completed eight-feature batch and continuation of
the remaining30. Implementation commits: a3a6918b, bdcc7e66, 6f359261. Publication
is separate from completion of the full backlog. No hosted workflow, merge,
production migration or deployment is performed. New work continues on a separate
continuation branch based on this checkpoint so the PR remains reviewable.

[PR562](https://github.com/WebNetData/MoboComCMS/pull/562) was created against
`main` at head `15ca51217ff776ca5d8f912da907a6d1d11f6a94`. Actual GitHub CLI read
returned OPEN/CLEAN. No hosted workflow was dispatched. The owner merges; do not
claim this batch merged or deploy it. Continuation branch is local, with the same
checkout/private resources; wait for the requested owner merge before dependent
implementation, then fetch main and reconcile the published baseline without
resetting unrelated work. PR creation is complete;30-feature implementation is not.

Read-only #4 continuation audit: `initializeExpertWork` creates the canonical
work row and is the existing explicit start boundary; assignment alone is not
start. `workForUpdate` rejects a missing work row as not started. OrderLine inputs
are encrypted labeled answers with independent erasure; Catalog orderFields can
change later, so amendment validation must use a purchased schema snapshot rather
than silently apply today's form or mutate the original paid inputs. Existing
staff `orders.ts` input reads/erasure and line-completion/secure-input paths must
share the accepted effective input. Next implementation spec must serialize an
amendment/acceptance versus initialize/start and completion, preserve original
financial/purchase snapshots and encrypted history, avoid credentials in ordinary
Support text, and require a current holder/manager decision. This is source audit,
not an implemented capability or executed #4 regression.

## Thirteenth slice — ordinary conversation SMS coalescing (#46)

Twelfth43 committed99c08912. Thirteenth46 is locally implemented on the same
continuation branch; eighteen of38 implemented,20pending. Notifications retains
UserNotification, existing notification.deliver BackgroundJob and existing keyed
SmsLog/provider owner. Nullable smsJobKey is a stable shared intent lookup, no new
group table/worker/provider. Both schemas and additive registered
20270507120000_notification_sms_coalescing; private/fresh DB279 migrations.

Only canonical paid same-buyer Store primary-thread non-action TICKET_REPLY SMS
opts in. Inbox/email/push stay immediate; urgent customer response/secure request/
answer/buyer reply/payment/Forms/generic Support keep original singleton behavior.
Store merchandising setting defaults60seconds,0 disables, otherwise15..120; invalid
writes reject400 and historical malformed reads retain normalized fallback. This
is a collection window, not a delivery SLA. Ineligible grouping retains the entire
original immediate notification contract, including all non-SMS channels.

Producer resource advisory lock serializes recipient/order collectors. Existing
QUEUED/attempts0/future-runAt job-row claim serializes membership against actual
dispatcher QUEUED→RUNNING, max200 members; later/deadline/manual-run/retry events
start new UUID-key jobs. Clock follows producer-lock wait; claim uses fresh clock.
No User/Order lock after group-row claim and no provider inside database transaction.
Original event replay retains its original membership without another send intent.
Worker requires claimed RUNNING/first-member payload, rechecks canonical module/
paid owned invoice/active unerased buyer/public staff source, and renders generic
thread update only. No copied message/input/credential/file body. One group SMS
reservation key preserves opt-outs/daily/duplicate-text ceilings and ambiguous
UNKNOWN/FAILED safety. Purged jobs yield UNKNOWN lookup, never automatic new send.

Copy status resolves members to shared job plus explicit grouped flag, independent
of recipientViewedAt. Staff label says aggregate conversation notice; acceptance
is provider acceptance, never handset delivery/reading of each individual message.
Existing customer conversation remains individual messages, no receipt gate.

Executed evidence:
- Private UID1000/no-env native suite and final repeated fresh279 suite passed
  canonical/foreign/forged scope, atomic queue rollback/replay,10 concurrent members,
  immediate email/push/no singleton member SMS job, separate order, actual filtered
  Operations dispatcher + synthetic-only IPPanel, RUNNING late producer/new deadline
  group, one actual SmsLog/provider acceptance, UNKNOWN one call/no resend, explicit
  mute/module/redaction/erased-buyer/refunded-order guards, legacy urgent/payment/
  generic Support/disabled and ineligible grouping, grouped copy metadata/no inferred
  message read, original paid2500/order holder/line/invoice/physical facts and no
  Wallet/delivery/work initialization. Existing SMS delivery provider repeat/daily
  ceilings are preserved; another group does not bypass those policies.
- Fresh mobocom_pay_test_sms_groups_20261203 applied279 migrations and passed seven
  suites: coalescing, notification-dedup-integrity, SMSdelivery, Store message receipts,
  expertSMS, invoice-void-settle, checkout-review. Final group suite including stored
  refund/erasure guards repeated there passed. Shared Support expert-ticket is also
  checked separately. No full Pay release/upgrade/provider/production claim.
-33 Store units, TypeScript7.0.2, architecture/source3686/moneyUI3688, parity,
  manifest40releases19unreleased and diff gates passed. Semgrep3rules/11TS files0
  findings/errors, redacted Gitleaks0. Doctor2components0errors10 inherited warnings;
  new finite-number input guard has no warning. Eleven source/runtime hashes match.
- Three actual Edge scopes/10 distinct views at1440/390 light/dark: ordinary staff
  send carries grouped queued receipt, customer-response request independently queued
  with no group label; settings0/30/60 save/reload, invalid13 HTTP400, parallel stale
  form409 without overwriting latest value; actual own-buyer conversation retains
  individual messages/metadata/no delivery acknowledgment. Scoped axe0/overflow0/
  API5xx0 in final runs; shared receipt and settings screenshots inspected. Buyer cold
  route used task-only restart; owner3000 untouched. Fixed native field label/help
  association (aria-describedby) and validation error mapping to canonical section
  history RevisionError; earlier500 invalid-input response is corrected and asserted.
- Post-browser PG proved3 ordinary messages/group keys/no singleton SMS jobs/
  immediate email+push, independent urgent job due immediately, final setting60
  after actual stale409, original paid2500/holder/Invoice/physical PENDING; no group
  provider call, Wallet, delivery or work initialization. Browser viewedAt follows
  the existing actual viewport hook; it is not inferred from queue status.
- Deliberately allowing RUNNING jobs as collection targets and membership claims
  failed the exact late-producer freeze assertion. Restored exact runtime bytes,
  full native passed. Independent source review found an all-channel suppression
  regression; root fixed fallback and added native CANCELLED-primary retention
  regression. Final source rereview found no blocker; reviewer ran no tests.
- Existing expertSMS fixture lacked the owned paid Invoice required by unchanged
  buyer conversation route and failed404. Added/cleaned its synthetic invoice,
  preserving every original send/replay/preferences assertion; suite now passes.
  Prisma advisory void query was changed to executeRaw, verified by real PG locks.

[Sanitized receipt](../evidence/store-professional-sms-coalescing-2026-12-03.json).
No full eraseAccount/concurrent refund-erasure/crash campaign, actual manual retry
browser, live Figma or unrelated protected-surface equivalence claim. Rollback sets
ordinarySmsWindowSeconds=0 to stop new grouping, but retains group-aware delivery/
copy status/nullable metadata and SMS reservations until existing groups/history
are safely drained. Never use an old per-notification sender for attempted or
UNKNOWN groups, clear financial history, or send under replacement keys.
Remaining selected IDs:5,6,9,11,12,13,14,15,19,20,21,29,31,33,35,36,37,38,48,52.
## Next-slice source audit — independent account lines before prerequisites

No11/48 implementation is credited. Root and independent source mapping confirmed:
ProductRelationship is discovery only (RELATED/COMPLEMENTARY/COMPATIBLE). Catalog
PurchaseInfoEditor → product-input.productOrdering/validatePurchaseInfo is the typed
declaration owner; Checkout freezes readPurchaseInfo into OrderLine.purchaseInfo
and review from the same prepared lines; counter-sales/quote has its own matching
snapshot. There is no current prerequisite relation or blocked-line state.

CompleteOrderLine and legacy virtual transition both require the whole order's
assertExpertWorkCanComplete/READY_TO_DELIVER; every ExpertStep is linear key/label/
skill. Grafting a cross-line result→later-step gate can deadlock: A result needs
whole-work readiness, while a later readiness step waits for A's result. Resolve
independent account line identity/input/result semantics (#11) before48. Keep
the canonical Order/Support/line delivery owners; no parallel workflow engine.

Root verified cart mergeInto/writeCartAdditions identify lines by product/variant;
CartLine has a three-column unique constraint. addToCart replaces answers on that
same line, and Checkout explicitly rejects duplicate product/variant cart lines.
CartCheckoutLines already carries server CartLine.id and encrypted per-line inputs;
OrderLineDelivery is independently unique per paid line. Thus multiple copies of
the same account service currently share one input/result scope. CartPage shows
masked answers and a product link; it has no inline account-input editor. Next11
should add an explicit new-account action through existing product fields (fresh
inputs, never automatic credential copy), preserve ordinary cart merge/replay,
aggregate stock/maxPerOrder across account rows and variants, bind live owned cart
snapshots/review, and freeze safe account labels with independent paid line inputs/
results. Audit secure requests too: they currently bind Order/holder, not a line;
multiple-account OTP must be explicitly associated with the selected account line.
Actual architecture/schema/UI/native/browser work remains pending, not blocked on
approval. Continue11, then48 with explicit step-to-line release semantics that cannot
cycle or unlock auto FILES/CODES before their actual prerequisites.

## Twelfth slice — scoped internal specialist consultation (#43)

Eleventh40 committed7a39fe51. Twelfth43 is locally implemented on the same
continuation branch; seventeen of38 implemented,21pending. Support owns the
canonical primary Store Ticket/internal TicketMessage. StoreConsultation holds
only explicit message references, canonical User FKs, typed topic/status, TTL,
assignment binding and version/UUID/hash receipts. Both schemas and additive
20270506120000_store_consultations are registered; private client/DB278 migrations.
No parallel chat, identity, assignment, queue, role or attachment system.

Current Store holder or order manager may explicitly invite/cancel; exact invited
active Store staff may answer once/decline. Product/current frozen-step skill (or
configured first step before initialization) and leased presence reuse canonical
expert candidates; bounded UI30 does not authorize writes. Consultation does not
reserve fulfillment capacity. Profile lock enforces max3 unexpired pending invites;
max8/order,30minute expiry. Bind to current holder AND latest canonical ASSIGNED
event, so away-and-back never restores a grant. Active unerased buyer, owned paid
invoice and remaining first-party frozen MANUAL service must remain. Invalidated
pending invitations may occupy a slot until their bounded TTL; no second sweeper.

Recipient inbox returns exact nonsecret question/reply, closed topic, timestamps,
own display name and controls. No order/customer/product/amount/paid-input/file,
receipt or unrelated private/public note. It never grants full order/ticket access.
Canonical internal message erasure/redaction removes its content here too; no body
copy. Question/reply are bounded plain text using existing secret detector and
sanitizer; no attachments/account credentials/OTP. Internal writes leave public
ticket status/assignment/response timers untouched. Only generic staff Inbox
notifications; no customer acknowledgment, work progression, delivery or money write.

Order/row claims and strict audit are atomic; invitation replay precedes fresh
quota checks, decisions bind actor/body/version and replay is harmless. Recipient
read locks candidate orders in sorted order and rereads content/status after locks.
Decision commits its one-order transaction before reading the full recipient inbox,
avoiding a cross-order lock inversion. GET creates no thread. Admin navigation uses
the existing Store manifest and permission-filtered tabs. Current holder/manager
panel and recipient inbox require preview/manual send, show bounded history, errors
and exact unknown-write retry surviving GET refresh. Buyer UI has no internal panel.

Executed evidence:
- Private UID1000/no-env native suite passed: holder/exact recipient/Origin/closed
  nonsecret input scope, actual whole-ticket403/order404, minimal DTO/private-note
  isolation, no read-created thread, skill/presence refusal, UUID/body replay,
  stale/expiry/away-back/explicit erased-buyer and completion refusals, canonical
  question redaction, audit rollback, true answer/cancel one winner, concurrent
  invitation cap3, two-order simultaneous answers, max8 quota and unchanged paid
  line/Invoice/work/physical/wallet. Fixture setup respects existing profile max50,
  terminal erased identities and independent initialization; bulk quota assertions
  call the same owner directly rather than consume the unrelated HTTP rate budget.
- Fresh mobocom_pay_test_consultations_20261203 applied all278 migrations from empty
  and passed five suites: consultations, escalations, expert-operations, followup-links,
  expert-order-ticket. Thirty-three Store hub units, TypeScript7.0.2, architecture,
  source3684/moneyUI3686, parity, manifest40releases18unreleased and diff gates passed.
- Six actual Edge scopes/19 distinct views at1440/390 light/dark: holder request
  preview zero POST, actual commit-response-loss + refresh + exact UUID/body retry;
  recipient minimal inbox/full-order refusal, answer preview/manual response and
  exact lost-response retry; holder history/two further invitations, recipient
  decline, holder cancel, actual buyer no private content/acknowledgment. Scoped
  axe0/overflow0/API5xx0; preview and dark mobile screenshots inspected. Buyer cold
  route used task-only restart; owner3000 untouched. Native retained same-recipient
  history from other eligible fixture orders can appear in its own inbox, with the
  same minimal grant projection; no whole-order context is exposed.
- Post-browser PG proved exact PROCEDURE/ANSWERED, TROUBLESHOOTING/CANCELLED,
  DELIVERY_REVIEW/DECLINED, allversion2; three questions/one internal answer and
  exact create/answer/decline/cancel audit counts despite replay. Primary remains
  OPEN/no public response timers/current holder; work ACTIVE/version1/step0/frozen
  review-pay/warranty7; original paid2500/input/invoice/physicalPENDING; no ASSIGNED,
  Wallet or line delivery. Harness corrected its expected chronological outcomes
  to the actual explicitly selected topics, without loosening write assertions.
- Removing latest-assignment-event binding caused native away-and-back refusal
  to fail (unexpected200); exact runtime bytes restored and full native passed.
  Fifteen source/runtime hashes match. Scoped Semgrep3rules/13TS files0findings/
  errors, redacted Gitleaks0. Doctor5files0errors14warnings:12 inherited,2 new
  shared-hook utility/status heuristic advisories; no suppressions. No broad
  maintainability certification. Independent source-only review and final narrowed
  navigation/postcommit projection/first-step followup found no blocker; reviewer
  ran no tests. [Sanitized receipt](../evidence/store-professional-consultations-2026-12-03.json).

No full Pay release/upgrade/live-provider/production action, full eraseAccount,
concurrent refund/erasure campaign or unrelated visual-equivalence claim. Disable
new consultation UI/API/navigation with compatible code for rollback; retain
additive metadata and canonical internal messages/history. Never broaden ordinary
ticket/order access or remove paid/assignment/expiry guards. Remaining selected IDs:
5,6,9,11,12,13,14,15,19,20,21,29,31,33,35,36,37,38,46,48,52. Next46 ordinary
notification coalescing/urgent immediate routing through canonical Notifications.

## Eleventh slice — escalation/customer-requested expert change (#40)

Tenth slice47 committed `9fd28d3a`. Eleventh slice40 is locally implemented on the
same continuation branch; sixteen of38 implemented,22pending. OrderEscalation is
Store-owned, both schemas and registered additive migration
20270505120000_store_escalations; private DB/client277 migrations/Prisma5.22.
One pending/max5/order,72hour expiry, closed kind/reason/resolution and UUID/hash
replay. Exact active paid buyer and owned paid invoice/frozen remaining first-party
manual service may request/cancel. Pending does not pause, reassign or promise change.

Only orders.manage/full-access managers read/decide details; current specialist
gets generic Support fact and no private reason. Buyer DTO omits staff IDs/candidates.
Manager resolves/rejects or explicitly reassigns, claiming current request/assignee/
work version under canonical Order lock. Canonical assertExpertAssignment validates
and locks current eligible profile/product/frozen-step skill/lease/capacity before
target FK and request claim; assignOrder retains its own guarded write in the same
transaction. No legacy no-profile or capacity override. Bounded30-item candidate
DTO never becomes write authority. Replays after later handoff do not assign back.
Canonical handoff preserves HELD/frozen steps/warranty and primary conversation,
cancels old protected request values and changes no paid amounts/inputs/physical
delivery. Manager public result is an actual decision, no customer acknowledgment.

Existing manager orders work filter/count gains escalations; no second queue or
permission system. Switching from an incompatible unpaid tab resets to all. Buyer
form is optional disclosure, pending-first bounded history and exact unknown-write
retry. Manager has explicit reviewed effects/candidate choice. OperationsPanel is
readonly for an unassigned manager; actual holder retains initialize/stage/hold/
resume. No automatic start/resume/delivery on decision. New specialist resumes
through existing operation, retaining stage and warranty.

Executed evidence:
- Private UID1000/no-env store-escalations passed real capacity/completion races,
  canonical secure request/answer + destruction at transfer, fresh revoked manager/
  target authority, missing target, stale/idempotent decisions, prestart transfer
  without starting, earlier request review after actual completion, cancel/review/
  reject/expiry/quota/explicit erased buyer refusal, audit rollback and frozen
  money/work/physical facts. Fresh mobocom_pay_test_escalations_20261203 applied277
  migrations and passed escalation/expert-operations/pause/followup/expert-ticket
  five suites; final native including31st candidate repeated there passed.
- Root reproduced valid31st eligible expert wrongly rejected409 by truncated DTO;
  canonical preflight fixed it and31st returns200. Missing/revoked target now uses
  canonical400(EXPERT_NOT_ELIGIBLE), while skill/presence/capacity/stale conflicts
  stay409. Guard validates before FK, preventing internal error on missing target.
  No assertion was weakened to accept a write with revoked permission.
-33 Store hub units, TypeScript7.0.2, architecture/source3674/moneyUI3676,
  parity, manifest40releases/17unreleased and diff checks passed. Independent source
  review plus final canonical guard/claim-order/writable follow-up found no blocker;
  no independently executed tests. UI worker changed only its two assigned files.
- Ten Edge scopes/25 distinct views passed at1440/390 light/dark: optional buyer
  request/cancel despite canRequest false, actual commit-response-loss exact retry,
  real manager queue/tab reset/search, resolve/reject/history, actual selected
  reassignment with response loss + refreshed changed assignment/work + exact old
  payload replay, old-holder404/private endpoint403, new-holder preserved HELD and
  explicit resume, buyer history without delivery acknowledgment. Scoped axe0,
  overflow0/API5xx0. Screenshots inspected. Task-only cold route groups. Initial
  queue harness assumed broad/stale global rows had count1; corrected matching
  response/rendered-ID wait, native explicit fixture searches use supported #id.
- Post-browser PostgreSQL proved4 exact outcomes,1 actual assignment/audit despite
  replay, frozen review/pay step0/warranty7, new holder explicit ACTIVE/version4,
  old secure value unavailable, original paid2500/input/Invoice/physical PENDING,
  no Wallet or completion. Actual encrypted unexpired transfer was tested natively;
  browser old-value final state makes no claim that TTL cleanup could not also run.
- Deliberate observed-work-version guard removal failed stale reassignment assertion
  with200 instead of409; exact runtime source restored and native passed. All14
  affected source/runtime hashes match. Semgrep3rules/13TS files0findings/errors,
  redacted Gitleaks0. Doctor4components0errors/11reviewed warnings (3new complexity/
  body/status heuristics and8inherited), no suppressions; maintainability incomplete.

[Sanitized receipt](../evidence/store-professional-escalations-2026-12-03.json).
No new PR/push, hosted workflow/provider send, production migration/deployment,
owner app3000 change or full Pay release/upgrade stack. Full eraseAccount/module-off
browser, randomized complete financial/refund/assignment races and separate mixed
escalation browser not run. Keep additive history and canonical assignment/secret
guards on rollback; never restore paid snapshots or revive cancelled secure answers.
Ignored private fixtures/results and task3128 remain. Next43: scoped internal
specialist consultation using existing Support/Store owners and canonical identity,
without exposing whole order inputs, protected values or unrelated private history.

## Tenth slice — explicit duplicate follow-up links (#47)

Ninth slice39 committed `6d045b1a`; tenth slice47 committed `9fd28d3a` on the same
continuation branch after owner-merged PR562. Fifteen of38 implemented;23pending.
Support Ticket owns nullable primary self-FK/time/UUID/hash in both schemas and
additive registered migration `20270504120000_store_followup_links`. Existing rows
stay null. Database requires complete link metadata and CLOSED status, forbids
self-links and restricts primary deletion. The application chooses only canonical
`store:orderId`, never a caller-selected target. No bodies/files/private notes move.

Store paid order/current holder-or-order-manager and exact active buyer/owned paid
invoice/frozen first-party manual line are checked, including refunded quantity.
Same actor must ALSO hold Support tickets.handle, source department and its existing
heldByAnother/managesTickets authority. Store management cannot close a Support
colleague's held ticket by itself. Source must be ordinary same-user/order Support,
not form/expert, warranty, Pay/appeal, subscription or other workspace. Residual
subscription names/links/device/issue metadata after detached FKs is excluded too.
Candidate projection is ID/date/status only. GET never creates a primary thread.

Explicit LINK uses Order lock, original source updatedAt/status/assignment/link-null
claim, max20 links, exact global UUID/body hash replay and transactional strict audit.
Source closes without changing response history, assignment, messages or original
image bytes. Canonical reply claim rejects linked rows even for stale snapshots
and internal notes; Admin PATCH guards status/assignment and now explicitly checks
Origin. Source GET is still authorized by original Support policy; buyer sees public
messages and authenticated original image, never internal notes. Destination
projection requires exact buyer or actual current Store assignee, even for managers.
No implicit destination permission or delivery acknowledgment. One generic canonical
Inbox notice points to the order; canonical Inbox rejects fragments, UI owns anchors.

New Admin OrderFollowupLinks shows metadata/review, explicit link and exact unknown-
response retry, bounded history and stale-read controls. Shared LinkedStoreFollowup
banner serves actual TicketCenter and Admin tickets; source composers/reopen/
assignment are frozen. An unavailable destination has explicit explanatory copy.
Unused TicketConversation is unchanged; old detail URL redirects to TicketCenter.

Executed evidence:
- Private UID1000/no-env native followup-links, support-ticket-claim, ticket-workspaces
  and pause-requests passed. Covers dual/department/held authority, foreign/context/
  detached-subscription/stale/quota/replay refusal, canonical root, exact original
  messages/image bytes and authenticated image download, shared stale internal
  write/status freeze, database CLOSED constraint, actual link/reply race, audit
  rollback and unchanged paid/work/physical facts. Fresh database
  mobocom_pay_test_followup_links_20261203 applied276 migrations and passed those four
  plus unchanged expert-order-ticket (five suites total: followup, claim,
  expert-ticket, workspaces, pause). Final narrowed metadata/current-assignee native
  repeated on that database passed. The private expert-order-ticket available-queue
  assertion initially failed in fixture-crowded data; unchanged fresh run passed.
-33 Store hub units, TypeScript7.0.2, architecture/source3666/moneyUI3668,
  schema parity, manifest40releases/16unreleased and diff checks passed. Existing
  mixed line endings in Admin tickets were preserved for untouched lines; changed
  text remained identical and runtime was synchronized. No unrelated CRM edit.
- Four Edge browser scopes/12 distinct views passed: staff select/review makes no
  write, actual committed response loss and exact key/body retry links once; buyer
  preserved source/image download and actual primary navigation; Support manager
  retained private/public history with no composer/reopen/assignment; legacy detail
  redirect. Actual1440/390 light/dark, scoped axe0/overflow0/API5xx0, screenshots
  inspected. Initial global repeated-message selector was scoped to selected detail.
- Post-browser DB proved exactly1 link/notice, original2 public/private messages and
  protected PNG bytes, original2500 order/line/Invoice/password/assignment/physical
  PENDING, no Wallet/expert work/completion. Deliberate shared linked-source reply
  guard removal failed stale internal-write assertion; exact bytes restored and
  native passed. Initial mutation needle mismatched CRLF and made no change before
  the corrected executable mutation.15 source/runtime hashes match.
- Semgrep3rules/13TS files0findings/errors; redacted Gitleaks0. Doctor5 affected
  components0errors/14reviewed warnings (new banner clean, new panel complexity and
  body/status heuristic;12inherited). No suppressions; maintainability incomplete.
  Independent pause_review plus final narrowed-context follow-up found no blocker;
  read-only source review, no independently executed tests.

[Sanitized receipt](../evidence/store-professional-followup-links-2026-12-03.json).
No new PR/push, hosted workflow/provider send, production migration/deployment,
owner app3000 mutation or full Pay release/upgrade stack. Full eraseAccount,
module-off browser and randomized full financial/assignment races not run.
Rollback UI/API with linked-source guards retained for existing links; do not
restore unrestricted old writers or remove history. Private fixtures remain for
continuation. Next40: customer escalation/manager review/expert-change request,
extending Store assignment and Support history with no automatic reassignment.

## Ninth slice — buyer pause proposal and current-holder decision (#39)

Eighth slice53 committed `c6bacfbb`; ninth slice39 committed `6d045b1a`. Continuation remains on the
same branch after owner-merged PR562. Fourteen of38 locally implemented;24pending.
Store owns `OrderPauseRequest`, both schemas and registered additive migration
`20270503120000_store_pause_requests`. One pending request/order, maximum10 total,
closed nonsecret reasons, UUID/hash replay, requested work version, proposed
5minute–7day follow-up and min(until,24hour) decision expiry. Exact buyer/paid order,
owned paid invoice and active unerased buyer are checked. Initialized ACTIVE
first-party frozen MANUAL work only; pending never pauses work automatically.

Current exact holder accepts/rejects even when a manager can read the order; exact
buyer cancels. Canonical Order dispatch lock plus request version/status claims
serialize decisions and assignment/work changes. Accept composes `holdExpertWork`
using the same transaction, retaining its existing audit/Inbox/follow-up/completion
guards. Accepted replay after resume returns history and never holds again. No
customer delivery acknowledgment, input edit, monetary/Invoice/Wallet change or
physical delivery/tracking mutation. No second conversation/queue. Support receives
safe public facts; staff replies request no customer response. Read DTO explicitly
separates past acceptance from current HELD work and derived expired/obsolete state.

New buyer/staff `OrderPauseRequests` supports closed reasons, Tehran Jalali date,
pending-first history, exact unknown-write retry and stale-read controls. Parent
revision refreshes canonical OperationsPanel and pause panel in both directions;
existing initialized mixed work exposes resume after physical delivery. Read404
hides ineligible surfaces. History is expandable, bounded and keyboard-scrollable.

Executed evidence:
- Native `store-pause-requests` and unchanged `store-expert-operations` passed on
  private PostgreSQL as UID1000/no `.env`. Fresh database
  `mobocom_pay_test_pause_requests_20261203` applied all275 migrations and passed
  pause/expert-operations/input-amendments suites. Covers owner/Origin/closed inputs,
  manager/colleague decision refusal, current canonical handoff, explicit erased
  buyer refusal, request/decision/work versions, cancellation/rejection/expiry/
  quota/replay, competing create/accept-cancel/accept-advance, audit rollback and
  accepted-held completion refusal; no full eraseAccount or randomized race claim.
-33 Store hub units, TypeScript7.0.2, architecture/source3659/moneyUI3661,
  schema parity, manifest40releases/15unreleased and diff checks passed. Host source
  gate lacked typescript-api; unchanged gate passed with task Linux dependencies.
- Seven actual Edge browser scopes produced20 passing scoped view records and18
  retained screenshot names (two earlier names were reused). Customer create/cancel,
  actual committed response loss and exact-body/key retry, staff accept/resume/
  reject, historical versus current status, mixed physical DELIVERED service pause/
  resume and final bounded history passed at1440/390 light/dark. Scoped axe0,
  overflow0 and API5xx0 in successful runs. Reviewed actual screenshots. Rejection
  selector corrected from unmatched exact label to observed accessible role/name.
  Mixed staff run hit Next dev memory restart; task-only cold repeat passed.
- Post-browser DB proved original paid2500 order/line/Invoice/secret input, no Wallet
  or delivery receipt, exact4 request history, resumed ACTIVE work and unchanged
  physical DELIVERED/tracking. An early verification while browser was still active
  correctly saw a pending request; verification after completed browser passed.
- Deliberate exact-holder decision boundary removal failed manager rejection403
  assertion with200; exact runtime source restored and native suite passed again.
  Semgrep3rules/13TS files0findings/errors; redacted Gitleaks0. All14 affected
  source/runtime hashes match. Doctor3components0errors/12reviewed warnings;
  maintainability incomplete, no suppressions. Independent `pause_review` inspected
  authority/CAS/transaction/replay/completion/UI boundaries and found no blocker;
  it ran no tests. Earlier model-specific review/UI follow-ups failed at quota.

[Sanitized receipt](../evidence/store-professional-pause-requests-2026-12-03.json).
No new PR/push, hosted workflow, provider send, production migration/deployment,
owner app3000 mutation or full Pay release/upgrade stack. Rollback app/UI only;
retain additive request history and do not rewrite paid facts. Synthetic fixtures
and private app3128 remain for continuation. Next47: audit Support-owned duplicate
follow-up links to canonical same-buyer/order thread without copying private notes,
secrets/attachments or creating a second conversation; define policy before code.

## Eighth slice — future product/variant prices and publication (#53)

Seventh slice41 is committed as `41f5ea68`. This eighth slice is local work on the
same continuation branch, no new PR/deployment. Thirteen of38 implemented;25pending.
Catalog owns `ProductPriceSchedule`, both schemas and registered additive migration
`20270502120000_catalog_price_schedules`. Frozen exact regular/list/member minor
values, currency, target/basis, creator/session method/stamp, UUID/hash, due time,
claimed status/version, decision reason/time and audit. One pending per target by
real partial unique index plus Product lock; up to200/product. Only first-party
FIXED products/variant offers; FX/open-amount and canonical VPN Plan unsupported.

Existing `cms.products`/Store/Origin/strict-limit/body guards and current canonical
identity/2FA authorize create/cancel. User→Product lock order and current recheck;
original replay uses frozen currency before fresh basis/date/quota. A current
pricing/publication/variant fingerprint avoids overwriting intervening edits while
allowing stock-only changes. Operations persists a due `store.price-publication`
job atomically. Worker rechecks canonical creator/session/login policy/permission/
2FA, locks current pricing, checks due/basis, claims schedule and target counts,
captures canonical price history/price-drop intent and audit in one transaction.
Early work keeps a future continuation, Store-off defers hourly through the same
queue, and APPLIED replay repeats only canonical content invalidation. Revocation/
changed basis closes CONFLICT; cancel is claimed/replay-safe. No Order/Invoice/
Wallet or purchased line/terms rewrite. Product/variant/User FKs retain history;
bulk deletion serializes on Product and deactivates historical owners; CMS deletion
gives an actionable refusal (FK also fails closed in its count/delete race).

Admin editor offers a separate form after its existing product form, reachable
from pricing card by focused fragment target; no nested form. Existing variant
editor now explicitly saves inactive drafts that scheduling can later activate.
Pending plans first, bounded expandable/keyboard-scrollable history, full canonical
Persian regular/list/member values, Tehran wall time independent of device zone,
and explicit current/old-paid terms. Unknown POST outcome retains exact body/key
and disables edits until the same write is replayed. Customer receipts are never
a fulfillment condition.

Executed UID1000/no-env: native price-schedules (owner/Origin/fresh basis/replay and
payload mismatch/frozen-currency replay/one pending/concurrent create-apply-cancel/
revocation/module-off/early continuation/variant activation/history/preservation),
actual price-schedules-queue, checkout-review, cart-checkout-snapshot, queue-authority,
queue-lease and message-receipts passed. Actual dispatcher uses only its fixture's
job IDs, a trusted past creation-clock fixture and a real due job/lease/current
wall-clock worker; one DONE result/no repeat. Fresh separate
`mobocom_pay_test_price_schedules_20261203` applied all274 migrations from empty,
then unchanged price/cart/queue suites passed. Existing private DB upgraded safely.
New exact-money group plus Store hub33 and price-history/job-isolation13 passed;
TypeScript7.0.2, architecture/source3651, money-UI3653, schema parity, manifest40
releases/14unreleased and diff passed. Deliberately removing price-basis guard
made the intervening-edit refusal fail; exact runtime bytes restored and native
suite passed again. Seventeen Doctor advisories/0errors across3files reviewed;
async reads abort, writes mounted-fenced, no suppression; maintainability incomplete.
Scoped Semgrep15files/3rules and redacted Gitleaks0; canonical/runtime hashes matched.

Actual isolated Edge14 distinct scoped states across main/plan/retry/final-history/
anchor runs: themed1440/390, scoped axe0/overflow0/API5xx0. Actual create/reload/
cancel; actual Catalog inactive-plan save then explicit scheduled publication;
real worker at explicit synthetic due clock (not elapsed future-day proof), conflict
on changed Catalog basis; committed response aborted and exact same-body/key retry
returned original schedule; final canonical money/history visuals and unobscured
stable fragment target. Post-browser PostgreSQL retained original paid2500 line/
variant/Invoice/Order, no Wallet row/no pending browser intent. Screenshots inspected.

Corrections retained as evidence: read requests initially consumed lower write
quota, fixed distinct strict keys without weakening limits. The unchanged cart
snapshot fixture exposed41's new relative Inbox export incompatible with its
legacy loader; canonical absolute owner alias fixed it, assertions unchanged.
Queue-authority initially did not execute under inactive task runtime; fixture-only
`ENGINEERING_RUN_ID=native` runs its own selected jobs, app stays inactive. Browser
labels/repeated-history selectors narrowed to actual controls/IDs; parse responses
before navigation and wait for actual rendered reload. Hot development rebuilds
occasionally reported Invalid/Unexpected token; final cold/scoped runs passed after
exact private `.next-dev` generated-cache cleanup. Initial `.next` target did not
exist and no delete occurred. Smooth scrolling needs stable geometry before anchor
occlusion assertions. One temporary shell stdin redirection was unsupported by
PowerShell; UID1000 Node file copy was used. No product assertion/constraint disabled.

After the stated quota reset, `store_review_compat` independently reviewed53
authority/locking/replay/continuations/state/history/deletion/purchased facts and
41 opposite-party/first timestamp/holder/GET/viewport/SMS semantics: no sourced
blocking finding. Source only, no independently run tests/release certification.
This closes41's earlier quota review gap recorded below. [Sanitized receipt](../evidence/store-professional-price-schedules-2026-12-03.json).

No live Figma/provider/production/hosted workflow/new PR. Full Pay release/upgrade
stack not rerun for this scoped local Store change. Existing Operations owns
permanent job recovery; no second scheduler. Private task fixture resources and
three isolated DBs retained for continuation. Rollback closes new scheduling UI/
creation, handles pending intents explicitly and retains additive history plus
worker/cancel compatibility until drained; never drop pending plans or rewrite
already-paid prices. Next39: pause proposals for initialized ACTIVE work with
current-holder decisions using existing hold/resume and canonical notifications.

## Seventh slice — registered, SMS-copy and viewed messages (#41)

Sixth slice44 is committed locally as `f9cdd670`. This slice extends existing
Support messages and Inbox projection; twelve of38 locally implemented,26pending.
Support `TicketMessage.recipientViewedAt` is additive/nullable with no inferred
history; both schemas and registered migration `20270501120000_ticket_message_views`.
Support `message-receipts` updates only exact public opposite-party message IDs
in canonical store:order thread; first server timestamp claimed only while null.
Store buyer/staff `/conversation/seen` and `/expert-ticket/seen` POST routes require
Origin/strict limit/bounded IDs, exact active paid buyer+owned paid invoice or current
authorized holder, and same Order lock as reassignment/erasure. No Order/Ticket
workflow/version, financial, fulfillment or acknowledgment mutation/requirement.

Notifications owns a bounded read-only SMS copy projection through existing Inbox
dedupe keys and delivery jobs. Queue DONE alone is not success; actual SENT provider
result becomes accepted, FAILED/SKIPPED/UNKNOWN remain separate; expired/deleted
evidence stays unknown. No phone, provider error/body/log/job/recipient identity leaks.
Inbox readAt is never used as message view. Existing exact-holder/buyer thread GETs
project receipts, remain read-only/no-store; Forms/ordinary Support unchanged.
Thin receipt UI and shared `useMessageViews` observe actual bubbles in the buyer
order, both customer ticket entry points and current staff thread. Focused visible
viewport750ms, center-point occlusion check and overlay-close recheck; batched writes,
abort/cleanup/backoff and no polling-based receipt. It records display, not proof
that a human read/understood text or a tamperproof recipient assertion.

Executed: incremental migration in existing private DB and all273 migrations from
empty new `mobocom_pay_test_receipts_20261203` owned by the same non-superuser role.
UID1000/no-env native store-message-receipts, expert-order-ticket, expert-delivery
and customer-workspace passed. Existing expert-ticket's unchanged25-item queue
assertion was starved by retained older synthetic work in populated task DB; same
suite passed on new empty DB. Native receipts cover exact buyer/holder/Origin,
internal/own/foreign/invalid-batch refusal, first-timestamp replay, handoff fence,
read-only GET and Inbox readAt independence, separate erased paid/unpaid sources,
unchanged workflow/Invoice/Wallet and honest accepted/failed/skipped/unknown SMS.
Initial test attempted forbidden PAID→VOID and erased-user resurrection; replaced
with independent synthetic sources, preserving database invariants. Deliberately
removing opposite-party guard failed own-message422 assertion; exact runtime source
restored and native suite passed. No provider send ran.

Final32 Store hub unit groups, TypeScript7.0.2, architecture/source3643, schema parity,
manifest40releases/13unreleased and diff passed. Doctor6files exits0/14warnings,
0errors; new receipt/hook clean, existing shared complexity/loading/effect/formatter/
status/button advisories retained, maintainability subcheck incomplete. Scoped
Semgrep16files/3rules and redacted Gitleaks0;17 source/runtime hashes matched.

Actual isolated Edge final6 distinct views: staff1440/390 light/dark, buyer390light,
TicketCenter390light, all scoped axe0/overflow0/API5xx0. Actual offscreen, unfocused
and covered bubble writes none; foreground uncovered bubble writes exact IDs.
Playwright forces focus, so native CDP focus emulation was explicitly disabled for
the unfocused assertion, without bypassing product checks. Buyer sees staff view,
staff sees buyer view and separate provider acceptance; direct SMS-linked TicketCenter
also generated a new actual receipt in a separate cold run. Combined Next compilation
hit memory threshold once; isolated cold and final complete scoped runs passed.
Inherited PWA prompt dismissed using actual Later button for final visible screenshots.
Post-browser PostgreSQL verified both public timestamps, private note null, original
paid2500 invoice/Order/PENDING ticket/delivery and no Wallet row. Screenshots inspected.
[Sanitized receipt](../evidence/store-professional-message-receipts-2026-12-03.json).

Independent review **not run**: existing reviewer exhausted usage quota after44
and next-slice audits; no independent approval/release-readiness claim. No live
Figma/provider/production/new PR/hosted workflow/full eraseAccount test. Private
synthetic fixture and second empty-origin DB retained for authorized continuation.
Rollback hides receipt UI/routes while retaining additive nullable field and history;
do not infer historical views or gate delivery. Continue remaining accepted slices.

## Sixth slice — own-order queue and start window (#44)

Fifth slice45 is committed locally as `c500acd0`. This sixth slice extends the
existing buyer operations endpoint with optional `?view=queue`; old responses
remain unchanged. Eleven of38 are locally implemented;27 remain pending.

Store `domain/customer-queue` and `server/expert-operations/customer-queue` own
the typed read-only summary. Exact active paid buyer/invoice only, first-party
manual lines, no other identities or work details. Current Support/secure-input/
charge questions, input-review waits, held work, actual start and completion are
distinct states. Completion requires all relevant manual line receipts, including
mixed physical orders and orders larger than the20-service display limit.
Earlier paid, unstarted, nonwaiting orders for the same service provide approximate
five-position bands. Current eligible online experts come from existing routing.
At least8 observed same-service payment-to-start intervals from30days/max40 rows
are needed for quartile windows, rounded to5minutes with minimum5-minute width.
Only exact-order canonical initialization audits count; conservative legacy start
markers are not observations. Insufficient history, offline experts and elapsed
historical windows return honest unknown reasons, never a duration/SLA promise.
The customer panel uses existing scoped SDS tokens, manual refresh and fenced
request cancellation. No new queue/job, notice, financial or fulfillment write.

Executed UID1000/no-env/private PostgreSQL: customer-queue, expert-operations and
customer-workspace passed;31 Store hub unit groups passed (the2 queue groups also
ran explicitly), TypeScript7.0.2, architecture and source3635 passed. Native tests
cover exact owner/no-store/legacy response, privacy, unchanged Order/Invoice/Wallet,
paid rank filters, canonical observation provenance, presence/unknowns, wait/review/
hold/start, mixed physical delivery and22-line truncation. Deliberately substituting
legacy markers for canonical start audits failed the provenance assertion; exact
runtime bytes were restored and native checks passed again.

Actual isolated Edge:4 queued1440/390 light/dark views plus offline/waiting390dark
passed scoped axe0/overflow0/API5xx0, real refresh and state-specific rank/ETA checks.
Scoped desktop/light and mobile/dark screenshots inspected. Identical sample times
initially rendered an instant; minimum rounding width fixed and queued browser
rechecked. Synthetic AWAY/HELD fixture errors were corrected to valid OFFLINE and
heldAt, preserving database constraints. An incorrect Doctor scope initially
scanned unrelated repository files; corrected one-file invocation exits0 with2
heuristic warnings (status is checked, async writes AbortController fenced),0errors.
Maintainability subcheck remains incomplete. The initial nonexistent native-preview
typecheck path was corrected to the actual installed TypeScript compiler.
Scoped Semgrep6files/3rules and redacted Gitleaks found0 issues;7 source/runtime
hashes matched. Independent source reviewer found3P2 issues described above, all
fixed; final rereview no blocking issue, no independently executed tests.
[Sanitized receipt](../evidence/store-professional-customer-queue-2026-12-03.json).

No migration/provider/production/new PR/hosted workflow. Browser transport-error
injection and live Figma were not run. Private synthetic fixture restored to queued
and retained for continuation. Rollback removes the opt-in projection/panel without
changing stored money/work facts. Next: audited remaining slices; #5 needs genuine
future-stock allocation, release gates and frozen delay/cancellation/shipping terms,
not an availability label or stock=-1. Source audit is not implementation evidence.

## Fifth slice — personalized previewed replies (#45)

Fourth slice4 is local commit `a122d568` on the continuation branch. Fifth slice
extends Support's existing `ExpertOrderTicket` composer and Store's exact-holder
ticket projection. Ten of38 are locally implemented;28 remain pending.

Support `domain/reply-drafts` defines five closed ordinary templates. Context is
only exact order number and up to5 frozen virtual product/variant names, with
bounded plain-text rendering and existing secret-content rule. No buyer identity,
order answers, delivery/OTP/file secret is included. Store projects the allowlist
inside its existing current-holder transaction. Pick → preview → explicitly Apply
only changes the editable draft/purpose and restores editing focus. Sending stays
the original manual button, latest-message version/holder/Origin/rate/audit and
notification path. No new conversation, financial state, fulfillment or auto-send.
Forms has no Store reply context and retains its previous composer. Built-in
templates can be edited per send; persistent Admin template authoring is not added.

Executed: native store-reply-drafts, expert-order-ticket and store-expert-delivery
passed exact holder, safe context, preview no writes, canonical null-version initial
open replay, stale positive-message CAS, secret refusal and unchanged finance.
29 Store hub units, TypeScript7, architecture, source/import and diff passed.
Real Edge preview/Apply did not POST or create a message; editing remained possible,
focus returned to textarea, and only explicit original manual send posted once.
Four1440/390 light/dark axe0/overflow0/API5xx0 views passed. Post-browser PostgreSQL
confirmed one message, original paid invoice/no Wallet movement/no delivery state
change. Desktop/light and mobile/dark scoped screenshots inspected. Disabling the
holder guard in the private copy failed its native refusal; exact source restored
and native passed.5 source/runtime hashes matched; Semgrep4files/3rules and redacted
Gitleaks clean. Independent source review found no blocking issue, ran no tests.
React Doctor2files exited0,4 inherited composer warnings/no errors, new picker clean;
maintainability incomplete. Forms UI browser smoke and live Figma were not run.
[Sanitized receipt](../evidence/store-professional-reply-drafts-2026-12-03.json).

Initial native assertions incorrectly expected no canonical security suffix and a
409 for intentional null-version open replay; final checks retain that suffix and
verify duplicate-open no-write plus actual positive-version conflict separately.
Initial browser selector matched the separate secure-request form; final selector
uses the real reply composer without dropping no-send/manual-send assertions.
Rollback removes optional picker/context only; existing message history remains.
Next44: extend existing customerExpertWork with own-order approximate queue band,
waiting-buyer/staff distinction and evidence-based start-window/unknown semantics.
Routing capacity/SLA deadlines alone are not processing-time or start estimates.

## Owner merge and fourth slice (#4)

Actual GitHub read later confirmed PR562 MERGED at main
`babd17fca9c9dc49dcbf7ef4c991798ee1648983`; continuation was rebased onto it.
Earlier OPEN/wait statements above are historical. The agent did not merge/deploy.
Nine of38 are locally implemented:1,2,3,4,7,8,10,17,18;29 remain pending.

Store `input-amendments` owns encrypted proposed/original answer history with
UUID/hash replay, one live request per line, max10 per order, seven-day expiry,
claimed decision/version and OrderLine inputVersion. Only existing purchased
nonsecret kinds/keys are editable. New Catalog fields, passwords, OTP, variant,
foreign amount, prices and quantity are not accepted. The exact active paid buyer
requests/cancels; current holder or orders manager accepts/rejects. Acceptance
CASes original ciphertext+inputVersion+inputsErasedAt before replacing effective
inputs. Original encrypted values stay in accepted history. Ordinary Support/
Inbox text carries status only; no second conversation or buyer receipt approval.

Pending requests block initialize, implicit empty-template start, Store transitions,
legacy Catalog processing/completion and line completion. A counted shared Order
updatedAt claim fences a Serializable start whose snapshot predates the proposal
lock. Explicit erasure shares that Order lock; retention cleans history even with
blank effective inputs, and unused rejected/cancelled/expired copies are erased.
Financial cleanup removes private payloads while retaining accepted decision status.
Full eraseAccount was not executed. Monotonic `storeWorkStartedAt` never resets when
delivery becomes PENDING. Three additive migrations20270428120000/29120000/30120000
add the table/inputVersion, start marker and known-state/event/audit backfill.
Both schemas/manifest agree; applied to isolated PostgreSQL (272total), including
an exact historical PROCESSING audit/currentPENDING fixture. Unknown/truncated
legacy audit evidence conservatively closes the pre-start window.

Executed: new native input-amendments plus existing delivery-revisions, line-delivery,
expert-delivery, expert-operations and order-services all passed. New scenarios cover
owner/Origin/nonsecret scope, current holder, one-winner decisions, UUID mismatch/
replay, actual request-vs-start and legacy-processing races, request/accept versus
explicit erasure, blank-effective history retention and unchanged invoice/Wallet.
29 Store/line units, TypeScript7, architecture, source/import, schema parity, release
manifest and diff checks passed. Bypassing the pending guard failed the native
initialization assertion; exact runtime source restored and the new suite passed.
17 source/runtime hashes matched; Semgrep16files/3rules and redacted Gitleaks clean.

Real Edge buyer request/cancel/error-retry, staff acceptance and buyer accepted-input
prefill passed12 light/dark1440/390 axe0/overflow0/API5xx0 views. Post-browser native
verification confirmed one input-version increment, original encrypted history,
unchanged password, original paid invoice/no Wallet movement. Desktop/light and
mobile/dark screenshots inspected. Initial execution caught invalid Inbox fragment
href and SELECT-lock-only Serializable start race; fixed before final acceptance.
Independent source reviews found/fixed erasure/history and implicit-start gaps;
Catalog guard-order finding was withdrawn on fresh source inspection. Marker/audit
SQL rereview found no issue. Reviewer ran no tests. React Doctor2files exited0,
6warnings/no errors; AbortController/status validation reviewed, complexity and
maintainability advisories remain. [Sanitized receipt](../evidence/store-professional-input-amendments-2026-12-03.json).

Rollback disables amendment UI/commands while preserving accepted effective inputs,
encrypted originals, cleanup and start markers. Do not silently restore old inputs
or bypass pending decisions. Continue29 remaining; next45 extends the existing safe
Support composer with personalized template preview/apply and explicit manual send.

## Third slice — versioned delivery corrections (#3)

Second slice is committed locally as `bdcc7e66`. This slice extends the same
line-delivery/private-file/Support/Inbox/Identity owners. Eight of38 are now
implemented with bounded local evidence:1,2,3,7,8,10,17,18;30 remain pending.

`OrderLineDeliveryRevision` appends encrypted result versions, bounded reason
codes, immutable attachment-ID snapshots, actor/time and request identity/hash.
Original ciphertext, completion key/hash, delivery time and expiry remain intact;
the parent version is claimed and checked before append. No order/payment state,
price or purchased validity is changed. New corrections retain current-holder/
manager, actual paid invoice/order, automatic-code/file, refund, expiry, expert
stage and supplemental-charge guards. Same-request replay resolves before fresh
stage/charge/version decisions, including after later drafts or versions exist.

Private correction uploads are tied to the next version and remain unpublished.
File downloads check membership in the selected published receipt, including
explicit history. Original/published files cannot be removed; draft files can.
Original completion hashes and legacy conversation metadata exclude correction
files. Original or historical secrets never reappear as a file-only revision's
fallback. Refund and financial-erasure owners also clear child ciphertext/hashes.
Additive migration `20270427120000_store_delivery_revisions` is registered in both
schemas/manifest and applied to the existing isolated DB (269 migrations total).

Admin can start an amendment, explicitly load current details through an exact
staff/holder guarded read, retain/replace files and publish without buyer receipt
approval. Upload busy-count protection fences save/cancel across overlapping
uploads. Customer sees current version first, can explicitly choose history,
reveal/copy its fields or download that version's files, and refresh delivery.
Both surfaces retain scoped MoboCom/SDS tokens, RTL and existing addresses.

History summaries select metadata only; detail reads batch-fetch the requested/
current ciphertext per line rather than all49 prior payloads. Missing payloads
fail closed without original-secret/file fallback. Independent source rereview
found no issue; native and buyer-browser checks passed after this change.

Real Next logs also exposed an initialization cycle (`VIRTUAL_ORDER` through the
eager staff-delivery → line-command → conversation-scope imports), which the
CommonJS native loader did not reproduce. Staff delivery now invokes the existing
line barrel lazily only inside its legacy-single reader. Final fresh-server buyer
acceptance first calls services before opening the page and asserts200; Admin and
buyer acceptance now reject unexpected API5xx. Both final runs passed. Earlier
UI-only runs did not catch the services500 and are superseded for API health.

Executed evidence:

- Native `store-delivery-revisions` passed immutable originals, file publication/
  history/exact owner, payload mismatch, old completion and correction replay,
  holder/Origin refusal, one-winner correction CAS, pending-charge gate, unchanged
  finance, expiry, real `refundReturn`, financial cleanup and sampled correction
  races against refund/financial cleanup. Final secrets were inaccessible and the
  refund credited once. These are sample interleavings, not exhaustive schedules;
  cleanup tests call the canonical financial helper, not full `eraseAccount`.
- Existing `store-line-delivery`, `store-expert-delivery`, `store-order-services`
  native suites passed.27 Store/line unit checks, TypeScript7, architecture,
  source syntax/import, schema parity, release manifest and diff checks passed.
- Real Edge Admin uploaded a private file, published a correction, lost its
  committed PATCH response, retried exact UUID/body and got the same version.
  PostgreSQL verified one appended version, original paid invoice and no Wallet
  movement. Buyer downloaded the current file, selected the original masked/
  revealed secret, then returned to current without mixing results. Eight distinct
  1440/390 light/dark views had axe0/overflow0/page-errors0. A further Admin preview
  loaded current details and waited for private-file metadata before capture.
  Scoped desktop/light and mobile/dark screenshots were visually inspected.
- Deliberately exposing future draft files through the original receipt failed
  the native download refusal assertion. Exact runtime bytes were restored and
  the native suite, including sampled races, passed again.21 changed source hashes
  matched runtime; Semgrep19 files/3 scoped rules and redacted Gitleaks found none.
- Independent source review found no blocking issue in publish/replay/file/history/
  expiry/erasure. Its earlier identified original-hash and legacy-reader consumers
  were fixed. Reviewer ran no tests. React Doctor4 files exited0 with12 warnings,
  no errors; bounded sequential uploads and AbortController fencing were reviewed.
  Existing export/index-key/initial-secret-toggle/complexity advisories remain;
  maintainability evidence and a live Figma connection are incomplete.

[Sanitized third-slice receipt](../evidence/store-professional-revisions-2026-12-03.json).
Rollback disables amendment UI/commands but retains the additive rows and cleanup/
publication guards for existing history. Do not revert to a file reader that exposes
unpublished drafts or lose historical-secret cleanup. Next: #4 pre-start amendment
requests through existing Store work/Support, preserving paid snapshots and secrets.

Bounded source audit of #6 confirmed it remains a gap: existing seller reviews
require a marketplace seller and whole-order delivery, disappear with marketplace
off and rate shipping/packaging rather than first-party service execution. Product
reviews are per product/user, not per fulfilled order/line. Reuse Reviews/Store
ownership while adding actual paid/fulfilled-line eligibility; do not relabel an
optional marketplace score as fulfillment quality. This audit ran no new #6 tests.

## Second slice — destinations, guided search and checkout recovery

First slice is committed locally as `a3a6918b`. The second slice is local work
on the same branch/base; no PR or production action. Seven selected features
now have bounded implementation/evidence:1,2,7,8,10,17,18. Other31 remain pending.

- #7: Store-owned `StoreServiceDestination` stores only label/email/account/region,
  linked to canonical User. The private API has current-identity, module/section/
  maintenance, Origin, strict-rate and bounded-body guards. DTOs omit owner and
  timestamps. All writes serialize on the same User row lock as erasure, recheck
  active standing and use owner/version claims. Concurrent creates cannot exceed25.
  Both schemas and additive migration `20270426120000_store_service_destinations`
  are registered; migration applied to the existing isolated synthetic database.
  Canonical personal erasure deletes these rows. Admin explicitly maps compatible
  nonsecret OrderFields; no label inference or secret mapping. Account management
  and BuyBox preview/explicit Apply use current MoboCom tokens. Existing variant
  applicability remains `fieldsFor`; options are variant names. Profile changes
  never rewrite cart/order inputs. No automatic saving of purchase credentials.
- #8: Deterministic Persian phrases suggest visible, optional real Catalog filters
  for kind/availability/instant delivery/discount/price/actual public brands/facets.
  Unknown or ambiguous text stays in search; declined suggestions restore words.
  Currency conversion uses the current listing's single known currency, refusing
  mixed/unknown currency assumptions. Existing URLs, editable chips and unrelated
  filters are retained. The disclosure/input is disabled until hydration is ready.
- #1 corrections from independent review: preview resolves owned/unclaimed guest
  carts without claim/merge/reminder writes. Unknown checkout outcomes preserve the
  original confirmed payload, quotation identity, review fingerprint and actual
  idempotency key even with browser storage denied. Recovery bypasses fresh review
  and changed-form validation. Later guard4xx cannot discard an unknown attempt.
  A valid replay with only an order ID navigates to that existing order. No second
  financial owner or buyer delivery acknowledgment is introduced.

Executed after these changes:3 native PostgreSQL suites (checkout-review,
search-intent, service-destinations),24 cart-client/replay tests,23 Store hub tests,
TypeScript7, architecture, source syntax/import, schema parity, release manifest
and diff checks passed. Destination native scenarios cover owner/Origin/secret-key
refusals, CAS and quota races, canonical cleanup under the same User lock/status
transition and a concurrent late write. This is not a full `eraseAccount` command
test. Deliberately removing the destination version claim caused the expected race
assertion failure; exact runtime bytes were restored and native checks passed.
Search's removed price-recognition branch was also detected/restored.

Actual Edge: #8's4 themed1440/390 views passed axe/overflow/page-error checks and
real filter/opt-out/URL/chip behavior. #7's12 views passed the same scoped checks:
actual Admin mapping save/reload and incompatible secret exclusion, buyer create/
reload/edit, explicit Apply preserving a typed secret, real cart addition and
unchanged cart inputs after a later profile edit. Desktop/light and mobile/dark
screenshots were inspected for hierarchy, spacing and theme contrast. Native
DELETE owner/version passed; deletion and transport-error UI were not exercised.

Actual Cart and direct-physical checkout committed through `route.fetch`, then lost
the response through `route.abort`, with browser storage denied. Retry retained
the exact key/body, made no new review, returned the same order/invoice, and native
verification found one order/invoice/Wallet debit each. A separate run supplied
only the real replay's order ID to the browser: both paths navigated to that order,
again with one financial set. That envelope test does not delay invoice creation
inside PostgreSQL. Quotation recovery browser coverage remains unrun.

Independent `store_review_compat` source review found the original two P2 issues
and key/partial-replay/guard-retry followups; final bounded rereview found no
remaining blocking issue in those fixes. Its separate #7 privacy/auth/erasure/
concurrency review found no blocking issue. The reviewer ran no tests. React Doctor
six affected files exited0 with18 warnings, no errors; bounded private fetches and
picker unmount fencing were reviewed, inherited complexity/index-key/formatter
advisories remain. Maintainability evidence and live Figma connection are incomplete.
Scoped Semgrep/Gitleaks found no issues;25 changed source/runtime hashes matched.
[Sanitized second-slice receipt](../evidence/store-professional-phase2-2026-12-03.json).

The former next action, #3, is implemented in the third-slice section above.
Continue its next accepted slice. Rollback disables the new profile UI/API and search
helper; keep the additive table and personal-erasure cleanup for already-saved
data. Never rewrite paid inputs or remove financial history.

## First slice, locally validated implementation

- #1: Checkout exposes `previewStoreCheckout`, sharing the actual placement policy
  and stopping before writes/reservations/payment. The new bounded, exact-owner,
  Origin/strict-limit/maintenance guarded Store review endpoint returns V1 safe
  terms, masked inputs and actual amounts. Native dialog reviews products,
  destinations, terms, collect freight, Wallet and payment. Placement compares
  an opaque fingerprint of current inputs/terms/amounts/shipping/gateway/Wallet;
  stale reviews return409 before writes. Existing idempotent order replay wins
  before new quote validation. Cart, direct physical and quotations forward it.
- #2: Derived own paid orders awaiting an actual unanswered expert question,
  active holder-bound secure input, supplemental charge decision or unpaid child
  invoice. Existing order tabs and details show the next action. No new queue,
  financial state or receipt acknowledgment. Informational completion/case
  messages no longer manufacture a response requirement. Local reply/decision
  refreshes the existing order surface.
- #10: exact-owner paid fulfilled service report is an escaped UTF-8 RTL HTML
  attachment, with restrictive sandbox CSP and no external content or script.
  Only allowlisted product/variant/quantity/completion timestamps are queried;
  credentials, private attachment locations and free-text notes are excluded.
  Refunded/erased/ineligible lines are excluded through current owners.
- #17/#18: optional typed account-use terms and scoped activation steps extend
  existing purchaseInfo validation/editor/public promise/frozen purchased guide.
  Unknown permissions are not guessed. Paid plan names select relevant guides;
  when no authoritative region snapshot exists, labeled regional guides remain
  explicit choices. This declares external-service conditions, not control of
  external account permissions. No new migration is needed for these JSON terms.

## Executed evidence so far

Isolated Linux `/task`, UID1000, no `.env`, private PostgreSQL database
`mobocom_pay_test_professional_20261203`/non-superuser role. All267 migrations
applied from empty. Owner app3000 and its bind were not changed/restarted.

- `store-checkout-review.connected.cjs` passed: read-only quote, masked inputs,
  changed price/terms/destination rejection, real Wallet/invoice/paid placement,
  original replay, Origin/module/foreign/guest refusals.
- `run-pg-checks.cjs store-customer-workspace store-shipping-checkout
  store-quotations cart-checkout-snapshot store-expert-delivery store-order-services`
  passed all6 suites. Workspace covers actual questions/secure answers/charge
  decisions and safe reports. Existing shipping/quotation financial snapshots
  passed with the new optional terms intact.
-67 scoped units passed: purchase-info, line-delivery, Store/StoreV2 and cart
  checkout client/replay. The navigation fixture was updated to confirm through
  the new review component; its existing bank-before-invoice assertions remain.
- Official TypeScript7, architecture, source/import, schema parity, money-UI,
  security and audit gates passed at this point. Later edits need scoped recheck.
- React Doctor8 files exited0 with24 advisories and an incomplete maintainability
  subcheck. Async quote writes are AbortController-fenced; inherited warnings and
  index-key/complexity candidates remain review items, not suppressed findings.
- Actual Edge acceptance passed in separate `--scope=actions|review|product|report|admin`
  runs:20 scoped axe0/overflow0 views across1440/390 and light/dark, no page errors.
  Real final checkout, quote failure/retry, reduced motion, keyboard Enter/Escape,
  focus restoration, secure-input anchors, report download/foreign/guest refusal,
  Admin save/reload and frozen prior terms passed. Cold editor run was not credited;
  the final run asserts the sent changed value and reloaded value. The shared
  whole-flow attempt hit the Next development compiler memory threshold; separate
  bounded runs used the same private app/database and6GiB heap. Actual screenshot
  critique fixed dialog centering/focus and dark status contrast. Full pre-change
  protected screenshots and a live Figma connection were unavailable; no visual
  equivalence claim is made for unrelated inherited page layouts.
- A deliberate isolated-copy removal of the stale-review guard failed its native
  assertion. Exact original runtime bytes were restored and the native suite passed
  again. Later checks also cover the authoritative current street address and
  foreign-address refusal, not merely a stale browser address label.
- Scoped Semgrep3 rules scanned35 files with0 findings/errors; redacted Gitleaks
  returned0. All37 first-slice runtime source files matched canonical hashes.
  [Sanitized receipt](../evidence/store-professional-2026-12-03.json).

At the first-slice recording, the delegated reviewer could not run because its
model quota was exhausted. The second-slice section above supersedes this gap
with the actual bounded independent source review and subsequent fixes/evidence.

## Continuation and remaining scope

First slice is committed; #7/#8 and checkout recovery are described above.
Other31 selected IDs remain pending. Inventory found canonical existing owners:

- Support thread/secure requests/Store expert work own collaboration; no second
  conversation. Revision history, spec changes, secure docs, readiness, customer
  pause/escalation, receipts/consultation, dependencies and retention extend them.
- Catalog/Store pricing/public Search facets own preorders, discovery, capacity,
  provider outage and scheduled price publication. Deposits/alternatives/extra
  costs compose Billing/Wallet; a partial Wallet payment is not a deposit plan.
- Shipping's existing independent packages are still one parent order each;
  consolidation/ready-first/failed attempts require explicit attribution/history.
- Scheduled virtual gifts need recipient entitlement, not the physical gift
  metadata. File checks/recall need traceable batch identity; never infer older
  buyer identity from a product's current downloadable asset.

Private resources currently retained for continuation: container
`mobocom-professional-test` (`84f51e112b51…`), loopback3128, above private DB/role,
ignored `var/professional` synthetic sessions/results. Bind `/src` is read-only;
shared Linux dependency volume `/deps` is read-only and copied into `/task`.
Only task-owned resources may be removed; preserve owner `mobocom-app` and
`mobocom-postgres`. Rollback this slice's app/UI without rewriting paid snapshots;
optional JSON account/guide fields remain readable by the current normalized owner.
