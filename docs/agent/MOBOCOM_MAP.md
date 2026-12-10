## Commercial marketing desks — 2026-12-10

The Store marketing page uses the existing stock alerts, carts, gift cards and loyalty owners. [Scope and verification](../specs/commercial-growth/MARKETING_DESKS.md).

## Commercial shipping readiness — 2026-12-10

Shipping settings and basket simulation continue through their existing owners with focused read controls and localized input. The Store launch card reads the saved carrier mode and links to that simulator. [Scope and local evidence](../specs/commercial-growth/SHIPPING_READINESS.md).

## Commercial service delivery — 2026-12-10

The Site services view uses the existing Forms and Store projections. Download triage adds bounded read views to the existing reports and health routes. [Scope and local evidence](../specs/commercial-growth/SERVICE_DELIVERY.md).

Store feed settings and saved product previews continue through the existing Store feed owner. [Scope and local evidence](../specs/commercial-growth/FEED_READINESS.md).

## Commercial discovery operations — 2026-12-10

The existing Ads, Cinema and Music owners serve four Admin desks with focused lookup and filtering. [Scope and local evidence](../specs/commercial-growth/DISCOVERY_OPERATIONS.md).

## Wallet-funded subscription PR 580 closeout — 2026-12-10

Local acceptance passed for the wallet-funded checkout. Independent Qwen QA found no demonstrated blocker in the reviewed source. Semgrep 1.180.0 exited 0 with zero findings and errors over the 11 byte-matched inputs. The existing browser and PostgreSQL evidence applies to the same executable source. Original Docker data and sales-off settings were verified again. The owner retains merge control. Live bank and public sale remain outside this acceptance. [Evidence](../specs/core-magazine-commercial/funded-checkout-validation-2026-12-09.json).

## Wallet-funded subscription integration — 2026-12-09

Historical checkpoint. The December 10 closeout above supersedes the earlier Draft gates.

Bounded local Wallet-funded subscription integration executed successfully using actual application HTTP/PostgreSQL and a simulated bank; actual salesOFF. Independent final Qwen review is unavailable (upstream failures), so merge readiness remains BLOCKED and PR must remain DRAFT. No live-bank or release claim. Final SAST CLI exit is also unverified after bounded timeouts; JSON0 is not a passed exit. Existing Wallet/Billing/Repository composed without a second financial system. [Evidence](../specs/core-magazine-commercial/funded-checkout-validation-2026-12-09.json).

## Account license state reliability — 2026-12-09

