# Store professional purchase and fulfillment

Owner authorization:2026-12-03, implement the complete selected backlog with polished
MoboCom presentation. Authoritative checkout `.mobocom/store-professional`, branch
`feat/store-professional-continuation-2026-12-03`, continuing published
[PR562](https://github.com/WebNetData/MoboComCMS/pull/562) from
`feat/store-professional-2026-12-03`, base owner-merged main/PR561 `66cc2f5f`.
This specification tracks execution; a planned row is not an implemented feature.

## Accepted scope

Keep the original proposal IDs. Exactly38 features were selected:

| ID | Outcome | Canonical owners | Initial state |
| --- | --- | --- | --- |
|1|Final review before payment|Checkout, Store, Billing|Implemented; native PG and actual browser passed|
|2|Orders awaiting buyer action|Store, Support, Account|Implemented; native PG and actual browser passed|
|3|Versioned delivery corrections retaining history|Store line delivery, Media|Implemented; native history/publication/CAS/refund/erasure and8 actual browser views passed|
|4|Request amended specifications before work begins|Store work, Support|Implemented; native owner/claims/start/erasure/backfill and12 browser views passed|
|5|Clear preorder terms|Catalog, Checkout, Store|Verified locally with a paid preorder, locked review and retained terms|
|6|Fulfillment quality evaluation|Store, Reviews|Verified locally on PostgreSQL and in the buyer and manager browser flows|
|7|Saved nonsecret service destinations|Store, Identity|Implemented; native owner/CAS/quota/erasure and12 actual browser views passed|
|8|Search phrases converted to visible editable filters|Search, Catalog|Implemented; units/native Catalog and4 actual browser views passed|
|9|Service acceptance capacity before purchase|Store expert operations, Catalog|Verified locally on Docker Desktop main, with staff configuration and both capacity states in the browser|
|10|Downloadable service completion report|Store line delivery|Implemented; native PG and actual download/access passed|
|11|Multiple account destinations with independent inputs/results|Store lines, Checkout|Implemented and verified locally; coordinated cutover required|
|12|Destination outage sales pause|Catalog, Store|Locally verified on fresh PostgreSQL and five actual browser views, including pause, variant choice, retained cart and resumption|
|13|Buyer-selected fulfillment alternatives and financial differences|Store, Billing|Verified locally with consent, exact difference, original history and delivery fence ([spec](ORDER_ALTERNATIVES.md))|
|14|Protected requested documents and correction states|Store secure requests, Support|Implemented locally with encrypted PDF/image submissions and versioned correction history ([spec](REQUESTED_DOCUMENTS.md))|
|15|Consolidate physical shipments across own orders|Store, Shipping|Verified locally with buyer consent, one carrier waybill and tracking on both orders ([spec](SHIPMENT_CONSOLIDATION.md))|
|17|Account ownership and use restrictions|Catalog purchase terms|Implemented; actual Admin save/public and frozen terms passed|
|18|Product/region/plan activation guide|Catalog purchase terms, Store|Implemented; units and actual scoped guides passed|
|19|Scheduled digital gifts with secure recipient access|Store gifts, Identity, Notifications|Verified on local PostgreSQL and in buyer and recipient browser flows ([spec](DIGITAL_GIFTS.md))|
|20|Checkout funnel reporting by product/device/stage|Analytics, Store reports|Verified locally on PostgreSQL and in the purchase and report browser flows|
|21|Admin purchase/shipping simulator without a real sale|Checkout policy, Shipping|Verified locally with shared buyer carrier quotes and two browser layouts|
|29|Deposit and remaining balance before delivery|Billing, Wallet, Store|Verified locally with wallet deposit, exact balance settlement, and delivery after settlement ([spec](DEPOSIT_PLAN.md))|
|31|Short-lived buyer readiness for live secure input|Store secure requests, Inbox|Verified locally on PostgreSQL and in the buyer and assigned expert browser flows|
|33|Combined vs ready-first physical delivery choice|Shipping, Checkout|Verified locally with reviewed parcel prices, exact packing and buyer tracking ([spec](PHYSICAL_DISPATCH_CHOICE.md))|
|35|Failed-delivery attempts and rescheduling|Shipping, Billing|Implemented and verified on main port 3000 ([spec](REDELIVERY.md))|
|36|Express service with real bounded capacity and terms|Store expertise, Catalog, Billing|Verified locally with wallet purchase, reserved expert capacity, start deadline and late-start credit ([spec](EXPRESS_SERVICE.md))|
|37|Periodic availability/integrity checks of sold files|Store files, Media, Operations|Verified locally through the queue, private blob checks and staff browser views|
|38|Traceable batch recall and per-order remediation|Store code/file inventory, Notifications|Verified on local PostgreSQL and in Admin and buyer views. [Code recall](STOCK_RECALL.md), [file recall](FILE_RECALL.md).|
|39|Customer pause request with expert decision|Store expert work, Support|Locally validated: exact-holder proposal/hold/resume, native275-migration DB and actual buyer/staff/mixed browser passed|
|40|Escalation/manager review/expert change request|Store, Support|Locally validated: private manager review/canonical guarded reassignment and existing manager queue;277 migrations/5 native suites and25 actual browser views passed|
|41|Sent/failed/actually-viewed message state|Support, Inbox|Locally validated: canonical SMS-copy metadata and opposite-party viewport receipts; follow-up independent source review found no blocker|
|43|Scoped internal specialist consultation|Store, Support, Identity|Locally validated: exact recipient/assignment/expiry grants,278 migrations/5 native suites and19 actual browser views passed|
|44|Approximate queue position/start window|Store expert operations|Locally validated: exact-buyer read-only queue bands, observed-start windows and honest unknown states|
|45|Personalized previewed canned replies|Store, Support|Implemented; native safe context/manual-send guards and4 actual browser views passed|
|46|Coalesced ordinary notices, immediate urgent notices|Inbox, SMS, Store|Locally validated: canonical shared SMS jobs/reservations,279 migrations/7 suites plus expert-ticket and10 actual browser views passed|
|47|Link duplicate followups to a primary own-order thread|Store, Support|Locally validated: dual owner/held authority, original history/image preservation and shared write freeze;276 migrations and12 actual browser views passed|
|48|Actual prerequisite gates between lines/steps|Store lines, expert stages|Verified locally with manager configuration, gated release and intact aggregate completion ([spec](LINE_PREREQUISITES.md))|
|52|Retention cleanup of sensitive customer inputs/docs|Store secure inputs, Operations|Mixed-order input retention and encrypted document cleanup verified on connected PostgreSQL|
|53|Scheduled future price/plan publication|Catalog, Operations|Locally validated fixed-price product/variant publication; native/real dispatcher/browser and independent source review passed|

## Invariants and acceptance

One canonical UserId, Support conversation, notification outbox, private Media
owner, Billing invoice/payment and Wallet ledger. Current holder or section manager
controls held work. Never require buyer receipt acknowledgment to fulfill an order.
Restrict all reads and writes server-side; UI visibility is not authorization.
Customer-provided OTP and passwords never enter saved profiles, ordinary messages,
analytics, reports or logs. Detailed purchased credentials remain protected with
current paid/refund/expiry/erasure checks.

Paid financial snapshots and original delivery versions survive catalog edits,
corrections, recalls and shipment grouping. Money changes use conditional state
claims and canonical Billing/Wallet transactions. All migrations are additive,
listed in the release manifest and checked against both schemas. No live provider,
production migration, merge, deployment or hosted workflow is authorized here.

Presentation extends current MoboCom/SDS semantic tokens, Persian font, RTL and
fluid account/Admin shells. Clear next action and actual facts take priority;
purposeful disclosure/confirmation motion respects reduced motion. Verify desktop
light/dark, mobile and meaningful failure/loading/permission states in a real browser.

Each slice records source evidence, executed native PostgreSQL scenarios as a
nonroot user without `.env`, scoped unit/type/architecture checks, React Doctor,
browser/a11y results and remaining gaps. Deliberate authorization/state-claim breaks
must be caught by the relevant connected assertions. Retain additive history on
rollback; disable newly configured capabilities before reverting their UI/commands.

## Execution order

1. Purchase clarity and customer workspace:1,2,7,10,17,18,44,45.
2. Safe order collaboration and revision:3,4,6,14,31,39,40,41,43,46,47,48,52.
3. Catalog acceptance and discovery:5,8,9,11,12,20,36,53.
4. Financial and delivery choices:13,15,19,21,29,33,35.
5. File integrity and traceable remediation:37,38; integrated regression/review.

Dependencies can change the order; owner scope remains all38. Reuse an existing
working capability where the focused inventory proves it meets the acceptance.

## Saved service destinations (#7) — implemented slice

Store owns `StoreServiceDestination`, referencing canonical UserId, with only
label/email/account identifier/region and a claimed version. No passwords, OTP,
arbitrary extra JSON, secret field mapping or automatically saved order input.
Customer-only `/api/me/store-destinations` uses current active identity, Store
module/section/maintenance gates, explicit Origin on writes, bounded JSON and
strict limits. GET returns up to the hard25 per-user cap. POST creates; PATCH and
DELETE claim `{id,userId,version}`. Serialize the create quota with the same User
row lock used by account erasure. Erasure deletes these personal rows; paid order
facts and encrypted cart/order answers remain on their existing independent owners.

Existing OrderField JSON gains optional `profileField: email|account|region` only
for compatible nonsecret kinds. Admin explicitly configures it; never infer from
arbitrary labels. BuyBox offers preview and explicit application to those mapped
fields; secret inputs stay blank/unchanged. Existing `fieldsFor` decides variant
applicability; OrderField.options are variant scopes, not destination choices. Customer may edit the draft before adding to cart. Saving or
changing a profile never changes an existing cart/order snapshot. Existing
AccountShell receives a Store-gated destination page, with loading/error/empty,
save/edit/delete/CAS feedback and both themes/RTL/mobile.

Acceptance: native `store-service-destinations.connected.cjs` verifies exact owner,
Origin/current identity/module closure, version races,25-row concurrent quota,
secret/unknown field refusal, mapping and erasure. Actual browser creates/edits a
destination, applies it to declared nonsecret purchase fields, checks a secret
field remains untouched, and confirms changing a saved profile leaves existing
cart input unchanged. Migration is additive and registered; rollback preserves
paid facts and only disables the profile UI/commands.

## Versioned delivery corrections (#3) — implemented contract

Extend the existing line-delivery address. Preserve the first encrypted receipt,
completion identity, delivery time and paid facts. Append immutable encrypted
revisions with a bounded nonsecret reason code, actor/time, idempotent request
identity, immutable attachment-ID snapshot and claimed next version. Current
holder/manager, actual paid invoice/order, refund, automatic-code/file owners and
existing expiry/erasure rules still gate every write/read. A correction does not
extend the purchased validity period or require buyer acknowledgment.

Existing private file uploads gain an optional next delivery version. Original
files stay immutable; current-holder draft correction files remain unpublished
until a revision snapshots them. Published files cannot be deleted. Customer
downloads must belong to the requested published version; current line access
alone is insufficient. Latest result is primary; historical versions are explicit,
labelled and accessed through the same buyer/paid/refund/expiry guards. Legacy
unversioned results and automatic code allocation are not rewritten or guessed.

Refund/account erasure also clear historical ciphertext through existing owners.
Notify through current Support/Inbox owners using versioned dedupe, with no secret
in ordinary text. No new order/payment state or amount. Verify original bytes and
history, stale/concurrent CAS, idempotency/payload mismatch, current-holder refusal,
unpublished attachment denial, exact buyer/history/refund/expiry/erasure access,
and actual Admin correction/buyer version selection in both themes and sizes.

## Pre-start input amendments (#4)

Customer proposes edits only to existing nonsecret answer keys/labels/kinds frozen
with the purchased line. Password/OTP stays on the existing secure-request route;
quantity, variant, foreign amount, price, recipient ownership and invoice are not
editable here. Do not validate against a later Catalog form or guess new fields.
First-party manual service lines with active paid buyer/invoice and original inputs
are eligible only while aggregate delivery is PENDING and expert work has not been
initialized. Assignment alone is not start. No line receipt/refund/cancelled line.
Monotonic Order.storeWorkStartedAt prevents later PENDING resets from reopening
the window; migration preserves known start events and legacy Catalog audit starts.

Store appends an encrypted proposal with original/proposed inputs, a bounded reason
code, UUID/hash, base input version, seven-day decision window and claimed status.
At most ten proposals per order and one live proposal per line. Current holder or
orders manager accepts/rejects; exact buyer cancels. Acceptance rechecks the start
boundary and claims the line input version before replacing effective inputs;
original paid answers remain encrypted in history. Existing authorized input readers
then see the accepted values without a second resolver. All writes serialize with
Order locking; pending proposals block initialize/processing/completion until decided,
cancelled or expired. No financial or delivery state change is implied by acceptance.

Ordinary Support/Inbox receives only safe status notices, no answers or free-text
reason. No buyer delivery acknowledgment. Closed/refused/expired proposals discard
unused proposed input; accepted original history follows existing finished-input
retention/explicit erasure and financial-account cleanup. Native tests cover owner,
Origin, private input allowlist, current-holder, one-winner accept/CAS, replay, start
races, no financial changes and cleanup. Actual buyer request/cancel and staff
acceptance/error states use existing scoped RTL/themed components and a11y checks.

## Personalized previewed reply drafts (#45)

Support owns a closed typed collection of ordinary reply templates. Existing
Store expert-ticket projection supplies only exact-order number and purchased
product/variant names for the current authorized holder. No buyer identity/contact,
order input, delivery secret, secure request or private file location is context.
Template rendering is bounded plain text and runs the existing secret-content rule.

The current Support composer offers choose → preview → explicitly replace editable
draft. Applying/previewing never sends or writes. The specialist reviews/edits and
uses the original manual send action, latest-message CAS, holder/Origin/limits/audit
and existing notification owner. No payment, fulfillment or auto-message action.
Forms and ordinary Support consumers without Store reply context retain their
current composition. Verify actual safe context, current-holder refusal, preview
no-write, manual send, secret refusal and stale-message conflict; browser themes/
mobile/a11y and source review. No schema or provider call is required.

## Approximate service queue and start window (#44)

Extend the existing buyer operations route with opt-in `?view=queue` returning a
typed V1 summary; the existing work response without that option stays unchanged.
Exact active paid buyer/invoice only. Use existing first-party manual line/work,
Support wait, secure-input and supplemental-charge facts, including mixed carts.
Show waiting-customer, waiting-staff-review, hold, started and queued separately.
Queued rank is an approximate five-position band among earlier paid not-started
orders for that purchased service, excluding waits/held/cancelled/refunded work.
Assignment/capacity does not promise FIFO; no other buyer/staff identity is returned.

Start-window estimation uses only recent observed payment-to-start intervals for
the same service, at least8 samples (max40 in30days), quartile bounds rounded to
five minutes. Backfilled createdAt starts and implausible intervals are excluded.
It is a historical estimate, not a duration/capacity/SLA guarantee. No current
eligible online specialist, insufficient history, a passed historical window or
nonqueued state means explicit unknown/unavailable reason. No invented ETA.
Return asOf and basis/sample bucket, no individual history. Read-only projection,
no new queue/job, money/fulfillment mutation or notice. Browser refresh/loading/
error, RTL/theme/mobile and native owner/filter/privacy/history/unknown checks.

## Message registration, SMS copy and actual view (#41)

Support TicketMessage stores nullable first recipientViewedAt, no fabricated
backfill. Registration means persisted message, SMS status means only the existing
notification job/provider result (accepted is not handset delivery), and viewed
means the opposite party's focused visible conversation rendered that exact public
message in the viewport for750ms. No write on GET, background polling, notification
readAt or hidden/offscreen rendering. No claim that a person understood the text.

Origin/strict-limit/bounded POST accepts only exact public opposite-party message
IDs in the canonical store:order thread, active paid buyer or current authorized
holder. No client timestamp; first server timestamp is immutable/idempotent. Shared
Order locking serializes holder changes; receipts do not modify workflow/version,
money or delivery. Viewing is never required to finish. Forms/ordinary Support
remain unchanged. Existing buyer order and ticket entry points and staff thread
observe visibility; own sent messages show registration/view status and staff SMS
copy projection. Missing/deleted delivery evidence remains unknown. No phone,
provider error text, job payload, credentials or other identity is returned.

Prove owner/holder/Origin/internal/own-message/foreign-ID refusal, replay timestamp,
unchanged ticket workflow/financial facts, read-only GET, actual visible/hidden/
offscreen browser behavior and provider-accepted/failed/unknown fixture projection.

## Scheduled Store price and variant-plan publication (#53)

Catalog owns one pending schedule per product/variant target, exact minor-unit
regular/list/member prices and optional activation of an existing inactive variant
draft. Store plans are ProductVariant offers; canonical VPN Plan is outside scope.
Up to200 pending targets per product, all pending plans before bounded expandable
history. Canonical Persian money displays include regular/list/member values.
Only fixed-price first-party products: FX/open-amount cost rules remain explicit
unsupported states. No fictional fixed FX quote. Currency/target are immutable.
Snapshot current pricing/publication basis in a fingerprint; create needs the
fresh inspected basis. UUID+hash replay, bounded future180days, strict Origin/Admin
cms.products guards and atomic durable Operations job. Pending schedules can be
cancelled by authorized Catalog staff; history remains.

Worker locks canonical Product pricing, revalidates the creating human using
canonical current identity/session/AuthZ/2FA, checks exact target/basis, claims
schedule and price changes and captures canonical public price history/price-drop
intent. Unexpected intervening price/publication/variant changes cause explicit
CONFLICT, never overwrite. Inventory-only changes are independent. Module-off
defers through the same queue; no silent lost future publication. Application is
idempotent, with audit/history and canonical content invalidation. Existing paid
OrderLine/Invoice/Wallet and old purchased plan terms are never rewritten.

Admin product editor shows persisted future price, Tehran time, pending/applied/
cancelled/conflict history and explicit create/cancel controls, separate from the
unsaved product form. Verify real native last-slot/concurrent apply/cancel/replay,
actor revoke, catalog conflict, queue/module-off, minor-unit mirrors/history and
old paid snapshots, plus actual browser create/reload/cancel/conflict/themes/a11y.

## Customer pause proposal and current-holder decision (#39)

Pause means temporarily stopping initialized ACTIVE expert service work; pre-start
input amendment and completed/ready-to-deliver services keep their existing paths.
First-party manual service including mixed physical sibling carts, exact active
paid buyer/owned paid invoice and current initialized work version. Customer selects
a bounded nonsecret reason and a proposed follow-up date,5minutes–7days ahead.
Proposal expires at the earlier of that date/24hours, one live proposal and at most
ten/order. UUID+hash replay precedes fresh quota/work checks. Pending proposal does
not stop work automatically or require a buyer response/delivery acknowledgment.

Store-owned proposal rows extend existing expert work; no second queue, form or
conversation. Exact buyer cancels a pending proposal; current authorized holder
accepts/rejects with request/work version claims and an allowed decision reason.
Accept composes canonical holdExpertWork in the same Order-serialized transaction;
HELD blocks stage advance/completion and existing resume/follow-up remains expert
controlled. Resuming never needs a new customer approval. Ready/completed work
cannot newly pause; a holder can close an obsolete pending proposal with an honest
reason. No invoice, amount, paid inputs, delivery receipt, assignment or physical
shipping mutation. No secret/free-text reason in ordinary notices/history.

Read DTO distinguishes proposal history from current HELD work (accepted work
version), expiry and current work state. Same private buyer/holder/manager guards,
Origin/strict-limit/bounded body and canonical Inbox/Support safe notices. Generic
notice records facts, not an instruction to expose credentials or a receipt gate.
Verify native owner/holder/Origin/stale/replay/request-versus-hold/resume/completion/
erasure/handoff races, unchanged financial facts and actual buyer request/cancel,
expert accept/reject, current-state refresh, unknown-write retry and scoped browser.

## Duplicate follow-up links to primary order conversation (#47)

Existing `Ticket.expertRequestKey=store:orderId` already owns the single primary
Store thread, while ordinary Support tickets may separately reference an order.
No merge/link capability exists. Extend Support Ticket with nullable same-ticket
primary FK, linked time and request UUID/hash; old rows remain null. Never copy or
move bodies, internal notes, files, receipts or credentials. Never combine orders
or owners. Primary is always the existing canonical Store conversation, not an
arbitrary supplied ticket ID. At most20 linked duplicates/order.

Explicit staff link command requires BOTH current Store holder or order manager
authority AND `tickets.handle`, the source department and its existing held-work
guard (`heldByAnother`/`managesTickets`). Store management alone does not close
another Support worker's ticket. Only exact same-buyer/order, owned paid invoice,
active unerased buyer, first-party frozen manual service and noncancelled order;
source is ordinary Support, not form/expert, warranty, subscription, Cloud/Pay,
payment appeal or alternate service context. Candidate projection contains only
ID/date/status and only sources the actor can change, never subject/body/files.

Order lock, source updatedAt/link-null claim and strict transactional audit precede
commit; exact UUID/body replay is harmless, changed body/source/target conflicts.
Create primary through existing ensureOrderConversation only on explicit write.
Source becomes CLOSED with preserved messages, attachments, ownership and staff
response history. Canonical Support reply and Admin status/assignment claims reject
linked sources even when a caller retained an older pre-link workflow snapshot.
Current messages remain readable through their original access guards; no new
permission to private notes or attachment downloads. Customer sees retained history
and a link to their primary order conversation, with composer disabled. Generic
notice points to the existing order; linking is not a reply, delivery or acceptance.

V1 Admin GET/POST `/api/admin/store/orders/:id/followup-links`, Origin/strict limits,
bounded body, private/no-store. POST action LINK carries source ID, observed
updatedAt and UUID. No caller-supplied primary/user/order reassignment. Read-only
GET creates no thread. Admin Store shows compact candidates/history and explicit
link/retry controls; Support ticket views show a canonical shared linked banner
and freeze public/internal composer/status/assignment. API still owns enforcement.
Native tests: dual/department/held authority, foreign/order/context refusals,
stale/replay/lost-response, one source/20 quota, simultaneous link/reply/status,
retained original message/file/private-note bytes and unchanged paid/work/physical
facts. Browser: real staff link, buyer preserved source/primary navigation and
disabled composer, error/retry plus themed/mobile/axe. Deliberate linked-write
guard removal must fail native refusal; additive migration/parity/types/gates.

## Customer escalation and manager-reviewed expert change (#40)

Store has canonical assignment, expertise/presence/capacity and secure-input handoff;
no customer escalation model exists. Add Store-owned request history, one pending
and max5/order, closed kind/reason/resolution,72hour decision expiry and UUID/hash
replay. Exact active paid buyer with owned paid invoice and remaining first-party
frozen MANUAL work may request review/change or cancel pending. Proposal does not
pause work, change prices or promise reassignment. Completed/refunded/closed service
cannot newly request; existing paid request history remains visible where authorized.

Only `orders.manage`/full-access managers read/decide staff escalation details;
ordinary specialist gets at most generic primary-thread notice, not private reasons.
Manager resolves/rejects or explicitly selects a different expert. Reassignment
requires observed request version/current assignee/current expert-work version,
canonical current eligible profile/product/current-stage skill/leased presence and
capacity, and existing assignOrder inside the same locked Order transaction. No
capacity/presence/skill override. Replay after a subsequent handoff returns history,
never reassigns again. Preserve frozen procedure/stage/warranty; HELD stays HELD,
canonical reassignment cancels old protected credentials and updates primary holder.

Manager-visible existing order work filter gains pending escalation count/filter;
no second queue or role registry. Safe primary notes and canonical Inbox decisions
communicate actual actions, never reasons/credentials or customer acknowledgment.
Customer and manager V1 private GET/POST order/:id/escalations use Origin/strict
limits/closed bounded bodies. Customer DTO omits staff IDs/candidates; manager DTO
has fresh assignment/work versions and canonical eligible candidates. Public billing,
paid inputs/results, physical shipping and all amounts remain unchanged. No automatic
resume/reinitialize/delivery or customer approval after manager resolution.

Native acceptance: owner/manager-only/Origin/input scope, pending/no mutation,
quota/expiry/replay/stale manager view, real eligible/ineligible/profile/capacity/
skill/availability handoff, old secure value cancellation, preserved HELD/frozen work,
no reassignment on replay after later handoff, request/decision/cancel/complete races,
transactional audit rollback and original money/physical facts. Actual buyer request/
cancel/unknown retry, manager queue/review/resolve/reject/reassign, former-holder
access and new-holder continuation, scoped themed/mobile browser and mutation gate.

## Scoped internal specialist consultation (#43)

Extend the canonical Support primary Store ticket and internal TicketMessage owner.
An invitation references one server-created internal question and optional single
internal reply; bodies/files are never copied into a second chat model. Canonical
identity FKs, typed closed topics, version claims, UUID/hash replay and strict audit.
Current Store holder or order manager can explicitly invite/cancel; exact invited
active Store staff can answer once or decline. No buyer notification/acknowledgment,
assignment change, work progression, delivery, price or financial mutation.

Eligible invitation targets reuse configured expert product/current-step skill and
leased presence. Consultation does not reserve fulfillment capacity. Lock the target
profile before enforcing max3 unexpired pending invitations; max8 history/order.
Invitation expires after30minutes. Bind to the current holder and latest canonical
ASSIGNED event (including away-and-back); paid owned invoice, active unerased buyer
and remaining first-party frozen MANUAL service must still hold. Handoff/completion/
refund/erasure closes the consultant projection and write grant. Expired/stale grants
do not expose question/answer in the recipient inbox; requester/current holder/manager
retains internal history. An invalidated invitation may consume its bounded pending
slot until its30minute expiry; there is no second queue sweeper or automatic reassignment.

Recipient inbox returns only invitation ID/version, closed topic, escaped nonsecret
question/reply, timestamps and own display name. No order ID, customer identity,
product, amounts, paid inputs, files, receipts or unrelated notes. Never broaden
orderVisibility/ticket access for a consultation. Question/answer max2000 plain chars,
existing secret detection, no attachments/OTP/password fields or auto-copied context.
Deleting/erasing canonical messages removes/redacts consultation content too.

V1 private/no-store Admin GET/POST order/:id/consultations and GET/POST
store/consultations (recipient ID command); Origin/strict limits/bounded closed body.
GET creates nothing. Explicit preview/manual send, exact body/key unknown-write retry,
error/read-only states, RTL/theme/mobile/a11y, canonical Admin navigation.
Native tests cover both scopes, foreign users/IDs, revoked staff, stale/expired/
completion/erasure/away-and-back grants, quotas and races, idempotency, audit rollback,
private note/file isolation and unchanged money/work/primary workflow. Actual browser
request/recipient answer/decline/cancel, hidden details, unknown-response retry and
scoped axe/visual evidence; deliberate scoped grant removal must fail regression.

## Ordinary SMS coalescing, urgent immediate routing (#46)

Reuse Notifications UserNotification and existing notification.deliver BackgroundJob;
no new group table, worker or provider. Nullable smsJobKey references the canonical
shared job dedupe key; legacy rows retain per-notification jobs. Only non-action
TICKET_REPLY from a database-verified canonical same-buyer Store primary thread
opts in. Inbox/email/push remain immediate and separate; STORE_ACTION_REQUIRED,
secure requests/answers, buyer replies, payments, Forms and all other event kinds
retain the original immediate singleton path. Never coalesce credentials or OTP.

Store merchandising setting ordinarySmsWindowSeconds defaults60,0 disables,
otherwise15..120 seconds. Freeze the chosen window with the durable queued job.
Producers serialize the recipient/canonical-order resource using a transaction
advisory lock, then claim only QUEUED/attempts0/future-runAt group jobs before
joining, max200 members. Queue RUNNING claim freezes membership atomically against
that row claim. After deadline/manual dispatch/first attempt, producers start a
fresh job. UUID group keys do not collide. Existing event replay preserves its
original membership and never manufactures another intent. No User/Order lock is
taken after the group job lock; provider runs outside a database transaction.

Shared group payload retains existing notificationId/channel dispatcher contract;
only SMS job is shared. At send, require the claimed RUNNING shared job and recheck
canonical Store module/paid invoice/active unerased exact buyer/thread/public staff
message membership. Render only generic update text and thread link, no copied
message bodies. One shared SMS reservation key composes existing SmsLog idempotency,
opt-out, daily ceiling, module gates and FAILED/UNKNOWN handling; never retry an
ambiguous provider outcome under a new key. Group metadata is not an access grant.

Copy-status resolves each member to its shared job and an explicit grouped flag;
the UI says the SMS status belongs to an aggregate notice, never handset delivery
or reading of each message. Message viewport/read and fulfillment stay unchanged.
Native tests: atomic enqueue/rollback/replay, recipient/order isolation, concurrent
producers, freeze/late producer, scheduler deferral/real dispatcher, provider-safe
single delivery/retry/unknown, mute/module/refund/erasure, urgent/payment/Form legacy
paths and original money/work. Browser: actual grouped queued labels, immediate
urgent labels, setting save/stale/reload and themes/mobile/a11y. Deliberate frozen
membership claim removal must fail regression; fresh migration/parity/types/gates,
independent shared-payment compatibility review and sanitized evidence required.

## Independent same-product account destinations (#11)

Activation is opt-in (`independentAccountsEnabled=false` by default). This migration
widens CartLine uniqueness from SKU to SKU/account key; the old generated Prisma
three-column upsert is incompatible once that old unique is removed. Release must
drain/stop old Store cart/checkout writers and workers, apply migration and deploy
the new client/app together, then explicitly enable new-account creation. No rolling
old-writer coexistence or old-binary rollback after account rows exist. Compatible
rollback disables new creation but retains key-aware merge/checkout/reads and bound
secure-input handling for existing cart/paid lines. No production action authorized.

Existing cart merges product/variant answers; Checkout rejects duplicate SKU lines.
Extend the same CartLine/OrderLine owners with optional accountKey (empty legacy)
and CartLine immutable accountRequestHash. Cart unique identity includes accountKey.
Only explicitly selected first-party VIRTUAL/MANUAL products with order fields use
new-account mode; no implicit split or credential copy. Quantity within an account
row still means the units for that account. Existing ordinary/bundle cart semantics
remain; independent account adds carry UUID/request-body HMAC and exact replay
returns the original row after later quantity edits, without replacing values.

Every account requires fresh validated product/variant-scoped answers and foreign
amount where applicable. Saved nonsecret destination application stays explicit.
Guest sign-in merge preserves account keys/inputs/receipts, never settles a different
account as a duplicate SKU. Aggregate product/variant stock and maxPerOrder across
all account rows must hold in cart and actual checkout/reservation. Canonical paid
line IDs keep independent input/history/result access; safe ordinal account labels
are derived from frozen line positions, never usernames/passwords. Frozen accountKey
joins review/fingerprint/cart snapshots so edits/association changes reject409.

Checkout only admits repeated SKU rows with distinct validated owned live cart-line
identities and matching account keys. Never accept caller-made foreign cart IDs or
an arbitrary split flag as authority. Preserve original idempotent order replay
before fresh cart validation. Old paid orders and old empty keys are not rewritten.
Independent manual line delivery retains its own original/correction/file history;
one account may be delivered while another remains pending after existing whole-
order procedure readiness. This slice does not introduce per-account staff queues
or a second workflow engine. #48 step-to-line release semantics remain separate.

Secure requests gain optional line binding with canonical same-order FK. When an
order has independent account rows, opening a request requires selecting an active
manual line. Safe product/account ordinal is shown to buyer/staff; no credentials
in ordinary text. Answer/consume recheck bound unfulfilled/unrefunded line; completion
cancels only that line's outstanding protected values while other lines remain.
Handoff/erasure/expiry continue through existing protected request owner. Legacy
unbound requests retain their current contract, never auto-attributed to an account.

UI product form offers explicit independent-account mode with no prefilled secrets,
captured exact UUID/body unknown-write retry and locked conflicting controls. Cart,
checkout review, own order/library and staff inputs/results show safe account labels.
Native acceptance includes same-SKU distinct encrypted answers/results, guest merge,
quota/aggregate stock/max/currency, replay/races/stale/foreign scopes, paid Wallet/
invoice snapshots, actual independent completion/correction/file and bound secure
answer/completion/handoff races. Browser covers two account purchases with distinct
inputs, actual review/payment/partial delivery, secure account selection, lost-response
replay, themes/mobile/axe. New schemas/migration/manifest, deliberate identity gate
mutation, independent payment/security review and sanitized evidence before credit.

## Pause purchase for an interrupted service (#12)

Use the existing Catalog product editor and Store order-acceptance owner.
The catalog manager can pause a first-party manual virtual product or one of
its saved variants, provide a short notice for customers, and optionally set
an end time. The notice expires by server time without a scheduled write.
Manual resumption clears the rule. The current product/variant state serves as
the basis for a counted write and the same transaction records its audit.

Existing product and variant visibility, stock and price remain independent of
the pause. Existing carts retain each line and show why checkout is blocked.
BuyBox distinguishes an interrupted option from an unavailable stock level.
Other variants can still be purchased. Checkout preview, cart placement and
direct placement read the same active pause rule. Placement reads it again while
holding sorted product locks, after any cart claim. Catalog pause writes lock the
same product row. Exact order replay and previously placed paid or unpaid
orders continue through their existing settlement and fulfillment paths.

Accept against PostgreSQL with targeted and whole-product pause, unchanged
adjacent variant, stale editor/quote, invalid deadline/target, publication
boundary, authorized/denied callers, serialized purchase versus pause,
manual resumption/expiry, and unchanged recorded orders and Wallet balances.
Browser covers actual manager save, disabled option with notice, unaffected
option, preserved cart and resumption. Values are additive and default open.
