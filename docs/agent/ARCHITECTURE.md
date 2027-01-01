۲۰۲۶-۱۲-۰۴ · جهت تکامل معماری، همان Modular Monolith و مالک‌های فعلی، با
یک Theme Registry برای Unified و Section است. مسیر بازیابی Core برای ظاهر
سایت در اختیار مدیر مجاز است. تخصیص مستقل چهار داشبورد هدف معماری است.
وضعیت اجرای فعلی در
[ممیزی فاز صفر](audits/2026-12-04-platform-phase-0.md#architecture-blueprint) ثبت است.

Software release designs use the release ID, independently of the software
title and release directory. Media owns publication, visibility, file access
and the canonical parent slug. The public route passes live controls into
ReleaseView. The editor passes a public release projection without link
handles and cannot supply purchase or download controls in preview mode.

Forum topics use a separate scoped template identified by the thread ID.
Require a visible, listed thread in a guest-visible category with a visible
opening post. Public rendering keeps the actual viewer and ForumShell.
Builder preview supplies GUEST and a nontracking read. It omits history
tracking, suppresses topic navigation and shortcuts, and disables the
interactive post stream. Nontracking reads calculate expiry in memory,
use existing author profiles and return the stored view count. Solution
and reply references respect the viewer's post scope.

Forum badge and group details use scoped browse templates inside ForumShell.
The Forum owner supplies enabled badges and the public group set shared with
SEO, excluding clubs and restricted groups. Only those IDs can be selected
or previewed. The group route retains its own viewer authorization even
without a design. The profile slot receives native controls and pagination.
The directory template is independent of individual badge and group pages.

The studio stores a countdown deadline in the existing 40-character
`until` property. The editor distinguishes visitor-local wall time from
fixed offsets. Existing unrecognized strings survive unrelated edits.
BuilderCountdown uses the stored string during hydration and formats the
accessible deadline in the viewer's locale after mounting. Active deadlines
share a one-second ticker per client module. Expiration and unmount remove
subscriptions. These clocks only affect presentation. They have no effect
on release windows, access, or caching decisions.

Reusable panel fields use the existing tabCopy and tabLink records.
The field allowlist respects widget locale and completion mode. A deadline
uses the same calendar and offset parser as the main inspector. Project
template values before inserting local blocks so a stale template target
cannot capture a reused local ID. Apply grouping and order afterwards.
The editor, public render, detached copies and publication checks use that
projection without writing back into the library.

Motion timing on ordinary layers and local blocks shares one device map.
Numeric overrides for load duration, delay, loop period and hover duration
inherit independently. Explicit zero is preserved. The renderer groups
identical track lists by actual output after effect filtering and reuses path
frames. Panel timing cannot reference section clocks. Widths follow the
existing motion breakpoints and system reduced motion remains authoritative.

Local tab, slide and accordion blocks reuse the native advanced style validator
after an explicit field allowlist. The editor reuses the same appearance controls
and keeps CSS, visibility, linked styles and scroll references outside this path.
Rendering uses an appearance-derived selector for each local style because copies
can share a local block ID. Ordinary template and document IDs remain unchanged.

A standalone panel can be saved as a native BuilderDoc. The library adapter
projects the rendered layout, clones identities and runs submission validation.
Column widths retain tenths of a percent. Library writes compare the stored
setting before replacing it and preserve unrelated records. Concurrent first
inserts use the unique setting key. In-flight selector refreshes ignore stale
responses. Saving a copy never assigns a theme or updates its source draft.
Detaching a linked entry projects its current overrides and rebuilds local
rows, column flows and blocks. A normalized round trip must match the projected
document except for generated node IDs. Incompatible entries stay linked.
The conversion is one editor history operation.

Tabs, accordion entries and slides share one projection for rendering,
description extraction and publication checks. Each entry can override
eight direct button and image destinations. Type, ID and property must
match an eligible target. A dynamic destination remains authoritative.
The page editor reuses the canvas destination picker with unique anchors.
Local order stores at most 64 widget IDs and permutes only surviving
unpinned siblings inside their own column and container. Reading order
does not move groups or alter shared template documents.

A standalone entry owns up to eight rows with one to four columns each.
One unstyled original row retains the flat encoding. Multi-row geometry
and optional appearance use compact tuples in a single bounded field.
The ordered row IDs and counts key a cached empty document. Stable column
addresses have fixed length so a move cannot enlarge a full block record.
Each additional row consumes one expansion unit. Per-entry projection on
a copy applies widths totaling 1,000, spacing, mobile order, surface,
hex color and alignment. Row deletion moves content into a surviving
neighbor. Empty entries use fallback text. Reducing the column count
reconciles both original and displayed positions. The design image mapper
visits local images, hero media, masks and editorial images in storage order,
including untitled entries. It validates the reassembled document after
substitution. Normal links and alternative text retain the original values.

Local blocks travel with one entry of a tab, slide or accordion.
The item contains up to eight leaf widgets with local IDs and original
column IDs. Each JSON record spans up to twenty 600-character string fields.
The list retains its overall 40,000-character limit. A closed list of 14
types uses the existing property and basic style validators. Bindings,
arbitrary code, owner widgets and further template references cannot be
introduced through these records. Persistence cleans local rich text with
the same sanitizer as regular blocks. The resolver counts local widgets
in its expansion budget. Insert into surviving columns within column and
document limits before resolving placement, order and layout. The source
template stays unchanged. Older renderers ignore local additions.

Duplicating a standalone row snapshots displayed placement and order
into new block IDs. The copy follows the original and owns its column
layouts. Row, flow, block and serialized list limits apply atomically.
Later edits to ranks and destinations on the source cannot move the copy.

Before applying local order, a panel can assign up to 32 direct widgets
to a group or column root. Keys match the original column, widget type
and widget ID. A local group keeps its existing ID. Cross-column targets
add a column ID before the optional group. Shared templates allow transfers
between sections using both section IDs before that column ID. A legacy
column-only destination stays local. Non-card bundled sections use stable
IDs across workers. Transfers across sections require matching section
and column conditions, matching responsive visibility and no owner content
in either section. The picker and projection resolve the same destinations.
Pinned and protected widgets stay put. Transfers between columns require
matching responsive visibility and exclude owner columns. A missing target
leaves the block in its source. Batch capacity uses the document validator's
12-widget limit and counts departures first. If a destination overflows,
the last incoming move in template order returns to its source. Each such
return reduces the pending set until no column overflows.
The editor and renderer share the container move operation. The panel
projection retains empty groups during a batch so two groups can exchange
their last members. Compaction runs after the batch. The picker keeps
reading groups from the source template. Guest descriptions apply
visibility before regrouping and ordering, as the renderer does.

The same projection applies up to eight complete ColumnLayout overrides
per entry. Keys address a column ID or a column and its local group ID.
Both save and read paths use readLayout. Bundled templates assign stable
column IDs before filtering, preserving loop card IDs. Only surviving
targets receive layouts. Nested controls share the column inspector with
the outer canvas resize context disconnected. Restoring a layout removes
that target from the row and resumes inheritance.

Tabs, accordion entries and slides reuse the same item schema. Each row
can store eight short plain-text values keyed by widget type, ID and
localized property. Up to eight separate image choices address direct
image and hero widgets by type and ID. An absent source inherits the
image. Explicit empty alt text is retained for decorative use. Media
library choices reuse the page-scoped canvas revision check. Manual
addresses use the shared image URL policy and the 600 character item
limit. The domain filters allowed fields and lengths and skips dynamically
bound targets. Rendering, publication and text extraction project the
same changes without mutating the template cache. Design files reject
dependent rows even when their titles are empty.
Bundled widget IDs outside loop cards derive from template ID and structural position
before visibility filtering. Keep these positions stable when revising a
bundled design. User templates retain their persisted widget IDs.

Site design files (v3) group loop-card references by source type and card.
Each reference names a widget and its primary or alternate field. Review
offers compatible bundled and saved templates from the destination library.
Insertion resolves every choice against a fresh catalog and the reviewed
revision of its name and document. The transfer never writes a template.
Media availability and named query requirements apply independently.

Site exports optional version 1 image bundles around the existing design
envelope. Media resolves only canonical active local assets for their
uploader or library manager. The bounded reader and strict image encoder
never resolve external URLs. The browser reviews the inner design through
the original endpoint. Explicit public uploads use the existing media
route with strict decoding. Insertion reuses the destination catalog
revision and component schema checks. Undo affects the private draft.

Site stores optional per-participant alert choices alongside its private
review notes. Only the requesting editor's choice is projected. It filters
new STUDIO_REVIEW events before inbox creation. The notification service
retains its delivery and retention policy. The last contribution removal
clears that participant's choice.

The builder comparison dialog sends the reviewed saved revision with
the selected version to the existing content history route. The Site
owner checks that revision inside the serializable restore transaction.
Other history clients may omit it for backward compatibility. Personal
drafts keep their own base revision for conflict recovery.

Weekly layer display (2026-12-31). The site display rule stores selected
start weekdays, minutes and a fixed UTC offset. The intersection with
absolute dates is calculated once per evaluation by builder-weekly.
Visibility, preview and guest cache expiry use the same interval. The
existing protected-slot, audience and module rules still apply. No user
zone, scheduled job or per-visitor state is needed.

Temporary landing overrides (2026-12-31). A built-in full-page destination
has one base placement and may have finite non-overlapping campaigns.
The picker explicitly publishes an unassigned design as a campaign in the
same claimed theme index. Placement permissions apply to both records.
Time edits recheck overlaps. Campaigns take precedence in their window.
An unavailable campaign falls through to the current base without writing
to it. Withdrawal detaches the campaign and retains its draft, dates and
document. No shadow copy of the previous default or scheduled job is needed.

Template display windows (2026-12-31). Site stores optional UTC start
and end timestamps in the existing theme index. A window restricts an
already published template. It never publishes a draft or frees an
assignment. Public resolution checks the start inclusively and end
exclusively before ranking, including explicitly chosen template IDs.
Authenticated template editing retains direct access. The root layout
advertises the next published boundary to the HTML cache, including
when only native content renders. The deadline and resolution share a
request-scoped clock and index read. A deadline may expire unrelated
pages earlier to avoid reusing a stale winner. No scheduler writes or
new schema are involved.

Member design recovery (2026-12-31). Site selects a single account slot
after resolving styles and display rules. Dashboard designs identify
usable owner panels for mobile and desktop. Only the member's overview
provider knows which panels actually exist. It chooses the original
overview if either device would have none. Only panel names cross that
boundary. No member data is stored in templates or shared across members.

Cross-listing drafts (2026-12-31) use the existing homepage settings
owner. The private summary binds the source design revision, template
index, source ID and destination. A same-origin POST creates a new
unassigned visual draft. A serializable transaction rechecks both section
permissions and availability, source revisions and nested design references
and records the initial version and audit event. The shared transfer check
permits the native content placeholder only at the root of a listing copy.
Clipboard and embedded layouts retain their original restrictions.

Section and theme frames (2026-12-31) use the renderer's existing
`preserveListing` path when embedding a native tool in a visual layout.
The renderer resolves linked styles before evaluating the slot. If the
only location would hide the tool, the native content follows the design.
The saved design stays intact. A section with repeated slots keeps the
native tool outside the design. Code layouts retain their previous fallback.

Search layouts (2026-12-31) use the same state as the native SearchView.
Only search templates accept `search-start`, `search-results` and
`search-empty`. An exact state outranks `all`. If a document is unavailable,
the resolver tries the remaining eligible designs. Search owns filtering,
visibility, count bounds and query normalization. The frame projects
`searchQuery` and `searchCount` for text bindings. Neither changes entry
visibility. A preview uses a separate initial-state choice and runs with
search logging disabled. There is no new data store or public query switch.

Archive rules (2026-12-31) preserve category branch semantics and add
archive-only targets `post-category-only:<id>` and `product-category-only:<id>`.
The current category is first in the lineage used by the owner and preview.
Exact matches outrank branches, then owner defaults and the shared fallback.
Exclusions veto that template. A single target parser associates either
category mode with its existing section permission and destination.
Category paths and URLs are owner projections from the current listing.

Visual Studio per-field presentation (2026-12-31) uses the selected form
slug and canonical field IDs within a single form widget. Only its selected
picker row adds input labels and IDs. Forms owns field identity, validation,
visibility, answers, pricing and submission. FieldFrame consumes optional
width and allowlisted class names for presentation only. The shared form
definition stays unchanged. Mobile and conversational layouts retain their
full-width controls.

Visual Studio category bindings (2026-12-31) reuse the current article
or product's breadcrumb data. The owner supplies a text path and an
encoded local category link. Only link targets accept the address.
The editor stores field keys and manual fallbacks. No additional
category query, shared index or loop-card relationship is introduced.

Visual Studio profile statistics (2026-12-31) are text projections of
counts already read by the public profile or studio review archive.
The surface owner omits unavailable catalogs. A reported zero remains
present for display rules. The public celebrity resolver, counts, roles,
collaborator links and score refresh apply the Media owner's liveTrack
filter to exclude tracks on group-restricted albums. The editor stores
field keys and manual fallbacks only. No new count table or query is needed.

Visual Studio review threads (2026-12-31) belong to the site module. The
private admin endpoint checks the current owner, editor permission and any
additional permissions required by a published placement. It stores a separate
versioned discussion per design under `studio.review.v1.<pageId>`. General
settings reads exclude these keys. Each thread anchors to a saved layer and
design revision. Notes stay out of BuilderDoc, personal drafts and transfers.
The write, metadata-only audit and in-app review notice share a serializable
transaction. Site resolves one other participant with current design permissions.
The shared inbox deduplicates by discussion version and stores a generic title
and thread link. There is no external delivery. Opening the link requires a
fresh authorized discussion read.
See the [Studio handoff](handoffs/VISUAL_SITE_STUDIO.md#team-notes).

Visual Studio form blocks (2026-12-31) store a form slug, optional block
headings and optional appearance overrides. The document validator strips
unknown settings. Rendering merges the permitted style keys into a copy
and restricts control styles to the open form in this block.
Forms owns field composition, validation, drafts, publication
and submissions. The private Studio picker requires cms.pages and can only
create an unpublished form. The builder-preview layout disables PublicForm
side effects across its subtree. See the
[Studio handoff](handoffs/VISUAL_SITE_STUDIO.md#compose-a-form-in-a-design).

Visual Studio display schedules (2026-12-31) use the request-local preview
sample after page authorization. Only the layer projection reads the sample
clock. Public design roots advertise the next display change as an absolute
deadline for the Performance guest HTML cache. The earliest deadline bounds
every cached copy, including stale responses. See the
[Studio handoff](handoffs/VISUAL_SITE_STUDIO.md#scheduled-layer-preview-and-guest-html).

Store professional2026-12-03: Checkout's read-only Store review uses the same
policy/pricing path as placement and compares current review fingerprints before
financial writes. Store projects customer actions from existing Support, secure
requests and supplemental Billing; safe completion reports query allowlisted facts.
Optional ownership/use and scoped guide fields remain in frozen purchaseInfo,
not a second identity, queue, fulfillment or price owner.
[First slice, current evidence and unfinished scope](handoffs/STORE_PROFESSIONAL.md).

Store line delivery/library2026-12-03: Catalog's optional purchase terms and actual
execution mode freeze on OrderLine. Store `server/line-delivery` projects existing
Shipping/code/file owners plus encrypted OrderLineDelivery/manual private files;
canonical Order locking, Billing states, stages, charges, Support and Inbox remain.
Account's existing purchases address composes Store and Paywall without copied
grants. Legacy shared results retain their original scope; refunds/expiry/erasure
gate secrets and downloads. [Contracts, evidence and recovery](handoffs/STORE_EXPERT_DELIVERY.md#purchase-promises-independent-lines-and-virtual-library--2026-12-03).

Store shipping areas/packages2026-12-02: existing Shipping Settings owns origin,
geometry, eligibility and method pricing; Catalog owns fragile/bulky attributes.
Checkout/Counter/amendments compose that owner and preserve canonical financial
snapshots. Shipment remains one parent per order with bounded ShipmentParcel
children, claimed versions and existing event history under the dispatch lock.
Settings tariff locks and DeliveryBooking slot locks serialize their own decisions;
canonical Inbox/SMS remains the only notification outbox. Additive migration
20270424120000; no parallel billing, identity, queue or carrier integration.
[Contracts and executed evidence](handoffs/STORE_ORDER_OPERATIONS.md#delivery-areas-and-independent-packages--2026-12-02).

Store expert operations2026-12-02: operational `StoreExpertProfile` references the
same canonical UserId and never grants authority. `StoreExpertWork` freezes stages
and warranty promises; Order.assigneeId remains the sole holder. Store-owned
OrderServiceCharge acceptance creates a separate canonical Billing child Order/Invoice,
preserving the original paid financial record. OrderServiceCase composes the existing
Support conversation and code pool. Due holds extend the existing work queue and
Jobs/Inbox; bulk messages never own finance/fulfilment. [Contracts and evidence](handoffs/STORE_EXPERT_DELIVERY.md).

Store expert delivery2026-12-02: Store's `server/order-conversation` composes
Support's existing source-linked thread, encrypted ProductDelivery/private files,
canonical code inventory and durable Inbox/SMS. No parallel conversation, identity,
payment or storage registry. Short-lived OrderSecureRequest is external-service
input only; canonical platform OTP is unchanged. [Ownership, additive migration,
actual checks and recovery](handoffs/STORE_EXPERT_DELIVERY.md).

Pay automated checkout2026-12-02: canonical FX config/scheduler + read-only Pay
readiness and transaction-bound informational USDT; Billing's canonical receipt
keeps reported actual money separate/immutable, holds differences for existing
wallet resolution (including fee-only shortfall), exact source SMS auto preserved.
Additive263; no second rate/wallet/identity/receipt owner. [Evidence and setup](handoffs/MOBOCOM_PAY.md#automatic-checkout-usdt-source-and-actual-receipt-amounts--2026-12-02).

Pay overpayment2026-12-02: Billing's existing receipt resolution keeps original
service PAID plus incremental child wallet, or cancelled original/full-gross
wallet. One actual gross fee, retained quote adjustment, strict V2 receiver and
separate service/wallet delivery; no new financial/identity owner. Additive262,
native PG/PHP upgrade/races and browser evidence in [Pay handoff](handoffs/MOBOCOM_PAY.md#overpayment-service-and-wallet-choices--2026-12-02).

Pay underpayment wallet disposition2026-12-02: Billing retains original cancelled
purchase, VOID invoice, approved evidence and immutable quote. A linked child
canonical collection invoice/journal/merchant Wallet and PayWalletResolution
compose existing CAS/Audit/Operations owners; typed WALLET_ONLY action uses exact
receiver proof, never legacy service verify/webhook. External bot customer wallet
is not a second MoboCom Identity/Wallet. [Contract and migration261](handoffs/MOBOCOM_PAY.md#underpaid-bot-purchase-wallet-disposition--clarification-2026-12-02).

Shared engineering skills2026-11-26: project Claude/Codex skill entrypoints route
to the same bootstrap, architecture, owners, workstate and scoped evidence gates.
Payment audits compose existing Billing/Wallet/Operations/Identity boundaries;
supporting client skills add methods, never an alternate financial/auth system.
[Verified file parity and routing](ENGINEERING_SKILLS.md).

Payment changes follow [the Pay reliability skill](../../.agents/skills/mobocom-pay-reliability/SKILL.md) and [engineering gates](ENGINEERING_SKILLS.md#payment-quality-gates). Billing owns the payment lifecycle, receiving eligibility and evidence matching; Wallet owns balances and ledger postings, Identity owns actors and permissions, and Operations schedules durable retries through Billing's existing commands. Store, Forms and Hosting compose these owners. A payment state claim and related financial effect commit together. Use exact currency units, scoped idempotency and durable callback delivery state. Preserve historical references when retiring accounts or terminals. Keep ambiguous SMS, unmatched receipts and uncertain callbacks in review without automatic credit.

Pay reliability2026-11-26: Billing's generic manual settlement owner serializes
against transfer-quote creation on the canonical Invoice row. All three Admin
entrypoints compose it; ordinary top-up credit and the invoice claim share one
transaction and the canonical Wallet row/key. Qualified transfer review retains
its exact-once principal/adjustment path. Bot creation and outbound claims use
fresh section access; verified direct/proxy TLS precedes HTTP construction, while
uncertain replies remain review-only. Operations owns the existing durable
SMS/Bale recovery job, not a second matcher or balance system.
[Current migration order, evidence and live limits](handoffs/MOBOCOM_PAY.md#integrated-payment-reliability-audit--2026-11-26).

Bank source setup2026-11-26: existing Billing Pay Admin owns automatic terminal
policy, SMS source secrets and safe connector status. Merchant commands cannot
write the automatic flag. Scoped Admin guides compose those owners; an optional
validated environment URL is private-panel navigation only, never a server fetch,
credential proxy, second settings/auth system or embedded Bale login. Existing
financial proof/Wallet/receipt/race owners remain unchanged. [Evidence](handoffs/MOBOCOM_PAY.md#admin-owned-bank-sources-and-setup-guides--2026-11-26).

Public Pay/account control2026-11-26: Billing owns PENDING application through its
existing Pay address; Site owns public chrome/menu/settings, merchant access gates
the private shell before rendering. Identity owns typed Admin account policy,
strict revision/audit, provider/session enforcement and explicit account erasure.
Canonical nonlogin anonymous reference rows preserve shared financial FK facts;
existing Billing/Forms retain exact amounts/states while private data is erased.
Operations retries committed file manifests; narrow DB redaction never disables
money integrity. Unreleased additive219–221 and operational limits are recorded in
[the handoff](handoffs/MOBOCOM_PAY.md#public-pay-and-account-control--2026-11-26).

Pay navigation/support2026-11-25: one typed menu feeds existing shared ShellNav
and the compatible flat PayNavigation address. The private merchant shell owns
its responsive side-drawer presentation, not identity/access resolution. Native
dialog supplies modal semantics; scoped CSS prevents shared dashboard selectors
from changing the merchant shell. /pay/merchant/support remains behind existing
MerchantEntry and composes Support's TicketCenter. One UserId, ticket/message
history, department configuration and staff permissions; no new support backend
or implied financial permission. [Actual evidence](handoffs/MOBOCOM_PAY.md#merchant-drawer-and-canonical-support--2026-11-25).

Merchant events/settlement operations2026-11-25: Billing Pay retains financial and
extension ownership. Existing credit transaction stores one immutable signed-event
intent, linked to its paid payment; Operations queue owns execution and retries.
Endpoint configuration and attempt bindings are separate versioned facts; replay
never touches Wallet. Existing settlement quotes/reserve/release/completion own
saved-profile snapshots, schedule and independent high-value approvals. No parallel
queue, identity, balance, FX or live transfer engine. Canonical account section
guard gains opt-in fresh reads for outbound authority; existing callers unchanged.
[Implementation, evidence and coordinated217 release](handoffs/MOBOCOM_PAY.md#generic-webhooks-and-settlement-center--2026-11-25).

Private merchant workspace2026-11-24: Billing Pay owns membership/provisioning and
Admin lifecycle behind its existing server/pay address. `/pay/merchant` is an
independent presentation using canonical Identity session, same Wallet/payment core
and current ACTIVE merchant. Existing Admin/AuthZ/Settings/Audit remain owners;
legacy console URLs redirect and public checkout capability addresses are retained.
No second auth/service/database; no schema migration. [Evidence and boundaries](handoffs/MOBOCOM_PAY.md#private-merchant-workspace-and-admin-lifecycle--2026-11-24).

Merchant enrollment and optional section hosts2026-11-26: canonical full-access
Admin may self-provision/manage merchant for bot setup; restricted Pay staff may
not. Independent payment/receipt/settlement review guards remain. Identity phone
lookup is readonly and exact; Site owns section host Settings/CAS/audit, `/admin/
sections` edits them, and proxy maps only actual `Host` (never forwarded host) to
the existing public section base. Existing path aliases/canonical URLs survive;
auth/dashboard/Admin/checkout/private Pay remain on main origin. No new identity,
schema, cookie scope, SSO or DNS/TLS provisioning. [Evidence and limits](handoffs/MOBOCOM_PAY.md#merchant-account-and-section-hosts--2026-11-26).

Bank transfer2026-11-24: Billing Pay owns immutable SMS/Bale evidence, globally
unique quote tombstones and reviewed dispositions through its existing address.
CARD_TRANSFER autoVerify composes existing Invoice/Payment/Wallet/fulfillment and
canonical receipt storage/Audit; legacy MOBOCOM_PAY remains compatible. The server
personal-account connector is an adapter, never a second identity/Wallet or phone
app. Admin operations and reconciliation share collection-proof and settlement;
REVIEWED_NOTICE requires an exact authorized case, not an amount guess. Source
readiness/observed traffic is not live connectivity. [Current boundaries/evidence](handoffs/MOBOCOM_PAY.md#bank-operations-monitor-and-reconciliation-desk--2026-11-24).

Pay routing/operations2026-11-24: existing Billing Pay owns bounded ordered rules,
immutable one-payment method snapshots and merchant-scoped history/recovery;
canonical checkout/Wallet/Jobs/Ticket/audience owners retain authority. Rule edits
claim independent routingVersion, callback/key changes retain delivery version
fencing. Livechat CRM and Music playlist projections reuse canonical current
scope/audience rather than new resolvers. Additive211, scoped PG/browser evidence,
preserved Custom theme and rollout limits are in [the current handoff](handoffs/MOBOCOM_PAY.md#routing-operations-and-confirmed-platform-repairs--2026-11-24).

Pay custom-bot adapter2026-11-24: Billing Pay owns terminal-scoped creation keys and
one delivery identity per canonical payment. Exact Toman input composes the existing
IRR payment owner; financial credit and durable delivery enqueue share its transaction.
Operations owns dispatch/reconciliation; existing credential encryption, Identity,
restrictions, maintenance and strict Audit remain canonical. Only credited PAID can
send merchant-origin HTTPS verification; unknown outcomes need explicit merchant
review, never automatic fulfillment replay. No Telegram client or second queue/Wallet.
[Contracts, migration, actual evidence and limits](handoffs/MOBOCOM_PAY.md#custom-bot-adapter-and-pay-polish--2026-11-24).

Package lifecycle2026-11-23: existing Packages aggregate/index and Settings own recoverable trusted source-apply receipts/claims; Platform Extension contracts own consumed core/module version/capability compatibility. Canonical Identity and strict Audit guard each phase. Local compensation retains old source, Git recovery never forces or guesses an unknown external outcome. No registry/schema/identity replacement. [Bounded scope, evidence and operational limits](handoffs/COMMERCIAL_MODULARITY.md#package-compatibility-and-recoverable-source-apply--2026-11-23).

Packages owns the reviewed source snapshot and its admission to Git. The
independent build host reads the reviewed input, validates it on the pinned
Git base and signs the sealed artifact digest. The app verifies the receipt
with a public key. The build reuses the established validation and seal
scripts through an operator command with no AI job or publish credentials.
The host retains the artifact for a separately authorized deployment. A
signed Git operation records its source effect without calling the legacy
rebuild hook. Host preflight derives the candidate from the pinned branch,
compares its reviewed package bytes and dependencies, and independently
matches the retained volume to the signed digest. Host runtime approval,
activation and rollback remain separate from the source effect. Packages
binds short-lived owner approval and observed runtime state to the exact
apply operation through Settings and strict Audit. The installed host
worker resolves canonical Identity when the host requests authorization.
The operator command uses the existing native release slots, updater lock,
backup and proxy. A host routing receipt fences other engineering switches
until the proxy and canonical observation are reconciled.
[Developer Studio boundary](handoffs/VISUAL_SITE_STUDIO.md#signed-build-receipt-at-git-source-admission).

Pay collection integration2026-11-23: `Invoice.kind=PAY_COLLECTION` is the canonical guest collection document (null User/Order/product, no wallet application), uniquely owned by PayPayment. Shared provider callbacks and PaymentReceipt settle through markInvoicePaid, composing exact-once Pay Wallet credit/journal/audit in the same transaction. Canonical SMS OTP issues payment/browser-scoped proof without login/User creation; Pay persists encrypted phone/hash/last4. No second gateway, identity, receipt store, queue or Telegram client. Fixed+percentage/cap/bearer and provider/total snapshots are immutable per payment. [Evidence/rollback](handoffs/MOBOCOM_PAY.md#shared-gateways-and-verified-payer-checkout--owner-continuation-2026-11-23).

Payment gateway presentation2026-11-23: account navigation remains AccountShell/ShellNav-owned; Admin navigation is declared by the existing Pay manifest in Finance. Whitelisted path views compose the same Pay components and module guards. Reports reuse Billing read models/CSV and canonical Wallet provenance; no second wallet, navigation framework or authorization resolver. [Evidence](handoffs/MOBOCOM_PAY.md#independent-payment-gateway-navigation--owner-continuation-2026-11-23).

## MoboComPay ownership — 2026-11-23

2026-11-26: Billing intake commits accepted SMS/Bale credit evidence and existing
Operations pay.transfer-match intent atomically; immediate/recovery paths call
the same matcher/financial claims. Social egress/Server Panel owns pay_callbacks
and builder4's separate loopback10810 public-IP443 tunnel. Billing retains DNS
pinning/TLS destination checks, fresh fail-closed route choice, and UNKNOWN on any
possibly dispatched callback; only proven pre-POST failure may retry. Hosted BOT
panel origins are independent; WEBSITE origin binding remains. Migration222 only
widens explicit boolean ACK policy. [Evidence/limits](handoffs/MOBOCOM_PAY.md#external-merchant-bot-and-durable-bank-matching--2026-11-26).

SMS Forwarder2026-11-25: Billing adds an exact3-field source adapter to existing authenticated SMS notice/matcher, not a second financial pipeline. Explicit per-source versioned templateJson format preserves old rich sources. Stable source/bank/text identity retains first server receipt independently of credentials/config versions. Provenance is explicit in review/Audit; unknown delivery time is omitted. Locked-USDT timing proof excludes simple receipt-only notices in command, credit and deferred DB links (migration216). [Evidence](handoffs/MOBOCOM_PAY.md#sms-forwarder-three-field-intake--2026-11-25).


2026-11-25: existing Pay intake/context/proof/monitoring share a bounded server-owned
multi-account Bale registry with isolated signing keys and frozen original-source
bindings. Admin operates gateway/source authority; merchant sees safe financial
projections only. Receipt replay keeps current reviewer guards and returns original
confirmation without another financial write. Actual paid collection (including an
older reviewed quote) owns gross/service-fee proof; canonical credit excludes fees
and rounding. Native held state and additive machine review detail compose existing
APIs; no schema, identity, Wallet or login-service fork. [Evidence and operational
boundary](handoffs/MOBOCOM_PAY.md#merchant-approval-workspace-and-fee-isolation--2026-11-25).

2026-11-24 extension: Billing `pay-channels` owns typed website/bot/Instagram/
channel/standalone destinations; optional non-web website does not weaken web/bot
origin guards. Billing `pay/assets` snapshots the approved canonical FX and
explicit verified-payer purchase of internal USDT for the named merchant. Wallet
retains its existing two-decimal USDT account and withdrawable provenance; no second
wallet/identity/rates system. Frozen currency/amount/consent/timely collection proof
are enforced by canonical commands and deferred DB links. Existing settlements
reserve/release the source asset, with immutable rate and explicit fee policy.
New BSC/Ethereum routes default off and require network acknowledgment; external
transfer remains staff-operated. Version2 machine adapter extends the same owner;
v1 catalog/quote enum and custom-bot adapter remain compatible. Migration215 and
[connected evidence/limits](handoffs/MOBOCOM_PAY.md#general-channels-and-selected-merchant-usdt-credit--2026-11-24)
supersede the earlier IRR-only scope below.

[Merchant collection and settlement](handoffs/MOBOCOM_PAY.md) extends Billing with typed PayMerchant/Terminal/Payment/BankEvent/SettlementQuote/Settlement; canonical User remains the sole human identity. Wallet owns the IRR withdrawable subset and immutable provenance; Pay commands compose its account lock/conditional debit with bank proof, state claims, strict audit, canonical Payment journal and inbox. Ordinary credits cannot become withdrawable; full cancelled purchase reservations reverse only their original provenance once. No second wallet/auth/settings/jobs system. An authenticated customer hint cannot attribute a bank deposit: the signed bank adapter must attest the exact target payment. Current consumer contract is additive REST polling/verification, independent of Telegram connectivity. Module/maintenance use existing owners; actual bank integration and other networks remain unverified.

Engineering execution2026-11-14: [shared agent orchestration](AGENT_ORCHESTRATION.md) layers Sol-led decisions, bounded Terra implementation and Luna exploration/checks/docs over existing MoboCom owners and skills. It is a repository-scoped tooling policy, not a second runtime service, identity, tracker or product architecture. Claude and Codex retain the same bootstrap, handoffs and workstate; role configuration does not expand operational authority.

Site demand/sharing/health2026-11-14: Support owns grouped demand/private participation and typed public fulfillment; canonical Inbox/Jobs deliver account-only notices. Store shares public selections through canonical Cart and quotation draft; Downloads extends guarded transport, LinkReport and the existing scheduler. Analytics excludes capability paths. Additive migration204 retains identity/money history. Scoped CSS modules isolate new presentation; locally validated with exact limits. [Source, evidence and continuation](handoffs/SITE_DEMAND_SHARING_HEALTH.md).

Platform opening completion2026-11-14: Store owns quotation offer/one-conversion claim and per-unit warranty; existing Checkout/Counter/Billing own gross orders/invoices/payments. Returns owns damaged-segment custody decisions; Catalog locations owns movements. Support owns contextual ticket/message follow-up; Forms owns repair lifecycle. Content owns typed reversible canonical aliases, section owners retain publication/authz; browser preference contains presentation only. Additive migration20270320120000 extends existing identity and relations. [Source, acceptance and continuation](handoffs/PLATFORM_OPENING_COMPLETION.md).

Store order operations2026-11-14: Store owns delivery-change history/open claims, current packing snapshots and owned-order reorder through canonical Cart. Existing Shipping dispatch serializes with amendment/packing on Order; shipment/order states commit together. Catalog locations own non-selling quarantine and healthy-only movement; Store Returns owns inspection and late receipt. Counter links one ordinary replacement sale to the refunded return; Billing/Register keep separate gross documents. Additive migration20270319120000; no parallel inventory, payment or identity owner. [Source, contracts, evidence and limits](handoffs/STORE_ORDER_OPERATIONS.md).

Store opening controls2026-11-14: Store owns revisioned promises/online acceptance and exact sold-line device snapshots; canonical Checkout reads the pause directly before and inside order creation, preserving prior replay and counter operation. Support owns nullable Ticket.orderId with canonical customer ownership/staff department guards; no second ticket or identity system. Counter quote/commit owns HMAC-bound current-cost/discount warning acknowledgment. Shared Money/Shipping/Site SEO remain numeric/address/metadata owners; seed is explicit demo opt-in. [Data boundaries, migration and evidence](handoffs/STORE_OPENING_CONTROLS.md).

Platform integration2026-11-14: Reporting composes permission-scoped Store/Forms/Support day queues; Journal retains editorial scheduling/quality; Content retains public item timelines/links; existing Livechat CRM consumes a minimal Forms-authorized service projection; Search owns explicit bounded typo suggestions; Operations composes Notifications backup signals. No parallel task, CRM, relation, index, identity or recovery engine. [Contracts, executed evidence and limits](handoffs/PLATFORM_INTEGRATION.md).

Store bank checkout2026-11-14: public and dashboard clients share existing Checkout destination priority; unpaid gateway handoff is full navigation. Billing owns request-nonce handoff, closed-invoice guards, truthful uncertain verification/reversal copy and owned result/retry context. No second payment/identity owner, financial state, schema or settlement-order change. [Evidence, limits and rollback](handoffs/STORE_ADVANCED.md#bank-checkout-implementation-and-executed-evidence--2026-11-14).

Store experiences ownership2026-11-14: Catalog owns purchase/receipt links, condition/device declarations and bounded quality; existing Compare consumes public condition/warranty rows. Store/Checkout own frozen gift/service order metadata, same private buyer identity and money/stock claims. Analytics owns aggregate stage events; ONLINE PAID Store invoices remain the authoritative paid stage. Forms alone owns repair progress and the strict audited link to an already-paid mixed order; shipping never marks repair service done. No second supplier accounting, identity, cart, queue or analytics system. [Exact contracts/evidence/rollback](handoffs/STORE_ADVANCED.md#store-experiences-continuation--2026-11-14).

Store home-shipping recovery2026-11-14: AddressBook and checkout remain clients of the existing Shipping/Store/Checkout/Wallet owners. Quote identity includes the selected address and destination fields; pending/failed address reads gate physical payment and backend carrier refusal refreshes current options. Ambiguous payment outcomes keep canonical idempotency and show existing recovery guidance. Actual synthetic-wallet lost-response/replay, frozen address/fee, staff shipment, buyer tracking/invoice and foreign denial are verified; no new financial state/schema/provider or owner. [Evidence, limits and rollback](handoffs/STORE_ADVANCED.md#implemented-and-verified-locally--2026-11-14).

Store category continuation2026-11-14: mobile filtering is a presentation client of the existing Catalogue query/URL owner. One native dialog/form serves draft mobile filtering and immediate desktop filtering through the canonical section-address router. Cart waits for existing Identity session resolution before navigation; no alternate query, account, checkout, wallet or inventory owner. [Contract/evidence](handoffs/STORE_FRONT_DESIGN.md#implemented-and-verified-locally--2026-11-14) and [shared agent continuation](SESSION_BOOTSTRAP.md).

Admin organization 2026-11-13: the Admin is organized by job (areas in `CONTROL_AREAS`, core groups in `admin/layout.tsx`, module groups from manifests on one order scale); staff roles have one source, `identity/domain/staff-roles.ts` (ready roles by job, permission names; rbac presets derive from it), separate from member groups (`account/site-groups`). Section tab bars read the layout's filtered menu. Rules, current map, evidence and next slices: [Admin organization handoff](handoffs/ADMIN_ORGANIZATION.md).

In-store module 2026-11-13 (owner: «فروش و خدمات حضوری باید پلاگین باشد؛ پروژه ماژولار است»): `plugins/instore` is a switchable feature module that owns the shop desk's Admin surface and permission, not a second POS. Store keeps the sale, register, return, label and stock code (`store/server/counter-sales*`, `returns/counter.ts`); Forms keeps staff intake (`forms/server/counter.ts`). The module's adminPaths (`/admin/store/counter`, `/admin/store/registers`, `/admin/store/labels`, `/admin/forms/counter`), menu group (Sales area, first) and `instore.sell` cashier permission are its own; the desk APIs answer only while both `store` and `instore` are on (`moduleGuard('instore')`), the store's unified report and old receipts stay with Store. Off: menu, tabs and APIs disappear, every sale, shift, return and receipt is kept. [Decision](PLATFORM_DECISIONS.md) · [handoff](handoffs/STORE_COUNTER_SALES.md#in-store-module--2026-11-13).

Release1.7.19 (owner2026-11-13): merged PR447–454 extend the existing Forms/Identity/Catalog/Store/Billing/Wallet/Promotions/Shipping owners for repair intake and the unified shop desk. Current owner priority is recording sales and repair intake; advanced procurement, serial/warranty expansion, branches and offline sales remain proposals, not delivered capabilities. Behpardakht device integration remains deferred. Canonical AI knowledge is refreshed from14 current documents into `src/modules/ai/domain/engineering-knowledge.generated.json`, consumed by the existing engineering knowledge owner; release extraction keeps that embedded bundle and `docs/agent` while excluding local agent configuration and private runtime data. No second AI context engine or authority is introduced. [Release](../releases/1.7.19.md), [AI knowledge guide](../AI-ARCHITECTURE-FA.md).

Store omnichannel continuation: Catalog owns per-location stock/receiving/count cursors; the existing Returns owner composes atomic register/wallet refunds; Promotion owns shared channel limits; Shipping owns paid counter-to-home dispatch. Same identity, money and section guards. [Owners, migrations, executed evidence and limits](handoffs/STORE_COUNTER_SALES.md#omnichannel-continuation--featstore-omnichannel-2026-11-13).

Counter buyer and sale document 2026-11-12: buyer names follow Identity's member convention (User.name plus profileData parts) through the shared phone-customer owner; Store never writes users directly. Sale documents are one presentational component fed by Store readers; seller identity is Billing's Admin invoice profile; the public QR copy receives only public business identity. [Store desk ownership, evidence and rollout](handoffs/STORE_COUNTER_SALES.md#counter-buyer-and-official-style-invoice--2026-11-12).

Unified Store desk2026-11-12: existing Store composes Catalog reservations/code pools, Billing allocations, Wallet/Loyalty ledgers, canonical Identity, authorized Forms history and durable Inbox jobs. Cashier session locks serialize sale/close; pickup handover is proof-gated in both Store and legacy Catalog delivery APIs. Phone account resolution is a shared Identity operation; staff entry never verifies it. No-phone counter buyers remain nullable, online buyers keep their canonical account. No second POS/auth/payment/inventory system. [Store desk ownership, evidence and rollout](handoffs/STORE_COUNTER_SALES.md#unified-desk-expansion--2026-11-12).

## Release continuation — 2026-11-12

Releases1.7.16–1.7.18 extend the existing Identity/Account, Platform, Updater, AI, Cinema/Media/Ads, Store and Forms owners. The [engineering reconciliation](audits/2026-11-12-release-1.7.16-1.7.18.md) indexes the merged implementation and migration boundaries. Store owns specialist delivery, private files, product card templates and counter printing. Forms owns repair work steps, sealed device locks, staff intake, pickup codes and customer/shop receipts. The Forms header, work queue and unpaid service cards compose the same authorized counter page and POST handler. The [Forms handoff](handoffs/FORMS_AND_OPERATIONS.md#repair-counter-continuation--2026-11-12) and [form-builder spec](../specs/form-builder/SPEC.md#repair-intake-and-counter-navigation--2026-11-12) define the continuation and acceptance.

2026-11-11 Updater disk space and snapshots: `deploy/ubuntu/update-space.cjs` is the one owner of update disk checks and retention of the private sibling directories (`.mobocom-build.*`, `.package.*`), used by `self-update.sh`, `update.sh`, `package-update.sh` and the Server Panel (`updater/server/space.ts`, `/admin/updates`). Git updaters build from an exported target commit and switch the running checkout only after the candidate built (`git_build_switch`). [Spec](../specs/update-build-safety/SPEC.md#disk-space-and-snapshot-retention--2026-11-11), [handoff](handoffs/HOST_INSTALL_UPGRADE.md).

Chat agent2026-11-09: bridge0.6.7 waits through transient routing after an owned send before delivery; transient routes never bind or accept a result. Same-message receipt retries recheck nonce/deadline and never invoke generation. Selected-image and transfer-budget behavior is retained. Operator confirms0.6.7 completion. Clean server slugs are merged in PR386; the VPS web update is still required. [Evidence and rollback](handoffs/AI_CHAT_AGENT_RELIABILITY.md).

## Authorized economy AI and manual CI — owner2026-11-08

Owner request supersedes automatic PR checks: `.github/workflows/checks.yml` and browser tests are manual-only. Use scoped local evidence; no hosted dispatch per PR. Owner merges/deploys.

Explicit `economy` routing extends the existing AI owner: existing authorized connections/pools, OpenRouter `openrouter/free`, verified installed non-remote Ollama model and attested free-only OmniRoute configuration. Ordinary APIs and personal/Codex remain pinned. Only definite auth/quota/rate rejection can advance within the bounded deadline; uncertain output is never replayed. Policy revision/source binding invalidates old batches. No keys/accounts collected from third parties and no unlimited/free guarantee. Bridge0.4 offers personal DOM-only text chat adapters for ChatGPT/Gemini/Qwen/DeepSeek, images still ChatGPT; session stays in browser. [Contract](../specs/chat-web-production/ECONOMY.md), [evidence](handoffs/AI_ECONOMY.md).

2026-11-08 [Chat web bulk production](handoffs/AI_PRODUCTION.md): existing AI owns browser-driven batches/items, typed configs and versioned leases. Canonical Journal/Catalog/Site creation/revisions and Media decoding/Library own durable output; exact human prices/stock and category validation precede account usage. Text/cover/inline illustrations use explicit desktop bridge0.5 only; assistant/engineering routing unchanged, no paid fallback/cookie extraction/free-usage promise. Reviewed draft save is atomic/idempotent, failure/retry explicit and late results fenced. Additive schema/migration preserves old data. [Scenario](../specs/chat-web-production/SPEC.md).
 Recovery extends the same owner with bounded origin/panel/provider/prompt/operation receipts, whole-turn extraction and separate images in one conversation per item; fresh generation remains explicit. [Recovery contract/evidence](handoffs/AI_CHAT_RECOVERY.md).

2026-11-08 continuation: [Standard production targets](../specs/chat-web-production/STANDARD_MODELS.md) extend the existing AI batch owner. Text and image targets are explicit per batch, with API/resource consent, server-resolved encrypted credentials and pinned destination; API never resolves personal ChatGPT/Codex or falls back to another provider. Qwen/DeepSeek join the existing API registry and AI egress purpose; custom endpoints support local models. Images optionally use the dedicated OpenAI-compatible base64 image route, not text-only models or arbitrary URL downloads. One API step claims version/lease before I/O and completes through canonical draft/Media owners. Bridge0.3 uses bounded shared DOM readiness, fresh owned tabs, one send, explicit Chat selection and visible manual-login/UI failure; old stored batches remain Chat-driven. Model/provider overrides require settings.manage; section staff use only their assigned production API/model, rechecked each step. No migration, dependency, production deploy or free/unlimited claim.


2026-11-08 Editor/Chat web: AdminCrud restores canonical ContentEditor for every richtext field outside the block-driven branch, after stored-block locks. AI owns one editor-assist prompt/parser for API and an explicit personal browser transport. Private prepare/complete endpoint checks cms.posts/module/Origin/strict limits/bounded JSON and sanitizes suggestions without model calls or writes. Reviewed MV3 desktop extension uses optional single-site permissions and fresh owned Chat tabs; no cookie extraction/private API/replay/paid fallback or publication. UI changes/account limits remain; real-account access needs operator verification. [Scenario](../specs/chat-web-bridge/SPEC.md), [handoff](handoffs/CHAT_WEB_BRIDGE.md).

2026-11-08 AI resilience: canonical AI owns opt-in same-provider/model/destination credential pools (six encrypted named keys), Settings CAS/revision/audit, explicit HTTP-rejection failover under one120s deadline, versioned cooldown observations and local-only manager inbox alerts. Personal ChatGPT accepts only completed bounded JSON/SSE and never falls back to paid API. Mandatory engineering rules and all14 canonical source pins accompany each run; worker and trusted host require an actual architecture edit before validation. Existing owner-approved deployment and custom-skill limits remain. [Scenario](../specs/ai-resilience/SPEC.md), [evidence/rollout](handoffs/AI_RESILIENCE.md).

2026-11-07: Contextual AI workspace in the existing Admin Workspace reuses operational proposals inline and hands explicit drafts to the existing Builder or isolated Engineering forms. Tab-local drafts are actor/tool bound, expire after10minutes and contain a pathname without query/DOM/form capture. Handoff spends no model quota and grants no authority. Staff public ManageBar links to the same operational desk. Existing API permissions, module gates, proposal review/per-request direct grants and owner deployment approval remain. [Scenario](../specs/ai-workspace/SPEC.md), [continuation](handoffs/AI_CORE_SUPPORT_RELIABILITY.md).

2026-11-07: [AI/support/update reliability](handoffs/AI_CORE_SUPPORT_RELIABILITY.md) extends canonical AI purpose routing with secret-free configuration readiness, continuous Livechat with latest-turn/unassigned claims and human/ticket continuity, and explicit signed GitHub package download via existing updates egress. Public support never uses Admin personal quota; Claude has no hidden retry/model switch and respects the support budget. Existing Settings/Identity/Audit/queue/host verifier/backup owners, optional-module gates and owner-approved deployment remain. No schema/dependency or new shared service.

2026-11-07: [Continuous CRM engagement](handoffs/CRM_ENGAGEMENT.md) extends the existing Livechat CRM/Identity/Automation/Notification/Store owners. Closed opt-in birthday, followed-product, segment and winback journeys use serializable shared pressure, minimal already-processed AutomationEvent idempotency receipts and the canonical inbox/per-channel queue. Inbox retention cannot reset dedupe/cadence/caps. Same-process Admin/history guards require users.manage AND automation.manage; no new identity, pricing, transport or rule language. Default off; owner activates/deploys.

2026-11-07: [Dashboard service ordering](handoffs/DASHBOARD_SERVICE_ORDERING.md) composes the existing Account shell and Hosting/Store/Forms/Checkout/Billing owners. Six service families, configuration, cart, invoices and tracking stay inside the customer dashboard. A literal persisted checkout presentation marker resumes owned gateway returns; money, identity, permissions and provider authority remain unchanged. No schema/dependency or second ordering system.

2026-11-06: [Site identity and specialist homepages](handoffs/SITE_IDENTITY_HOMEPAGES.md) extends SiteConfig/Settings/history, root metadata/manifest and the existing Theme Builder. Seven ordinary editable presets compose real public feeds; `/admin/homepage` selects the existing unique home placement without deleting old documents or changing module state. Template index/document/history writes share a claimed transaction. No separate homepage/theme/settings system, schema/dependency change or default-home conversion.

2026-11-06: [Operational AI](handoffs/AI_OPERATIONS.md) with [optional single-request direct execution](handoffs/AI_DIRECT_REQUESTS.md) adds six bounded tools behind existing AI purpose routing, Identity, Settings and strict Audit. Each requester normally reviews an immutable proposal; per-tool direct grants plus explicit single-request selection may skip review. The real Journal/Page/Catalog/Store owner executes it; version/ownership claim, mutation and receipt share one transaction. Shared creation commands also serve legacy CMS. One additive proposal-history table, no autonomous scheduler, financial/payment authority or arbitrary runtime execution.

2026-11-06: [Purpose-specific AI routing](handoffs/AI_ROUTING.md) extends the same AI adapter/typed registry and canonical Settings CAS/encrypted keys/strict audit. Public support and Prompt Master have independent API routes; trusted Admin actions inherit Admin or use explicit per-purpose API/personal settings. Explicit public purposes never consume personal grants, explicit API overrides personal and errors never switch provider. No schema/dependency/new shared service.

2026-11-06: [Personal ChatGPT Admin](handoffs/CHATGPT_ADMIN.md) extends the existing AI adapter, Settings encryption/CAS/leases, Identity guards, Audit and Social AI egress. Request-local canonical Admin identity selects only that admin’s personal grant; public Livechat/Prompt Master and background calls retain the shared provider. Official OSS OAuth uses a local callback helper, signed identity and one-use PKCE; active personal failures have no paid fallback. Existing Livechat owns MoboCom-only support. No new schema/dependency/shared system; actual account access remains unverified.

2026-11-06: [AI connection and Xray continuation](handoffs/AI_CONNECTION.md) extends existing AI configuration/generation and Social egress owners. Short Gemini2.5 Flash requests explicitly avoid exhausting their answer budget in thinking; provider errors identify geographic/key/access/quota/model failures and selected direct/Xray route. Stored encrypted keys bypass form limits; failed config reads cannot save defaults. CONNECT deadlines cover response bodies. Existing allowlists, explicit per-purpose profiles, root helpers, identity and settings keys remain authoritative; no new schema/dependency or parallel AI/proxy service.

2026-11-05: [Content PDF editions](handoffs/CONTENT_PDF.md) composes existing Content publication, canonical access, Settings/history and guarded Media into native PDFKit/Vazirmatn exports. Eight typed designs and per-kind assignments/watermarks live behind the Content PDF public address; Billing invoices stay separate. No renderer service, parallel authorization/settings owner or schema change.

2026-11-04: [Configurable permalinks](handoffs/PERMALINK_MANAGEMENT.md) extends the existing Site router/Settings and shared Link/provider with typed13 content patterns, root Pages, primary-artist Music URLs, retained308 history and canonical SEO. Current module pages/guards stay authoritative; Unicode is decoded at existing HTTP-page boundaries. No parallel routing authority, schema or data rewrite.

Identity anti-bot continuation2026-11-04: the existing security policy screen and shared Settings/history/audit own human-check configuration. Public form owners ask Identity to verify a surface-bound single-use proof; trusted plugin UI consumes the extension SDK. [Scoped contract and actual evidence](handoffs/HUMAN_CHECK.md); no second auth/settings/rate-limit system.

2026-11-03: [digital files and audience pricing](handoffs/DIGITAL_CONTENT_PRICING.md) extends Store/Paywall/Account/Media with integer VIP/group price rules, private account-authorized file attachments and Prompt source gating. No parallel checkout, identity or grant owner. Runtime storage is not a release asset; scoped local validation, the production artifact gate and continuation are recorded in the handoff.

2026-11-04: [Telegram Mini App continuation](handoffs/TELEGRAM_MINIAPP.md) is a presentation client of existing Site/Identity/Account/Store services. Studio flags, canonical current-user policy, public closed-section projection and existing financial/file guards remain authoritative; no second account/catalogue/checkout, schema or shared platform service.

2026-11-02: [custom groups and popup audiences](handoffs/USER_GROUPS_POPUPS.md) continue Claude's partial Account/site-group implementation. Additive expiring custom memberships, benefits, owner-scoped audiences and product prices compose existing Identity/Membership/Store/Settings/Search/Media/Popups owners. Groups never grant staff standing. Item audience/prices/audit commit together, album saves preserve independent track limits, and public discovery omits limited items/sections. Existing role/VIP/CRM/forum catalogue keys remain; no second authentication, permission resolver, popup system or group promotion engine.

2026-11-05: [manual import values and clean slugs](handoffs/IMPORTS_LAUNCH.md#manual-values-and-clean-slugs--2026-11-05) extend existing Imports settings/items/engine/adapters. Optional bounded bindings choose fixed values or exact per-source maps; server-owned paged lookup definitions resolve scoped IDs and selected records are checked again in existing owner transactions. No second taxonomy, queue, identity or writer; schema/URLs stay intact. The fresh wizard requires explicit unknown-relation creation; absent saved settings retain legacy behavior. New slugs strip addresses and configured/inferred source branding, while private provenance remains.

2026-11-02: [profile import destinations](handoffs/IMPORTS_LAUNCH.md#profile-destinations--2026-11-02) extend Imports with public PromptTemplate, central Celebrity and BusinessProfile adapters. Existing owner facades perform serializable profile writes with strict transactional audit, identity links and conditional rollback; canonical current section permissions are rechecked in the transaction. Reuse the same queue/Library/provenance; private generations, human accounts, representative claims and trust evidence are outside this importer. No new schema or parallel shared service.

2026-11-01: [browser host setup](handoffs/HOST_INSTALL_UPGRADE.md#browser-host-setup-follow-up--2026-11-01) composes Installer with the existing Server Panel domain/certificate and Updater/backup owners. Private temporary HTTPS/fresh first-owner authority precede canonical URL/admin creation; root tools stay fixed and signed. No second operation service/schema/identity or implicit source replacement.

2026-11-01: [Prompt Master](handoffs/PROMPT_MASTER.md) adds the `prompts` domain behind optional `prompt-master`. Public templates and private canonical-user generations are separate projections. Optional bounded showcase metadata pairs public prompts with shared Media samples or inert text/allowlisted web compositions; no arbitrary code execution or parallel Media storage. The illustrated library and WEB kind extend this same owner. Existing AI provider, identity/section guards, Control Plane, vocabulary, navigation, maintenance, Content/Search/Favorites and Audit remain authoritative. No private input/history is indexed; AI requires explicit member consent and defaults off. See the handoff for contracts, additive migration, actual local evidence and release limits.

#2026-10-31: [signed web packages](handoffs/WEB_PACKAGE_UPDATES.md) extend the existing Installer/Updater/Server Panel/host-backup owners with one-command release media and private browser upgrades without destination GitHub/Git. Root-pinned publisher trust, canonical identity/guards/origin, shared update lock/state and preserved data remain; no parallel deployment daemon, public upload store or unrestricted root execution.

 MoboCom Reference Architecture — mandate adoption 2026-10-10

2026-10-31 launch continuation: Imports retains existing adapters/jobs/Operations/Library; Magazine's HTML compatibility path never replaces an authoritative block document. Preview/apply/undo and an in-transaction legacy-format claim protect later block conversion while selected metadata remains writable. New content-job metadata chooses draft; historical jobs retain their saved semantics. [Evidence and PR continuation](handoffs/IMPORTS_LAUNCH.md), [operator guide](../BULK_IMPORT.md). No second writer/queue or schema added by this slice.

2026-10-31: [web operations](handoffs/WEB_OPERATIONS.md) extends existing Installer/Server Panel/Notifications backup/Updater owners. Fresh-install capability and cross-instance first-owner claim are separate from installed-site password/TOTP-bound server authority. Manual backup and update entry points compose existing services behind ServerShell; private bounded PEM uses a restricted root helper, not a general shell. Header hover measures nested entries in rail coordinates. No new operations schema or parallel registry; local evidence and target-host limits are explicit in the handoff.

2026-10-30: [editorial styles, groups, activity degrees and specialists](handoffs/EDITOR_GROUPS_EXPERTS.md) continues existing Editor/Journal/Identity/Forum/Forms/Store owners. Article templates are neither authored nor applied: historical bodies remain readable, layout documents are inactive archives. Safe BBCode is the second exact dependency-free domain codec. Activity degrees remain display-only; canonical authority stays section-scoped/global through the staff guard. Form and Order specialists use claimed private held work, not another queue; occupied Role deletion is also forbidden by FK. Two incremental migrations and exact local evidence/rollback are in the handoff.

2026-10-27: artist URL editing extends Celebrities, with additive CelebritySlugAlias for permanent redirects/reserved old addresses. Music/Cinema remain profile/work owners; public visibility is unchanged. Product-feedback filters extend the existing Catalog Admin GET/PATCH, with native themed controls and obsolete-read guards. [Current implementation, executed evidence and migration](handoffs/ARTIST_SLUGS_PRODUCT_FEEDBACK.md).

2026-10-26: canonical Journal body proposals extend PostEditProposal, not a new
draft system. Editor exposes shared validation/rendering; Journal retains exact
live/proposal claims, metadata merge and the existing decision/history/outbox.
Public/cached article view increments share Journal's atomic metric writer and
preserve the editable clock, so visits cannot invalidate a pending body proposal.
The same scoped workspace styles pages/articles and the existing Classic/Admin
fallback. [Contracts, current evidence and rollback](handoffs/JOURNAL_BLOCK_PROPOSALS.md).

2026-10-23 continuation: Journal publication intents use Operations/Inbox;
Media owns opt-in compatible AAC derivatives behind its existing Library address;
Livechat/Maintenance extend the same Settings/ContentRevision adapter. The UI
directory names21 configuration history owners without a second permission
resolver. Current Graphify/tooling and exact validation/limits are in the
[reliability continuation](handoffs/RELIABILITY_MEDIA_ADMIN.md). Preserve the
original module owners and protected public presentation.

This is the canonical architecture, extended from v4 against the current repository. It defines invariants and target contracts, not an instruction to rename directories or a claim that all capabilities are implemented.

## Whole-site quality contract — adopted 2026-10-25

[Whole-site quality](WHOLE_SITE_QUALITY_STANDARD.md) extends this architecture with
the affected feature's owner, typed relationships, Admin/public information
hierarchy, configuration, trust boundaries and executed acceptance evidence.
Use existing owners, SDS/MoboCom tokens and domain-specific forms. Its optional
[execution brief](WHOLE_SITE_EXECUTION_PROMPT.md) starts a broad audit only when
requested; normal authorized slices continue through existing workflows.
Existing decisions, public designs, data and permissions remain authoritative.
[Integration and continuation](handoffs/ARCHITECTURE_KIT.md) record scope and
validation; adopting requirements does not upgrade product maturity.

Read root instructions → [owner decisions](PLATFORM_DECISIONS.md) → relevant sections here → [focused evolution contracts](contracts/platform-evolution.md). Consult the [domain matrix](DOMAIN_CAPABILITY_MATRIX.md) and [roadmap](IMPLEMENTATION_ROADMAP.md) for actual evidence and next slices. Frontend work follows [SDS + React Doctor + browser quality](FRONTEND_QUALITY.md). [Adoption ADR](adr/2026-10-10-platform-mandate.md) records reconciliation; the exact owner attachment is archived once under `requirements/`. Do not load the whole mandate for routine tasks.

Protected public visuals: Homepage, Magazine, Music, Cinema (Movies/TV Series), Games, Software, Store and Community. Preserve URLs, SEO, data, permission keys and established workflows. Admin is also a first-class product. Software joins the target domains; CRM remains integrated, while VPN/reseller/marketplace stay off-focus and switchable.

## Connected content management

The [authoring tools/member lists continuation](handoffs/AUTHORING_TOOLS_MEMBER_LISTS.md) extends existing collection scheduling, canonical Editor patterns/locks, detail-page list adapters and five audited configuration-history owners. Keep original specialist records, exact section permissions and Control Plane policies; configuration history never rewinds lifecycle, secrets, money or ownership.

Module blocks and five portal-settings forms continue through [the 2026-10-19 handoff](handoffs/MODULE_BLOCKS_SETTINGS_HISTORY.md). Seven owners contribute ten schemas to the existing Editor registry; serializable browser descriptors, guarded public-only selection/preview and live bounded ItemCards rendering preserve canonical documents and disabled-owner data. Journal/Cinema/Music/Games/Software retain their existing setting keys, normalizers and guards while composing ContentRevision for sparse/versioned atomic saves and restore. Complete block JSON is retained and validated on restore; do not rebuild a block, media, settings or permissions registry.

Continue [the content-management handoff](handoffs/CONTENT_MANAGEMENT.md) for import edit protection, relationship/catalogue revisions, owner-case completion, content-profile aliases/merges and Cinema follow/player controls. They compose existing owners: Imports keeps provenance in its records; ContentRevision snapshots restore through Site/Catalog/Media; Moderation records an owner decision without granting authority; CinemaPerson/MusicArtist aliases are not human identities. Favorites, inbox and bounded publication jobs remain shared services. Configurable display/feature behavior belongs in the existing typed Cinema/Music settings and forms; identity, money and schema invariants are never an unrestricted Admin table editor. Preserve old URLs/snapshots/jobs and the existing protected compositions.

The [authoring/operations continuation](handoffs/AUTHORING_OPERATIONS.md) adds atomic owner restore+revision+audit, immutable moderation rounds, canonical rich-text v2 tables/semantic formatting, backward-compatible search ordering/dimensions and typed General/Forum settings history. Keep the same Content/Moderation/Editor/Search/Reviews/Settings/Forum addresses and section guards. Requeue is an owner decision; settings history excludes secrets/unknown fields; no generic resolver or table editor is introduced. The handoff records additive migrations, measured local limits and actual browser/PostgreSQL evidence.

## Forms, held work and platform safety

Automation (`src/modules/automation`, permission `automation.manage`) is the one owner of rules that run by themselves; other modules announce events with `emitAutomation` and the engine changes their data only through their own owners (handoff: Automation section of `docs/agent/handoffs/FORMS_AND_OPERATIONS.md`).

The form builder (`src/modules/forms`) is the one owner of forms, their answers, paid forms and appointments; it charges through the site's checkout and never beside it. Read `docs/agent/handoffs/FORMS_AND_OPERATIONS.md` before touching forms, staff queues, ticket ownership, SMS limits or sign-in limits.

Invoice presentation stays in Billing: the existing invoice override or canonical Site wordmark/mark is resolved once for standard, official and native-PDF invoices. Admin stores only its explicit override; presentation does not change money or history. Continue [invoice branding](handoffs/INVOICE_BRANDING.md) for verified PDF/print behavior and local-image limits; do not create a second branding or invoice owner.

<!-- mobocom-business-architecture:start -->
## Business experiences — canonical ownership

The optional **businesses** module composes existing platform services for external businesses, existing internal sellers and MoboCom's own store. It requires **reviews**, defaults OFF, has its own **businesses.manage** permission and uses canonical section managers, maintenance and Admin Control Plane. Seller profiles do not implicitly activate Marketplace.

- **BusinessProfile** owns profile metadata and stable kind/slug/domain/SellerId; identity bindings are immutable after creation. Representatives use the canonical UserId and explicit reviewed assignment, never a claimed email/domain alone.
- **BusinessRequest** owns moderated SUGGESTION/CLAIM intake, canonical requester/reviewer UserId and private decision history; it is not another review or identity system. Approval is current `businesses.manage`, serializable status claim + strict audit. A representative cannot approve their own claim; domain/email input never grants authority. `allow-suggestions` / `allow-claims` use existing module settings.
- EXTERNAL and SITE use original ItemReview/Score/Helpful/Stat; SELLER uses original SellerReview, delivered-order eligibility and reply owner. Never copy historical seller reviews into ItemReview or add another review/account/scoring system.
- Public business scores count APPROVED only; preserve legacy content rating behavior. An identical repeat retains approval/reply/helpful history; real rating/body/date/dimension changes re-enter the configured review process.
- External self-reporting never proves purchase. SITE evidence comes from the member's own paid/delivered Order; SELLER requires that member's paid/delivered order containing the bound SellerId. Representatives reply only; they cannot moderate customer experiences.
- Reports extend the existing CommunityReport owner with explicit business/ItemReview/SellerReview bindings. Existing community queues and decisions exclude those targets; current businesses.manage independently decides them with private reasons, status claims and strict audit. Reporting alone never hides an experience; an explicit hide refuses a changed review snapshot.
- BusinessPurchaseProof stores private evidence workflow metadata against the original EXTERNAL ItemReview and canonical author/reviewer UserIds. Shared private-image primitives are extracted from support attachments, under storage/business-proofs, never public Media. Only author/current businesses.manage may download; independent acknowledged review supplies a distinct «مدرک خرید بررسی‌شده» fact bound to content/dimensions/date digest. Public projection must match that digest too. Real edits invalidate it; identical retries/replies preserve it; withdrawal/revocation removes it. No external MoboCom purchase inference or public proof/decision metadata.
- businesses module1.1.0 adds allow-reports/allow-purchase-proofs in the existing Admin Control Plane. Disabling intake preserves history/withdrawal; disabling the module denies routes and keeps data. Private member activity and paginated trust queues remain on existing business pages, not a parallel moderation or file catalog.
- A waiting business experience is decided only on /admin/businesses. The general review queue and its badge leave business out (one filter in the reviews owner); the staff overview has its own source **business-experiences** (module businesses, businesses.manage) that reads the owner's waitingForModeration and links there, without yes/no buttons.
- Public module address: src/modules/businesses/server/businesses.ts. Routes: /businesses, /businesses/[slug], private /businesses/activity, /admin/businesses, /api/businesses and /api/admin/businesses; helpful votes retain the existing engagement API. Generic review creation/moderation cannot bypass business policy.
- Additive migrations **20261223120000_business_experiences** and **20270102120000_business_requests** is in the release manifest. Preserve both Prisma schemas, existing reviews/orders and protected public designs; use shared SiteHeader/SiteFooter and SDS/MoboCom tokens.
- Additive migration **20270103120000_business_trust** extends reports and introduces private evidence metadata, with canonical FKs, distinct target/state/file/independent-review constraints and pending-only uniqueness. Both schemas/release manifest stay aligned; original reports/reviews/orders are preserved.

Implementation maturity, executed evidence, current source checkout and remaining slices are recorded once in [Business experiences handoff](handoffs/BUSINESS_EXPERIENCES.md). The feature is PARTIAL, not a production-readiness claim. Read that document before coding; a checkout without these files does not prove the capability is missing.
<!-- mobocom-business-architecture:end -->

Business public presentation uses the full responsive site shell, existing SDS/MoboCom theme tokens and scoped `BusinessExperience.module.css`; server-only compositions under `components/businesses` consume the same public owner. Search/filter/pagination remain URL-based. Current design scope/evidence: [business handoff](handoffs/BUSINESS_EXPERIENCES.md#wide-public-presentation--2026-10-16).

## 1. High-level architecture

[MoboCom Premium Design](../../.agents/skills/mobocom-premium-design/SKILL.md) is the project entrypoint for visual and interaction work. It routes into the existing [SDS design system and frontend acceptance](FRONTEND_QUALITY.md), including real browser evidence for material changes. Presentation stays within the owning feature or shared UI layer and uses the existing theme, permission and API boundaries.

```text
Clients
├─ Public Web
├─ Admin Web
├─ Future Web Apps
├─ Future Mobile Apps
└─ External Integrations
        │
        ▼
Application/API Boundary
├─ Web/BFF routes
├─ Versioned Public/Mobile API
├─ Realtime Gateway abstraction
└─ Webhooks
        │
        ▼
┌──────────────────────────── MoboCom Modular Monolith ────────────────────────────┐
│                                                                                 │
│ Specialist Modules                                                             │
│ CMS/Magazine | CRM | Music | Cinema | Games | Software | Community | Store ... │
│                                                                                 │
├──────────────────────────── Platform Services ───────────────────────────────────┤
│ Identity | AuthZ | Settings | Modules | Extensions | Themes | Flags | Entities  │
│ Events | Outbox | Jobs | Search | Notify | Media | Moderation | Audit | SEO      │
│ Analytics | i18n | Entitlements | Billing contracts | Observability             │
├──────────────────────────── Infrastructure Adapters ──────────────────────────────┤
│ DB | Cache | Queue | Storage | Email | Push | Search | Payments | AI | Hosting  │
└─────────────────────────────────────────────────────────────────────────────────┘
```

Default: one deployable application with hard internal boundaries.

## 2. Dependency direction

Conceptually:

```text
Presentation → Application → Domain
                    │
                    ▼
            Ports / Contracts
                    ▲
                    │
             Infrastructure
```

Allowed:

```text
Specialist Module → Platform public contract
Specialist Module → external provider through a port
Module A → Module B public integration contract (sparingly)
Module A → domain event → Module B handler
```

Disallowed:

```text
Module A → Module B private repository/table implementation
Theme → business repository
Plugin → arbitrary private internals
Core → optional module at boot time
```


## 2A. Machine-enforced architecture

Architecture rules are not only documentation. Important boundaries should be enforced automatically.

Use:

- TypeScript strictness for type contracts;
- dependency-cruiser / existing `arch:check` for dependency direction and cycles;
- Opengrep custom rules for prohibited code/security patterns;
- oasdiff for public API compatibility;
- Pact for independent consumer/provider contracts;
- tests for module lifecycle, identity and extension compatibility.

Initial architecture rules may start as warnings if legacy code already violates them. Tighten to errors after the canonical path is established. Do not make CI permanently red because of historical debt unrelated to the current change.

## 3. Core does not depend on optional modules

Platform Core must boot with optional modules disabled.

Core may know generic extension contracts. It must not import an optional product module merely to start.

## 4. Registries

Prefer small validated registries over giant switch statements.

Potential registries:

- ModuleRegistry
- ExtensionRegistry
- ThemeRegistry
- SettingsRegistry
- PermissionRegistry
- FeatureFlagRegistry
- SearchProviderRegistry
- NotificationRegistry
- EntityResolverRegistry
- AdminNavigationRegistry
- ProviderRegistry

At startup or activation, validate:

- duplicate IDs;
- dependency cycles;
- missing required capabilities;
- invalid version ranges;
- invalid settings schemas;
- permission collisions;
- invalid extension slots.

## 5. Module manifest

Conceptual example only:

```ts
interface ModuleManifest {
  id: string;
  version: string;
  platform: string;              // compatible platform range
  requires?: string[];
  optional?: string[];
  permissions?: string[];
  settings?: SettingSchema[];
  capabilities?: string[];
}
```

Do not add manifest fields with no real consumer.

## 6. Module lifecycle and Admin contributions

Target: DISCOVERED → PACKAGE_VALIDATED → INSTALLED → INACTIVE → ACTIVATING → ACTIVE → DEACTIVATING → INACTIVE; only inactive packages uninstall. Installation and activation are separate; current uploaded packages already default to inactive. Extend existing packages/effective extension state with claimed operation IDs, idempotency, compatibility/dependency validation, failure/recovery records and compensation. Maintenance remains a separate section policy.

Activation registers validated typed contributions through the current host registry: navigation/pages/settings/widgets/permissions/context actions/blocks/events/jobs/import-export/automation/analytics/theme options. Only add fields with real consumers. Deactivation withdraws effective UI and server access, invalidates caches and reconciles jobs/handlers without losing data or stranding money. Core keeps the recovery path; protect mandatory dependencies. Uninstall removes runtime registrations/code; purge is a separate explicit privileged operation.

Operations supports required modules at a job's dispatch and effect
checkpoints using the current Extensions state. Jobs that pause release
their lease and retain their schedule, payload and retry history.
[Cinema worker evidence](handoffs/COMMERCIAL_MODULARITY.md#cinema-queue-lifecycle-with-optional-modules).
Inbox transport deferral and digest filtering also use effective module
state for historical Cinema follow notices. The stored notice kind and
dedupe namespaces identify the existing producers.
[Cinema delivery evidence](handoffs/COMMERCIAL_MODULARITY.md#cinema-notification-delivery-with-optional-modules).
The Cinema episode worker checks effective availability before admitting
a recipient. The existing airing cursor and Inbox write commit together.
[Episode producer evidence](handoffs/COMMERCIAL_MODULARITY.md#scheduled-episode-announcements-while-modules-are-optional).

Declarative packages execute validated host capabilities. Trusted code requires review and ordinary build/migration/restart/deployment; uploaded TypeScript does not create Next routes dynamically. An interface is not a sandbox: untrusted executable extensions need actual isolation. See [contract §1](contracts/platform-evolution.md#1-modules-packages-and-dynamic-admin) for acceptance and security.

## 7. CMS architecture

Generic CMS capabilities belong to shared CMS domain rather than every specialist module:

```text
CMS
├─ Page
├─ Navigation/Menu
├─ Taxonomy
├─ Content Model Registry
├─ Custom Fields
├─ Revision
├─ Editorial Workflow
├─ Page/Block Builder
├─ Forms
├─ Redirects
└─ SEO integration
```

Specialist modules keep typed canonical domain entities.

Navigation extends the existing Site Studio `site.config.v1` and section `site.megamenu.v1` documents. Header/footer trees, independent footer lists and section custom trees are presentation; canonical Magazine/Store/specialist/Forum taxonomies keep their CRUD, IDs, URLs and section permissions. Hidden ancestors prune the whole public branch without deleting data or changing access. Forum menu sources use the canonical guest visibility resolver. Settings writes use revision claims and transactional audit; rendering checks the section document revision before reusing a cached tree. Contracts, Admin paths, verification and continuation: [navigation control](handoffs/NAVIGATION_CONTROL.md).

Site Studio's Public Text tab owns the default MoboCom footer introduction
and support-card copy through the existing SiteConfig copy map. Footer-only
keys take precedence over older shared copy values. The public footer and the
draft text preview use the same fallback, and SiteConfig history handles
reset and restore. [Managed copy contract](../specs/visual-site-studio/SPEC.md#managed-copy-for-the-default-footer).

A generic Article may be CMS/Publishing. A Movie is Cinema, not a generic custom-content row unless product architecture explicitly chooses otherwise.

Pages and magazine articles use the canonical editor document and revision services. A legacy conversion stays a preview through edits until its explicit first save; omitted parts must be disclosed before acceptance, and autosave resumes only after success. Direction precedence belongs to the editor domain (`resolveTextDirection`), shared by the editing view and public renderer: paragraph choice → block choice → first Unicode letter → page default. See [editor architecture](../editor/ARCHITECTURE.md) for the storage contract and regression checks.

CMS Pages default to drafts; explicit publication stays in the existing Pages review flow. Page writes and restores claim the Page timestamp and atomically retain known typed layout settings in existing ContentRevision metadata; legacy snapshots preserve current layout and builder-document history stays independent. Public descriptions compose live builder and canonical body text through the existing SEO owner. [Contracts, executed evidence and continuation](handoffs/PAGE_LIFECYCLE.md).

Editorial media extends existing Editor/Library/Downloads and the shared written-content mount: canonical video/audio/embed blocks, Classic/lightweight HTML adapters and the single dependency-free shared media codec. Inline VideoPlayer uses focused keyboard scope; standalone audio is presentation without another catalogue/queue. Hosted-player URLs are normalized to exact approved origins, with matching CSP and no server fetch by default. [Contracts, validation and continuation](handoffs/EDITOR_MEDIA.md).

## 8. CRM architecture

```text
CRM
├─ Contact
├─ Organization
├─ Lead
├─ Deal/Opportunity
├─ Pipeline/Stage
├─ Activity
├─ Task
├─ Note
├─ Segment
├─ Custom Fields
├─ Assignment
├─ Consent/Preferences
└─ Timeline references
```

Identity link:

```text
User Account 0..1 ───── 0..1 Contact link
```

Do not merge auth identity and CRM contact lifecycle by accident.


## 9A. Unified Identity & Social Platform invariant — critical

MoboCom has exactly **one canonical human account identity** across the entire platform and all future first-party clients.

Mobile/email code entry extends the existing NextAuth JWT providers, User, OtpCode and SMS/SMTP owners. Email verification binds its issuance identity; it never merges entered contacts. Shared atomic expiry/attempt/consumption and current security-policy claims preserve TOTP, standing, permissions and legacy credentials. Configured delivery is required in production. Continue the [passwordless handoff](handoffs/PASSWORDLESS_ENTRY.md), including migration, actual evidence and remaining provider activation; do not add another authentication or token store.

```text
Canonical MoboCom Identity
├─ UserId (stable platform identifier)
├─ Authentication / credentials
├─ Sessions
├─ Devices
├─ MFA / recovery
├─ Account status
├─ Privacy/security policy
└─ Profile reference
        │
        ├─ CMS / Magazine
        ├─ CRM link
        ├─ Music
        ├─ Cinema
        ├─ Games
        ├─ Community
        ├─ Store
        ├─ Support
        ├─ Hosting
        ├─ AI
        └─ Future Messenger / Mobile / Desktop apps
```

Never introduce parallel account identities such as `MessengerUser`, `ForumUser`, `MusicUser` or `StoreUser` as independent login/account records.

Domain-specific profile/settings records are allowed and should reference the canonical `UserId`, for example:

```text
ArtistProfile.userId
SellerProfile.userId
CommunityMemberSettings.userId
MessengerPreferences.userId
```

The member avatar belongs to Identity `UserProfile`. Dashboard and Forum saves use `updateUserProfile`; ForumProfile is a compatibility mirror, never a higher-priority picture source. Keep legacy profile/forum media URLs. Existing NextAuth session refresh/broadcast carries picture changes to open account shells; no second avatar store or browser identity bus. Scoped implementation, evidence and limits: [shared avatar and Admin controls](handoffs/UNIFIED_AVATAR_ADMIN_CONTROLS.md).

Human bylines, review cards and customer portraits must carry the canonical picture through both layers: select `userProfile.avatar` plus the existing Telegram fallback, project it with Identity `pictureOf`, then render the photo before the initial. A working header does not prove its readers are connected. Journal landing/archive cards, external/site/seller experiences, guarded user/customer/invoice/recurring/ticket reads and the reseller shell follow this contract. Match the actual UserId; never assign a picture by matching a display name, email or business logo. Team/bot icons and CRM/business/catalog entities retain their separate meaning. Registered regression: `member-avatar-surfaces`; exact browser coverage remains in the same handoff.

### Identity vs CRM

CRM `Contact` is not the authentication identity.

- A Contact may exist without a registered account.
- A User may exist without a CRM Contact.
- When linked, CRM stores an explicit stable reference to canonical `UserId`.
- CRM lifecycle, consent and sales state must not mutate authentication identity by accident.

### Social graph and safety

Platform-level social primitives should use canonical `UserId` where semantics match:

- follow relationships;
- block/mute policies;
- profile visibility;
- notification preferences;
- device/session management.

Do not force distinct concepts into one table merely because they reference users. `Follow`, `Block`, `Contact`, `ConversationMember` and `Entitlement` remain separate domain concepts.

### Messenger future-proofing

Messenger must consume the same identity rather than create accounts.

Messenger may own:

- conversations/channels;
- memberships;
- messages;
- reactions/replies;
- read/delivery receipts;
- typing/presence;
- messenger-specific preferences;
- call state later.

But all human membership references point to canonical MoboCom `UserId`.

Identity APIs/events are long-lived compatibility surfaces because web apps, mobile apps, Messenger and plugins may depend on them.

Disabling or uninstalling an optional module must never delete the canonical account.

## 9. Entity ownership and references

One mutable concept has one canonical owner.

Examples:

```text
Identity    User/Profile
CMS         Page/ContentType/Taxonomy
CRM         Contact/Deal/Pipeline
Music       Artist/Album/Track/Playlist
Cinema      Movie/Series/Season/Episode/Person
Games       Game/Edition/Platform
Community   Forum/Topic/Post/Club
Commerce    Product/Variant/Cart/Order/Fulfillment
Events      Event/RSVP
Media       Asset
```

Other modules reference by explicit typed relations for high-value paths or a stable entity-reference abstraction for generic cross-module features.

Transaction snapshots are legitimate copies when immutability is required (e.g. order line title/price at purchase time).

### Shared public media catalog

`src/modules/media/server/library.ts` owns logical asset/folder/transfer metadata, composing existing Site covers, Downloads chunk/range storage, Imports image dedupe, canonical Identity/Settings/Audit and Operations queue. It is the public library address; never duplicate storage or jobs. Rename/move/archive preserve published URLs/bytes; private uploads stay excluded. New bulk jobs opt out server-side unless explicitly checked; historical jobs retain prior behavior. Continue [Media library](handoffs/MEDIA_LIBRARY.md) for contracts, authority fencing, migrations, UI and bounded evidence.

Import copying distinguishes permanent invalid/refused images from temporary source outages through the existing typed Media/Library errors. Invalid incoming replacements never become a new cover and cannot erase an old cover/gallery; transient fallback and explicit copy opt-out preserve the source. The existing built-in scheduler drains Media jobs by default; external cron replaces it only when disabled. Current local release verification and live IMDb limitation: [Content authoring closeout](handoffs/CONTENT_AUTHORING.md#release-closeout--2026-10-17).

Connected authoring extends those owners: new transfers capture a guarded Downloads destination and matching Library folder tree; existing files are never moved. Canonical Taxonomy terms may map/inherit a content field, projected by the content owner in its save transaction. Cinema owns fixed-host public IMDb pages, a separately attributed/configurable Cinemeta details fallback, exact-ID basic search and optional API adapters behind the same metadata facade/Admin source/copy settings. `cinemetaFallback` defaults on for the requested keyless details flow; off retains direct-page/basic-only behavior. Only supplied fields are returned; known same-name cast photos/roles survive name-only replacement. Search-only results remain explicitly incomplete. It never publishes, invents credits/photos or labels TMDb votes as IMDb ratings; copies compose Media's existing queue, not another downloader. New movies use `download/movie`, legacy film destinations remain valid. Site owns excerpt composition; specialist HTML uses the shared editorial sanitizer/editor. Exact contracts, current live-provider limits and verified scope: [Content authoring](handoffs/CONTENT_AUTHORING.md).

Independent Cinema people management extends `CinemaPerson` through `cinema/server/person-admin.ts`, never a separate actor/director registry. Existing `cinema.manage` owns `/admin/cinema/people` and its API; shared Media/ContentEditor/Identity/Audit remain authoritative. Display-name edits preserve the immutable matching key and historical credits. Versioned saves and automatic photo promotion use claims; manual portrait locks include cleared images. Public profiles still require a published credit and title portraits reuse the canonical person. [Profile contracts/evidence](handoffs/CINEMA_PEOPLE_ADMIN.md).

Cinema discovery extends the same catalogue and people/credits: exact CAST/DIRECTOR filters compose with existing public filters, and bounded anonymous name suggestions project only public people. Dedicated scoped browse presentation avoids homepage column rules. Person shelves show accurate published role totals and link bounded previews to complete paged catalogue queries; directory work counts are distinct across roles. No new registry, storage, identity or schema. [Contracts and scoped evidence](handoffs/CINEMA_DISCOVERY.md).

Independent Music profile management uses existing `MusicArtist` through `media/server/admin.ts`, with `/admin/music/artists` and legacy library redirects. Preserve manager/own-author permissions, artist IDs/slugs, album/track FKs and standalone public visibility. Shared Library, ContentEditor, revisions, bulk operations and transactional Audit remain the owners; the new form claims updatedAt and retains typing on409. Cinema/Music share presentation only, not authorization or identity rules. [Contracts, import-matching limits and executed evidence](handoffs/MUSIC_ARTIST_PROFILES.md).

Cinema's `peoplePhotos` option (default on, independent of `copyImages`) reuses canonical person images, then fills missing actors/directors through exact title/role/name relationships in public Wikidata and exact person-ID public IMDb suggestions. Ambiguous/missing identities never become guessed photos. Existing provider/local images win, plain autofill may fill an existing cast row's empty photo, and canonical credit persistence/Media handles the rest. Photo outages are partial metadata with warnings; no duplicate people registry, image queue or provider-specific storage. [Verified photo scope and limits](handoffs/CONTENT_AUTHORING.md#keyless-actordirector-photos--2026-10-17).

Connected hosts and ZIP/RAR editing compose the existing Server Panel Downloads owner and `DownloadJob` through that library, retaining `serverGate` and its encrypted storage settings. Remote public references stay live; explicit local copies and verified archive versions join the same catalog. Private archive validation/materialization, current worker authority and transactional settings parts remain behind `server-panel/server/downloads.ts`; no second storage registry, credential store or queue. See the same continuation for tool prerequisites, bounded extraction and original-file preservation.

## 10. Extension architecture

Three extension levels:

```text
Platform Plugin
  └─ can target platform capabilities and multiple modules

Module Plugin
  └─ targets declared extension points of one/few modules

Provider Adapter
  └─ implements payment, email, AI, hosting, storage, etc. port
```

Extension code should compile against **public extension contracts**, not filesystem-private implementation.

### Extension API version

Maintain an extension API compatibility version independent from marketing/app version when useful.

Example:

```text
Platform 2.4.0
Extension API 2
Plugin requires Extension API >=2 <3
```

This avoids breaking all plugins for every product release.

## 11. UI extension slots

Use explicit slots rather than DOM monkey-patching.

Examples:

```text
admin.sidebar
admin.dashboard.widget
music.track.actions
music.artist.sidebar
cinema.title.actions
community.topic.actions
store.product.after-summary
crm.contact.sidebar
```

Slots need typed props/contracts and permission awareness.

Avoid hundreds of unstable slots. Add extension points where real use-cases exist.

## 12. Theme architecture

```text
Semantic Tokens
      ↓
Primitives
      ↓
Compositions
      ↓
Domain Components
      ↓
Layouts / Pages
```

Theme resolution:

```text
module/section assigned theme
    ↓ fallback
site default theme
    ↓ fallback
core/base theme
```

A theme controls presentation. Modules own business behavior. The registry
keeps Unified designs for the whole site and declares the compatible target
for each bundled Section design. Site Studio assigns themes to Business
Experiences, Journal, Music, Cinema, Games, Software, Forum, Store, Community,
Account, Support, Cloud, Pay Merchant, CRM, Retail, Repair and Admin through
the existing SiteConfig history.
Each layout applies semantic tokens at its own boundary. Businesses
and Journal scope content between the shared header and footer. Music, Cinema,
Games and Software apply their palettes to catalog content in the shared media shell and
the placed Builder landing. Forum uses the same content boundary for the board,
categories, topics, editor and optional landing. Community uses its own
scope for the directory, feeds, posts and member profile. Identity owns
the canonical address and the disposition when Community is disabled.
The shared navigation, persistent music player and standalone Watch
player use the Unified palette. Store scopes the
public catalogue and product content, including local Builder paths.
Checkout and the buyer's private dashboard retain their own scopes.
Account scopes its whole shell, including the menu and mobile drawer, and keeps explicit Builder
styles inside that shell. Support scopes the Core ticket center only.
Without its own assignment it inherits the active Account palette.
Operations reads Section assignment status through the Packages resolver under
the existing Control Center permission. The report distinguishes inheritance,
compatibility or entitlement fallback, and source read failures. Studio remains
the owner-facing destination for changes. [Control Center evidence](handoffs/PLATFORM_INTEGRATION.md#section-theme-status-in-the-control-center).
Thrown failures in optional Section or package-layer rendering fall back in
the owning frame. The existing runtime error snapshot retains sampled scope
and time for the Control Center. [Runtime and redaction evidence](handoffs/PLATFORM_INTEGRATION.md#contained-appearance-runtime-failures).
The browser checks active section inline styling and the package stylesheet
through their mounted DOM owners. Operations accepts the fixed scope and
displays the process-local observation alongside the separate server
fallback history. [Browser evidence](handoffs/PLATFORM_INTEGRATION.md#browser-observations-for-theme-layers).
The same Control Center uses the Updater's recorded release check and the
Repository client's saved signed license evidence. It presents freshness
and local evidence under the existing Settings guard.
[Commercial health](handoffs/PLATFORM_INTEGRATION.md#saved-commercial-health-in-the-control-center).
Operations also samples local filesystem capacity at the site's data directory,
the Downloads root and the in-app backup directory, using their existing
owner configuration. Each read is bounded and returns capacity without
disclosing the path.
[Filesystem health](handoffs/PLATFORM_INTEGRATION.md#filesystem-capacity-in-the-control-center).
Cloud and Pay Merchant apply theme tokens after
their workspace guards allow the private shell. The public Pay checkout still
uses the terminal's own branding. Admin applies its tokens on the authenticated
shell and its permission-filtered navigation. CRM applies its palette inside
that shell and inherits from Admin when unassigned. Retail scopes the cashier,
returns, registers and labels. Repair scopes intake and public tracking.
Repair invoices continue through the cashier's presentation and policies.
The Core recovery document and
its sign-in continuation remain independent. An absent or incompatible assignment inherits
the Unified design. Each additional target must demonstrate its own fallback and
rollback. [Assignment scenario](../specs/section-theme-assignments/SPEC.md) · [Platform contract](contracts/platform-evolution.md#2-independent-module-themes)

An administrator can import a Section palette from a local declarative ZIP.
The package store records host admission and keeps its target fixed. The
same SiteConfig assignment may refer to a bundled design or an eligible
local package. Preferences and installation have separate owners. Public
rendering reads only the referenced package and inherits if admission or
compatibility fails. The Admin layout resolves its theme on the server
and sends the palette to the existing interactive shell.
Package assets and Unified theme selection exclude Section palettes.
Studio history restores assignments, and Package history restores local
palette manifests. The Repository negotiates Section palette support
before offering a signed release. Its existing connection and license
records determine local eligibility for Repository-sourced themes. The
package retains its signed receipt and files when the theme inherits.
[Package format](../PACKAGES.md#قالب-مستقل-یک-بخش)

Theme overrides should use documented layout/component boundaries. Pure visual themes should not execute privileged server code.

## Core + Magazine commerce — 2026-12-09

Repository owns the private PLATFORM SKU, one-site subscription periods and immutable
successful purchase/renewal receipts linked to canonical WalletTx. Canonical Settings
owns the revision-checked pricing value, Identity owns current account authority and
strict Audit joins the same Serializable transaction. Approved defaults are monthly
8,000,000/yearly80,000,000 **IRT/toman**; Wallet converts to canonicalIRR by10 exactly.
Sales remain off without explicit configuration. No new wallet/payment/order/identity,
public package distribution, automatic renewal or background provider is introduced.
Shared private SKU provisioning serves manual grants and paid commands. Migration299
retains money/license history; renewals preserve original license terms and keys.
[Contract, recovery and release limits](../specs/core-magazine-commercial/CHECKOUT.md).

## 13. Solution Packs

A Solution Pack is configuration, not a fork:

```text
SolutionPack
├─ enabled modules
├─ recommended extensions
├─ theme assignments
├─ settings defaults
├─ role defaults
├─ navigation preset
└─ starter content/templates
```

This is how MoboCom adapts to many business types while remaining one product.

Implemented bounded v1 (2026-11-23): a strictly validated `solutionPack` on an
existing declarative plugin provisions declared built-in capabilities and typed,
nonsecret missing-only defaults after an explicit state/source-bound preview.
Packages owns the one-time retained receipt; Extensions owns schema/mirrors and
its transaction-capable state writer; Repository owns existing signed free/paid
acquisition and update entitlement. Canonical Identity and strict Audit commit
with the configuration. No separate pack registry/license service or code fork.
Recommendations do not install or grant other paid products. Uninstall/revocation
does not reverse customer configuration. Roles/theme/navigation/starter content
in the target above remain later explicit owner composition, not v1 behavior.
[Contracts, local evidence and rollback](handoffs/COMMERCIAL_MODULARITY.md#solution-packs-and-signed-commercial-distribution--2026-11-23).

Implemented v2 composition (2026-11-24, owner selection2026-11-23) extends the same
package contribution and receipt. SiteConfig owns installed theme and safe menu
defaults for an uninitialized configuration; explicit existing values are preserved.
Identity owns canonical non-full-access role templates and anti-escalation; Site/
Editor owns portable canonical document templates creating unpublished draft pages.
No User assignment, publication or separate template registry is implied. Preview
includes each owner's revision and current domain permission; application composes
transaction-capable owner writers, strict revisions/Audit and receipt in one
serializable commit. Stable package-created role/page bindings survive rename,
temporary omission and deletion; collisions remain unowned and untouched. Canonical
resources outlive uninstall/revocation. Version1 contracts and historical receipts
remain readable. Per-module theme assignments and live commercial rollout retain
their separate future boundaries.
[V2 evidence and rollback](handoffs/COMMERCIAL_MODULARITY.md#solution-pack-v2-composition--completed2026-11-24).


## 14. Settings architecture

Typed settings are registered by owner.

The Admin menu goes by area (PLATFORM_DECISIONS 6D). All tools at `/admin/site-management` discovers the same permission-filtered, enabled-module controls as the Admin menu. The Admin layout is the single navigation projection; the directory has no second permission/settings registry. Add/edit/delete/visibility remain with each existing owner and server guard. New legitimate configurable behavior joins its owner's typed settings or content builder. Arbitrary code-defined fields and immutable financial/security state are not exposed through a generic data editor. [Current coverage and continuation](handoffs/UNIFIED_AVATAR_ADMIN_CONTROLS.md).

Potential resolution:

```text
resource override (rare)
   ↓
role/group or section override
   ↓
module setting
   ↓
global setting
   ↓
registered default
```

Cache resolved settings if needed, with deterministic invalidation.

The audit continuation keeps repeated Extension/Theme/Store/Public API reads within React's request scope; security policy, permissions and secrets must not enter a stale shared cache. Billing's Admin invoice desk and Automation CSS load from the Admin layout; customer invoice-deadline CSS remains shared. Redis runtime loss/recovery, isolated build/browser evidence and the staging-only guest-cache decision are recorded in [the audit continuation](handoffs/AUDIT_PERFORMANCE_CONTINUATION.md).

Maintenance is one existing Setting (`site.maintenance.v1`), not one switch system per section. A partial change claims the exact stored value and re-reads/re-merges after conflict, including concurrent first creation. Writes never use cached or error-fallback reads. Connected check `section-maintenance` proves preservation of different sections and separate fields of one section; no schema change is needed.

Secrets are not normal settings.

## 15. Authorization

Use a policy composed from relevant dimensions:

```text
permission + ownership + resource state + category policy + entitlement
```

Do not spread raw role-name checks through UI/server code.

Plugin-defined permissions must be namespaced and registered.

Extend the canonical Identity/AuthZ guards; do not add a second resolver. Target order: identity → account standing → global restrictions → effective groups → module restrictions → resource scope/ownership/state → capability. Explicit denies outrank ordinary grants; privileged actions default deny. Primary/secondary/temporary groups, roles, entitlements and subscriptions are distinct. Preserve current section keys, staff guard/full-access compatibility and forum `inCategory` scope; a group cannot grant global staff standing.

Restrictions are independently auditable GLOBAL/MODULE/RESOURCE/CAPABILITY records with start/expiry and revocation. Forum-only sanctions preserve unrelated module access and authentication. Global restrictions apply to sessions/tokens and all user-acting entry points, with bounded cache invalidation and narrow recovery exceptions. Anonymous browsing is a separate policy. Additive backfill must preserve legacy sanction scope/history. See [contracts §3–4](contracts/platform-evolution.md#3-canonical-identity-groups-and-authorization).

### Held work and a section's own staff

Work that a member of staff holds — a form answer (`FormSubmission.assigneeId`), a ticket (`Ticket.assignedToId`) — is read by colleagues who may open that form or department and changed only by its holder or a manager of that section (`cms.pages`, `tickets.departments.manage`). Taking unheld work is open to those who may open it; handing work to somebody else is a manager's act. A form may name its handlers (`settings.handlers`), a department its roles. New kinds of handled work (store orders, moderation queues) follow the same shape: a holder column, a guard that runs before every change, a manager permission that already exists for that section. Owners and tests: `docs/agent/handoffs/FORMS_AND_OPERATIONS.md`.

## 16. Events and transactional outbox

Domain events represent facts:

Good:
- `order.completed`
- `crm.lead.created`
- `music.track.liked`
- `forum.topic.created`

Avoid command-like global events such as `doEverything`.

For critical async integration after a DB transaction, use a transactional outbox pattern when current infrastructure supports it or when reliability justifies adding it.

Handlers must be idempotent if retries are possible.

## 17. Jobs

Heavy/retryable work belongs in jobs:

- email/push
- media processing
- indexing
- imports/exports
- provider synchronization
- analytics aggregation
- bulk CRM automation
- notification fan-out

Important jobs need:

- stable payload schema;
- retry/backoff policy;
- idempotency;
- failure visibility;
- cancellation semantics where meaningful.

## 18. Search

One facade, multiple domain providers:

```text
Search
├─ CMS provider
├─ CRM provider (admin/authorized scopes only)
├─ Music provider
├─ Cinema provider
├─ Games provider
├─ Community provider
└─ Commerce provider
```

Search results must honor visibility/permissions.

CRM/customer data must never leak into public universal search.

## 19. Notifications

One notification infrastructure with domain definitions.

Channels may include:
- in-app
- email
- web push
- future mobile push

Messenger real-time delivery is not the same as long-lived notification persistence, though they may integrate.

## 20. Future Messenger extraction path

Initial architectural seam:

```text
Web/Mobile
   ↓
Messaging API / Realtime Gateway
   ↓
Messaging Application Services
   ↓
Messaging Domain
   ↓
Persistence + Media + Event/Outbox
```

Shared via contracts:
- Identity/user ids
- block/mute policies
- media refs
- notification events
- moderation/report refs

If later extracted as a service, preserve API/event contracts and move persistence/runtime behind them.

## 21. Public API / Apps

Browser UI may use internal application routes initially, but future app-facing APIs require explicit versioning and compatibility.

Never make a mobile app depend on direct DB schema or internal React/server module structure.


## 21A. Contract architecture — APIs, apps, Messenger and extensions

MoboCom must treat externally consumed contracts as versioned product surfaces.

Contract layers:

```text
Domain/Application contracts
        ↓
Versioned HTTP/OpenAPI contracts
        ↓
Consumer contracts (Pact where useful)
        ↓
Web / Mobile / Messenger / external integrations
```

Rules:

- OpenAPI (or an equivalent machine-readable contract) is required for real public/mobile APIs.
- Lint API definitions before release.
- Detect breaking OpenAPI changes in CI.
- Use Pact consumer/provider contracts for independent consumers or event-driven boundaries where consumer expectations matter.
- Pact is not required for every internal function call inside the modular monolith.
- Contract tests should describe only fields/behaviors the consumer truly relies on; avoid brittle exact-response matching.
- Event schemas used by future Messenger/services/plugins need explicit versioning or backward-compatible evolution.
- Never make apps/plugins depend directly on database schema or private module imports.

Recommended ownership:

```text
Internal same-process module boundary
→ TypeScript types + architecture tests + integration tests

Public/mobile HTTP API
→ OpenAPI + Spectral + oasdiff + Hurl

Independent client/service expectation
→ Pact + provider verification

Event/message contract
→ typed/versioned schema + Pact message contract when valuable
```

## 22. Update architecture

Safe schema evolution:

```text
Release N: expand schema + compatible code
Background: backfill
Release N+1: switch fully
Release N+2: contract obsolete schema after confidence window
```

Plugin/module/theme compatibility is checked before activation/update.

Update center should distinguish:

- package downloaded
- compatibility verified
- backup verified
- migration pending/running/failed
- app health
- rollback/disable options

## 23. Observability

Track real operational signals for:

- app health
- database
- queues/jobs
- scheduler
- webhook delivery
- search indexing
- provider adapters
- storage
- update/migration state
- module/plugin health

Do not expose secrets in logs/status payloads.

## 24. Data deletion rules

Differentiate:

- disable feature/module;
- uninstall runtime extension;
- archive domain data;
- purge data;
- user privacy deletion/anonymization.

These are not the same operation.

## 25. Future multi-tenancy

Do not add tenant IDs to every table merely because MoboCom serves many businesses as separate deployments.

If SaaS multi-tenancy becomes a real requirement, design it explicitly with isolation, authorization and migration strategy. Keep current architecture from making future tenancy impossible, but do not pay its complexity without a product requirement.

## 26. Contextual administration and domain excellence

Extend existing ManageBar/inline moderation through typed contextual contributions delegated to owning Admin handlers. Hidden buttons never authorize: reload target, validate input, check canonical resource permissions/restrictions/module state, claim concurrency and audit on the server. Quick edits use host drawers; complex editing stays fullscreen; financial state transitions keep their protected workflow. See [contract §5](contracts/platform-evolution.md#5-contextual-public-administration).

Community/Invision, Store/WooCommerce and professional Magazine/Music/Cinema/Games/Software are capability benchmarks, not parity claims or implementation copies. Reuse typed entities, canonical editor documents and shared services; import/automation/analytics are bounded, audited, privacy-aware and configurable through the existing Admin Control Plane. Use typed cross-module references and versioned public API/event contracts for future apps. See [contract §6](contracts/platform-evolution.md#6-domain-contracts-and-shared-services) and the [matrix](DOMAIN_CAPABILITY_MATRIX.md).

## 27. Evidence and delivery

Project-scoped external skills from Anthropic, UI/UX Pro Max, Vercel and ibelick support the existing MoboCom audit/development workflows. [Engineering skill routing](ENGINEERING_SKILLS.md) defines their task roles, SDS/identity precedence, local execution and reproducible source pins. They add no application service, parallel design system, external upload policy or deployment authority.

Engineering tools follow the [scoped devstack](DEVSTACK.md): pinned agent documentation/browser MCPs, reusable semantic tooling and the offline incremental Graphify source graph for relationship discovery (confirmed with Serena and existing tests), local security/secret scans and reviewed graph/dead-code baselines. This extends current MoboCom skills and gates; it creates no new runtime service, specification tree or agent orchestrator.

Architecture/skill adoption is documentation completion only. Maturity progresses through Missing, Planned, Foundation, PartiallyImplemented, Functional, ProductionVerified, Advanced and ReferenceClassEquivalent with named evidence; unassessed is not missing. Keep the existing ledger's finding labels separate from maturity. Audit then implement safe vertical slices with relevant actual tests; no new platform owner without an inspected gap. Preserve PostgreSQL/SQLite parity, release-manifest migrations, state claims, old APIs/URLs/data and realistic rollback. PRs target main; owner merges/deploys. [Roadmap](IMPLEMENTATION_ROADMAP.md) prioritizes launch essentials and foundation reuse before advanced breadth.


## Visual site studio continuation —2026-11-07

The existing Site builder/theme registry owns the fullscreen visual studio and typed specialist/account/member-home presentation. Account/content owners retain queries, gates, private values and actions; closed slots never become an arbitrary data/execution engine. Public route adapters exclude internal preview props. Current-entry bindings, explicitly new generation1 article templates and optional proposal-only AI extend the same documents/index/history/audit. No new settings/identity/theme runtime or migration. Existing public designs remain until explicit publication/direct save; archived article templates remain inactive. [Ownership, exact evidence and rollback](handoffs/VISUAL_SITE_STUDIO.md).

Builder previews use the canonical authenticated user ID and the existing
Settings store. Each private document records its saved base revision.
Versioned writes and clears compare the editor's last observed draft, and
the normal save transaction claims the live revision and clears the matching
personal draft alongside history and audit. Older unattributed drafts remain
separate for explicit recovery by a page editor with settings permission.
Public rendering never reads these keys. Package reference checks and page
or template deletion include personal keys within the exact page namespace.

The page-builder POST operation resolves copy and paste references. It reads
only the authenticated editor's current private draft or the saved design.
A local reference includes a source key, selection and version tag computed
over the account and normalized fragment. The tag detects changes. Access
depends on the existing page and active placement guards at both ends.
Pasting returns a checked fragment for the editor's undo stack. Only the
existing draft and save paths persist edits. No clipboard table is needed.

Developer Studio uses the Packages aggregate for text files and revision history.
File and history fingerprints bind editor mutations to the data the operator saw.
The existing serializable package transaction checks permission and the fingerprint
before it commits the edit and audit. Manifest preview runs the same package
validator as a write and projects only normalized palette tokens into the editor.
The preview request bypasses public page cache invalidation. Search and replacement
operate on the open draft. [Editor contract and acceptance](../specs/package-crud/SPEC.md).

Packages stores private drafts under the canonical user and editable package
path. Drafts have their own compare-and-set version and retain the base file
fingerprint. The file write clears only its matching draft version in the
same audit transaction. Package render, export and assignment stay on the
installed aggregate.

The Unified theme library now creates named local child themes from the
registered code theme catalog. The child stores a full presentation palette
and reuses its parent's code shell through the existing `extends` field.
Publication and rollback keep using Site Config and its version history.
[Authoring boundary and evidence](handoffs/VISUAL_SITE_STUDIO.md#unified-child-themes--2026-12-05).

Section child palettes are local packages linked to a direct parent in the
same target. Their manifest stores only validated color and radius overrides.
The existing Section resolver composes an available parent's tokens after
checking compatibility and repository entitlement. Inheritance retains the
child assignment and package when the parent becomes unavailable.
[Child palette evidence](handoffs/VISUAL_SITE_STUDIO.md#linked-child-palettes-for-sections--2026-12-05).

A same-origin Studio frame receives read-only presentation mode through a
server-derived request flag. Its document skips shared page caching and
automatic analytics, promotions, pop-ups and site scripts. Permission,
maintenance and module rules continue to run before rendering.
[Preview evidence](handoffs/VISUAL_SITE_STUDIO.md#studio-read-only-preview-traffic--2026-12-05).

## Private AI engineering and recovery — 2026-11-07

AI owns bounded engineering policy/custom skills, pinned canonical knowledge and
private AiEngineeringRun history. Operations remains the only executable queue;
Server Panel keeps canonical access/unlock and the fixed version1 local host
protocol. Root-owned tools stage network-isolated non-root Docker builds against
empty PostgreSQL. Successful changes create a main-targeting PR and architecture
receipt automatically. Owner merge plus explicit fresh approval of the exact
sealed artifact is required for production. Native immutable systemd releases
retain host tools/storage; Nginx switches only after readiness and a canonical
backup. Code rollback never restores an old database over new user data.

This is an opt-in bounded slice, not arbitrary root commands or general incident
autonomy. Inert custom skills cannot grant authority; dependency/schema/host or
security-control changes require a normal reviewed release. Fixed recovery
runbooks have separate exact diagnostic approval. The independent worker uses
BackgroundJob even when the HTTP preview is unavailable. Native control-plane
APIs remain on the retained original service; active-runtime guards prevent
duplicate scheduled work. See [implementation and evidence](handoffs/AI_ENGINEERING.md)
and [operator guide](../AI-ENGINEERING-FA.md).

## Grounded AI support and invocation monitoring — 2026-11-09

Livechat composes canonical public Search/Content cards, bounded policy passages and
own-user account facts. Facts remain user data, citation IDs resolve to server URLs,
and source/identity/settings freshness precedes the existing conditional publication.
AI owns privacy-minimized AiInvocation observations across server text/personal/image
transports; unknown usage is nullable and browser Chat quota is not inferred. Existing
Settings history and settings.manage guard Admin controls/monitoring. No second search,
identity, ticket, audit or billing system. [Ownership, evidence and rollout](handoffs/AI_GROUNDED_SUPPORT.md).
The existing AI monitoring report groups observed support and operations
validation by purpose, model and transport. It uses the owner's existing
price table only for metered API responses and reports missing coverage.
[Observed response evaluation](handoffs/AI_CORE_SUPPORT_RELIABILITY.md#observed-response-evaluation).
The approved ticket workflow binds a human vote to a single generated draft
and its current review scope. The existing invocation stores the vote and
monitoring displays a separate count. [Human feedback on reviewed drafts](handoffs/AI_CORE_SUPPORT_RELIABILITY.md#human-feedback-on-reviewed-drafts).

## Contextual Admin AI — 2026-11-09

AI Workspace composes a layout-local kind/id selection from existing CRUD forms
with guarded page metadata, optional bounded saved-record projections and explicit
manual text. Existing Identity/section-author guards and per-purpose/personal
routing remain authoritative; current access/source is rechecked after inference.
Replies are plain-text advice in memory only. Existing Operations/Builder/Engineering
own explicit action handoff, review/direct policy and deployment authority. No new
identity, editor format, mutation engine, chat storage or settings system.
[Contracts, evidence and limits](handoffs/AI_CONTEXTUAL_ADMIN.md).

Admin AI2026-11-15 extends the same operational owner with seven category tools and navigation.menu (14 total). Existing Journal/Store category and Taxonomy commands execute categories; Navigation Site/MegaMenu revision writers execute bounded stable-ID menu patches with canonical icons. Allowlisted page hints scope context, not authorization; fresh actor, owner policy, immutable review and atomic strict audit remain required. Users administration adds display-only phone identifiers and guarded deletion of empty accounts; canonical numeric identity and retained histories remain unchanged. [Current evidence and local runtime](handoffs/AI_OPERATIONS.md).

SMS2026-11-15: the existing SMS facade now owns focused settings/delivery/OTP/notification/manual parts. Additive SmsLog intent keys and HMAC fingerprints reserve before provider I/O, preserve accepted/unknown tombstones and fail closed on pressure/read errors. Forms state claims atomically enqueue minimal encrypted stage intents in the canonical Operations queue; notifications retain per-channel jobs and typed receipts. Store ORDER_STATUS adds an opt-in SMS template; manual group sends queue encrypted per-recipient jobs (max500 per action), with current eligibility rechecks. Same identity, permissions, credentials and preferences. [Evidence and rollout](handoffs/SMS_SETTINGS_RETENTION.md).

Repair tracking2026-11-15: Forms owns `/repair-status` and bounded POST `/api/repair-tracking`. A status-only paper capability derives from its existing random receipt token; SMS owns exact `REPAIR:id` single-use challenges and purpose-specific template overrides in existing settings. Minimal customer projection, current contact/receipt checks, no persistent public auth identity or second shared service. [Evidence](handoffs/SMS_SETTINGS_RETENTION.md).

Repair consent2026-11-15: Forms owns revisioned immutable RepairEstimate and typed public RepairEvent, not Store invoices or security AuditLog. Existing transaction-phone OTP uses an exact decision purpose and shared trusted beforeIssue hook; current source/version claims protect consent, stage, contact edits, deadline and final invoice cap. Existing canonical staff audit/Identity/Jobs remain; no new shared system. [Contracts/evidence](handoffs/FORMS_AND_OPERATIONS.md#repair-estimate-consent-promised-delivery-and-public-history--2026-11-15).

Commercial modularity2026-11-15: Forms/services/repair and Automation/CRM engagement
join the existing extension registry as optional modules; domain owners stay intact.
Forms-off blocks admission/effects while Core reconciles already-paid obligations.
Uploaded uninstall retains a private tombstoned aggregate; ordinary package readers
exclude it and validated reinstall stays inactive. Admin distinguishes requested and
effective state; lifecycle controls remain Core. [Scope, evidence and remaining gaps](handoffs/COMMERCIAL_MODULARITY.md).

### Cloud customer workspace — 2026-11-26

Provider connection continuation: Hosting owns real WHM modes, Joker/Proxmox
checks, hardened Hetzner and its pinned HTTPS/private-host deployment boundary.
Canonical secret encryption and provider.config/authMode with captured-value
claims remain in Catalog. Empty capabilities preserve manual operations; no new
schema/identity/queue. [Evidence and remaining operations](handoffs/HOSTING_CLOUD.md#provider-connection-repair--2026-11-26).

The private customer workspace at `/cloud/dashboard` composes the existing
Identity, Hosting, Billing/Checkout, Support and Wallet boundaries. Checkout's
Cloud presentation is a closed Hosting/domain surface; public Cloud content and
navigation stay protected. No schema/dependency change is reported. Evidence and
unresolved validation are recorded in [the handoff](handoffs/CLOUD_WORKSPACE.md).

Wallet's Cloud entry uses Hosting's workspace gate and the existing Wallet
projection and top-up owner. Cloud top-up invoice and ledger keys sit in reserved
server namespaces distinct from member wallet keys. Billing recognizes the
same-owner wallet invoice under the Cloud invoice, official print and result
routes. Hosting's order and invoice list still selects exact Hosting/domain
orders. Support and Identity provide their existing records and commands inside
the Cloud shell. [Cloud tools](handoffs/CLOUD_WORKSPACE.md#cloud-wallet-support-and-account--2026-11-27).

Support's scoped ticket routes use existing Cloud and Pay authorization.
They project only owned resource IDs and labels and capture the verified
context on the same Ticket record. Customer and staff detail continue to use
the current ticket access and department guards.

# Cloud operation boundary — 2026-11-26

Hosting owns encrypted, frozen `HostingOperation` intents/history behind
`hosting/server/cloud-operations.ts`; canonical Operations/BackgroundJob executes
them. There is no second scheduler, identity, billing or wallet. Provider drivers
perform one claimed phase and inspect uncertain outcomes by reads. Local activation,
power state and domain expiry follow confirmed results, protected by database
resource fences and captured version/status claims. Explicit provider opt-in,
current module/customer/staff authority, exact destination bindings and owned
resource markers constrain execution; projections exclude connection snapshots.
Account erasure destroys those private snapshots and invalidates pending claims.
Creation intents and canonical invoice refunds share the order row lock; Billing
and database Invoice/Order state fences refuse financial closure while external
Cloud effects are unresolved, including when the optional module is disabled.
See [the authoritative Hosting continuation](handoffs/HOSTING_CLOUD.md#automatic-cloud-operations--2026-11-26).