Account license cards now retain newest GET state and hide stale keys during failed reads; explicit GET refresh and serialized checked release actions preserve current owner APIs and identity key remount. No financial/schema contract changes. [Evidence](../specs/core-magazine-commercial/license-state-validation-2026-12-09.json) · [Handoff](handoffs/COMMERCIAL_MODULARITY.md#account-license-state-reliability--2026-12-09).

## New customer subscription journey — 2026-12-09

Repository subscription discovery now appears for empty-license accounts while module-enabled; insufficient balance links to canonical Wallet without auto-purchase. Existing money/auth/nonce contracts retained. [Evidence](../specs/core-magazine-commercial/customer-onboarding-validation-2026-12-09.json) · [Handoff](handoffs/COMMERCIAL_MODULARITY.md#new-customer-subscription-journey--2026-12-09).

2026-12-09 · Repository customer receipt history: authenticated own-only `GET /api/repo/platform/purchases` and `/dashboard/licenses` reuse immutable purchases, canonical Identity/module guards and exact public receipt serialization. Staff has no customer-history bypass. Serializable count/page, strict query and DTO validation, private/no-store/Vary Cookie, account-key remounts and preserved pending nonce recovery; no new financial state or actions. [Contract](../specs/core-magazine-commercial/CUSTOMER_RECEIPTS.md) · [Evidence](handoffs/COMMERCIAL_MODULARITY.md#customer-subscription-history--2026-12-09).

2026-12-09 · Repository receipt history: `/admin/repository/purchases` and existing Admin GET views compose current Identity/module authority, immutable Repository receipts and exact canonical Wallet proof. Historical amount/period stay separate from current license status. Tracking is read-only RECORDED/LEDGER_ONLY/NOT_FOUND; no repair/refund/replay commands. Real browser→HTTP→owned PostgreSQL buy/renew/recovery and eight responsive/theme views passed; original same-container data preserved, salesOFF. [Contract](../specs/core-magazine-commercial/RECEIPTS.md) · [Evidence](handoffs/COMMERCIAL_MODULARITY.md#receipt-history-and-real-http-acceptance--2026-12-09).

2026-12-09 · Platform subscription commerce: Repository owns private SKU, licensed periods and immutable successful-operation receipts linked to canonical WalletTx; Settings owns revision-checked pricing, Identity current account authority, WalletIRR balances, strict Audit atomic evidence. Customer `/dashboard/licenses`, Admin `/admin/repository/settings`; monthly8m/yearly80m TOMAN, default salesOFF. No second billing/identity/queue or automatic renewal. [Contract](../specs/core-magazine-commercial/CHECKOUT.md).

2026-12-09 · Repository owns the private subscription operator UI: canonical active UserId grant, stored use/update windows, exact-cutoff review, failed-write blocking and retained legacy controls at `/admin/repository/licenses`. Three PG suites/18 units and real four-mode browser/cleanup proof. [Evidence and limits](handoffs/COMMERCIAL_MODULARITY.md#private-subscription-operator-interface--verified2026-12-09).

۲۰۲۶-۱۲-۰۶ · زمان‌بند قسمت‌های سریال در Cinema وضعیت مؤثر ماژول‌ها
را می‌خواند و ثبت اعلان و پیش‌برد نشانگر همان نوبت پخش را با Inbox
در یک تراکنش انجام می‌دهد.
[مالکیت و شواهد](handoffs/COMMERCIAL_MODULARITY.md#scheduled-episode-announcements-while-modules-are-optional)

۲۰۲۶-۱۲-۰۶ · Inbox و سیاست خلاصهٔ روزانه از شناسهٔ ذخیره‌شدهٔ
اعلان اثر یا قسمت سینما و وضعیت مؤثر Extensions برای تصمیم ارسال
استفاده می‌کنند.
[مالکیت و شواهد](handoffs/COMMERCIAL_MODULARITY.md#cinema-notification-delivery-with-optional-modules)

۲۰۲۶-۱۲-۰۶ · صف Operations وضعیت Cinema و Reviews را از رجیستری
Extensions می‌خواند. مالکان سینما پیش از نوشتن نام یا اعلان، وضعیت
را از همان نقطهٔ بررسی صف می‌سنجند.
[مالکیت و شواهد](handoffs/COMMERCIAL_MODULARITY.md#cinema-queue-lifecycle-with-optional-modules)

۲۰۲۶-۱۲-۰۶ · `AppearanceRuntimeProbe` مشاهدهٔ محدودهٔ فعال را به
`/api/metrics/appearance` می‌فرستد. Operations مسیر ورودی و Packages
معنای رخداد را مدیریت می‌کنند. نمایش از همان تاریخچهٔ Observability می‌خواند.
[مالکیت و شواهد](handoffs/PLATFORM_INTEGRATION.md#browser-observations-for-theme-layers)

۲۰۲۶-۱۲-۰۶ · Operations فضای آزاد مسیرهای محلی «داده‌های سایت»،
«فایل‌های دانلود» و «پشتیبان‌های برنامه» را با تنظیمات مالکان همان
مسیرها در `/api/admin/performance` و `/admin/monitoring` نشان می‌دهد.
[مالکیت و شواهد](handoffs/PLATFORM_INTEGRATION.md#filesystem-capacity-in-the-control-center)

۲۰۲۶-۱۲-۰۶ · API موجود Operations در `/api/admin/performance` خلاصهٔ
ثبت‌شدهٔ به‌روزرسانی را از Updater و اعتبار گواهی‌های ذخیره‌شده را از
Repository می‌گیرد و در `/admin/monitoring` نمایش می‌دهد.
[مالکیت و شواهد](handoffs/PLATFORM_INTEGRATION.md#saved-commercial-health-in-the-control-center)

۲۰۲۶-۱۲-۰۶ · مرکز سلامت `/admin/monitoring` وضعیت تخصیص ۱۷ قالب بخش را
از resolver مالک Packages و API موجود Operations می‌خواند. خطای بارگیری
در همان نمای بخش مهار می‌شود و رخداد آن از Observability می‌آید.
[مالکیت و شواهد](handoffs/PLATFORM_INTEGRATION.md#section-theme-status-in-the-control-center)

۲۰۲۶-۱۲-۰۴ · مرز سند ترجمه در `proxy.ts` و `i18n/translation.ts` تعیین
می‌شود. کنترل‌های انتخاب زبان در افزونهٔ Google Translate و پیمایش سند
ترجمه‌شده در ورودی مشترک Link/router باقی‌اند. [شواهد](handoffs/FLOATING_CONTROLS.md)

۲۰۲۶-۱۲-۰۴ · نقشهٔ جاری فایل‌های صفحه، API، manifest، مالکان و حلقه‌های import
در [شواهد فاز صفر](audits/2026-12-04-platform-inventory.json) روی `5fe90db2` است.
ناوبری چهار داشبورد، ThemeIndex، ترجمه و مالکان Repository/AI/Automation در
[گزارش ممیزی](audits/2026-12-04-platform-phase-0.md) تطبیق داده شده‌اند.

Store professional #33 binds the selected physical dispatch plan to Checkout
and Billing, then uses Store packing checks and Shipping parcel journeys.

Store professional #15 extends Shipping waybills with buyer-approved
same-destination order membership and shared packing and tracking claims.

Store professional #19 joins exact paid digital line delivery, canonical
recipient identity, the existing Operations queue, Inbox and buyer Purchases.

Store professional #38 connects Store code batches and private attachments to
the existing stock, paid order, delivery correction and notification owners.

Store professional #48 connects frozen expert stages and same-order
prerequisites to the existing Admin line panel and Store delivery transaction.

Store professional #14 and #52 extend the Store secure-request owner, buyer
and expert panels, Inbox sender checks and the existing fulfillment cleanup to
cover protected requested documents. Store #35 extends Shipping parcel events
and buyer/public tracking projections.

Store professional #31 extends the Store secure-request pane with an
assignment-bound readiness signal and Inbox notice. #21 connects the
shipping calculator to Catalog variants and the buyer carrier quote owner.

Store professional #6 composes Store fulfillment and Reviews rating validation.
#20 connects Store purchases to the existing Analytics admin report. #37 checks
Store attachment integrity with private Media and the existing Operations queue.

Store professional #12 connects Catalog's product editor and persisted pause
rules to product selection, cart feedback, checkout preview and locked placement.
See the Store professional handoff for affected buying entry points.

Store professional #11 connects Cart/Checkout account identities to frozen order
lines and existing Store delivery/SecureRequests/Library. See the Store
professional handoff for verification, opt-in and coordinated writer cutover.

Store professional continuation2026-12-03: owner-merged PR562/main babd17fc has the
first eight features. Continuation4 appends encrypted pre-start proposals, claimed
holder decisions and effective-input versions while keeping purchased originals.
Shared start/erasure claims and monotonic historical start backfills close races.
Support45 adds closed personalized ordinary draft templates and minimal exact-holder
Store context; preview/Apply does not send, existing manual message owner stays.
Store44 adds opt-in own-order approximate queue bands and observed historical start
windows, preserving original operations contract and unknown/wait states. Three
native suites/31 units/6 actual themed-mobile scoped axe-clean views and provenance
mutation passed. Support41 now adds first opposite-party viewport receipts and
separate SMS-copy projection, no read-on-GET or fulfillment requirement. Four native
suites/32 units/6 distinct actual views plus cold ticket repeat, post-browser DB and
mutation passed;17 hashes match. Independent41 source review remains unavailable
at that recording; follow-up source review now closed41/53 with no blocker. Catalog53
adds fixed-price/variant publication with current-actor and pricing-basis claims,
durable canonical queue/price history, cancellation/conflict and protected paid facts.
Seven native suites/actual dispatcher, fresh274 migrations/3 suites,33+13 units,
14 scoped browser states, lost-response replay and price-basis mutant passed.
Local39 adds exact-holder buyer pause decisions through canonical HELD/resume;
native PG/fresh275 migrations,33 units/types/gates,20 scoped browser records/18 retained
screenshots, mixed physical delivery preservation, post-browser DB, holder mutant and
independent source review passed. Local47 adds same-buyer/order follow-up links, dual Support/Store authority and
preserved source history/image with shared write freeze. Fresh276 migrations/5 native
suites,33 units/types/gates,12 scoped browser views, mutation and independent source
review passed;15 source/runtime hashes match. Local40 adds manager-private escalation and canonical expert change, existing queue,
kept HELD/steps/warranty and revoked old secure values. Fresh277 migrations/5 suites,
33 units/types/gates,25 scoped browser views, post-DB proof, stale-work mutant and
independent review passed;14 hashes. Local43 adds internal Support-note consultation
with current holder/latest assignment/expiry/exact-recipient grants and no full order
access. Fresh278 migrations/five suites,33 units/types/gates,19 actual scoped browser
views, post-DB proof/restored mutant/independent source review and15 hashes passed.
Seventeen of38 implemented at slice12. Local46 groups ordinary primary-thread SMS
on existing queue/provider reservations, keeps urgent/non-SMS notices immediate,
and exposes explicitly grouped receipts. Fresh279 migrations/seven suites/final
group native,33 units/types/gates,10 actual views/post-DB/restored freeze mutant/
independent source review and11 hashes passed. Eighteen of38 locally implemented;20pending.
Checkout V1 review shares real pricing
without placement writes; Store customer-actions derives next actions from current
Support/secure-input/charge owners. Completion report excludes all secrets and free
text. Account terms/scoped guides extend existing frozen purchaseInfo. Store-owned
nonsecret destinations use canonical Identity erasure/locking and explicit field
mapping; guided search feeds existing Catalog filters. Unknown checkout results
retain the original attempt/key without fresh review. Seven of38 selected features
locally validated in slices1/2. Versioned line corrections now extend that same
owner with immutable ciphertext/file snapshots, selected published-version access,
current-holder/stage/charge gates and historical-secret cleanup. Eight of38 locally
validated; bounded independent source reviews completed,30 remain pending.
[Current implementation/evidence/next slice](handoffs/STORE_PROFESSIONAL.md).

Store purchases2026-12-03: `store/domain/purchase-info` validates Catalog terms;
Checkout/Counter freeze OrderLine facts. `store/server/line-delivery` owns safe
line status/manual receipt commands, composing existing product files/code pool/
logistics and Support. `server/virtual-purchases` lists secret-free summaries for
the existing `/dashboard/purchases` page. No duplicated Paywall grants.
[Continuation, checks and rollback](handoffs/STORE_EXPERT_DELIVERY.md#purchase-promises-independent-lines-and-virtual-library--2026-12-03).

Store shipping areas2026-12-02: Shipping owns origin/geometry, method/free-rule
applicability, parcel child states and safe tracking through its current public
`server/carriers.ts` address. Catalog owns physical shipping flags; Checkout,
Counter and amendments share quotes; existing DeliveryBooking owns capacity;
Inbox/SMS owns notifications. [Implementation/evidence/continuation](handoffs/STORE_ORDER_OPERATIONS.md#delivery-areas-and-independent-packages--2026-12-02).

Store expert operations2026-12-02: Store `server/expert-operations`,
`server/order-services` and `server/expert-bulk` extend canonical Order assignment,
Billing child invoice, Support conversation/work queue and Notifications/Jobs.
Existing orders list/detail and buyer conversation compose the UI. Authoritative
checkout `.mobocom/store-expert-operations`; [handoff](handoffs/STORE_EXPERT_DELIVERY.md).

Store expert delivery2026-12-02: `store/server/order-conversation` composes the
existing Support thread, encrypted ProductDelivery, private order files and code
inventory. Explicit holder completion needs no customer acknowledgment; secure
one-time customer input and source-checked SMS extend existing owners.
[Authoritative checkout, actual evidence and rollback](handoffs/STORE_EXPERT_DELIVERY.md).

Outbound SMS2026-12-02: SMS owner exact per-event IPPanel mapping/inspection,
safe provider codes and durable skip receipts; /admin/sms queue/runtime overview,
repair/birthday prerequisites and explicit keyed synthetic tests. Existing
Forms/Automation/Notifications queue, consent and OTP retained. No inbound bank
SMS change. [Evidence/setup](handoffs/SMS_SETTINGS_RETENTION.md#non-otp-ippanel-control-and-diagnosis--2026-12-02).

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

Pay underpaid bot wallet2026-12-02: existing Billing receipt review, canonical
child collection/Wallet, immutable actual-gross fee policy/disposition and bot
Operations WALLET_ONLY. Guarded Mirza/Ciro receiver bundle, no original service
success;21 PG suites,68 units, populated upgrade and desktop/mobile browser pass.
Actual installed bot commissioning remains open. [Owners/evidence/limits](handoffs/MOBOCOM_PAY.md#underpaid-bot-purchase-wallet-disposition--clarification-2026-12-02).

Pay operations2026-12-02: Billing's existing collection/gateway/source rules back
the Admin receiving-readiness center. Forwarder dry run returns ordered facts;
existing alerts link rejection patterns, unmatched SMS and overdue reviews to
their real source/evidence/case. [Pay handoff](handoffs/MOBOCOM_PAY.md#receiving-readiness-staged-diagnostics-and-actionable-alerts--2026-12-02).

Bank setup2026-12-01: existing account/gateway/Pay settings explain destinations,
saved source configuration and financial outcomes separately. Account-scoped SMS
listing preserves old-source discovery within the existing authenticated owner.
[Pay handoff](handoffs/MOBOCOM_PAY.md#bank-receiving-setup-clarity--2026-12-01).

SMS LTR2026-12-01: Billing accepts safe flat LRE/PDF formatting, keeps exact
rejected history and deduplicates accepted formatting variants. Local evidence
and historical limits: [Pay handoff](handoffs/MOBOCOM_PAY.md#sms-forwarder-ltr-presentation-compatibility--2026-12-01).

Security review2026-12-01: dependencies and public Forms multipart admission
are corrected; remaining ingress bounds and production-image evidence remain
open. [Findings, coverage and executed checks](audits/2026-12-01-security-release.md).

Pay gateway policies compare final payable amounts against the merchant and
terminal bounds before any new gateway attempt.
[Handoff](handoffs/MOBOCOM_PAY.md#gateway-amount-eligibility).

Merchant Pay closing extends Billing's financial period owner with
merchant-scoped immutable revisions.
[Pay handoff](handoffs/MOBOCOM_PAY.md#merchant-financial-period-close--2026-11-29).

Pay checkout presentation is owned by the terminal. Checkout funnel facts
reuse Billing's verification, start and paid states with one first-open record.
[Pay handoff](handoffs/MOBOCOM_PAY.md#checkout-identity-and-funnel-reporting--2026-11-29).

Merchant Pay notes and invoice notices use Billing's private payment scope
and the canonical account Inbox.
[Pay handoff](handoffs/MOBOCOM_PAY.md#merchant-order-follow-up-and-invoice-messages--2026-11-29).

Pay reserve release and order/collection/Wallet comparison extend the
existing Billing queue and report.
[Pay handoff](handoffs/MOBOCOM_PAY.md#refund-reserve-release-and-ledger-comparison--2026-11-29).

Pay refund reviews live in Billing and appear in the paid invoice, Admin
queue and canonical account Inbox. The private settlement center projects
scheduled requests with canonical Wallet balances.
[Pay handoff](handoffs/MOBOCOM_PAY.md#refund-review-queue--2026-11-29).

The unified counter device template uses Forms' staff scope, encrypted stage
SMS, pickup and repair invoice gates, and the existing receipt sheet.
[Handoff](handoffs/FORMS_AND_OPERATIONS.md#unified-device-intake-at-the-counter--2026-11-29).

Pay financial reports now include a cross-day discrepancy queue. Customer
requests project the existing Forms, Store and Support records, CRM tasks link
scoped activities, and Cloud renewal actions and history follow the existing
Checkout and Hosting modules. [Handoff](handoffs/OPERATIONS_PACK.md#customer-and-payment-follow-through--2026-11-29).

The operations pack composes Support/Store/Forms expert work, CRM customer
activity, Billing destination cutover, Hosting attention and section
publication quality in existing Admin owners. [Handoff](handoffs/OPERATIONS_PACK.md).

Pay Admin daily bank comparison uses the existing financial-period snapshots.
Pay overview alerts link SMS backlog and bot delivery issues to payment cases.
[Handoff](handoffs/MOBOCOM_PAY.md#daily-bank-reconciliation-and-action-alerts--2026-11-29).

Bank retirement removes the destination from new receiving, preserving linked
receipts and payments where present. Re-registration uses fresh settings and a
shared reference lookup across historical registrations. [Handoff](handoffs/MOBOCOM_PAY.md#remove-and-register-bank-destinations-again--2026-11-29).

Pay Admin follow-up uses Billing's payment finder, receipt/evidence records and
audit history. Bank-purpose, terminal and SMS editors preview open work and
affected Pay rows before save. [Handoff](handoffs/MOBOCOM_PAY.md#pay-admin-follow-up-and-settings-impact--2026-11-29).

Billing Pay terminal destinations and merchant workspace 2026-11-28:
bank-account removal preserves evidence; configured cards can be assigned per
terminal through Pay Admin. Assigned general cards retain the receipt-review
path when SMS evidence is unavailable. Public Pay home and merchant support retain their
existing URLs. [Handoff](handoffs/MOBOCOM_PAY.md#terminal-receiving-accounts-and-merchant-workspace--2026-11-28).

Billing Pay transfer reliability 2026-11-28: quote deadlines and evidence
disposition belong to the transfer matcher; the reconciliation desk uses the
canonical receipt approval command. Billing Gateway owns method readiness and
Pay narrows it by merchant and terminal.
[Handoff](handoffs/MOBOCOM_PAY.md#card-transfer-reliability-and-gateway-catalogue--2026-11-28).

Billing Pay reports 2026-11-28: daily confirmed receipts and Wallet credits,
settlement-request cohorts and CSV exports live in the authenticated Pay
workspaces. Admin also has canonical queue counts and paginated payment search.
[Handoff](handoffs/MOBOCOM_PAY.md#operational-workspaces-and-financial-reporting--2026-11-28).

On 2026-11-28 Billing Pay extended its receipt review owners for full-access
Admin approval of their own merchant receipts and its versioned SMS source
settings for cross-Admin editing and template recovery.
[Handoff](handoffs/MOBOCOM_PAY.md#manual-own-receipt-approval-and-sms-forwarder-save--2026-11-28).

Private account API access 2026-11-28: Public API owns key eligibility and
caller authorization. General navigation omits the key page, and the Pay
guide links eligible merchants to their keys. Billing retains the enabled
machine endpoints for Pay and the bank SMS source. [Handoff](handoffs/MOBOCOM_PAY.md#private-account-api-access-and-bank-sms-review--2026-11-28).

Gateway access 2026-11-27: Billing Pay gateway-options owns effective
catalogue, merchant and terminal policy, exact amount and bot-rule intersection.
The existing checkout and terminal API use that projection. Merchant
administration owns the audited policy changes.
[Evidence](handoffs/MOBOCOM_PAY.md#merchant-and-terminal-gateway-access--2026-11-27).

Gateway availability2026-11-26: Billing Pay checkout-gateways owns atomic local
checkout/collection reservation. Billing operational-health projects incident
counts into the shared Notifications Operations Monitor.
[Handoff](handoffs/MOBOCOM_PAY.md#gateway-availability-and-operations-alerts--2026-11-26).

Gateway launch review2026-11-26: Billing Pay collection-create owns global lifetime
amount reservations; transfer-operations monitors capacity/observed notices, not
authenticated collector heartbeat. Future liveness alerts reuse Operations and
Notifications. [Source-only gap review](handoffs/MOBOCOM_PAY.md#gateway-launch-gap-review--2026-11-26).

Pay reliability 2026-11-26: Billing generic manual settlement fences automatic
collections under Invoice lock; ordinary top-up credit shares its transaction.
All three Admin entrypoints compose it. Bot authority uses fresh section access;
direct/proxy preflight classifies proven pre-send failure. Operations owns
durable SMS/Bale match recovery. [Current evidence/install order](handoffs/MOBOCOM_PAY.md#integrated-payment-reliability-audit--2026-11-26).

Pay/Cloud repair 2026-11-26: existing MerchantShell/CloudShell own fluid frames and
active-group menus; Pay landing stays under existing Site chrome. Billing Pay
merchants owns explicit first-website registration atomically with terminal
creation; the existing domain cannot be replaced here. No new shared system.
[Files, contracts and evidence](handoffs/MOBOCOM_PAY.md#paycloud-layout-and-first-terminal-repair--2026-11-26).

Bank setup2026-11-26: components/pay/admin/{sms-forwarder-guide,bale-setup} provide
operator setup through existing Settings/SmsSources/BaleStatus. Billing Pay
merchants blocks merchant auto-flag writes; merchant-admin retains the write owner.
domain/pay-bale-setup validates Admin-only private-panel navigation. No new schema
or live provider service. [Evidence/guide](handoffs/MOBOCOM_PAY.md#admin-owned-bank-sources-and-setup-guides--2026-11-26).

Public Pay/account control2026-11-26: app/pay + components/pay/pay-public and
public-chrome compose Site's existing theme; app/pay/apply and Billing Pay/public
create PENDING membership, merchant/layout gates the existing shell. Site config
pay-navigation adds a preset to the existing menu editor. Identity server
admin-account/account-erasure (erasure/{preview,personal,financial,files}) owns the
Admin account endpoints and guarded cleanup; domain/login-policy is shared by
providers/current access. Operations identity.erase-files retries committed exact
manifests. Additive219–221 preserve financial states and shared canonical UserId
links through terminal anonymous reference rows. [Evidence/limits](handoffs/MOBOCOM_PAY.md#public-pay-and-account-control--2026-11-26).

Merchant navigation/support2026-11-25: components/pay/merchant-menu is the single
typed entry list; MerchantNavigation reuses shared ShellNav and useShellGroups.
MerchantShell owns the1100px drawer/persistent-sidebar presentation; native
MerchantDrawer handles focus/scroll/resize. MerchantEntry retains the portal guard
before MerchantSupport composes canonical TicketCenter. Support tickets/messages/
departments/APIs remain in Support, not Billing. [Evidence/limits](handoffs/MOBOCOM_PAY.md#merchant-drawer-and-canonical-support--2026-11-25).

Financial presentation2026-11-25: existing Pay SettlementDesk now delegates its
request card to settlement-desk/settlement-card. Distinct source/fee/net, destination/
schedule and actual first/second review compositions. Existing PaymentLedger/table
styles provide merchant settlement mobile rows and grouped expanded details;
receipt links belong to the matching row. Shared Pay rules remain module-scoped.
[Executed evidence and limits](handoffs/MOBOCOM_PAY.md#financial-data-presentation-repair--2026-11-25).

Pay webhooks/settlement center2026-11-25: Billing server/pay/{webhooks,settlements,
settlement-center} public addresses own typed domain policies and existing HTTP
adapters. credit queues immutable payment.paid through Operations pay.webhook-delivery;
outbound reuses extracted pinned HTTPS bot transport. Private merchant/Admin pages
compose existing shells. Settings/Wallet/Identity/AuthZ/Audit remain canonical.
Migration217 adds durable delivery/attempt/profile facts and guarded approval/schedule
snapshots. [Current local evidence and release limits](handoffs/MOBOCOM_PAY.md#generic-webhooks-and-settlement-center--2026-11-25).

Private merchants2026-11-24: Billing `server/pay/merchant-admin` and existing
merchant/context/views owners; `/pay/merchant` wraps existing Pay UI with scoped
MerchantShell, legacy dashboard aliases redirect. Admin merchants directory/detail
uses canonical Identity/AuthZ/Audit; no new money/auth owner or migration.
Visual continuation: scoped SDS financial overview and responsive directory/detail,
existing actions and financial owners retained. [Visual evidence](handoffs/MOBOCOM_PAY.md#merchant-workspace-visual-refinement--2026-11-24).
[Current evidence and operational limits](handoffs/MOBOCOM_PAY.md#private-merchant-workspace-and-admin-lifecycle--2026-11-24).

Merchant account and section hosts2026-11-26: Billing merchant admin commands
accept existing phone/userId/email and full-access Admin self toggle; Identity's
phone-customer lookup remains readonly. Site `domain/section-hosts.ts` and
`server/routes/hosts.ts` use Settings CAS/strict audit through public `routes.ts`;
`/admin/sections` configures a dedicated hostname payload. `proxy.ts` uses actual
Host to map section root to its existing public base while preserving paths and
existing guards. DNS/TLS/same-app vhost remain manual Server Panel operations.
[Current evidence/limits](handoffs/MOBOCOM_PAY.md#merchant-account-and-section-hosts--2026-11-26).

Bank transfer operations2026-11-24: Billing `server/pay/transfer-operations` and
shared `bale/collection-proof`, typed `domain/pay-transfer-operations`, Admin
`operations`/`reconciliation` views behind existing Pay navigation/HTTP. Migration214
adds versioned evidence dispositions; canonical collection settlement/Wallet/receipts/
Audit remain owners. [Executed evidence](handoffs/MOBOCOM_PAY.md#bank-operations-monitor-and-reconciliation-desk--2026-11-24).

Compact checkout2026-11-24: `components/pay/bank-checkout` parts behind existing
entry, `BankCheckout.module.css`; Billing `domain/pay-usdt-equivalent` consumes FX
owner `currentCurrencyRate` in the existing collection DTO. Rates stay owned by
`/admin/store/currency`; exact Rial payment state stays in Billing/Pay.
[Evidence](handoffs/MOBOCOM_PAY.md#compact-mobile-checkout-and-usdt-display--2026-11-24).

Automatic card transfer2026-11-24: Billing `domain/{auto-transfer,pay-bale-collection,
pay-sms-template,pay-bale-amount}`; `server/pay/bale/collection-*`, `pay/sms/*` behind
canonical Billing/Pay owners; `/pay/bank/[id]`, collections/receipt/SMS HTTP adapters;
Gateway display config and existing Pay Admin/Finance/merchant/terminal surfaces.
Migration213 owns immutable collection/source proof and receipt hold. No parallel
Wallet/identity/financial owner. [Current evidence/limits](handoffs/MOBOCOM_PAY.md#automatic-card-transfer-receipt-hold-and-destination-controls--2026-11-24).

Pay bot readiness2026-11-26: Billing bot/outbound + SMS/Bale match-job, canonical
Operations handler, Social pay-egress/pay-tunnel and Server Panel builder4 purpose.
Hosted BOT panel + boolean ACK migration222; future intake crash recovery retains
same financial matcher. [Evidence, guide and commissioning gaps](handoffs/MOBOCOM_PAY.md#external-merchant-bot-and-durable-bank-matching--2026-11-26).

Bale continuation2026-11-24: `billing/domain/pay-bale.ts`, Billing
`server/pay/bale/*` behind `server/pay`, signed `/api/payment/mobocom-pay/bale-events`,
canonical Gateway MOBOCOM_PAY (unavailable), existing Pay settings history card and
`tools/pay-bale-server` operator guide. Phone relay withdrawn; no financial
attribution/collection implemented. [Source, checks, remaining work](handoffs/MOBOCOM_PAY.md#server-only-bale-intake-and-dormant-shared-gateway--2026-11-24).

Whole-site prebuild audit2026-11-24:433 pages,491 API handlers,74 domain owner folders and45 extensions at eafa47f7. Existing source/handoffs reconciled; current gaps belong to Support/CRM, Music playlist projection and existing data/delivery owners, not new shared systems. [Inventory/matrix/blueprint/priorities and executed evidence](audits/2026-11-24-whole-site-prebuild.md). Current Custom theme preserved; no build/deploy or product fix.

Solution Pack v2 /2026-11-24: existing package aggregate coordinates SiteConfig theme/menu provision, Identity role-provision and Site starter-content owners in one reviewed transaction; canonical Editor document and shared revision/Audit owners remain. [Source, checks and continuation](handoffs/COMMERCIAL_MODULARITY.md#solution-pack-v2-composition--completed2026-11-24).

Pay/Extensions integration2026-11-23: local combined source from owner-merged PR481 and Solution Pack f6429ce7; shared catalog45 entries, independent provisioning/financial permissions, Pay incoming unchanged, native and scoped browser proof. [Exact checks, branch and limits](handoffs/COMMERCIAL_MODULARITY.md#mobocompay-synchronization--owner2026-11-23).

Solution Packs2026-11-23: existing Packages/Extensions/Repository compose versioned declarative provisioning with reviewed state hash, atomic typed defaults, retained receipt and signed free/paid distribution; no new registry/license service. [Scope, evidence and limits](handoffs/COMMERCIAL_MODULARITY.md#solution-packs-and-signed-commercial-distribution--2026-11-23).

Extension management2026-11-23: existing Admin manager/card composition now has scoped responsive filters/cards/upload/receipt disclosures and reduced-motion-aware feedback; same Packages/Extensions/Identity guards and protected surfaces. Actual scoped browser/persisted-state evidence and limits: [visual continuation](handoffs/COMMERCIAL_MODULARITY.md#extension-management-visual-polish--2026-11-23).

Pay shared checkout2026-11-23: Billing Gateways/Invoice/PaymentReceipt/markInvoicePaid compose Pay guest OTP/receipt and exact Wallet credit. No duplicated provider config, customer login or Telegram client. Merchant-specific bearer/fixed/percentage/total-cap snapshots and actual total/net reporting; [owners,29-scope browser/native/contract evidence and activation gaps](handoffs/MOBOCOM_PAY.md#shared-gateways-and-verified-payer-checkout--owner-continuation-2026-11-23).

Payment gateway UI2026-11-23: independent account/Finance «درگاه پرداخت» groups and six exact links each, real routed Pay views/reports and permission-aware presentation. Existing ShellNav/SDS/Billing/Wallet owners retained; [actual26-scope browser evidence and continuation](handoffs/MOBOCOM_PAY.md#independent-payment-gateway-navigation--owner-continuation-2026-11-23).

MoboComPay merchant UX2026-11-25: existing private shell/header and scoped Dashboard/Overview compositions refine asset balances, precise fees/net, day-selectable real trend, recent payments and responsive forms/navigation. Canonical Billing/Wallet/API owners and public presentation retained; reduced-motion-aware finite effects, keyboard skip and daily table fallback. [Evidence and rollback](handoffs/MOBOCOM_PAY.md#merchant-panel-visual-upgrade--2026-11-25).

MoboComPay SMS Forwarder2026-11-25: additive source-ID exact sms/bank/token intake uses existing Billing SMS authority/notice/matcher and invoice/Wallet/fee owner. Explicit versioned source format preserves rich clients; stable normalized retries keep first receipt. Admin one-time HTTPS/JSON setup, accurate server-time review and null unknown delivery latency. Migration216 excludes simple-only locked-USDT proof. [Evidence/limits/rollback](handoffs/MOBOCOM_PAY.md#sms-forwarder-three-field-intake--2026-11-25).
SMS diagnosis2026-12-01: Billing audits bounded control code points for new invalid notices and reports them in the existing authorized dry run; valid one- and two-digit hours are supported. The original live rejection remains unresolved. [Evidence](handoffs/MOBOCOM_PAY.md#sms-rejection-diagnostics-and-hour-compatibility--2026-12-01).
SMS monitor2026-12-01: Existing transfer operations projects five recent current-version messages per source, safe rejection characters and current financial linkage; manual/other settlement is separate from auto approval by that exact notice. [Evidence](handoffs/MOBOCOM_PAY.md#recent-sms-monitor--2026-12-01).
Pay operations2026-12-01: Existing payment case composes Wallet/bot/webhook timeline; optional authenticated source heartbeat is independent of payment evidence; new opted-in bot deliveries recover UNKNOWN by strict read-only status proof and stable delivery key. [Evidence/activation](handoffs/MOBOCOM_PAY.md#payment-case-collector-liveness-and-delivery-recovery--2026-12-01).

MoboComPay2026-11-25: Billing `billing/server/pay` owns merchant lifecycle/channels, immutable USDT purchase, source-asset settlement and central card-transfer proof. `pay-bale-sources` feeds existing intake/context/proof/monitoring; server-only account bindings/keys, safe Admin source status. `payment-view` projects actual paid gross, isolated platform fees/credit and original confirmation; held receipt filters and already-paid review compose canonical invoice/Wallet guards. Same IRR/USDT Wallet/FX/Identity/Settings/Audit/inbox. Thin v1/v2 contracts retain closed statuses with additive reviewStatus. No migration after215. [Exact local evidence, live-source boundary and continuation](handoffs/MOBOCOM_PAY.md#merchant-approval-workspace-and-fee-isolation--2026-11-25).

Popup authoring2026-11-15: existing Popups owner has three campaign presets plus custom image/text/button composition and editable unpublished copies; eight bounded choices live in optional SitePopup.presentation.custom, no further migration/editor. Same module/permissions/audiences, Media upload and existing free builder. Upload-only popup staff purpose checks current identity/2FA/permission/module without granting ordinary library access. Local native PG/purpose faults and22 scoped custom browser views accepted, following earlier24 campaign views. Checkout .mobocom/sms-platform, feat/popup-campaign-designs-2026-11-15 on campaign4283b64e/UI9e44b764. [Exact evidence, limits and rollback](handoffs/POPUP_BUILDER_DESIGN.md#custom-authoring-continuation--owner2026-11-15).

Agent orchestration2026-11-14: repository .codex/config.toml +10 role files; shared docs/agent/AGENT_ORCHESTRATION.md + bootstrap/AGENTS and mirrored mobocom-develop references. Safe project installer scripts/configure-mobocom-agents.py retains MCP/provider/permission settings and exact backups. Authoritative continuation .mobocom/agent-orchestration / chore/agent-orchestration-2026-11-14. [Evidence and next action](handoffs/AGENT_ORCHESTRATION.md).

Site demand/sharing/health2026-11-14: Support CTA/empty Search → /dashboard/content-requests and section-scoped /admin/content-requests; existing Cart → /shared-cart/[token] → recipient Cart/quotation draft; Downloads → /admin/downloads/health → existing Jobs/report repair queue. Local implementation/acceptance completed in .mobocom/platform-integration, branch feat/site-requests-shared-cart-link-health-2026-11-14. [Source, proof, limits and next action](handoffs/SITE_DEMAND_SHARING_HEALTH.md).

Platform opening completion2026-11-14: Store quotations compose existing Checkout/Counter/Billing; per-unit warranty links sold OrderLine to Support/Forms; return custody uses existing quarantine ledger. Support contextual reports, browser low-data preference, publication owner gates and reviewed typed canonical aliases extend current owners. [Source, acceptance and continuation](handoffs/PLATFORM_OPENING_COMPLETION.md).

Store order operations2026-11-14: customer/Admin delivery-change cards and private APIs; Admin packing and guarded shipping/pickup/counter handoff; owned-order reorder via existing Cart; physical returns enter Catalog quarantine, manager inspection releases healthy units; counter replacement links to ReturnRequest with both gross invoices retained. [Implementation and continuation](handoffs/STORE_ORDER_OPERATIONS.md).

Store opening controls2026-11-14: existing Store merchandising/Checkout pause and promise controls, Support ticket→owned Order relation, Counter sold-line identifiers/current-quote warning confirmation, seed preservation and Catalog/Site/Shipping presentation fixes. [Implementation, migration, executed native/browser proof and next action](handoffs/STORE_OPENING_CONTROLS.md).

Store purchase guidance2026-11-14: StoreSettings.purchaseGuidePageIds uses existing storefront history/permissions; Site server/public-pages owns minimal published Page projections; existing Catalog PDP/BuyBox render the selected guides. No Page copy/new settings system or migration. [Source, executed evidence, content dependencies and continuation](handoffs/STORE_LAUNCH_BASICS.md#essential-pages-and-purchasing-information--continuation-2026-11-14).

Store opening basics2026-11-14: existing Store domain stock cap shared with Catalog/Admin; Billing default gateway write is atomic; current Admin gateway/carrier/register pages expose retry/pending/save recovery. No new module/schema/API. [Executed evidence and continuation](handoffs/STORE_LAUNCH_BASICS.md), [operator guide](../STORE-OPENING-FA.md). Authoritative .mobocom/platform-integration; advanced proposals stay deferred.

Connected platform journeys2026-11-14: Reporting staff workdesk, Journal calendar/quality, Content timeline API, Forms-scoped Livechat CRM history, Search correction and Operations/Notifications health. Original integration is in .mobocom/platform-integration. Current owner-reported public action/filter correction: .mobocom/public-ui-regressions / fix/public-ui-regressions-2026-11-14 from main1147e518; automatic timeline hero UI removed, Business controls aligned and URL defaults reset correctly. [Evidence and continuation](handoffs/PLATFORM_INTEGRATION.md#public-ui-regression-correction--2026-11-14); no schema/new parallel owner.

Store bank checkout2026-11-14: `components/store/CartCheckout.tsx` uses `checkoutDestination`; `billing/infrastructure/mellat.ts` and `server/http/payment/mellat.ts` retain fixed bank transport with nonce/status guards and truthful failure copy. `billing/domain/payment-result.ts` + existing result page retain bounded context/same-invoice retry. Registered `mellat-callback.connected.cjs` and guarded `store-bank-checkout.{browser,fixture}.cjs` maintain proof. [Evidence, limits and rollback](handoffs/STORE_ADVANCED.md#bank-checkout-implementation-and-executed-evidence--2026-11-14).

Store experiences continuation — 2026-11-14: Catalog purchasing/quality/condition/device declarations, existing comparison rows, Store gifts/returns/desk, Analytics stage events and Forms paid mixed-order attachment extend existing owners. [Exact files, local evidence, limits and continuation](handoffs/STORE_ADVANCED.md#store-experiences-continuation--2026-11-14).

Store home-shipping2026-11-14: `components/store/useCarrierQuotes.ts` tags existing quotes by address/destination; `CartCheckout.tsx` owns address-refresh payment gates, carrier-refusal refresh and ambiguity guidance; `AddressBook.tsx` validates successful reads without replacing address CRUD. Existing Shipping shipment/status and Store buyer-order/invoice owners were exercised, not rebuilt. `scripts/store-shipping-recovery.{browser,fixture}.cjs` maintain isolated acceptance. [Evidence and continuation](handoffs/STORE_ADVANCED.md#implemented-and-verified-locally--2026-11-14).

Mobile Store category2026-11-14: `components/store/ShopFilters.tsx` owns one native mobile draft dialog / desktop sidebar; Catalogue listing retains canonical URL/filter data, existing variant facets and price slider. `components/store/CartPage.tsx` waits for session resolution before checkout navigation. Existing Store/Checkout/Wallet/Identity owners, approved product layout and data contracts remain. [Scope, actual evidence, continuation and rollback](handoffs/STORE_FRONT_DESIGN.md#implemented-and-verified-locally--2026-11-14).

Admin organization 2026-11-13: staff roles `src/modules/identity/domain/staff-roles.ts` (STAFF_ROLE_TEMPLATES, CORE_PERMISSION_LABELS, permissionLabel), roles API `identity/server/http/admin/roles/route.ts` (POST {template}, members preview), page `src/app/admin/roles/page.tsx` + `roles.css`; Admin groups in `src/app/admin/layout.tsx` (content 190/195, marketing engagement 25, system settings 10 / upkeep 15). Continuation: docs/agent/handoffs/ADMIN_ORGANIZATION.md.

In-store module 2026-11-13: `src/plugins/instore/manifest.json` (module, on by default, Sales area order 5) owns the desk's Admin menu and `instore.sell`; guards in `store/server/http/counter-sales.ts` (GET except `report`, POST), `counter-returns.ts` (orders.manage only) and the Forms staff-entry POST (`site/server/http/admin/forms/submissions`). `StoreShell` (admin/store/shared.tsx) shows the store's or the desk's tabs from the layout's filtered menu (`useControlNavigation`), never from the session. Cashier preset `cashier` in `identity/rbac.ts`.

Store omnichannel continuation: Catalog owns per-location stock/receiving/count cursors; the existing Returns owner composes atomic register/wallet refunds; Promotion owns shared channel limits; Shipping owns paid counter-to-home dispatch. Same identity, money and section guards. [Owners, migrations, executed evidence and limits](handoffs/STORE_COUNTER_SALES.md#omnichannel-continuation--featstore-omnichannel-2026-11-13).

Counter buyer and sale document 2026-11-12: Identity phone-customer owns findPhoneCustomer (read-only lookup) and resolvePhoneCustomer with first/last name; Store counter GET lookup and the sale input carry customerFirstName/LastName. One printed owner components/store/SaleReceiptDocument + app/sale-receipt.css (A4 official style or 80 mm roll, cards inside) serves /admin/store/counter receipts and /receipt/store/<token>. [Store desk ownership, evidence and rollout](handoffs/STORE_COUNTER_SALES.md#counter-buyer-and-official-style-invoice--2026-11-12).

Unified Store desk2026-11-12: existing Store/Catalog/Billing/Wallet/Loyalty/Identity/Forms/Inbox owners compose counter sales, cashier sessions/counting, exact split tender/proof, product barcode/cost snapshots, online collection, QR receipts and currency-separated reports. Admin routes: /admin/store/{counter,registers,pickup,labels,reports}; private counter/pickup HTTP retain current section permissions and assigned-order scope. Canonical phone identity is created/reused without staff verification; no-phone guest sales remain supported. [Store desk ownership, evidence and rollout](handoffs/STORE_COUNTER_SALES.md#unified-desk-expansion--2026-11-12).

## Releases 1.7.16–1.7.18 reconciled — 2026-11-12

Continue from owner-merged main `1cd2406e`. Identity/Account and Redis/Settings/Admin performance shipped in 1.7.16. Existing Updater, AI usage/routing, Cinema people/subtitles and Ads player owners extend in 1.7.17. Provider prompt-cache metrics, indexed subtitles/external players, Store specialist delivery/cards/files and Forms repair intake/receipts extend in 1.7.18. The implementation commits, migration seals, maintained checks and outstanding provider/host limits are indexed in the [release engineering reconciliation](audits/2026-11-12-release-1.7.16-1.7.18.md).

Repair counter entry uses `/admin/forms/counter`, reached from the Forms header, all-forms queue or an unpaid service card. It reads the existing authorized form list and submits through the existing Forms handler. Continue the [Forms handoff](handoffs/FORMS_AND_OPERATIONS.md#repair-counter-continuation--2026-11-12).

Builder pro2026-11-09: AI code `ai/domain/code-assist.ts` + `site/server/http/builder/code.ts` + `app/admin/builder/AiCodePanel.tsx` (bridge 0.6.8 serves /admin/builder); element CSS `customCss` in `site/domain/builder-style.ts`; site code `site/domain/site-code.ts`, `site/server/site-code.ts`, `components/site/SiteCode.tsx`, `/admin/custom-code`; components `site/domain/components.ts`, `site/server/components.ts`, `/admin/components`, block `component`, package components `packages/server/components.ts`; theme `archive|search|not-found` + `components/content/builder/ThemeFrame.tsx`; popups `/popup-design/[id]` + `SitePopup.templateId`; effects in `builder-style.ts` + `PointerEffects.tsx`.

AI area2026-11-09: Admin `ai` area in `components/admin/navigation/groups.ts` + `app/admin/layout.tsx` groups; overview `/admin/ai/overview` reads the permission-filtered menu. Quality: `ai/domain/production-quality.ts`, `ai/server/production/quality.ts`, save gate in `production/save.ts`, `components/admin/ai/ProductionQuality.tsx`. Sales: `ai/domain/sales.ts`, `ai/server/sales/insights.ts`, `/api/admin/ai/sales`, `/admin/ai/sales`. Operations: `ai/domain/site-operations.ts`, `/api/admin/ai/site-operations`, `/admin/ai/site-operations`; engineering brief `mode` in `ai/domain/workspace.ts`.

Chat agent2026-11-09: bridge0.6.7 waits through transient routing after an owned send before delivery; transient routes never bind or accept a result. Same-message receipt retries recheck nonce/deadline and never invoke generation. Selected-image and transfer-budget behavior is retained. Operator confirms0.6.7 completion. Clean server slugs are merged in PR386; the VPS web update is still required. [Evidence and rollback](handoffs/AI_CHAT_AGENT_RELIABILITY.md).

Chat web production2026-11-08: existing AI batch/lease/Media/draft owners; bridge0.5 production-v3 binds bounded recovery to panel/provider/prompt/operation and one owned conversation per item. Full-turn text precedes separate cover/inline prompts. No history scan, cookie export, paid fallback or guaranteed account compatibility. [Recovery evidence](handoffs/AI_CHAT_RECOVERY.md).

2026-11-08 continuation: [Standard production targets](../specs/chat-web-production/STANDARD_MODELS.md) extend the existing AI batch owner. Text and image targets are explicit per batch, with API/resource consent, server-resolved encrypted credentials and pinned destination; API never resolves personal ChatGPT/Codex or falls back to another provider. Qwen/DeepSeek join the existing API registry and AI egress purpose; custom endpoints support local models. Images optionally use the dedicated OpenAI-compatible base64 image route, not text-only models or arbitrary URL downloads. One API step claims version/lease before I/O and completes through canonical draft/Media owners. Bridge0.3 uses bounded shared DOM readiness, fresh owned tabs, one send, explicit Chat selection and visible manual-login/UI failure; old stored batches remain Chat-driven. No migration, dependency, production deploy or free/unlimited claim.


Editor/Chat web2026-11-08: AdminCrud richtext fallback -> existing ContentEditor. ai/server/editor-assist.ts shares prompt/parser; private /api/admin/ai/chat-web prepare/complete plus ai/client/chat-web.ts connect the existing article writing form to deploy/chat-web-bridge. MV3 sources and deterministic ZIP extend existing package tooling; no new model provider/identity/queue/settings owner. [Handoff](handoffs/CHAT_WEB_BRIDGE.md).

AI resilience2026-11-08: `ai/server/chatgpt/response.ts` owns bounded completed JSON/SSE; `ai/server/credentials.ts` facade and `credentials/` own encrypted pool settings, health and inbox failure copies; private `/api/admin/ai/credentials` uses settings.manage/module/Origin/strict rate gates. `CredentialPools` extends the existing AI settings UI. `AI_ENGINEERING_RULES.md` and14-source shipped knowledge feed Engineering; completion and trusted host validation require architecture documentation. [Scenario](../specs/ai-resilience/SPEC.md), [handoff](handoffs/AI_RESILIENCE.md).

AI/support/update reliability2026-11-07: AI `server/readiness.ts` decorates existing routing; Livechat `livechat.v1.continuous` composes conditional machine reply claims and existing tickets; Updater `server/network.ts`/`github.ts` compose updates egress and existing signed package admission. Explicit GitHub refresh/download is separate from installation. [Evidence and rollout](handoffs/AI_CORE_SUPPORT_RELIABILITY.md), [operator guide](../AI-CORE-SUPPORT-FA.md).

CRM customer desk2026-11-27: `/admin/crm` and Livechat `server/crm-desk.ts` own the Persian customer list, filters, pagination and link to the existing profile. [Evidence and continuation](handoffs/CRM_ENGAGEMENT.md#persian-customer-relationship-desk--2026-11-27).

CRM follow-ups2026-11-27: `/admin/crm/[id]` and Livechat `server/crm-follow-ups.ts` own assigned work and its status history. Identity erasure clears private tasks or staff links. [Evidence and migration](handoffs/CRM_ENGAGEMENT.md#customer-follow-ups--2026-11-27).

My follow-ups2026-11-27: `/admin/crm/follow-ups` and the DailyWorkdesk compose the Livechat follow-up queue. The existing profile PATCH still owns completion and audit. [Evidence](handoffs/CRM_ENGAGEMENT.md#my-follow-ups--2026-11-27).

Sales opportunities2026-11-27: Livechat CRM owns the private board, source conversion, versioned stages and estimated sales summaries at `/admin/crm/opportunities`. Forms and Support retain source authority. The existing follow-up queue and Notifications own due work and internal reminders. [Evidence](handoffs/CRM_ENGAGEMENT.md#sales-opportunities--2026-11-27).

CRM quotation link2026-11-27: existing Store offers and orders retain pricing and checkout authority. CRM adds single-customer linkage, confirmed inbox sharing and scoped conversion reports. [Evidence and rollout](handoffs/CRM_ENGAGEMENT.md#opportunity-quotations-and-paid-conversion--2026-11-27).

CRM engagement2026-11-07: `/admin/crm/engagement`, Automation `server/engagement.ts` facade and `server/engagement-policy.ts` compose existing CRM tags/segments, Identity consent/custom dates, durable AutomationEvent receipts, inbox/jobs/preferences/SMS/Mail/Push and Store watches. Additive migrations, scoped PostgreSQL/browser evidence, limitations and rollback: [handoff](handoffs/CRM_ENGAGEMENT.md), [Persian guide](../CRM-ENGAGEMENT-FA.md).
Visual site studio2026-11-07: `/admin/design-studio`, existing `admin/builder` and `admin/theme-builder` compose Site BuilderDoc/ThemeIndex/Settings/ContentRevision/Audit. Typed `site/domain/builder-surfaces` and `site/server/builder-surfaces` supply presentation only; actual specialist detail-view owners and Account OverviewHome/AccountShell retain data, auth and actions. Public Next pages are strict adapters, preview props belong only to internal detail views. AI purpose builder inherits Admin; no second engine/store or migration. [Handoff](handoffs/VISUAL_SITE_STUDIO.md), [operator guide](../VISUAL-STUDIO-FA.md).

Dashboard service ordering2026-11-07: Account `/dashboard/order` and `server/service-ordering.ts` compose Hosting plans/domains, Store `memberServiceCards` and Forms `publishedOrderForms`. Existing Checkout stores a closed dashboard presentation marker; shared Billing owners serve private invoice/result wrappers and old public return entries. Existing order/request/service owners retain all fulfillment. [Evidence/rollback](handoffs/DASHBOARD_SERVICE_ORDERING.md), [Persian guide](../DASHBOARD-SERVICES-FA.md).

Site identity/homepages2026-11-06: `site/domain/site-identity.ts`, SiteConfig and existing `/admin/branding` own typed icons/app identity and sparse revision-bound history/audit writes. Root metadata/manifest consume the same fields. `specialist-homes.ts` extends the existing bundled builder registry; `/admin/homepage` composes template-index/document/history owners with public Journal/Catalog/Media/Hosting feeds. No new theme/settings store, migrations or implicit module activation. [Evidence/rollback](handoffs/SITE_IDENTITY_HOMEPAGES.md), [Persian guide](../SITE-IDENTITY-HOMEPAGES-FA.md).

AI operations2026-11-06: `/admin/ai/operations`, closed `ai/domain/operations.ts` and `ai/server/operations/` compose existing AI/Identity/Settings/Audit with canonical Journal/Page/Catalog/Store commands. Private proposals default to requester review; [explicit direct requests](handoffs/AI_DIRECT_REQUESTS.md) require separate per-tool opt-in and persisted request keys/mode; atomic version claims/receipts prevent stale or duplicate execution. One additive proposal-history migration; no new scheduler or payment authority. [Ownership/evidence/rollback](handoffs/AI_OPERATIONS.md), [Persian guide](../AI-OPERATIONS-FA.md).

AI management2026-11-28: `/admin/ai/management` reads approved section aggregates and uses the existing Operations model route on request. The scheduled queue records opted-in review slots; private findings keep versioned decisions and outcomes. Current session, module, section and department authority fence access to evidence. The CRM signal for stale sales opportunities shares the sales board's filter and assignee scope. [Platform coverage map](AI_MANAGEMENT_PLATFORM_MAP.md) and [handoff](handoffs/AI_MANAGEMENT.md).

AI routing2026-11-06: `ai/domain/routing.ts` maps existing actions/section IDs; `ai/server/routing.ts` owns typed ai.routing.v1 over canonical Settings; internal `/api/admin/ai/routing` and `AiRouting.tsx` compose existing AI Admin. Support/Prompt Master have explicit server purposes; per-admin context stays private. [Evidence/rollback](handoffs/AI_ROUTING.md), [Persian operator guide](../AI-ROUTING-FA.md).

Personal ChatGPT2026-11-06: existing `ai/server/chatgpt/`, request-local `admin-context.ts` and `/api/admin/ai/chatgpt` extend `/admin/ai` settings. Per-admin encrypted Settings, official OAuth loopback helper, account catalog/Responses adapter and no-error-fallback compose current Identity/Audit/egress owners; Livechat domain owns platform-only responses. [Evidence, contracts and limits](handoffs/CHATGPT_ADMIN.md), [operator guide](../CHATGPT-ADMIN-FA.md).

AI connection2026-11-06: `ai/server/client.ts` owns credentials/provider protocol; `social/server/egress.ts` owns `egressRoute`/`egressFetch` and full-body deadlines; `/api/admin/ai` preserves typed read/save errors. Gemini short-output and routing fixes extend existing owners. [Continuation, evidence and destination limits](handoffs/AI_CONNECTION.md), [operator guide](../AI-CONNECTION-FA.md).

Content PDF2026-11-05: Content owns authorized native reading/catalogue editions, eight typed per-kind designs, Admin watermark/settings/history and shared public download actions. Existing publication, audience, paid/VIP/rule/forum/maintenance owners remain authoritative. [Owners, executed evidence, limits and rollback](handoffs/CONTENT_PDF.md).

# MOBOCOM_MAP.md

Automatic external links2026-11-05: existing Forwarder/Settings/extension state owns the default-off Admin switch and reversible root-shell anchor policy. Original documents stay intact; fresh validated automatic URLs bypass countdown with307 when disabled. Sparse CAS/strict audit and existing Identity/Origin guards remain authoritative. [Scope, executed PostgreSQL/browser evidence and rollback](handoffs/AUTOMATIC_FORWARDER.md).

Human check2026-11-04: continue Claude’s uncommitted slice in .mobocom/autonomous-foundation / feat/human-check-2026-11-04 from main1b27c884. Existing Identity security/Settings/history/audit owners now provide local proof-of-work, Turnstile compatibility, nine switches, one-use PostgreSQL claims and all affected web clients; OTP entry composes login OR registration. No hosted Actions or production deployment. [Owners, executed checks and remaining limits](handoffs/HUMAN_CHECK.md).

Permalinks2026-11-04: existing Site `server/routes.ts` facade owns the retained section aliases and additive typed content-pattern/history setting. Shared routing/Link/provider, Proxy, existing module pages and SEO compose it; `contentRouteParams` decodes Next dynamic slug values at13 existing HTTP-page boundaries. [Continuation, actual checks and operator guide](handoffs/PERMALINK_MANAGEMENT.md); no duplicate redirect, identity or permission service.

Telegram Mini App2026-11-04: Site discovery/Studio flags, canonical Identity, Account overview/library and existing Store orders compose the current `/miniapp` client. Public closed-path projection, native account screens, themed mobile discovery and SDK fallbacks extend Claude’s draft; advanced screens remain website-backed. [Current owners, executed evidence and external-client limits](handoffs/TELEGRAM_MINIAPP.md).

Custom groups/popup continuation2026-11-02: Account extends the existing composed site-group catalogue with UserGroup/UserGroupMember/ProductGroupPrice, expiring benefits, owner-scoped item audiences, Store pricing and audited section-access settings. Existing Popups consumes the same keys; Identity Role/section staff authority remains separate. [Canonical continuation, executed tests and rollback](handoffs/USER_GROUPS_POPUPS.md); continue Claude's draft rather than recreating these owners.

Account-to-checkout2026-11-02: Identity `domain/continuation.ts` extracts the existing safe local destination policy for server/client entry/completion/Telegram navigation; original server export remains. Store checkout's `useCarrierQuotes` adds address-keyed abort/error/retry to the existing Shipping GET and settings. Guest cart merging, canonical account, money and shipping owners are unchanged. [Executed journeys/native checks, declared registration double and remaining provider/release gates](handoffs/PUBLIC_SECTIONS_QUALITY.md#account-continuation-and-checkout-recovery--2026-11-02).

Account/utility quality2026-11-02: existing account widgets/Identity reads, Forms presentation, root route feedback and Favorites/Compare/Copyright keep their owners. Scoped theme contrast/empty surfaces, named pending states, request/profile/invoice GET retry, native activity semantics, standalone form h1 and genuine server-error retry extend the current implementation. The Search-only CSS split's remaining legacy consumers are restored under their own page scopes. [Current files, local browser/PG-backed evidence, rollback and limits](handoffs/PUBLIC_SECTIONS_QUALITY.md#account-and-utility-pages--2026-11-02); maintained `scripts/utility-pages.browser.cjs` supports private member state and a disposable form, without provider sends or payment actions.

Import manual values2026-11-05: existing Imports owns fixed/map inputs, scoped paged choice lookup, exact existing relation IDs, transaction checks and clean create-only slugs. All mappable main/variant fields support manual values; managed relations reuse current records. Fresh UI refuses unknown-relation creation unless explicitly enabled; saved settings retain semantics. [Continuation, validation and limits](handoffs/IMPORTS_LAUNCH.md#manual-values-and-clean-slugs--2026-11-05), [operator guide](../BULK_IMPORT.md).

Import profiles2026-11-02: `imports/server/adapters/profiles` adds public PromptTemplate, central Celebrity and BusinessProfile destinations behind the existing registry/engine/Operations/Library. Shared transactional owner facades, exact current destination authority and conditional snapshots preserve canonical identities, slugs, linked profiles and later edits. Continue [Imports handoff](handoffs/IMPORTS_LAUNCH.md#profile-destinations--2026-11-02), [operator guide](../BULK_IMPORT.md); no second importer/private-generation export.

Prompt member integration2026-11-02: Account overview/library compose `memberPromptWorkspace` through the Prompts public facade; `/dashboard/prompts` reuses private PromptHistory. Shared Reviews favorites, Content collections and canonical UserId remain the only owners. Admin home uses the existing scoped template API; source-only invalidation carries no private content. [Current continuation/evidence](handoffs/PROMPT_MASTER.md#member-dashboard-and-shared-library--2026-11-02).

- **Music file branding and social images2026-11-05:** Music settings + durable Media snapshots + Downloads byte-preserving tagging/exclusive names; Social JPEG/multipart featured images through canonical item cards, Media public-image resolver and existing Bot API/Xray. [Contracts and executed local evidence](handoffs/MUSIC_FILES_SOCIAL_IMAGES.md).
- **Prompt Master2026-11-01:** `src/modules/prompts` / plugin `prompt-master`, `/prompts` and `/admin/prompts`. Section-scoped authors/review/trash, canonical creator pictures and exclusive query-aware navbar selection extend the refined SDS studio/collage and compact featured cards, illustrated image/video/text/code/WEB library and private current-user history reuse AI/Identity/AuthZ/Settings/Vocabulary/Content/Search/Favorites/Navigation/Maintenance/Audit. [Continuation and exact checks](handoffs/PROMPT_MASTER.md), [operator guide](../PROMPT_MASTER.md). AI is explicit/default-off; public samples reuse Media and allowlisted/inert previews, no image/video model rendering or duplicate shared owner.

- **Release/download continuation2026-11-01:** existing signed builder/Installer/Updater plus private GitHub Releases; v1.6.1 Pre-release/7 Assets redownload/hash/signature verified. [Operator/developer guide](../RELEASES-FA.md), [canonical evidence and immutable-version rules](handoffs/WEB_PACKAGE_UPDATES.md#github-release-channel--2026-11-01). Runtime code unchanged from tested browser-host setup; no second publisher/CI/deployment service.

- **Ubuntu26 continuation2026-11-01:** existing `deploy/ubuntu` bootstrap now admits26.04 LTS; no second installer. Actual26.04 unit47/PGhost10/Python3/Nginx checks, dependency provenance and incomplete-build/Nginx404 diagnosis are in the [host handoff](handoffs/HOST_INSTALL_UPGRADE.md#ubuntu-2604-follow-up--2026-11-01). Destination systemd/DNS/SSL remains separate; no remote state changed.

- **Import launch continuation2026-10-31:** existing Import adapters/Editor/Operations/Library; block-body claim/refusal and safe HTML undo, fresh draft defaults, guide8examples, consolidated release instructions. [Exact local validation/limits](handoffs/IMPORTS_LAUNCH.md), [operator guide](../BULK_IMPORT.md). Continue this batch; owner merges/deploys.

- **Web operations2026-10-31:** extend existing Installer/Server Panel/Notifications backup/Updater, never duplicate them. Private first-install claim, corrected header hover, explicit SSL methods/private PEM, database manual backup/restore-test and gated safe updates are verified locally. [Owners/evidence/limits](handoffs/WEB_OPERATIONS.md); [activation guide](../WEB_SETUP_AND_SERVER.md). Target-host ACME/renewal/deployment remains separate.

- **Editorial/team continuation2026-10-30:** Journal style-only authoring and Editor BBCode; Identity Role/section managers; existing Forum moderation plus separate activity degrees; Forms/Store private specialist work. Article template creation/selection/application is retired; historic layouts are inactive archives and article bodies remain. [Owners, migrations, exact executed checks and rollback](handoffs/EDITOR_GROUPS_EXPERTS.md). Continue these owners and keep the pending media batch.

- **Editorial media2026-10-28:** `feat/editor-media-embeds-2026-10-28` continues the owner's pending form merges. Existing Editor registry/HTML adapters + Library + VideoPlayer + FormEmbeds mount now insert/play hosted video, Library video and audio/podcasts. One dependency-free codec, native fallback and focused keyboard handling; no new storage/queue/API. [Actual evidence and continuation](handoffs/EDITOR_MEDIA.md).

- **Page lifecycle2026-10-28:** Pages/Builder use draft-first creation and existing explicit publication; Page/Settings/ContentRevision/audit share claimed transactions and typed layout restoration; public metadata reads live builder/canonical body. [Source, evidence and independent builder-history limits](handoffs/PAGE_LIFECYCLE.md). Continue this implementation; no new CMS/history/SEO system.

- **Artist slugs / product feedback 2026-10-27:** existing Celebrities profile now owns editable English-name URL suggestions and reserved previous-address aliases; Catalog retains feedback moderation while its Admin has scoped native filters and guarded loading/error/retry. [Current contracts, evidence and rollout](handoffs/ARTIST_SLUGS_PRODUCT_FEEDBACK.md). Existing artist identities, Music slugs, public-work visibility and protected light/dark designs remain.

- **Canonical body proposals/editor workspace 2026-10-26:** `feat/block-proposals-editor-workspace-2026-10-26` continues bea1fd49. Journal's existing PostEditProposal keeps the canonical proposed document; Editor owns shared validation/rendering, exact base/proposal refusal and manager-only full comparison; existing History/Operations/audit remain atomic. Shared block workspace and Classic/Admin fallback styling are implemented. [Current source, executed checks, plugin states and rollout](handoffs/JOURNAL_BLOCK_PROPOSALS.md). No second editor store, hosted Actions or owner-style rewrite. The earlier block-body gap below is now closed locally.

- **PWA placement 2026-10-26:** current branch `fix/pwa-prompt-placement-2026-10-26` continues c05311aa. Existing PwaClient owns a local measured placement hook; it clears visible chat/translation/comparison/player widgets and temporarily defers when space is unavailable. [Executed evidence and continuation](handoffs/PWA_PROMPT_PLACEMENT.md). Four browser cases, types/gates/18 units and connected PG read passed; no second shared layout service, preference change, owner-CSS edit or hosted Actions. Earlier overlap finding below is resolved locally.

- **Current follow-ups2026-10-26:** [fresh remaining-work review](audits/2026-10-26-remaining-work.md) on c05311aa plus the six pending owner CSS files passed36 active-theme public browser views. Four state probes reproduce PWA invitation/Livechat overlap; canonical block-body proposals and `/files/` image derivatives are bounded next capabilities. Deployment data/providers remain unverified. Prior Journal defects stay fixed; no new source edit/Actions/PR in this audit.

- **Current2026-10-26 reliability fix:** continue `fix/journal-review-reliability-2026-10-26` from owner's aef68618 in `.mobocom/autonomous-foundation`. Existing Journal/CMS claim exact server-read Post state; explicit/form/bulk/proposal decisions commit `journal.editorial-decision` through Operations/Inbox. [Fixes, actual tests/faults and rollout](handoffs/JOURNAL_REVIEW_RELIABILITY.md). Both findings below are resolved; six owner CSS files are preserved and remain separate. No schema/dependency/public-design/permission change or hosted Actions.

- **Current2026-10-26:** current source is `.mobocom/autonomous-foundation`, branch `feat/readable-button-ink-2026-10-26`, HEADaef68618 (three commits above main4f44e44e), with six pending owner CSS files. [Scoped progress review](audits/2026-10-26-progress-review.md) records34 units/three native PG suites and two reproduced open Journal findings: concurrent author save crosses approval; new editorial notice failure has no durable retry. Product source was not changed by this review. Resolve actual Git state; older branch lines below are history, not checkout commands.

- **Current2026-10-25:** authoritative checkout remains locally `.mobocom/autonomous-foundation`; continue `feat/architecture-quality-kit-2026-10-25` from main3c1a221f (merged PR219 and subsequent owner Admin batches included). The [shared quality standard](WHOLE_SITE_QUALITY_STANDARD.md) and existing six client workflows now define scoped IA/data/Admin/extension criteria; [integration/continuation](handoffs/ARCHITECTURE_KIT.md). This is guidance adoption, not new runtime verification. Existing Journal/AAC/history owners and their [recorded evidence](handoffs/RELIABILITY_MEDIA_ADMIN.md) remain; older branch instructions below are historical.

- **Admin integration2026-10-19:** continue `.mobocom/autonomous-foundation`, `fix/admin-main-integration-2026-10-19`, from main64134402 with retained owner Admin cherry-pick4c138753. Admin layout owns scoped `admin-tidy.css`; shared CRUD/settings/Identity owners are unchanged. Audit owns current request generations and routing defaults. [Actual tests, browser matrix, framework pins and limits](handoffs/ADMIN_INTEGRATION.md). No PR/push/merge or hosted workflow is part of this request; older branch checkpoints below are historical.

- **Module blocks/settings2026-10-19:** authoritative `.mobocom/autonomous-foundation`, branch `feat/module-blocks-settings-history-2026-10-19` from owner-merged PR197/main741e7176. Existing Editor `server/blocks` composes module-owned schemas, descriptors, guarded preview/choices and current public ItemCards; existing Settings `server/section-history.ts` composes five portal owners with ContentRevision. Site restore validates complete canonical documents. [Exact contracts, executed evidence and remaining limits](handoffs/MODULE_BLOCKS_SETTINGS_HISTORY.md). The owner requested publication of this batch from the same remote branch to main; the owner merges. Preserve older root work and do not reopen the merged PR or dispatch workflows. Older branch entries below are historical checkpoints.

- **Authoring/operations2026-10-18:** current branch `feat/authoring-operations-continuation-2026-10-18` in `.mobocom/autonomous-foundation`, above published PR197/61087ae9 (owner merges). Content restore callbacks are atomic in owner transactions; Moderation owns per-round decisions/requeue; Editor richText v2 owns tables; Search extends current facets/cursor with Reviews aggregates; General/Forum settings keep their existing owners plus scoped history. [Exact addresses, validation, migrations and remaining limits](handoffs/AUTHORING_OPERATIONS.md). Owner-requested publication appends implementation a19c89d2 to the same open PR197 (remote branch feat/content-management-completion-2026-10-18, base main) for one merge. Preserve older root work; do not auto-merge or dispatch/rerun workflows.

- **Content management2026-10-18:** requested items2–5 continue PR196 in `.mobocom/autonomous-foundation`, branch `feat/content-management-completion-2026-10-18`. Existing Imports gains edit protection; existing history gains supported relations/catalogue metadata; owner decisions complete cases; Cinema/Music profiles gain retained-alias merges; Cinema favorites/jobs and the player gain people notices/ASS/separate audio. Typed settings stay with their owners. Read [the handoff](handoffs/CONTENT_MANAGEMENT.md) for exact source addresses, verified checks and limits before changing these capabilities.

- **Canonical member pictures2026-10-18:** Identity/Forum writers and session refresh continue in the authoritative worktree. The owner found disconnected business-review and Journal-card readers after the first shell-only validation. Those projections/renderers now carry the canonical photo, including seller reviews; user/customer/invoice/recurring/ticket portraits and reseller shell were audited and connected. Never map pictures by a shared name or confuse business/CRM/team icons with user identity. [Verified scope, regression and continuation](handoffs/UNIFIED_AVATAR_ADMIN_CONTROLS.md#reader-correction--2026-10-18).

- **Cinema discovery2026-10-18:** repaired wide browse layout, exact actor/director filters on existing credits, bounded public people suggestions and complete filtered filmographies. Counts mean distinct works available here; roles/counts are clearly labeled. Existing homepage/title design and data stay protected. [Continuation/evidence](handoffs/CINEMA_DISCOVERY.md).

- **Music artist profiles2026-10-18:** `/admin/music/artists` extends canonical MusicArtist and existing Media API; Library/editor, history/bulk operations, author ownership, stable URLs/FKs, timestamp claims and transactional audit. Legacy artist links redirect; public Music composition remains. [Continuation and verified scope](handoffs/MUSIC_ARTIST_PROFILES.md).

- **Cinema profile management2026-10-17:** `/admin/cinema/people`, canonical `person-admin.ts` behind Cinema's existing module/Identity guards, shared Media/ContentEditor and incremental migration20270107120000. Display-name edits preserve matching key/credits; manual image locks survive metadata refresh, including intentional blanks. Version claim/strict audit prevent stale or unaudited writes. Existing public IDs and published-credit privacy remain. [Scoped continuation/evidence](handoffs/CINEMA_PEOPLE_ADMIN.md).

- **Games latest posts2026-10-17:** owner correction binds `PostsBlock` to actual GameTitle projections (`gamesHome().news=base.latest`, popular=`base.popular`), never Journal substitution. Existing styled feature/grid/quick list and TabSwitch remain; all links/archive and summaries refer to Games. Admin keeps rail key `news`/order/visibility, labels it truthfully and retains legacy `newsKeywords` only for compatibility. Registered PG and actual browser verify Games sourcing. [Continuation](handoffs/GAMES_EDITORIAL.md).

- **Content authoring2026-10-17:** Site's article slot prepends the complete excerpt; specialist fields use ContentEditor. Cinema's same metadata facade accepts IMDb IDs/URLs via public pages, explicit Cinemeta details fallback and exact-ID public search without a key, or optional TMDb/OMDb. Admin owns source/copy/fallback/peoplePhotos controls. Live movie/series details and available actor/director pictures are verified through Cinemeta + exact Wikidata relationships + exact person-ID IMDb suggestions; direct title pages remain restricted. Missing/ambiguous photos are disclosed; existing cast rows may fill empty photos while retaining entered names/roles/images. Shared transfers organize new movie files under `download/movie/<title>/`, actor/director photos under `download/cinema/images/{actors|director}/<name>/`; real remote photos reached READY/local WebP. Old URLs, canonical facets and import copy opt-out remain. Continue [authoring evidence/contracts](handoffs/CONTENT_AUTHORING.md), not older root source.

- **Magazine covers/archive2026-10-16:** continue `fix/journal-cover-pagination-2026-10-16` in the authoritative worktree, stacked on the pending business UI batch. Existing BlogPage queries/Admin page size remain; explicit `/blog?page=1` is the complete archive, scoped TextCard gradient preserves visible covers. Pure `journal/domain/pagination.ts` + server `JournalPagination`; [verified scope/continuation](handoffs/JOURNAL_THEMES.md#cover-visibility-and-archive-pagination--2026-10-16).

- **Invoice branding:** Billing resolves the existing override or canonical Site wordmark/mark for standard, official and native-PDF invoices across sources. Raw Admin save, fresh profile reads, pre-hydration image fallback and separate invoice/label print pages are verified. [Continuation](handoffs/INVOICE_BRANDING.md).

- **SMS settings:** existing SMS/Settings/credential owner. Stale response protection, complete encrypted-key reload, non-destructive sender validation and read-error refusal; native PG and four themed browser/axe evidence. [Scope and adoption](handoffs/SMS_SETTINGS_RETENTION.md).
- **Mobile account entry:** existing Identity/NextAuth/SMS/SMTP/OtpCode owners. Ordinary registration uses mobile OTP, mandatory first/last names and initial password, optional email; password login accepts one unambiguous verified mobile or email. Additive User setup marker/one-shot claim, existing SMS/email reset and TOTP/session revocation; old users and special registration contracts remain. [Current behavior, evidence and provider activation](handoffs/PASSWORDLESS_ENTRY.md#mobile-first-registration-and-password--2026-11-03).

- **User dashboard width:** existing `sections-wide.css` scopes96% page width to `.user-shell`; notification/preferences roots fill that column and the referral card has no fixed cap. Shared Mini App widths and Admin spacing stay separate. [Measured pages, UI/PG evidence and continuation](handoffs/PUBLIC_SECTIONS_QUALITY.md#account-dashboard-width--2026-11-03).

- **VPN and multiple groups:** existing Account M:N/section policy; user-detail multi-select uses user-bound revision, shared membership lock and strict audit. VPN accepts current VIP or selected groups through existing section/manager/proxy rules plus checkout/trial/versioned API/site-owned token guards. Partial settings preserve omitted restrictions; no Role/model duplication or automatic module/provider activation. [Continuation](handoffs/USER_GROUPS_POPUPS.md#vpn-audience-and-user-multi-membership--2026-11-03).

- **Magazine themes:** existing Liona journal landing/listing follows the site light mode through scoped semantic CSS; article canvas uses the same white/card surface. The photographic hero keeps its visible cinematic cover and light copy in both themes (owner correction2026-10-15). Keep dark composition and the current site theme control. [Theme evidence/accessibility follow-up](handoffs/JOURNAL_THEMES.md).
- **Magazine accessibility follow-up:** dark badges/active small chips now retain readable white text; canonical rendered/sanitized pre blocks have a fixed keyboard tab stop, named region and visible journal focus. Four light/dark desktop/mobile axe/keyboard checks and19 editor tests passed; stored content is unchanged. See the same handoff.
- **Business reports/private proof:** continue the existing businesses owner on `feat/business-reports-proof-2026-10-15`. CommunityReport has distinct business/item/seller targets; private purchase-proof metadata uses shared support file primitives, independent current businesses.manage decisions and digest-bound public fact. Private activity and paginated Admin trust center extend current pages; intake flags use Control Plane. Migration20270103120000; actual PG/browser evidence and remaining optional request work leases: [business handoff](handoffs/BUSINESS_EXPERIENCES.md).

- **Supporting engineering skills:**16 source-pinned project skills from Anthropic/UI UX Pro Max/Vercel/ibelick extend existing MoboCom workflows. Task routing/precedence and actual discovery/local-tool evidence: [ENGINEERING_SKILLS](ENGINEERING_SKILLS.md); payload lock and offline backed-up mirroring stay under the existing DevStack, not the application runtime.

- **Narrow-screen MoboCom chrome:** existing theme CSS owns the620px header/gutter constraints; branding yields width before the existing actions. Native home rails stay scrollable; do not hide overflow globally. [Audit and actual browser evidence](handoffs/MOBILE_LAYOUT.md).

- **Public footer:** existing `components/site/default-theme/DefaultSiteFooter.tsx` composes private `footer/` parts; MoboCom theme reuses it through the existing SDK. Edge-to-edge width is an explicit owner requirement. Existing branding/menu/seals/search/support owners remain; [footer continuation and local evidence](handoffs/SITE_FOOTER.md).

Last verified revision: main `ee8f668` (2026-10-07, PRs through #116). Entries marked *(not re-verified)* were not opened in the sessions that wrote this file; check before relying on them.

Keep this file concise. Record only durable architecture facts that prevent repeated repository scans. Decisions and their reasons are in `docs/agent/PLATFORM_DECISIONS.md`; what each capability is and how it is verified is in `docs/agent/CAPABILITY_LEDGER.md`.

- **Frontend workflow:** [Premium Design](FRONTEND_QUALITY.md#design-workflow) routes user-facing work through the existing SDS design system and real browser checks. See the [integration handoff](handoffs/PREMIUM_DESIGN.md) for source, installed companions and verification.

## Core

- **Business presentation2026-10-16:** authoritative branch `feat/businesses-wide-design-2026-10-16`; full-width directory/profile/activity, server-only `BusinessDirectoryView`, existing GET search/filter owners and scoped `BusinessExperience.module.css`. Current verification and continuation: [business handoff](handoffs/BUSINESS_EXPERIENCES.md#wide-public-presentation--2026-10-16).
- **Business experiences:** optional `businesses` requires `reviews`; `/businesses`, `/businesses/[slug]`, private `/businesses/activity` and `/admin/businesses`; BusinessRequest owns moderated suggestions/claims; own `businesses.manage`, canonical section maintenance. `businesses/server/businesses.ts` is the public owner address. EXTERNAL/SITE compose original ItemReview; SELLER composes original SellerReview/order/reply owner, without enabling Marketplace globally or copying its history. Continue from [handoff](handoffs/BUSINESS_EXPERIENCES.md); exact evidence/remaining work is there, not duplicated here.
- **Stack:** Next.js 15 app router in `src/app`, domain code in `src/modules/<module>/{domain,server}`, shared infrastructure in `src/platform`, UI in `src/components`. Prisma with two schemas kept in parity: `prisma/schema.postgresql.prisma` (production, migrations in `prisma/migrations`) and `prisma/schema.prisma` (SQLite, no migration runner).
- **Module registry:** one manifest per plugin, `src/plugins/<id>/manifest.json` (id, `requires`, permissions, admin menu). `npm run extensions:generate` writes `src/extensions/generated/catalog.ts`. Stored and effective state (a module is off when something it requires is off): `src/extensions/server/state.ts`. Guards: `requireModule(id)` for pages, `moduleGuard(id)` / `whenModuleOn(id, handler)` for APIs, `isModuleEnabled(id)` for composing — all in `src/extensions/server/modules.ts`.
- **Extension state/runtime:** Existing state owner saves settings/stored enable/dependency reads/mirror atomically with strict parsing and retries. Node/public projections gather state/mirror/legacy in one query; public admission fails closed on unavailable/corrupt storage, valid nodes stay independent, Store opt-in composes the same decision. [Writes](audits/2026-10-11-extension-state.md), [snapshots/preservation](audits/2026-10-11-extension-state-integrity.md), [admission/Core evidence](audits/2026-10-11-module-availability.md). Ordinary Admin reads, private plugins/other legacy owners, full recovery/multi-node/lifecycle/rollout remain distinct partial scope.
- **Package persistence/PATCH authority:** canonical store/private parts and Identity reader; current PATCH/direct/source/repository install commands commit package/index/theme/receipt/strict audit together. Repository composes a database-only commit through the same public owner and validates signed archive identity/core. [Package](audits/2026-10-11-package-crud.md), [source](audits/2026-10-11-package-source.md), [repository](audits/2026-10-11-repository-install.md). Remote vendor changes/external-effect reconciliation, trusted legacy callers, 2026-11-23 trusted source apply adds durable claimed receipts, current authority/strict Audit, guarded Git reconciliation and local compensation with bounded PG/browser evidence; live external providers/multi-host recovery remain separate. [Continuation](handoffs/COMMERCIAL_MODULARITY.md#package-compatibility-and-recoverable-source-apply--2026-11-23). [Module/connection download checks](audits/2026-10-11-repository-admission.md) use the canonical transaction reader. [Local paid entitlement](audits/2026-10-11-repository-entitlement.md) rechecked in the existing install transaction, preserving online-expiry/renewal behavior. [License commands](audits/2026-10-11-repository-license-map.md) use current shared Settings claims and atomic audit/package revocation. [Signed refresh subjects](audits/2026-10-11-repository-refresh-subject.md) retain unrelated entitlements/packages. [Connection commands](audits/2026-10-12-repository-connection.md) now use fresh snapshot/current actor/module/shared Settings claims and atomic strict audit; vendor/provider effects remain separate. [Vendor license administration](audits/2026-10-12-repository-vendor-licenses.md) uses current canonical any-of permission/module and atomic strict audit, with serializable extension increments; remaining vendor/file/payment effects stay partial. Vendor catalog/configuration now uses the same current transactional authority and strict audit; shared Settings preserves unknown fields and refuses corruption. Native29/PG20/check639/build82/compiled47 [evidence](audits/2026-10-12-repository-vendor-admin.md). Vendor deletion/upload now has current strict transactional authority and guarded owned-file compensation, native29/PG10/check/build/compiled47 [evidence](audits/2026-10-12-repository-vendor-files.md); shared read-only archive diagnosis now connects CLI/Admin with native23/PG7/check639/build82/compiled48 [evidence](audits/2026-10-12-repository-archive-diagnostics.md), upload reservation/fencing now has preserved207 legacy rows, native33/fencing5/migration2/PG10/check639/build82/compiled49 [proof](audits/2026-10-12-repository-upload-reservations.md); owner downloads now verify archive SHA like machine downloads (native8/PG4/check/build/compiled50 [proof](audits/2026-10-12-repository-owner-integrity.md)); actual writer SIGKILL/persistence/fresh-process observation now has native3/PG4 [evidence](audits/2026-10-12-repository-upload-crash.md); reviewed STAGING completion now uses immutable-copy/current exact-claim/strict audit with native18/live+SIGKILL2/PG7/check/build/compiled51 [evidence](audits/2026-10-12-repository-reviewed-recovery.md); operator UI, quarantine/restore, whole-system restart, mixed-writer rollout and operational lifecycle remain partial.
- **Repository secret consumers:** `repository/server/http/public.ts` composes the existing module/vendor gate with awaited platform `rateLimitStrict` for machine license actions and release downloads; ordinary discovery/buyer limits retain `rateLimitHit`. [Bounded evidence and Import actor-policy handoff](audits/2026-10-11-repository-secret-limits.md); actual :3000 rollout remains pending.
- **Repository machine owner:** The existing vendor public address delegates human-linked license standing/GLOBAL facts to its own `vendor/access.ts` and canonical Identity. Temporary423 preserves unchanged client/installed state; null userId grants stay unbound and signed REVOKED checks remain narrow invalidation signals. [Contract and evidence](audits/2026-10-11-repository-license-owner.md); broader restrictions/rollout remain partial. Buyer wallet purchase now composes the canonical Wallet transaction with current buyer/vendor/module/quote, atomic receipt/license/sale and bounded replay; [native/compiled proof](audits/2026-10-12-repository-purchase.md). Historical orphan reconciliation remains separate. Explicit historical recovery backend reuses current vendor/Wallet/audit with joined finance permission and original dates; [native/connected UI proof](audits/2026-10-12-repository-purchase-recovery.md). Canonical all-history diagnosis shares the checked pure policy with the existing integrity CLI, bounded/cursor/no mutation; [proof](audits/2026-10-12-repository-purchase-diagnostics.md).
- **Masked file owner:** Existing `downloads/server/mask.ts` carries optional encrypted human linkage from media-link/Music/watch issuers, composes canonical current Identity before clean-cache/upstream, and prevents caching bound responses. Legacy/guest grants retain their original TTL; no inferred owner or new token store. [Runtime and compatibility evidence](audits/2026-10-11-masked-file-authority.md); direct origins/resource/module policy and all-instance rollout are separate boundaries.
- **Global restriction Admin:** Existing Identity restriction transaction, canonical current reader, staff guard and strict audit own `/api/admin/users/:id/restrictions` and the customer overview card. Ordered actor/subject locks, private fifty-row cursor history and independent claimed revocation; no standing/financial/forum reset. [Bounded PG/browser evidence](audits/2026-10-11-global-restriction-admin.md); wider policy and rollout remain partial.
- **Telegram account owner:** Existing Identity telegram-account and notifications webhook compose current GLOBAL/standing before effects; ordered locks/tx readers, bounded uniqueness retry and preserved restriction/license ownership. Private message formatting stays behind the webhook address. [Evidence](audits/2026-10-11-telegram-authority.md); modern profile/URL merge remains a reproduced gap.
- **Telegram merge safety:** Private Identity telegram-account/merge-safety preserves source UserProfile/username/timestamps when no target profile; collisions and unsupported actual User FK/inspected scalar references refuse before effects. [Actual PG/browser/rollback evidence](audits/2026-10-11-telegram-merge-safety.md); broader modern transfer and scalar fencing remain partial.
- **Import execution:** canonical owners are `imports/server/{commands,execution,registry,authority}.ts`, dispatched by `operations/server/queue.ts`; `imports.manage` guards HTTP. Upload creator remains immutable; captured operator/time/direction/generation compose Identity's shared current-user reader, RBAC and two-factor policy. Denied authority pauses, explicit authorized takeover preserves direction/history, claims fence stale grants. [Bounded evidence and rollout barrier](audits/2026-10-11-import-execution-authority.md); safe :3000 rollout remains pending.
- **Settings registry:** `src/modules/settings/server` *(not re-verified)*; module settings through `getModuleSettings(id)`; forum settings in `src/modules/forum/server/community.ts` (`getForumSettings`), normalized by `normalizeForumSettings` in the forum domain.
- **Identity/AuthZ:** one `User`; `role` (`ADMIN` | `CUSTOMER`) and optional `roleId` → `Role.permissions` (comma-separated keys; `*` = everything). Staff without a role is full access. Keys and presets: `src/modules/identity/rbac.ts`. Request guards: `requireUser`, `requireAdmin`, `requirePerm` in `src/modules/identity/server/access.ts`; `adminGuard(req, moduleId, anyOfPermissions)` in `server/admin-guard.ts`. Who may change a staff account: `server/staff-guard.ts`. Section managers: `domain/sections.ts`, `server/section-managers.ts`. Public identity (username, follow, block, privacy): `server/profile.ts`, `domain/profile.ts`.
- **Event/outbox/jobs:** background queue and schedulers under `src/modules/notifications/server` (`jobs-scheduler.ts`) and per-module `server/jobs.ts`; content change events `src/modules/content/server/events.ts` *(not re-verified beyond these names)*.
- **Queue integrity/manual authority:** existing `operations/server/{queue,queue-authority}.ts` owns conditional leases/dedupe, captured monitoring operator grants, canonical current Identity/settings.manage/fresh 2FA, strict audited retry and fenced manual continuations. Actual PG/one connection/faults and compiled commands/worker verified; [claims](audits/2026-10-11-queue-lease.md), [authority/limits](audits/2026-10-11-queue-authority.md). Existing system/import policies remain; in-flight effects, legacy unmarked continuations, broad module reconciliation and old-worker rollout remain open.
- **Search/notifications/media:** search `src/modules/search/server/search.ts`; inbox notifications `src/modules/notifications/server/inbox.ts` (`createInboxEvent`), which sections an event belongs to in `notifications/domain/event-modules.ts`; shared media library and its admin API `src/modules/media/server/admin.ts` (per-type `perms`); picture upload `src/modules/site/server/http/admin/media/route.ts`; content item cards for any type `src/modules/content/server/registry.ts` (`itemCard`, `itemCards`).
- **Moderation overview:** `src/modules/moderation/domain/queue.ts` (`QUEUE_SOURCES`), each owner module exports `waitingForModeration(take)`.
- **Audit:** `auditAdmin({ req, actor, action, targetType, targetId, metadata })` in `src/platform/audit/server.ts`.
- **Extension/theme registry:** `src/extensions/{client,sdk,server}`, themes in `src/themes` *(not re-verified)*.
- **Public/mobile API:** `src/modules/public-api/server` *(not re-verified)*.
- **Tests/release commands:**
  - `npx tsc --noEmit -p tsconfig.json`; `npm run arch:check | source:check | schema:check | security:check | i18n:check`.
  - `npm run test:site` — unit suites `scripts/*.test.cjs` (run on Linux: some shell out to `sh`).
  - `npm run test:pg` — connected PostgreSQL checks `scripts/*.connected.cjs`, listed in `scripts/run-pg-checks.cjs` (46 at this revision).
  - `npm run integrity:report` — read-only findings on live data (`docs/INTEGRITY-REPORT.md`).
  - `npm run test:e2e` — Playwright specs in `e2e/tests`; hosted browser workflow is manual only. Do not repeat it after local validation.
  - `npm run check` — the full gate; `npm run build:postgres` — production build; `npm run deploy:migrate` — apply migrations.
  - Launch priority/checkpoint: [LAUNCH_READINESS](LAUNCH_READINESS.md). Runner includes canonical diagnostic CJS dependencies; artifact import and owned PostgreSQL CLI proved, actual final-image startup remains pending.
- **Local run:** `docker compose -f docker-compose.local.yml up -d` (app 3000, PostgreSQL 127.0.0.1:5435); `scripts/local-dev-start.sh` copies the tree into the container, so restart the app container after each change.

## Modules

Content, Prompts, Studios and Vocabulary own the focused
[commercial editorial operations](../specs/commercial-growth/EDITORIAL_OPERATIONS.md).

Identity audit, Catalog feedback, Content history and Mail history own
the [commercial admin operations](../specs/commercial-growth/ADMIN_OPERATIONS.md).

The shipment desk, pickup queue, expert inbox and community report queue
extend their existing owners. See [commercial customer operations](../specs/commercial-growth/CUSTOMER_OPERATIONS.md).

The admin comment, import, stock and webhook queues extend their existing
owners. See [commercial content operations](../specs/commercial-growth/CONTENT_OPERATIONS.md).

The admin popup, discount, notification failure and taxonomy views extend their
existing owners. See [commercial campaign workflows](../specs/commercial-growth/CAMPAIGN_WORKFLOWS.md).

The Store purchase and brand queues, Mail campaign queue, and Media library
retain their owners and have locally verified query workflows described in
[commercial catalog operations](../specs/commercial-growth/CATALOG_OPERATIONS.md).

| Module | Root | Canonical entities | Public contract | Notes |
|---|---|---|---|---|
| identity | `src/modules/identity` | `User`, `Role`, `UserProfile`, `UserFollow`, `UserBlock`, `AccessRestriction` (main schema) | `/api/me`, `/api/admin/users`, `/api/admin/roles`, `/api/admin/section-managers`, `/api/people/<username>/follow` (served by community) | One identity for every module. Follow/block and profile privacy are owned here. Global authentication and former raw-token HTTP consumers extend the existing guards; [bounded fresh-main evidence](audits/2026-10-11-current-account-consumers.md). Wider restriction workflow/rollout remains PARTIAL. |
| forum | `src/modules/forum` | `ForumCategory` (3 levels), `ForumThread`, `ForumPost`, `ForumReaction`, `ForumGroup`(+`Member`), `ForumCategoryPermission`, `ForumCategoryModerator`, `ForumProfile`, `ForumBadge` | `/api/forum/*` (handlers in `server/http/public.ts`), `/api/admin/forum` | Viewer = `viewerFor(userId)`; access = `categoryAccess` + `inCategory`. Pages listed in PLATFORM_DECISIONS §6. |
| community | `src/modules/community` | `CommunityPost`, comments, reports | `/api/people/*`, `/feed`, `/u/<username>` | The feed. Its profile parts are reused by the forum profile (`server/pages/profile-social.tsx`). |
| reviews | `src/modules/reviews` | `ItemReview`, `ItemReviewScore`, `ItemFavorite`, `ItemStat` | `/api/engage/*`, `/api/admin/reviews` | `recentReviews` feeds the forum's activity stream. |
| journal (magazine) | `src/modules/journal`, posts in `src/modules/site` | `Post`, `PostCategory`, `Comment`, `PostItemLink` | `/api/admin/cms?type=posts|postcats`, `/api/admin/comments` | Permission `cms.posts` only. |
| music / cinema / games / software | `src/modules/<name>`, shared `src/modules/media` | `MusicArtist/Album/Track/Playlist`, `CinemaTitle/Season/Episode`, `GameTitle`, `SoftwareTitle` | `/api/admin/media-library?type=…`, `/api/admin/<name>/*`, `/api/admin/taxonomy?tax=…` | Each its own `<name>.manage`. Cinema: episode calendar and air alerts. Music is filed two ways: albums under `music` categories, songs under `music-language`. |
| taxonomy | `src/modules/taxonomy` | `TaxonomyTerm`, `TaxonomyAssignment` | `/api/admin/taxonomy?tax=software|games|music|music-language|cinema` | One tree per taxonomy; one kind of item per taxonomy. Menus read in-menu terms (`navigation/server/megamenu.ts`). |
| store / catalog / orders / checkout / fulfillment | `src/modules/{store,catalog,orders,checkout,fulfillment}` | `Product`, `ProductDigitalCode`, `Order`, cart models | `/api/admin/cms?type=products`, `/api/admin/store/*` | Digital codes are delivered by the worker step `codeStock`; needs `STORE_DELIVERY_KEY`. |
| moderation | `src/modules/moderation` | none of its own | `/api/admin/moderation` | A view over what owner modules report as waiting. |
| vpn, reseller, marketplace | `src/modules/{providers,reseller,marketplace}`, plugins `vpn`, `reseller`, `marketplace` | — | — | Set aside by the owner; switchable off without data loss. |

## Protected UI
Preserve and enhance; do not redesign. Community/Forum, Software and Store are also protected by the current mandate in AGENTS.md.
- Homepage: `src/app/page.tsx` and the active theme's homepage blocks. Owner-requested MoboCom discovery redesign2026-11-02 stays under the current theme/Site Studio projection; [implementation, validation and rollback](handoffs/HOMEPAGE_DESIGN.md).
- Magazine: `/blog`, `/blog/<slug>` (`src/modules/site/server/pages/blog`), `src/app/journal-design.css`, `journal-liona.css`.
- Music: `/music/*`, `src/app/media-design.css`, the global player.
- Games: `/games/*`, `src/app/games-portal.css`.
- Movies and TV Series: `/cinema/*`, `src/app/media-design.css`.
The staff-only manage bar on these pages is not part of their public look.

## Livechat placement owner

Existing livechat.v1 in canonical Settings owns all/store/selected placement. Admin /admin/chat and the livechat client compose domain CHAT_PLACES/chatShownOn through extensions/sdk/livechat.ts; no alternate settings/auth system. Fresh reader and CAS update retain current selection/history. See [handoff](handoffs/CHAT_PLACEMENT.md) for executed evidence and scope.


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

AI grounded support2026-11-09: `livechat/server/assistant.ts` composes `knowledge.ts`, canonical public Search/Content and private own-user facts behind the existing Livechat facade. `settings.ts` keeps existing revision/history; `domain/knowledge*` validates bounded sources/citations. AI `server/telemetry.ts` and `monitoring.ts` own additive AiInvocation records and read-only `/api/admin/ai/monitoring` (settings.manage). Existing AI page links `/admin/ai/monitoring`; chat settings add KnowledgeControls. SDK message-links preserves Persian references without external anchors. [Evidence/limits](handoffs/AI_GROUNDED_SUPPORT.md).

Contextual Admin AI2026-11-09: `ai/domain/page-assistant.ts` owns bounded DTO/prompt rules; `ai/server/page-assistant/{access,record,service}.ts` composes canonical guards/current private projections and actor-purpose routing. `/api/admin/ai/context` exposes private metadata GET/advisory POST only. Existing Workspace and `PageAssistant` use layout-local `PageContext`; AdminCrud/MediaCrud register selected kind/id, no fields. Existing Operations/Builder/Engineering remain execution owners. [Evidence/rollback](handoffs/AI_CONTEXTUAL_ADMIN.md).

Organized item media 2026-11-10: `downloads/domain/organization.ts` (shop/blog/pages paths, role names, `parseOrganization`) → `media/server/library/organized-image.ts` (encode, `wx`, Library folder) ← `POST /api/admin/media` with `organization`; editors via `OrganizationScope` (`CoverField`, classic editor, `GalleryUpload`). Watermark `organizedImageKey`/`cacheStem`; `/files` route marks them. FX variant profit: `fx/server/fx.ts` `variantMarkupInput`, `variant(cost, own)`. AI: `production.ts` `parseProductFields`, `save.ts` `productExtras`, publish flag.

Section names 2026-11-10: `site/domain/section-names.ts` → `site/server/section-names.ts` (`site.section-names.v1`, history `settings-section-names`) → `shared/site/section-names.ts` store ← `SectionNamesProvider` (root layout) → `<SectionName>` / `sectionDisplayName`; written by `POST /api/admin/sections {names}`; admin menu via `/api/admin/extensions/navigation`.

Admin AI2026-11-15: ai/domain/admin-operations.ts defines closed category/menu schemas and page hints; ai/server/operations/{categories,menus}.ts delegates shared site/category, taxonomy and navigation commands. The existing global Workspace opens scoped proposals on postcats/productcats/taxonomy/menus. identity/domain/identifier.ts supplies Admin phone labels; identity/server/delete-user.ts owns strictly guarded empty-account deletion. [AI handoff](handoffs/AI_OPERATIONS.md), [users handoff](handoffs/ADMIN_ORGANIZATION.md).

SMS2026-11-15: /admin/sms and sms/server/http/admin.ts expose grouped templates, readiness problems, secret-safe filtered reports and revision saves. sms/server/sms.ts retains its public address with internal sms/ parts; SmsLog migration20270322120000 stores durable claims. Forms stage-sms.ts and SMS broadcast.ts plug into existing Operations jobs, not a second queue. MyRequests uses scoped rq-actions for repeat/receipt controls. [Continuation](handoffs/SMS_SETTINGS_RETENTION.md), [Forms boundary](handoffs/FORMS_AND_OPERATIONS.md).

Repair tracking2026-11-15: `forms/server/tracking.ts`, `tracking-code.ts` and `http/tracking.ts` back `/repair-status`; ReceiptSheet prints a separate status code, old QR remains. `sms/domain/templates.ts` defines five OTP purpose presets and ready service/sale messages; `/admin/sms` edits existing settings. [Continuation](handoffs/SMS_SETTINGS_RETENTION.md).

Repair consent2026-11-15: forms/server/repair-work is the public address for read/commands/consent/history parts; repair-access.ts provides current source/contact bindings. GET/PATCH /api/admin/forms/repair and existing tracking decision actions expose minimized DTOs. RepairWorkPanel, RepairApproval and MyRequests extend current UI. Additive migration20270323120000_repair_consent_history; [handoff](handoffs/FORMS_AND_OPERATIONS.md#repair-estimate-consent-promised-delivery-and-public-history--2026-11-15).

Commercial modularity2026-11-15: plugins/forms + plugins/automation declare consumed
module paths; owner availability helpers, HTTP/domain/effect and server-layout guards
withdraw Forms/Automation contributions. Extensions state/contracts and current
ExtensionManager own effective/requested state and cycle/audit checks. Packages
store/persistence own retained uninstalledAt; runtime/editor/assets use the filtered
loader. [Exact changed scope and continuation](handoffs/COMMERCIAL_MODULARITY.md).

Site UI consistency2026-11-15: existing scoped Admin presentation owns readable
labels/statuses, named keyboard-scroll table regions and a mobile header AI trigger;
Cinema/Forum/Games/Mini App owners keep their presentation and fix observed light
surface contrast/link names. No new registry/schema/business settings. [Actual
route inventory, browser evidence and limits](handoffs/SITE_UI_CONSISTENCY.md).

## Cloud customer workspace — 2026-11-26

Provider repair: Hosting drivers cpanel/joker/proxmox/http and existing hetzner,
canonical Catalog authMode/claims and Admin providers. Real checks with separate
capability status; ordinary NIC/manual fulfillment preserved.
[Operator guide and executed evidence](handoffs/HOSTING_CLOUD.md#provider-connection-repair--2026-11-26).

Private `/cloud/dashboard` composes current Identity, Hosting, Checkout/Billing,
Support and Wallet owners. It adds no schema/dependency and leaves public Cloud
sources protected. Implementation evidence and pending browser/gate/cleanup
confirmation: [handoff](handoffs/CLOUD_WORKSPACE.md).
The Cloud wallet, tickets, account settings and guarded invoice actions stay
inside the workspace. [Cloud tools continuation](handoffs/CLOUD_WORKSPACE.md#cloud-wallet-support-and-account--2026-11-27).
Cloud and Pay ticket composers select their own member services through the
shared Support owner. [Service selection](handoffs/CLOUD_WORKSPACE.md#scoped-ticket-service-selection--2026-11-27).
Cloud operations2026-11-26: Hosting `server/cloud-operations.ts` is the address for
intents/runner/settlement/Admin recovery; drivers own closed provider protocols,
canonical Operations runs `hosting.operation`, existing Hosting fulfillment/
lifecycle/metering consume it. Admin `/admin/hosting/operations` and provider
automation fields; customer service detail exposes owner-only power controls.
Additive migration20270409120000 adds operation history/fences; account erasure
destroys private snapshots. [Evidence/prerequisites](handoffs/HOSTING_CLOUD.md#automatic-cloud-operations--2026-11-26).


Pay daily receiving capacity lives in Billing's `pay/receiving-limit`
owner and the existing payment issuance transaction. Scheduled destination
cutovers are owned by Billing's bank-replacement flow and run through the
existing Operations queue. See the [Pay handoff](handoffs/MOBOCOM_PAY.md#daily-receiving-capacity-and-scheduled-destination-replacement).
